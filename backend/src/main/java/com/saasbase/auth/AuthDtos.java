package com.saasbase.auth;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

/**
 * 认证相关请求/响应 DTO。请求体里的 tenant_id 字段不会被读取（即使传了也无效）。
 * 请求 DTO 显式忽略未知字段（例如恶意塞进来的 tenantId），而不是信任或回显它们。
 */
public final class AuthDtos {

    private AuthDtos() {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record LoginRequest(String loginType, String account, String password, String phone, String code) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record RegisterRequest(String name, String email, String phone, String password) {
    }

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record SendCodeRequest(String phone) {
    }

    public record UserView(long id, long tenantId, String name, String email, String phone, String role) {
        public static UserView of(UserRow u) {
            return new UserView(u.id(), u.tenantId(), u.name(), u.email(), u.phone(), u.role());
        }
    }

    public record AuthResponse(String token, UserView user) {
    }

    public record TenantView(long id, String slug, String name, String plan, int maxMembers, int maxBookings) {
    }

    public record Limits(int maxMembers, int maxBookings) {
    }

    public record BrandConfigResponse(String slug, String name, String plan, Limits limits,
                                      com.saasbase.brand.BrandConfig brand) {
    }

    public record MeResponse(UserView user, TenantView tenant, Usage usage,
                             java.util.Map<String, Object> token, DemoHint demo) {
    }

    public record Usage(int members, int bookings) {
    }

    public record DemoHint(long foreignBookingId) {
    }
}
