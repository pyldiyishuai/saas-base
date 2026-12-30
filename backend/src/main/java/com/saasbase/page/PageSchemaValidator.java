package com.saasbase.page;

import java.util.HashSet;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

import org.springframework.stereotype.Component;

import com.saasbase.common.ApiException;
import com.saasbase.page.BlockCatalog.BlockDefinition;
import tools.jackson.databind.JsonNode;

/**
 * 页面 Schema 白名单校验器：页面 = {"version":1,"blocks":[{"id","type","variant","props":{...}}]}。
 * 规则：未知字段/未知区块/未知变体/非法链接/超长文本一律拒绝；这是"租户配置不能变成 XSS 入口"的后端闸门。
 * （前端 React 渲染时所有文本都走文本节点转义，这里再限制 href 协议，双保险。）
 */
@Component
public class PageSchemaValidator {

    public static final int MAX_BLOCKS = 20;
    private static final Pattern ID = Pattern.compile("^[a-z0-9][a-z0-9_-]{0,39}$");
    private static final Pattern CONTROL = Pattern.compile("[\\p{Cntrl}]");

    private final BlockCatalog catalog;

    public PageSchemaValidator(BlockCatalog catalog) {
        this.catalog = catalog;
    }

    public void validate(JsonNode schema) {
        if (schema == null || !schema.isObject()) {
            fail("Schema 必须是对象");
        }
        Set<String> topKeys = fieldNames(schema);
        requireOnlyKeys("schema", topKeys, Set.of("version", "blocks"));
        JsonNode version = schema.get("version");
        if (version == null || !version.isNumber() || version.intValue() != 1) {
            fail("version 必须为 1");
        }
        JsonNode blocks = schema.get("blocks");
        if (blocks == null || !blocks.isArray() || blocks.isEmpty() || blocks.size() > MAX_BLOCKS) {
            fail("blocks 必须是 1~" + MAX_BLOCKS + " 个元素的数组");
        }
        Set<String> ids = new HashSet<>();
        int index = 0;
        for (JsonNode block : blocks.values()) {
            validateBlock(block, index++, ids);
        }
    }

    private void validateBlock(JsonNode block, int index, Set<String> ids) {
        String at = "blocks[" + index + "]";
        if (!block.isObject()) {
            fail(at + " 必须是对象");
        }
        requireOnlyKeys(at, fieldNames(block), Set.of("id", "type", "variant", "props"));
        String id = text(block.get("id"), at + ".id", 1, 40, true);
        if (!ID.matcher(id).matches()) {
            fail(at + ".id 只能包含小写字母、数字、-、_");
        }
        if (!ids.add(id)) {
            fail(at + ".id 重复：" + id);
        }
        String type = text(block.get("type"), at + ".type", 1, 30, true);
        BlockDefinition def = catalog.find(type);
        if (def == null) {
            fail(at + ".type 未登记：" + type);
        }
        String variant = text(block.get("variant"), at + ".variant", 1, 30, true);
        if (!def.variants().contains(variant)) {
            fail(at + ".variant 不在 " + def.variants() + " 中：" + variant);
        }
        JsonNode props = block.get("props");
        if (props == null || !props.isObject()) {
            fail(at + ".props 必须是对象");
        }
        for (Map.Entry<String, JsonNode> e : props.properties()) {
            if (!def.propNames().contains(e.getKey())) {
                fail(at + ".props 不允许字段：" + e.getKey());
            }
        }
        String p = at + ".props";
        switch (type) {
            case "hero" -> {
                optionalText(props, "kicker", p, 40);
                requiredText(props, "title", p, 80);
                optionalText(props, "subtitle", p, 200);
                optionalCta(props, "primaryCta", p);
                optionalCta(props, "secondaryCta", p);
                optionalText(props, "footnote", p, 160);
            }
            case "stats" -> {
                optionalText(props, "title", p, 60);
                JsonNode items = requiredArray(props, "items", p, 1, 4);
                for (JsonNode item : items.values()) {
                    requireOnlyKeys(p + ".items[]", fieldNames(item), Set.of("value", "label"));
                    requiredText(item, "value", p + ".items[]", 16);
                    requiredText(item, "label", p + ".items[]", 40);
                }
            }
            case "features" -> {
                optionalText(props, "title", p, 60);
                optionalText(props, "subtitle", p, 160);
                JsonNode items = requiredArray(props, "items", p, 1, 6);
                for (JsonNode item : items.values()) {
                    requireOnlyKeys(p + ".items[]", fieldNames(item), Set.of("title", "description"));
                    requiredText(item, "title", p + ".items[]", 40);
                    optionalText(item, "description", p + ".items[]", 120);
                }
            }
            case "menu" -> {
                optionalText(props, "title", p, 60);
                optionalText(props, "subtitle", p, 160);
                JsonNode items = requiredArray(props, "items", p, 1, 8);
                for (JsonNode item : items.values()) {
                    requireOnlyKeys(p + ".items[]", fieldNames(item), Set.of("name", "description", "price", "tag"));
                    requiredText(item, "name", p + ".items[]", 40);
                    optionalText(item, "description", p + ".items[]", 120);
                    requiredText(item, "price", p + ".items[]", 16);
                    optionalText(item, "tag", p + ".items[]", 12);
                }
            }
            case "pricing" -> {
                optionalText(props, "title", p, 60);
                optionalText(props, "subtitle", p, 160);
                JsonNode tiers = requiredArray(props, "tiers", p, 1, 4);
                for (JsonNode tier : tiers.values()) {
                    requireOnlyKeys(p + ".tiers[]", fieldNames(tier),
                            Set.of("name", "price", "period", "description", "features", "highlighted", "cta"));
                    requiredText(tier, "name", p + ".tiers[]", 30);
                    requiredText(tier, "price", p + ".tiers[]", 16);
                    optionalText(tier, "period", p + ".tiers[]", 20);
                    optionalText(tier, "description", p + ".tiers[]", 120);
                    JsonNode features = requiredArray(tier, "features", p + ".tiers[]", 1, 6);
                    for (JsonNode f : features.values()) {
                        text(f, p + ".tiers[].features[]", 1, 40, true);
                    }
                    JsonNode highlighted = tier.get("highlighted");
                    if (highlighted != null && !highlighted.isBoolean()) {
                        fail(p + ".tiers[].highlighted 必须是布尔值");
                    }
                    optionalCta(tier, "cta", p + ".tiers[]");
                }
            }
            case "testimonials" -> {
                optionalText(props, "title", p, 60);
                JsonNode items = requiredArray(props, "items", p, 1, 4);
                for (JsonNode item : items.values()) {
                    requireOnlyKeys(p + ".items[]", fieldNames(item), Set.of("quote", "author", "role"));
                    requiredText(item, "quote", p + ".items[]", 200);
                    requiredText(item, "author", p + ".items[]", 30);
                    optionalText(item, "role", p + ".items[]", 40);
                }
            }
            case "cta" -> {
                requiredText(props, "title", p, 80);
                optionalText(props, "subtitle", p, 200);
                requiredCta(props, "button", p);
            }
            case "footer" -> {
                requiredText(props, "note", p, 120);
                optionalText(props, "copyright", p, 120);
                JsonNode links = props.get("links");
                if (links != null) {
                    if (!links.isArray() || links.size() > 4) {
                        fail(p + ".links 必须是最多 4 项的数组");
                    }
                    for (JsonNode link : links.values()) {
                        requireOnlyKeys(p + ".links[]", fieldNames(link), Set.of("label", "href"));
                        requiredText(link, "label", p + ".links[]", 30);
                        href(link.get("href"), p + ".links[].href");
                    }
                }
            }
            default -> fail(at + ".type 未登记：" + type);
        }
    }

    private void optionalCta(JsonNode parent, String field, String at) {
        if (parent.get(field) != null) {
            requiredCta(parent, field, at);
        }
    }

    private void requiredCta(JsonNode parent, String field, String at) {
        JsonNode cta = parent.get(field);
        if (cta == null || !cta.isObject()) {
            fail(at + "." + field + " 必须是 {label, href} 对象");
        }
        requireOnlyKeys(at + "." + field, fieldNames(cta), Set.of("label", "href"));
        requiredText(cta, "label", at + "." + field, 40);
        href(cta.get("href"), at + "." + field + ".href");
    }

    private JsonNode requiredArray(JsonNode parent, String field, String at, int min, int max) {
        JsonNode arr = parent.get(field);
        if (arr == null || !arr.isArray() || arr.size() < min || arr.size() > max) {
            fail(at + "." + field + " 必须是 " + min + "~" + max + " 项的数组");
        }
        return arr;
    }

    private void href(JsonNode node, String at) {
        String value = text(node, at, 1, 200, true);
        boolean ok = value.startsWith("https://")
                || value.startsWith("#")
                || (value.startsWith("/") && !value.startsWith("//"));
        if (!ok || value.chars().anyMatch(Character::isWhitespace)) {
            fail(at + " 只允许 https://、/ 开头站内路径或 # 锚点");
        }
    }

    private void requiredText(JsonNode parent, String field, String at, int max) {
        text(parent.get(field), at + "." + field, 1, max, true);
    }

    private void optionalText(JsonNode parent, String field, String at, int max) {
        JsonNode node = parent.get(field);
        if (node != null && !node.isNull()) {
            text(node, at + "." + field, 0, max, false);
        }
    }

    private String text(JsonNode node, String at, int min, int max, boolean required) {
        if (node == null || node.isNull()) {
            if (required) {
                fail(at + " 不能为空");
            }
            return "";
        }
        if (!node.isString()) {
            fail(at + " 必须是字符串");
        }
        String value = node.stringValue();
        if (CONTROL.matcher(value).find()) {
            fail(at + " 不能包含控制字符");
        }
        String trimmed = value.trim();
        if (trimmed.length() < min || trimmed.length() > max) {
            fail(at + " 长度需在 " + min + "~" + max + " 之间");
        }
        return value;
    }

    private Set<String> fieldNames(JsonNode node) {
        Set<String> names = new HashSet<>();
        for (Map.Entry<String, JsonNode> e : node.properties()) {
            names.add(e.getKey());
        }
        return names;
    }

    private void requireOnlyKeys(String at, Set<String> actual, Set<String> allowed) {
        for (String key : actual) {
            if (!allowed.contains(key)) {
                fail(at + " 不允许字段：" + key);
            }
        }
    }

    private void fail(String message) {
        throw new ApiException(400, "页面 Schema 不合法：" + message);
    }
}
