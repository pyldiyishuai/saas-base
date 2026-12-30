package com.saasbase.auth;

import java.io.IOException;

import org.springframework.http.HttpHeaders;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.web.authentication.WebAuthenticationDetailsSource;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

import com.saasbase.tenancy.AuthContext;
import com.saasbase.tenancy.Tenant;
import com.saasbase.tenancy.TenantContext;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Bearer Token 认证过滤器：
 *   - 验签 + 过期校验由 Spring Security NimbusJwtDecoder 完成；
 *   - 额外做"入口一致性检查"：Token 里的 tid 必须等于当前入口租户 id，否则视为未认证；
 *   - 任何失败都静默清空上下文，由 SecurityConfig 的 EntryPoint 统一返回 401 JSON。
 */
@Component
public class JwtAuthFilter extends OncePerRequestFilter {

    private final JwtService jwtService;

    public JwtAuthFilter(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {

        String header = request.getHeader(HttpHeaders.AUTHORIZATION);
        if (header != null && header.startsWith("Bearer ") && SecurityContextHolder.getContext().getAuthentication() == null) {
            String token = header.substring(7).trim();
            Object tenantAttr = request.getAttribute(TenantContext.ATTR_TENANT);
            try {
                Jwt jwt = jwtService.decode(token);
                if (tenantAttr instanceof Tenant tenant) {
                    Object tidClaim = jwt.getClaim("tid");
                    long tid = tidClaim instanceof Number n ? n.longValue() : Long.parseLong(String.valueOf(tidClaim));
                    if (tid == tenant.id()) {
                        long userId = Long.parseLong(jwt.getSubject());
                        AuthContext.AuthPrincipal principal = new AuthContext.AuthPrincipal(
                                tid, userId, jwt.getClaimAsString("email"), jwt.getClaimAsString("name"), jwt.getClaimAsString("role"));
                        var authentication = UsernamePasswordAuthenticationToken.authenticated(
                                principal, jwt, AuthContext.roles(principal));
                        authentication.setDetails(new WebAuthenticationDetailsSource().buildDetails(request));
                        SecurityContextHolder.getContext().setAuthentication(authentication);
                    }
                }
            } catch (JwtException | IllegalArgumentException ex) {
                SecurityContextHolder.clearContext();
            }
        }
        chain.doFilter(request, response);
    }
}
