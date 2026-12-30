package com.saasbase.tenancy;

import java.io.IOException;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import com.saasbase.config.AppProperties;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletRequestWrapper;
import jakarta.servlet.http.HttpServletResponse;
import tools.jackson.databind.ObjectMapper;

/**
 * 租户入口过滤器（所有请求的第一道业务关卡）：
 *   1. 入口 = 路径前缀 /t/{slug}/... 或 Host 子域名 {slug}.localhost（路径优先）；
 *   2. 解析成功则把 Tenant 写入 request attribute，并在路径入口时剥掉 /t/{slug} 前缀，让后面的
 *      控制器 / Spring Security 只面对 /api/... 这样的规范路径；
 *   3. 解析失败：/api/** 返回 404 JSON；非 API 的静态资源（/assets/**、/t/{slug}/ 页面等）按情况放行；
 *   4. 裸 localhost（导览页）只允许访问 /api/platform/**、/api/health、/api/catalog 这类平台级接口。
 *
 * 安全要点：tenant_id 只来自入口（服务端解析），请求体 / 查询参数里的 tenant_id 永远不参与。
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 20)
public class TenantEntryFilter extends OncePerRequestFilter {

    private static final Pattern PATH_ENTRY = Pattern.compile("^/t/([A-Za-z0-9_-]+)(/.*)?$");
    private static final Pattern SLUG = Pattern.compile("^[a-z0-9][a-z0-9_-]{0,39}$");

    private final TenantDirectory tenants;
    private final AppProperties props;
    private final ObjectMapper json;

    public TenantEntryFilter(TenantDirectory tenants, AppProperties props, ObjectMapper json) {
        this.tenants = tenants;
        this.props = props;
        this.json = json;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {

        String originalPath = request.getRequestURI();
        String slug = null;
        boolean pathEntry = false;
        String strippedPath = originalPath;
        String prefix = null;

        Matcher m = PATH_ENTRY.matcher(originalPath);
        if (m.matches()) {
            slug = m.group(1).toLowerCase(Locale.ROOT);
            prefix = "/t/" + m.group(1);
            String rest = m.group(2);
            strippedPath = (rest == null || rest.isEmpty()) ? "/" : rest;
            pathEntry = true;
        } else {
            slug = slugFromHost(request.getHeader("Host"));
        }

        if (slug == null) {
            if (strippedPath.startsWith("/api/") && !isTenantlessApi(strippedPath)) {
                writeError(response, 404, "未识别租户入口：请通过 <slug>.localhost 或 /t/<slug>/ 访问");
                return;
            }
            chain.doFilter(request, response);
            return;
        }

        if (!SLUG.matcher(slug).matches()) {
            handleUnknownTenant(request, response, chain, pathEntry, strippedPath, prefix, slug);
            return;
        }

        Optional<Tenant> found = tenants.findBySlug(slug);
        if (found.isEmpty()) {
            handleUnknownTenant(request, response, chain, pathEntry, strippedPath, prefix, slug);
            return;
        }

        request.setAttribute(TenantContext.ATTR_TENANT, found.get());
        request.setAttribute(TenantContext.ATTR_ENTRY, pathEntry ? "path" : "host");
        request.setAttribute(TenantEntryFilter.class.getName() + ".originalPath", originalPath);

        HttpServletRequest effective = pathEntry
                ? new PrefixStrippedRequest(request, strippedPath, prefix)
                : request;
        chain.doFilter(effective, response);
    }

    /** 平台级、无需租户上下文的接口（导览页 / 健康检查 / 区块目录） */
    private boolean isTenantlessApi(String path) {
        return path.startsWith("/api/platform/")
                || path.equals("/api/health")
                || path.equals("/api/catalog");
    }

    /**
     * 未知 / 非法租户：
     *   - SPA 页面路由（/、/login、/app）照常返回前端外壳（路径入口会剥掉前缀），前端随后调用 brand-config
     *     拿到 404 JSON 并展示"未找到租户入口"页面，避免浏览器里只看到一坨 JSON；
     *   - 其余任何路径（所有 /api/** 与未知页面路径）一律 404 JSON，不触达任何租户数据。
     */
    private void handleUnknownTenant(HttpServletRequest request, HttpServletResponse response, FilterChain chain,
            boolean pathEntry, String strippedPath, String prefix, String slug) throws ServletException, IOException {
        if (isPagePath(strippedPath)) {
            if (pathEntry) {
                chain.doFilter(new PrefixStrippedRequest(request, strippedPath, prefix), response);
            } else {
                chain.doFilter(request, response);
            }
            return;
        }
        writeError(response, 404, "未找到租户入口：" + slug);
    }

    private boolean isPagePath(String path) {
        return path.equals("/") || path.equals("/login") || path.equals("/app");
    }

    /** 从 Host 头解析 {slug}.<base-domain>，例如 shop-a.localhost:8080 -> shop-a */
    String slugFromHost(String host) {
        if (host == null || host.isBlank()) {
            return null;
        }
        String h = host.trim().toLowerCase(Locale.ROOT);
        if (h.startsWith("[")) {
            return null; // IPv6 字面量没有子域名概念
        }
        int colon = h.indexOf(':');
        if (colon >= 0) {
            h = h.substring(0, colon);
        }
        String base = props.tenancy().baseDomain() == null ? "localhost" : props.tenancy().baseDomain().toLowerCase(Locale.ROOT);
        String suffix = "." + base;
        if (!h.endsWith(suffix)) {
            return null;
        }
        String sub = h.substring(0, h.length() - suffix.length());
        if (sub.isEmpty() || sub.contains(".")) {
            return null;
        }
        return SLUG.matcher(sub).matches() ? sub : null;
    }

    private void writeError(HttpServletResponse response, int status, String message) throws IOException {
        response.setStatus(status);
        response.setContentType(MediaType.APPLICATION_JSON_VALUE);
        response.setCharacterEncoding("UTF-8");
        response.setHeader("Cache-Control", "no-store");
        json.writeValue(response.getOutputStream(), Map.of("error", message));
    }

    /**
     * 把 /t/{slug}/api/... 改写成 /api/...，控制器和 Spring Security 看到的是规范路径。
     * 浏览器地址栏不变，前端根据原始 URL 判断 basename 与 API 前缀。
     */
    static final class PrefixStrippedRequest extends HttpServletRequestWrapper {

        private final String path;
        private final String prefix;

        PrefixStrippedRequest(HttpServletRequest request, String path, String prefix) {
            super(request);
            this.path = path;
            this.prefix = prefix;
        }

        @Override
        public String getRequestURI() {
            return path;
        }

        @Override
        public String getServletPath() {
            return path;
        }

        @Override
        public StringBuffer getRequestURL() {
            StringBuffer url = new StringBuffer();
            url.append(getScheme()).append("://").append(getServerName());
            int port = getServerPort();
            if (port > 0 && !((getScheme().equals("http") && port == 80) || (getScheme().equals("https") && port == 443))) {
                url.append(':').append(port);
            }
            url.append(path);
            return url;
        }

        public String strippedPrefix() {
            return prefix;
        }
    }
}
