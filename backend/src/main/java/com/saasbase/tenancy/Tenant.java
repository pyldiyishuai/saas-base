package com.saasbase.tenancy;

import com.saasbase.brand.BrandConfig;

/**
 * 租户（由入口 Host / 路径解析得到，之后在整个请求内作为唯一可信的 tenant 身份）。
 */
public record Tenant(
        long id,
        String slug,
        String name,
        String plan,
        int maxMembers,
        int maxBookings,
        BrandConfig brand) {
}
