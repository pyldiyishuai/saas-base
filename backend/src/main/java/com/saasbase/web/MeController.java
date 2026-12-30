package com.saasbase.web;

import java.util.LinkedHashMap;
import java.util.Map;

import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import com.saasbase.auth.AuthDtos.DemoHint;
import com.saasbase.auth.AuthDtos.MeResponse;
import com.saasbase.auth.AuthDtos.TenantView;
import com.saasbase.auth.AuthDtos.Usage;
import com.saasbase.auth.AuthDtos.UserView;
import com.saasbase.auth.UserRepository;
import com.saasbase.auth.UserRow;
import com.saasbase.booking.BookingRepository;
import com.saasbase.common.ApiException;
import com.saasbase.seed.DemoSeedData;
import com.saasbase.tenancy.AuthContext;
import com.saasbase.tenancy.AuthContext.AuthPrincipal;
import com.saasbase.tenancy.Tenant;
import com.saasbase.tenancy.TenantContext;
import com.saasbase.tenancy.TenantTx;
import jakarta.servlet.http.HttpServletRequest;

@RestController
public class MeController {

    private final TenantTx tenantTx;
    private final UserRepository users;
    private final BookingRepository bookings;

    public MeController(TenantTx tenantTx, UserRepository users, BookingRepository bookings) {
        this.tenantTx = tenantTx;
        this.users = users;
        this.bookings = bookings;
    }

    @GetMapping("/api/me")
    public MeResponse me(HttpServletRequest request) {
        Tenant tenant = TenantContext.require(request);
        AuthPrincipal principal = AuthContext.current();
        Jwt jwt = AuthContext.currentJwt();

        return tenantTx.inTenant(tenant.id(), () -> {
            UserRow user = users.findById(tenant.id(), principal.userId())
                    .orElseThrow(() -> ApiException.unauthorized("账号不存在"));
            int members = users.countByTenant(tenant.id());
            int bookingCount = bookings.countByTenant(tenant.id());

            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("iss", jwt.getClaimAsString("iss"));
            payload.put("sub", jwt.getSubject());
            payload.put("iat", jwt.getIssuedAt() == null ? null : jwt.getIssuedAt().getEpochSecond());
            payload.put("exp", jwt.getExpiresAt() == null ? null : jwt.getExpiresAt().getEpochSecond());
            payload.put("tid", jwt.getClaim("tid"));
            payload.put("email", jwt.getClaimAsString("email"));
            payload.put("name", jwt.getClaimAsString("name"));
            payload.put("role", jwt.getClaimAsString("role"));

            return new MeResponse(
                    UserView.of(user),
                    new TenantView(tenant.id(), tenant.slug(), tenant.name(), tenant.plan(),
                            tenant.maxMembers(), tenant.maxBookings()),
                    new Usage(members, bookingCount),
                    payload,
                    new DemoHint(DemoSeedData.FOREIGN_BOOKING_ID.getOrDefault(tenant.slug(), 0L)));
        });
    }
}
