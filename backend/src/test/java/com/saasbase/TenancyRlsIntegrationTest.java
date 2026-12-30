package com.saasbase;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.util.List;
import java.util.Map;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.dao.DataAccessException;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.test.context.ActiveProfiles;

import com.saasbase.brand.BrandConfigValidator;
import com.saasbase.page.PageRepository;
import com.saasbase.seed.DemoSeeder;
import com.saasbase.support.CleanMigrateConfig;
import com.saasbase.tenancy.Tenant;
import com.saasbase.tenancy.TenantDirectory;
import com.saasbase.tenancy.TenantTx;

/**
 * 数据库层隔离测试：不经过 HTTP，直接用应用账号 saas_app 访问 saas_base_test，
 * 证明"就算应用代码忘了写 WHERE tenant_id = ?，数据库 RLS 也会兜底"。
 *
 * 这些断言不依赖种子计数（其它测试类会新增数据），只依赖"每行都属于当前租户"这种不变量。
 */
@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Import(CleanMigrateConfig.class)
class TenancyRlsIntegrationTest {

    @Autowired
    JdbcClient jdbc;

    @Autowired
    TenantTx tenantTx;

    @Autowired
    TenantDirectory tenants;

    @Autowired
    PageRepository pages;

    @Autowired
    DemoSeeder seeder;

    @Test
    void appRoleCannotBypassRlsAndIsNotTableOwner() {
        Map<String, Object> role = jdbc.sql("""
                SELECT rolname, rolsuper, rolbypassrls, rolcreatedb, rolcreaterole
                FROM pg_roles WHERE rolname = current_user
                """).query().singleRow();
        assertThat(role.get("rolname")).isEqualTo("saas_app");
        assertThat(role.get("rolsuper")).isEqualTo(false);
        assertThat(role.get("rolbypassrls")).isEqualTo(false);
        assertThat(role.get("rolcreatedb")).isEqualTo(false);
        assertThat(role.get("rolcreaterole")).isEqualTo(false);

        // 三张业务表：属主是 saas_owner（不是 saas_app），ENABLE + FORCE RLS 都已打开
        for (String table : List.of("users", "bookings", "tenant_pages")) {
            Map<String, Object> cls = jdbc.sql("""
                    SELECT pg_get_userbyid(c.relowner) AS owner, c.relrowsecurity, c.relforcerowsecurity
                    FROM pg_class c WHERE c.relname = :t AND c.relkind = 'r'
                    """).param("t", table).query().singleRow();
            assertThat(cls.get("owner")).as("owner of %s", table).isEqualTo("saas_owner");
            assertThat(cls.get("relrowsecurity")).as("relrowsecurity of %s", table).isEqualTo(true);
            assertThat(cls.get("relforcerowsecurity")).as("relforcerowsecurity of %s", table).isEqualTo(true);
        }

        // tenants 是全局目录：没有 RLS，saas_app 只读
        Map<String, Object> tenantsCls = jdbc.sql("""
                SELECT relrowsecurity FROM pg_class WHERE relname = 'tenants' AND relkind = 'r'
                """).query().singleRow();
        assertThat(tenantsCls.get("relrowsecurity")).isEqualTo(false);
        assertThat(jdbc.sql("SELECT has_table_privilege('saas_app', 'tenants', 'SELECT')").query(Boolean.class).single()).isTrue();
        assertThat(jdbc.sql("SELECT has_table_privilege('saas_app', 'tenants', 'INSERT')").query(Boolean.class).single()).isFalse();
        assertThat(jdbc.sql("SELECT has_table_privilege('saas_app', 'tenants', 'UPDATE')").query(Boolean.class).single()).isFalse();
        assertThat(jdbc.sql("SELECT has_table_privilege('saas_app', 'tenants', 'DELETE')").query(Boolean.class).single()).isFalse();
        assertThat(jdbc.sql("SELECT has_table_privilege('saas_app', 'users', 'SELECT')").query(Boolean.class).single()).isTrue();
        assertThat(jdbc.sql("SELECT has_table_privilege('saas_app', 'users', 'INSERT')").query(Boolean.class).single()).isTrue();
    }

    @Test
    void withoutTenantContextNoTenantRowIsVisible() {
        // 没有 set_config('app.tenant_id', ...) 时：三张业务表一行都看不到
        assertThat(jdbc.sql("SELECT count(*) FROM users").query(Long.class).single()).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM bookings").query(Long.class).single()).isZero();
        assertThat(jdbc.sql("SELECT count(*) FROM tenant_pages").query(Long.class).single()).isZero();
        // 只有全局租户目录可见
        assertThat(jdbc.sql("SELECT count(*) FROM tenants").query(Long.class).single()).isEqualTo(3L);
    }

    @Test
    void withoutTenantContextNoTenantRowCanBeWritten() {
        // 即使显式写 tenant_id = 1，也会被 RLS 的 WITH CHECK 拒绝
        assertThatThrownBy(() -> jdbc.sql("""
                INSERT INTO users (tenant_id, name, email, password_hash)
                VALUES (1, '无上下文', 'noctx@evil.local', 'x')
                """).update())
                .isInstanceOf(DataAccessException.class);
        assertThatThrownBy(() -> jdbc.sql("""
                INSERT INTO tenant_pages (tenant_id, page_key, schema)
                VALUES (1, 'hacked', '{"version":1}'::jsonb)
                """).update())
                .isInstanceOf(DataAccessException.class);

        // 也不允许改/删任何行
        assertThat(jdbc.sql("UPDATE users SET name = 'hacked'").update()).isZero();
        assertThat(jdbc.sql("DELETE FROM bookings").update()).isZero();
    }

    @Test
    void tenantContextOnlySeesItsOwnRowsEvenWithoutWhereClause() {
        // 故意不写 WHERE tenant_id = ?：RLS 只放行当前租户的行
        List<Long> userTids = tenantTx.inTenant(1L, () -> jdbc.sql("SELECT tenant_id FROM users").query(Long.class).list());
        assertThat(userTids).isNotEmpty().allMatch(tid -> tid == 1L);

        List<Long> bookingTids = tenantTx.inTenant(1L, () -> jdbc.sql("SELECT tenant_id FROM bookings").query(Long.class).list());
        assertThat(bookingTids).isNotEmpty().allMatch(tid -> tid == 1L);

        List<Long> pageTids = tenantTx.inTenant(1L, () -> jdbc.sql("SELECT tenant_id FROM tenant_pages").query(Long.class).list());
        assertThat(pageTids).isNotEmpty().allMatch(tid -> tid == 1L);

        // 在租户 1 的上下文里查租户 2 的行：0 行
        Long tenant2Rows = tenantTx.inTenant(1L, () ->
                jdbc.sql("SELECT count(*) FROM users WHERE tenant_id = 2").query(Long.class).single());
        assertThat(tenant2Rows).isZero();

        // 租户 2 的上下文看到的全是租户 2 的行
        List<String> emailsB = tenantTx.inTenant(2L, () -> jdbc.sql("SELECT email FROM users").query(String.class).list());
        assertThat(emailsB).isNotEmpty().contains("zhang@demo.local", "wang@demo.local");
        assertThat(emailsB).doesNotContain("chen@demo.local");

        // 租户 3 的上下文看不到 A/B 的页面
        List<String> pagesC = tenantTx.inTenant(3L, () -> jdbc.sql("SELECT schema::text FROM tenant_pages").query(String.class).list());
        assertThat(pagesC).isNotEmpty().allMatch(s -> s.contains("C 咖啡") || s.contains("editorial") || s.contains("今日菜单"));
    }

    @Test
    void tenantSettingNeverLeaksToTheNextBorrowerOfTheConnection() {
        // 反复借用连接后，没有事务上下文的查询必须仍然看到 0 行（set_config 的第三个参数是 true = 事务本地）
        for (int i = 0; i < 3; i++) {
            long countA = tenantTx.inTenant(1L, () -> jdbc.sql("SELECT count(*) FROM users").query(Long.class).single());
            assertThat(countA).isPositive();
            long visibleWithoutContext = jdbc.sql("SELECT count(*) FROM users").query(Long.class).single();
            assertThat(visibleWithoutContext).as("iteration %d", i).isZero();
        }
        // 事务外直接 set_config(..., false) 不在基座代码路径里；这里只验证 TenantTx 的语义。
    }

    @Test
    void crossTenantWritesAreRejectedOrAffectZeroRows() {
        long bookingB = tenantTx.inTenant(2L, () -> jdbc.sql("SELECT min(id) FROM bookings").query(Long.class).single());
        long userB = tenantTx.inTenant(2L, () -> jdbc.sql("SELECT min(id) FROM users").query(Long.class).single());

        // 1) 在租户 1 的上下文里插入 tenant_id = 2 的用户：RLS WITH CHECK 拒绝
        assertThatThrownBy(() -> tenantTx.inTenant(1L, () ->
                jdbc.sql("""
                        INSERT INTO users (tenant_id, name, email, password_hash)
                        VALUES (2, '越权写入', 'cross@evil.local', 'x')
                        """).update()))
                .isInstanceOf(DataAccessException.class)
                .hasMessageContaining("row-level security");

        // 2) 在租户 1 的上下文里改 tenant_id 把 A 的行"送给" B：USING + WITH CHECK 都过不去
        long userA = tenantTx.inTenant(1L, () -> jdbc.sql("SELECT min(id) FROM users").query(Long.class).single());
        assertThatThrownBy(() -> tenantTx.inTenant(1L, () ->
                jdbc.sql("UPDATE users SET tenant_id = 2 WHERE id = :id").param("id", userA).update()))
                .isInstanceOf(DataAccessException.class);

        // 3) 用租户 1 的上下文 upsert 租户 2 的页面：RLS 拒绝
        assertThatThrownBy(() -> tenantTx.inTenant(1L, () -> pages.upsert(2L, "home", "{\"version\":1,\"blocks\":[]}")))
                .isInstanceOf(DataAccessException.class);

        // 4) 改/删别家的预约：RLS 让它们变成 0 行，而不是报错泄露"行存在"
        int updated = tenantTx.inTenant(1L, () ->
                jdbc.sql("UPDATE bookings SET title = 'hacked' WHERE id = :id").param("id", bookingB).update());
        assertThat(updated).isZero();
        int deleted = tenantTx.inTenant(1L, () ->
                jdbc.sql("DELETE FROM bookings WHERE id = :id").param("id", bookingB).update());
        assertThat(deleted).isZero();
        String titleB = tenantTx.inTenant(2L, () ->
                jdbc.sql("SELECT title FROM bookings WHERE id = :id").param("id", bookingB).query(String.class).single());
        assertThat(titleB).isNotEqualTo("hacked");

        // 5) 组合外键兜底：在租户 1 的上下文里创建"租户 1 的预约 + 租户 2 的用户"：FK 失败
        assertThatThrownBy(() -> tenantTx.inTenant(1L, () ->
                jdbc.sql("INSERT INTO bookings (tenant_id, title, owner_user_id) VALUES (1, '越权引用', :owner)")
                        .param("owner", userB).update()))
                .isInstanceOf(DataAccessException.class)
                .hasMessageContaining("bookings_owner_same_tenant_fk");
    }

    @Test
    void seededTenantsHaveValidBrandConfigsAndSeederIsIdempotent() {
        List<Tenant> all = tenants.findAll();
        assertThat(all).hasSize(3);
        for (Tenant t : all) {
            BrandConfigValidator.validate(t.brand());
        }
        long usersBefore = totalVisibleUsers(all);
        long pagesBefore = totalVisiblePages(all);
        assertThat(usersBefore).isGreaterThanOrEqualTo(5L);
        assertThat(pagesBefore).isEqualTo(3L);

        // 再次运行播种器：不重复插用户/预约，页面 upsert 幂等
        seeder.run(null);

        assertThat(totalVisibleUsers(all)).isEqualTo(usersBefore);
        assertThat(totalVisiblePages(all)).isEqualTo(pagesBefore);
    }

    private long totalVisibleUsers(List<Tenant> all) {
        long sum = 0;
        for (Tenant t : all) {
            sum += tenantTx.inTenant(t.id(), () -> jdbc.sql("SELECT count(*) FROM users").query(Long.class).single());
        }
        return sum;
    }

    private long totalVisiblePages(List<Tenant> all) {
        long sum = 0;
        for (Tenant t : all) {
            sum += tenantTx.inTenant(t.id(), () -> jdbc.sql("SELECT count(*) FROM tenant_pages").query(Long.class).single());
        }
        return sum;
    }
}
