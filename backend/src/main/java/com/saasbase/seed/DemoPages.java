package com.saasbase.seed;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;

import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * 读取 classpath:seed/pages/&lt;slug&gt;.json —— 演示租户的落地页区块 Schema。
 * 页面是可替换的数据（tenant_pages.schema），不是写死的前端页面。
 */
@Component
public class DemoPages {

    public String homePage(String slug) {
        String path = "seed/pages/" + slug + ".json";
        ClassPathResource resource = new ClassPathResource(path);
        try (InputStream in = resource.getInputStream()) {
            return new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            throw new IllegalStateException("缺少种子页面文件：" + path, e);
        }
    }
}
