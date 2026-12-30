package com.saasbase.tenancy;

import java.util.function.Supplier;

import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * 租户作用域事务：所有对 tenant_id 业务表（users / bookings / tenant_pages）的访问都必须包在这里面。
 *
 * 每次开启事务后立刻执行 SELECT set_config('app.tenant_id', :tid, true)：
 *   - 第三个参数 true = 只在当前事务内生效（SET LOCAL 语义），事务结束自动失效，不会污染连接池里的下一位借用人；
 *   - 数据库 RLS 策略用 current_setting('app.tenant_id') 过滤，漏写 tenant_id 条件也只会看到本租户的行；
 *   - 回调里拿到的 JdbcClient 与 set_config 共享同一个事务连接（Spring 事务绑定）。
 */
@Component
public class TenantTx {

    private final TransactionTemplate tx;
    private final JdbcClient jdbc;

    public TenantTx(PlatformTransactionManager txManager, JdbcClient jdbc) {
        this.tx = new TransactionTemplate(txManager);
        this.jdbc = jdbc;
    }

    public <T> T inTenant(long tenantId, Supplier<T> work) {
        return tx.execute(status -> {
            jdbc.sql("select set_config('app.tenant_id', :tid, true)")
                    .param("tid", Long.toString(tenantId))
                    .query()
                    .singleValue();
            return work.get();
        });
    }

    public void inTenant(long tenantId, Runnable work) {
        inTenant(tenantId, () -> {
            work.run();
            return null;
        });
    }
}
