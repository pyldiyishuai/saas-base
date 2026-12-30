package com.saasbase.tenancy;

import java.util.List;
import java.util.Locale;

import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;

import com.saasbase.common.ApiException;

/**
 * 认证主体（来自已验签 JWT）与当前请求的认证上下文。
 * AuthPrincipal 里的 tenantId 一定等于入口租户 id（JwtAuthFilter 已做入口一致性检查）。
 */
public final class AuthContext {

    public record AuthPrincipal(long tenantId, long userId, String email, String name, String role) {
        public boolean isOwner() {
            return "owner".equals(role);
        }
    }

    private AuthContext() {
    }

    public static AuthPrincipal current() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getPrincipal() instanceof AuthPrincipal p) {
            return p;
        }
        throw ApiException.unauthorized("未登录或凭证无效");
    }

    public static Jwt currentJwt() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth != null && auth.getCredentials() instanceof Jwt jwt) {
            return jwt;
        }
        throw ApiException.unauthorized("未登录或凭证无效");
    }

    public static List<GrantedAuthority> roles(AuthPrincipal p) {
        return List.of(new SimpleGrantedAuthority("ROLE_" + p.role().toUpperCase(Locale.ROOT)));
    }
}
