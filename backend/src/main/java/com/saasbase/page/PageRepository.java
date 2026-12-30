package com.saasbase.page;

import java.util.Optional;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;

/**
 * tenant_pages 表的租户作用域访问（必须在 TenantTx.inTenant 内调用）。
 */
@Repository
public class PageRepository {

    private final JdbcClient jdbc;

    public PageRepository(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    public Optional<String> findSchema(long tenantId, String pageKey) {
        return jdbc.sql("SELECT schema::text FROM tenant_pages WHERE tenant_id = :tid AND page_key = :key")
                .param("tid", tenantId)
                .param("key", pageKey)
                .query(String.class)
                .optional();
    }

    public void upsert(long tenantId, String pageKey, String schemaJson) {
        jdbc.sql("""
                INSERT INTO tenant_pages (tenant_id, page_key, schema)
                VALUES (:tid, :key, CAST(:schema AS jsonb))
                ON CONFLICT (tenant_id, page_key)
                DO UPDATE SET schema = EXCLUDED.schema, updated_at = now()
                """)
                .param("tid", tenantId)
                .param("key", pageKey)
                .param("schema", schemaJson)
                .update();
    }
}
