package com.saasbase.tenancy;

import com.saasbase.common.ApiException;
import jakarta.servlet.http.HttpServletRequest;

/**
 * 从当前请求里取入口解析出的租户（由 TenantEntryFilter 写入 request attribute，不信任任何请求参数）。
 */
public final class TenantContext {

    public static final String ATTR_TENANT = TenantEntryFilter.class.getName() + ".tenant";
    public static final String ATTR_ENTRY = TenantEntryFilter.class.getName() + ".entry";

    private TenantContext() {
    }

    public static Tenant require(HttpServletRequest request) {
        Object tenant = request.getAttribute(ATTR_TENANT);
        if (tenant instanceof Tenant t) {
            return t;
        }
        throw ApiException.notFound("未识别租户入口");
    }
}
