package com.saasbase.booking;

import java.time.Instant;

/**
 * bookings 表行（带预约人姓名，仅在 TenantTx 事务内读取）。
 */
public record BookingRow(
        long id,
        long tenantId,
        String title,
        String note,
        long ownerUserId,
        String status,
        String ownerName,
        Instant createdAt) {
}
