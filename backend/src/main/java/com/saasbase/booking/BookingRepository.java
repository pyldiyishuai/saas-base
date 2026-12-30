package com.saasbase.booking;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.time.OffsetDateTime;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * bookings 表的租户作用域访问（必须在 TenantTx.inTenant 内调用）。
 * 每条 SQL 都带 tenant_id，同时数据库 RLS 在漏写条件时兜底。
 */
@Repository
public class BookingRepository {

    private static final String SELECT = """
            SELECT b.id, b.tenant_id, b.title, b.note, b.owner_user_id, b.status, b.created_at,
                   u.name AS owner_name
            FROM bookings b
            JOIN users u ON u.tenant_id = b.tenant_id AND u.id = b.owner_user_id
            """;

    private static final RowMapper<BookingRow> MAPPER = (ResultSet rs, int rowNum) -> new BookingRow(
            rs.getLong("id"),
            rs.getLong("tenant_id"),
            rs.getString("title"),
            rs.getString("note"),
            rs.getLong("owner_user_id"),
            rs.getString("status"),
            rs.getString("owner_name"),
            rs.getObject("created_at", OffsetDateTime.class).toInstant());

    private final JdbcClient jdbc;

    public BookingRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public List<BookingRow> listByTenant(long tenantId) {
        return jdbc.sql(SELECT + " WHERE b.tenant_id = :tid ORDER BY b.id DESC")
                .param("tid", tenantId)
                .query(MAPPER)
                .list();
    }

    public Optional<BookingRow> findById(long tenantId, long id) {
        return jdbc.sql(SELECT + " WHERE b.tenant_id = :tid AND b.id = :id")
                .param("tid", tenantId)
                .param("id", id)
                .query(MAPPER)
                .optional();
    }

    public int countByTenant(long tenantId) {
        return jdbc.sql("SELECT count(*) FROM bookings WHERE tenant_id = :tid")
                .param("tid", tenantId)
                .query(Integer.class)
                .single();
    }

    public long insert(long tenantId, long ownerUserId, String title, String note) {
        return insertSeed(tenantId, ownerUserId, title, note, "pending");
    }

    /** 种子数据用：允许指定初始状态 */
    public long insertSeed(long tenantId, long ownerUserId, String title, String note, String status) {
        return jdbc.sql("""
                INSERT INTO bookings (tenant_id, title, note, owner_user_id, status)
                VALUES (:tid, :title, :note, :owner, :status)
                RETURNING id
                """)
                .param("tid", tenantId)
                .param("title", title)
                .param("note", note)
                .param("owner", ownerUserId)
                .param("status", status)
                .query(Long.class)
                .single();
    }
}
