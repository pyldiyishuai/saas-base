# ADR-0002：后端选型 —— Spring Boot 4 + JDBC（`JdbcClient`），不用 JPA

- **状态**：已采纳（2026-12）
- **相关**：`backend/pom.xml`、`backend/src/main/resources/application.yml`、`tenancy/TenantTx.java`、`auth/*`、`booking/*`

## 背景

后端需要：可靠的认证（密码哈希、JWT）、数据库迁移、声明式 Web 安全、参数化 SQL、Bean Validation，以及与 PostgreSQL RLS（依赖**连接级/事务级 GUC**）的稳定配合。
同时它是作品集项目，技术选型要能体现「主流、现代、不过度魔法」，并且能在本地便携工具链（JDK 21 + Maven）上一条命令构建测试。

## 决策

- **语言 / 版本**：Java 21（LTS）、Maven 3.9.16、Spring Boot 4.2.1（Spring Framework 7.1.1、Spring Security 7.2.1、Flyway 12.11.0、Jackson 3.1.9 `tools.jackson`）。
- **Web**：Spring MVC（`spring-boot-starter-webmvc`，内嵌 Tomcat）——同步阻塞模型与「一个请求一个事务、事务内 `set_config`」的 RLS 用法天然契合；不需要 WebFlux。
- **数据访问**：`spring-boot-starter-jdbc` + `JdbcClient`（Spring 6.1+ 的 Fluent API）+ 手写 `RowMapper`，**不用 JPA / Hibernate / MyBatis**。
  - `TenantTx.inTenant` 用 `TransactionTemplate` 显式开启事务 → `select set_config('app.tenant_id', :tid, true)` → 回调里所有 `JdbcClient` 调用共享同一事务连接（`DataSourceUtils` 绑定）。
- **迁移**：Flyway，迁移账号 `saas_owner`；`spring.flyway.placeholder-replacement: false`（避免与 `$json$...$json$` 冲突）；种子数据分成 `V2__seed_tenants.sql`（租户与 `brand_config`，由 Flyway 以 owner 身份写入）与 `DemoSeeder`（`ApplicationRunner`，以 `saas_app` 在 `TenantTx` 内播种用户/预约/页面，启动时 fail-fast 校验配置）。
- **认证**：
  - 密码：`Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8()`（需要 `bcprov-jdk18on:1.87`）；
  - JWT：HS256，Nimbus（`NimbusJwtEncoder` + `ImmutableSecret` / `NimbusJwtDecoder.withSecretKey`），由 `spring-boot-starter-security-oauth2-resource-server` 提供；`JwtAuthFilter` 位于 Security 过滤器链内，额外校验 `tid == 入口租户 id`；
  - 无状态（`STATELESS`），关闭 CSRF/CORS/formLogin/httpBasic/logout；未认证 401 与拒绝 403 都返回 `{"error":"..."}`。
- **校验**：Bean Validation 校验请求 DTO；配置（品牌配置、页面 Schema）用**手写白名单校验器**（`BrandConfigValidator` / `PageSchemaValidator` + `BlockCatalog`），因为它们需要「拒绝未知字段 + 精确中文消息 + 与前端 zod 逐条对照」。
- **错误**：`ApiException` + `GlobalExceptionHandler` + `ApiErrorController` 统一 `{"error":"..."}`，`server.error.include-stacktrace/include-message: never`。

## 后果

**正面**
- RLS 上下文与事务边界一目了然：读到 `inTenant` 就知道 `set_config` 和业务 SQL 在同一个连接、同一个事务上，不会被 ORM 的连接切换、二级缓存或懒加载破坏。
- SQL 全部显式、可审计：每个查询都能肉眼确认带 `tenant_id` 条件；RLS 作为第二道防线。
- 启动快、jar 小、构建依赖少；`JdbcClient` 的 `param().query(RowMapper)` 足够简洁，`RowMapper` 都是一两行 lambda 或静态方法。
- 测试直接用 `MockMvc` + 真实 PostgreSQL（`saas_base_test`），无需 Testcontainers。

**代价**
- 没有 ORM 的自动建表/关联加载/脏检查：加表要手写迁移与 RowMapper（本项目表少，成本低）。
- 新业务表必须手工写 RLS 策略与 `GRANT`（已固化为 `AGENTS.md` §2.2 的检查单与测试）。
- Spring Boot 4 / Jackson 3（包名 `tools.jackson`）较新，网上资料少，需要以官方文档与编译反馈为准。

## 被否决的选项

| 选项 | 否决原因 |
|---|---|
| JPA / Hibernate | 连接获取时机与事务边界不够直观，`SET LOCAL` 容易在 ORM 的额外连接/懒加载中失效；本项目表结构简单，手写 SQL 更可控；`hibernate-multitenancy` 的 schema/discriminator 方案要么退化为应用层过滤，要么需要每租户 schema |
| MyBatis | 可行，但 XML/注解映射对这么小的项目是额外负担；`JdbcClient` 已够用 |
| WebFlux / 响应式 | RLS 依赖同一事务连接上的会话 GUC，响应式链路里 ThreadLocal/事务上下文更复杂；无高并发诉求 |
| Session + Cookie 认证 | 无状态 JWT 更适合 SPA + 多租户入口（Token 绑定 `tid`），也方便演示「拿 A 店 Token 访问 B 店」的 401；代价是 Token 存 `localStorage`（见 `architecture.md` §7 取舍） |
| 自写 SQL 解析器 / 注解式租户过滤 | 自研风险高；PostgreSQL 原生 RLS 是数据库级保证 |
