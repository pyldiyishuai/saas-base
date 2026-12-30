package com.saasbase.auth;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.RowMapper;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * users 表的租户作用域访问（必须在 TenantTx.inTenant 内调用）。
 * 所有 SQL 都显式带 tenant_id（纵深防御第一层），数据库 RLS 是第二层兜底。
 */
@Repository
public class UserRepository {

    private static final String COLUMNS = "id, tenant_id, name, email, phone, password_hash, role";
    private static final RowMapper<UserRow> MAPPER = (ResultSet rs, int rowNum) -> new UserRow(
            rs.getLong("id"),
            rs.getLong("tenant_id"),
            rs.getString("name"),
            rs.getString("email"),
            rs.getString("phone"),
            rs.getString("password_hash"),
            rs.getString("role"));

    private final JdbcClient jdbc;

    public UserRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<UserRow> findByEmail(long tenantId, String email) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM users WHERE tenant_id = :tid AND lower(email) = lower(:email)")
                .param("tid", tenantId)
                .param("email", email)
                .query(MAPPER)
                .optional();
    }

    public Optional<UserRow> findByPhone(long tenantId, String phone) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM users WHERE tenant_id = :tid AND phone = :phone")
                .param("tid", tenantId)
                .param("phone", phone)
                .query(MAPPER)
                .optional();
    }

    public Optional<UserRow> findById(long tenantId, long id) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM users WHERE tenant_id = :tid AND id = :id")
                .param("tid", tenantId)
                .param("id", id)
                .query(MAPPER)
                .optional();
    }

    public List<UserRow> listByTenant(long tenantId) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM users WHERE tenant_id = :tid ORDER BY id")
                .param("tid", tenantId)
                .query(MAPPER)
                .list();
    }

    public int countByTenant(long tenantId) {
        return jdbc.sql("SELECT count(*) FROM users WHERE tenant_id = :tid")
                .param("tid", tenantId)
                .query(Integer.class)
                .single();
    }

    public long insert(long tenantId, String name, String email, String phone, String passwordHash, String role) {
        return jdbc.sql("""
                INSERT INTO users (tenant_id, name, email, phone, password_hash, role)
                VALUES (:tid, :name, :email, :phone, :hash, :role)
                RETURNING id
                """)
                .param("tid", tenantId)
                .param("name", name)
                .param("email", email)
                .param("phone", phone)
                .param("hash", passwordHash)
                .param("role", role)
                .query(Long.class)
                .single();
    }
}
