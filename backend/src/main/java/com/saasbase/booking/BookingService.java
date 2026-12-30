package com.saasbase.booking;

import java.util.List;

import org.springframework.stereotype.Service;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;

import com.saasbase.common.ApiException;
import com.saasbase.tenancy.AuthContext.AuthPrincipal;
import com.saasbase.tenancy.Tenant;
import com.saasbase.tenancy.TenantTx;

/**
 * 预约业务：所有查询/写入都在 TenantTx 里，tenant_id 由入口租户与 Token 共同决定。
 */
@Service
public class BookingService {

    @JsonIgnoreProperties(ignoreUnknown = true)
    public record CreateBookingRequest(String title, String note) {
    }

    private final BookingRepository bookings;
    private final TenantTx tenantTx;

    public BookingService(BookingRepository bookings, TenantTx tenantTx) {
        this.bookings = bookings;
        this.tenantTx = tenantTx;
    }

    public List<BookingRow> list(Tenant tenant) {
        return tenantTx.inTenant(tenant.id(), () -> bookings.listByTenant(tenant.id()));
    }

    /** 跨租户读取统一抛 404（不区分"不存在"与"属于别家"） */
    public BookingRow get(Tenant tenant, long id) {
        return tenantTx.inTenant(tenant.id(), () -> bookings.findById(tenant.id(), id)
                .orElseThrow(() -> ApiException.notFound("预约不存在")));
    }

    public BookingRow create(Tenant tenant, AuthPrincipal principal, CreateBookingRequest req) {
        String title = req.title() == null ? "" : req.title().trim();
        String note = req.note() == null ? "" : req.note().trim();
        if (title.isEmpty() || title.length() > 60) {
            throw ApiException.badRequest("标题需为 1~60 个字符");
        }
        if (note.length() > 200) {
            throw ApiException.badRequest("备注不能超过 200 个字符");
        }
        String noteOrNull = note.isEmpty() ? null : note;

        return tenantTx.inTenant(tenant.id(), () -> {
            if (bookings.countByTenant(tenant.id()) >= tenant.maxBookings()) {
                throw ApiException.forbidden("预约数量已达套餐上限（" + tenant.maxBookings() + " 条）");
            }
            long id = bookings.insert(tenant.id(), principal.userId(), title, noteOrNull);
            return bookings.findById(tenant.id(), id)
                    .orElseThrow(() -> new IllegalStateException("booking not found after insert"));
        });
    }
}
