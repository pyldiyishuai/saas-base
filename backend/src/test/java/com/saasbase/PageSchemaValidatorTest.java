package com.saasbase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.InputStream;
import java.nio.charset.StandardCharsets;

import org.junit.jupiter.api.Test;
import org.springframework.core.io.ClassPathResource;

import com.saasbase.common.ApiException;
import com.saasbase.page.BlockCatalog;
import com.saasbase.page.PageSchemaValidator;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 页面 Schema 校验器单元测试：租户能配置的只有区块 type / variant / 受控 props，
 * 任何越界（未知区块、未知字段、javascript: 链接、控制字符、超量区块）都在后端被拒。
 */
class PageSchemaValidatorTest {

    private final ObjectMapper json = new ObjectMapper();
    private final PageSchemaValidator validator = new PageSchemaValidator(new BlockCatalog());

    private static final String VALID = """
            {"version":1,"blocks":[
              {"id":"hero","type":"hero","variant":"centered","props":{"title":"标题","primaryCta":{"label":"登录","href":"/login"}}},
              {"id":"foot","type":"footer","variant":"simple","props":{"note":"页脚"}}
            ]}
            """;

    private void assertRejected(String schema, String messagePart) {
        assertThatThrownBy(() -> validator.validate(json.readTree(schema)))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("页面 Schema 不合法")
                .hasMessageContaining(messagePart);
    }

    @Test
    void acceptsValidSchemaAndAllSeedPages() throws Exception {
        assertThatCode(() -> validator.validate(json.readTree(VALID))).doesNotThrowAnyException();

        for (String slug : new String[] {"shop-a", "shop-b", "shop-c"}) {
            ClassPathResource resource = new ClassPathResource("seed/pages/" + slug + ".json");
            try (InputStream in = resource.getInputStream()) {
                JsonNode schema = json.readTree(new String(in.readAllBytes(), StandardCharsets.UTF_8));
                assertThatCode(() -> validator.validate(schema)).as("seed page %s", slug).doesNotThrowAnyException();
            }
        }
    }

    @Test
    void acceptsAllRegisteredHrefForms() {
        for (String href : new String[] {"/login", "#menu", "https://example.com/menu?x=1"}) {
            String schema = """
                    {"version":1,"blocks":[{"id":"cta","type":"cta","variant":"banner",
                      "props":{"title":"现在预约","button":{"label":"去","href":"%s"}}}]}
                    """.formatted(href);
            assertThatCode(() -> validator.validate(json.readTree(schema))).as("href %s", href).doesNotThrowAnyException();
        }
    }

    @Test
    void rejectsUnknownBlockType() {
        assertRejected("""
                {"version":1,"blocks":[{"id":"x","type":"raw-html","variant":"default","props":{}}]}
                """, "未登记");
    }

    @Test
    void rejectsUnknownVariant() {
        assertRejected("""
                {"version":1,"blocks":[{"id":"hero","type":"hero","variant":"video-background","props":{"title":"Hi"}}]}
                """, "variant 不在");
    }

    @Test
    void rejectsUnknownPropsAndUnknownBlockFields() {
        assertRejected("""
                {"version":1,"blocks":[{"id":"hero","type":"hero","variant":"split",
                  "props":{"title":"Hi","className":"bg-red-500 absolute inset-0"},"style":"color:red"}]}
                """, "不允许字段");
        assertRejected("""
                {"version":1,"blocks":[{"id":"hero","type":"hero","variant":"split",
                  "props":{"title":"Hi","script":"alert(1)"}}]}
                """, "props 不允许字段");
    }

    @Test
    void rejectsDangerousHrefs() {
        assertRejected("""
                {"version":1,"blocks":[{"id":"cta","type":"cta","variant":"banner",
                  "props":{"title":"点我","button":{"label":"领奖","href":"javascript:alert(1)"}}}]}
                """, "href");
        assertRejected("""
                {"version":1,"blocks":[{"id":"cta","type":"cta","variant":"banner",
                  "props":{"title":"点我","button":{"label":"外链","href":"http://evil.example"}}}]}
                """, "href");
        assertRejected("""
                {"version":1,"blocks":[{"id":"cta","type":"cta","variant":"banner",
                  "props":{"title":"点我","button":{"label":"协议相对","href":"//evil.example/x"}}}]}
                """, "href");
        assertRejected("""
                {"version":1,"blocks":[{"id":"footer","type":"footer","variant":"simple",
                  "props":{"note":"n","links":[{"label":"x","href":"data:text/html,<script>alert(1)</script>"}]}}]}
                """, "href");
    }

    @Test
    void rejectsControlCharactersAndWrongTypes() {
        assertRejected("""
                {"version":1,"blocks":[{"id":"hero","type":"hero","variant":"split","props":{"title":"Hi\\u0000there"}}]}
                """, "控制字符");
        assertRejected("""
                {"version":1,"blocks":[{"id":"menu","type":"menu","variant":"list",
                  "props":{"items":[{"name":"拿铁","price":32}]}}]}
                """, "必须是字符串");
        assertRejected("""
                {"version":1,"blocks":[{"id":"hero","type":"hero","variant":"split","props":{"title":123}}]}
                """, "必须是字符串");
    }

    @Test
    void rejectsMissingRequiredFieldsAndEmptyArrays() {
        assertRejected("""
                {"version":1,"blocks":[{"id":"hero","type":"hero","variant":"split","props":{}}]}
                """, "title 不能为空");
        assertRejected("""
                {"version":1,"blocks":[{"id":"features","type":"features","variant":"grid","props":{"items":[]}}]}
                """, "1~6");
        assertRejected("""
                {"version":1,"blocks":[{"id":"cta","type":"cta","variant":"banner","props":{"title":"hi"}}]}
                """, "button");
    }

    @Test
    void rejectsDuplicateIdsTooManyBlocksAndUnknownTopLevelFields() throws Exception {
        assertRejected("""
                {"version":1,"blocks":[
                  {"id":"same","type":"footer","variant":"simple","props":{"note":"a"}},
                  {"id":"same","type":"footer","variant":"simple","props":{"note":"b"}}
                ]}
                """, "id 重复");

        StringBuilder blocks = new StringBuilder();
        for (int i = 0; i < PageSchemaValidator.MAX_BLOCKS + 1; i++) {
            if (i > 0) blocks.append(',');
            blocks.append("{\"id\":\"b").append(i).append("\",\"type\":\"footer\",\"variant\":\"simple\",\"props\":{\"note\":\"n\"}}");
        }
        assertRejected("{\"version\":1,\"blocks\":[" + blocks + "]}", "1~20");

        assertRejected("""
                {"version":1,"blocks":[{"id":"a","type":"footer","variant":"simple","props":{"note":"n"}}],"theme":"hack"}
                """, "不允许字段");
        assertRejected("""
                {"version":2,"blocks":[{"id":"a","type":"footer","variant":"simple","props":{"note":"n"}}]}
                """, "version 必须为 1");
        assertRejected("""
                {"version":1,"blocks":[{"id":"Bad Id!","type":"footer","variant":"simple","props":{"note":"n"}}]}
                """, "id 只能包含");
        assertRejected("[]", "Schema 必须是对象");
    }
}
