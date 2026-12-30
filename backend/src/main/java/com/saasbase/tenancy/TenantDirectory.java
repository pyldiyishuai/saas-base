package com.saasbase.tenancy;

import java.sql.ResultSet;
import java.sql.SQLException;
import java.util.List;
import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

import com.saasbase.brand.BrandConfig;
import tools.jackson.databind.ObjectMapper;

/**
 * 全局租户目录（tenants 表不受 RLS 约束：它是"先认租户"的入口目录，saas_app 只读）。
 * 注意：这里只用于入口解析和公开品牌配置；任何租户业务数据都必须走 TenantTx。
 */
@Repository
public class TenantDirectory {

    private static final String COLUMNS =
            "id, slug, name, plan, max_members, max_bookings, brand_config::text AS brand_config";

    private final JdbcClient jdbc;
    private final ObjectMapper json;

    public TenantDirectory(JdbcClient jdbc, ObjectMapper json) {
        this.jdbc = jdbc;
        this.json = json;
    }

    public Optional<Tenant> findBySlug(String slug) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM tenants WHERE lower(slug) = lower(:slug)")
                .param("slug", slug)
                .query(this::mapRow)
                .optional();
    }

    public Optional<Tenant> findById(long id) {
        return jdbc.sql("SELECT " + COLUMNS + " FROM tenants WHERE id = :id")
                .param("id", id)
                .query(this::mapRow)
                .optional();
    }

    public List<Tenant> findAll() {
        return jdbc.sql("SELECT " + COLUMNS + " FROM tenants ORDER BY id")
                .query(this::mapRow)
                .list();
    }

    private Tenant mapRow(ResultSet rs, int rowNum) throws SQLException {
        BrandConfig brand = json.readValue(rs.getString("brand_config"), BrandConfig.class);
        return new Tenant(
                rs.getLong("id"),
                rs.getString("slug"),
                rs.getString("name"),
                rs.getString("plan"),
                rs.getInt("max_members"),
                rs.getInt("max_bookings"),
                brand);
    }
}
