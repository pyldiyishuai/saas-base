package com.saasbase.web;

import java.nio.charset.StandardCharsets;

import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Controller;
import org.springframework.web.bind.annotation.GetMapping;

/**
 * SPA 前端路由回退：/、/login、/app 直接输出构建好的 index.html，由 React Router 接管。
 *
 * 路径入口 /t/{slug}/login 会先被 TenantEntryFilter 剥掉前缀再落到这里。
 * 注意这里刻意「直接写回资源」而不是 forward:/index.html：
 * 路径入口的请求被 PrefixStrippedRequest 包装过（覆盖了 getRequestURI 等方法），
 * 在 Servlet 容器里 forward 时新 dispatch 的 requestURI 会继续沿用被包装后的路径，
 * 导致再次命中 /login 控制器并无限递归（StackOverflowError）。直接输出资源没有这个问题。
 */
@Controller
public class SpaController {

    private static final Resource INDEX = new ClassPathResource("static/index.html");
    private static final MediaType HTML_UTF8 = new MediaType(MediaType.TEXT_HTML, StandardCharsets.UTF_8);

    @GetMapping({"/", "/login", "/app"})
    public ResponseEntity<Resource> index() {
        if (!INDEX.exists()) {
            return ResponseEntity.notFound().build();
        }
        return ResponseEntity.ok()
                .contentType(HTML_UTF8)
                .cacheControl(CacheControl.noCache())
                .body(INDEX);
    }
}
