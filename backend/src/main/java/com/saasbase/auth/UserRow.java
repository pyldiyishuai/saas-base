package com.saasbase.auth;

/**
 * users 表行（仅在 TenantTx 事务内读取/写入，受 RLS 约束）。
 */
public record UserRow(
        long id,
        long tenantId,
        String name,
        String email,
        String phone,
        String passwordHash,
        String role) {
}
