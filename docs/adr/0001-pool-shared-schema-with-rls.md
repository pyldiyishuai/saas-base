# ADR-0001：多租户隔离 —— Pool（共享库共享表）+ PostgreSQL RLS，路由层预留 Silo

- **状态**：已采纳（2026-12）
- **相关**：`db/00-bootstrap.sql`、`backend/src/main/resources/db/migration/V1__schema.sql`、`tenancy/TenantTx.java`、`tenancy/TenantEntryFilter.java`、`TenancyRlsIntegrationTest`

## 背景

基座要同时服务多家租户（演示为 3 家：理发店、健身房、咖啡店），出租户数据隔离必须**可靠**，不能只靠应用代码「记得写 `WHERE tenant_id = ?`」；同时这是一个作品集 + 长期演进项目，不能一上来就引入每租户独立数据库的运维复杂度（建库、迁移编排、连接路由、备份）。

旧 demo `saas-tenant-demo` 用 Python + SQLite 单文件多租户，隔离完全靠应用层；本项目要把「数据库层兜底」真正落地。

## 决策

1. **先落地 Pool 模式**：一个 PostgreSQL 数据库 `saas_base`，所有租户共享 `tenants / users / bookings / tenant_pages` 表；每张租户业务表带 `tenant_id BIGINT NOT NULL REFERENCES tenants(id)`。
2. **数据库层强制 RLS**：三张业务表全部 `ENABLE ROW LEVEL SECURITY` **且** `FORCE ROW LEVEL SECURITY`，策略固定为
   `USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint)` 与同款 `WITH CHECK`。
   - 未设置 `app.tenant_id` → 比较结果是 NULL → **零可见、零可写**。
   - `FORCE` 保证即使应用角色将来成为表属主也仍受策略约束。
3. **账号职责分离**：
   - `saas_owner`：Flyway 迁移账号、表/策略/序列属主，`NOSUPERUSER NOBYPASSRLS`，只用于迁移；
   - `saas_app`：应用运行账号，`NOSUPERUSER NOBYPASSRLS`、**非表属主**，只被授予 `tenants` 的 `SELECT` 与业务表 DML + 序列 `USAGE`。
   - `00-bootstrap.sql` 幂等：每次执行都 `ALTER ROLE ... NOBYPASSRLS` 纠正属性。
4. **租户上下文用事务局部 GUC**：`TenantTx.inTenant(tenantId, callback)` 用 `TransactionTemplate` 开事务后立即 `select set_config('app.tenant_id', :tid, true)`（第三参 `true` = 事务局部，等同 `SET LOCAL`），回调里的 `JdbcClient` 共享同一事务连接；事务提交/回滚后设置自动失效，不会泄漏给连接池下一位借用人。
5. **应用层双保险**：Service/Repository 的 SQL 仍然显式带 `tenant_id = ?`，不把 RLS 当唯一防线；`tenant_id` 只能来自入口解析（`TenantContext.require`），绝不从请求体/参数读取。
6. **组合外键**：跨表引用用 `(tenant_id, owner_user_id) → users (tenant_id, id)`，数据库层面禁止预约指向别家租户的用户。
7. **唯一键带 `tenant_id` 前缀**：`UNIQUE (tenant_id, email)`、`UNIQUE (tenant_id, phone)`，允许不同租户存在相同邮箱（演示里 A、B 都有 `zhang@demo.local`）。
8. **跨租户访问一律 404**（业务层 `ApiException.notFound("预约不存在")`），不区分「不存在」与「别家」，不泄露存在性；JWT 的 `tid` 与入口租户不一致直接 401。
9. **Silo 预留而非实现**：入口解析（`TenantEntryFilter`）与租户上下文/事务（`TenantContext` + `TenantTx`）已把「租户 → 数据访问」收敛到两点；未来在 `tenants` 增加 `isolation_mode`（`pool`/`silo`）与 `datasource_key`，由 `TenantTx` 按 `Tenant` 选择 `DataSource` 即可，API 契约与前端无需变化。当前**未实现** Silo，也没有对应迁移。

## 后果

**正面**
- 即便应用代码漏写 `WHERE tenant_id`（甚至直接 `select * from users`），`saas_app` 也拿不到别家行（`TenancyRlsIntegrationTest.tenantContextOnlySeesItsOwnRowsEvenWithoutWhereClause`）。
- 即便漏包 `TenantTx`（无上下文），结果也是 0 行 / 写入被拒（`withoutTenantContextNoTenantRowIsVisible` / `...CanBeWritten`），不会「默认看到全部」。
- 一次迁移即可服务全部租户，本地开发零额外设施；3 家演示租户同一份 schema 便于对比。

**代价 / 约束**
- 任何绕过 `TenantTx` 直接拿连接执行 SQL 的代码都会「什么也看不到」——这不是 bug 而是设计，必须写进开发规则（`AGENTS.md` §2.1）与测试。
- `tenants` 是全局目录表，不受 RLS；`saas_app` 只有 `SELECT`，入口解析与 `/api/brand-config` 只读它。
- 需要 `postgres` 超级用户做本地排查/清理（trust 认证仅限本地）。
- Pool 模式下「单租户恢复备份 / 物理隔离 / 单租户大表独立扩容」做不到，需要未来 Silo。

## 被否决的选项

| 选项 | 否决原因 |
|---|---|
| 只靠应用层 `WHERE tenant_id`（无 RLS） | 一次漏写就是数据泄露；无法证明隔离可靠 |
| 每租户独立库 / 独立 schema（Silo 先行） | 迁移编排、连接路由、种子与本地开发成本过高；作品集阶段先把隔离模型做对，Silo 留作预留 |
| 每租户独立 DB 用户 + 默认 schema | 角色/连接数量随租户线性增长，连接池管理复杂，仍未解决误查问题 |
| `SET app.tenant_id`（会话级） | 连接归还池后残留，可能把上一个请求的租户带给下一个请求；必须用事务局部 `set_config(..., true)` |
| 跨租户返回 403 / 404 带详细原因 | 泄露「别家存在该 ID」；统一 404 且文案与「不存在」一致 |
