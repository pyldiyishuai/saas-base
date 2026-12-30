package com.saasbase.web;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

import com.saasbase.auth.AuthDtos.BrandConfigResponse;
import com.saasbase.auth.AuthDtos.Limits;
import com.saasbase.common.ApiException;
import com.saasbase.page.BlockCatalog;
import com.saasbase.page.PageRepository;
import com.saasbase.tenancy.Tenant;
import com.saasbase.tenancy.TenantContext;
import com.saasbase.tenancy.TenantTx;
import jakarta.servlet.http.HttpServletRequest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;

/**
 * 公开接口：健康检查、区块目录（平台级）；品牌配置、页面 Schema（租户级，由入口决定租户）。
 */
@RestController
public class PublicController {

    private static final Pattern PAGE_KEY = Pattern.compile("^[a-z0-9_-]{1,32}$");

    private final TenantTx tenantTx;
    private final PageRepository pages;
    private final BlockCatalog catalog;
    private final ObjectMapper json;

    public PublicController(TenantTx tenantTx, PageRepository pages, BlockCatalog catalog, ObjectMapper json) {
        this.tenantTx = tenantTx;
        this.pages = pages;
        this.catalog = catalog;
        this.json = json;
    }

    @GetMapping("/api/health")
    public Map<String, Object> health() {
        return Map.of("status", "ok", "service", "saas-base");
    }

    /**
     * 区块/主题契约目录：给文档、导览页和未来的搭建器用。
     * 主题包、登录模板、按钮变体是前端注册表里的 ID；后端只做白名单校验与登记。
     */
    @GetMapping("/api/catalog")
    public Map<String, Object> catalog() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("registry", Map.of(
                "themePacks", List.of("default", "ink"),
                "loginTemplates", List.of("split", "editorial"),
                "buttonShapes", List.of("rounded", "pill"),
                "loginMethods", List.of("password", "phone_code")));
        out.put("blocks", catalog.definitions());
        return out;
    }

    @GetMapping("/api/brand-config")
    public BrandConfigResponse brandConfig(HttpServletRequest request) {
        Tenant t = TenantContext.require(request);
        return new BrandConfigResponse(t.slug(), t.name(), t.plan(),
                new Limits(t.maxMembers(), t.maxBookings()), t.brand());
    }

    @GetMapping("/api/pages/{pageKey}")
    public JsonNode page(HttpServletRequest request, @PathVariable String pageKey) {
        if (!PAGE_KEY.matcher(pageKey).matches()) {
            throw ApiException.badRequest("pageKey 不合法");
        }
        Tenant t = TenantContext.require(request);
        String schema = tenantTx.inTenant(t.id(), () -> pages.findSchema(t.id(), pageKey)
                .orElseThrow(() -> ApiException.notFound("页面不存在：" + pageKey)));
        return json.readTree(schema);
    }
}
