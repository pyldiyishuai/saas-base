# 架构说明 · saas-base

本文描述 `saas-base` 的运行时结构、一次请求的完整生命周期、数据库隔离模型、HTTP API、前端渲染管线与演进预留。
规则性约束（MUST / NEVER）在 [`../AGENTS.md`](../AGENTS.md)；不变量与威胁模型在 [`invariants.md`](./invariants.md)。

---

## 1. 目标与边界

- **定位**：作品集 + 长期演进的 SaaS 基座。证明三件事：
  1. **隔离可靠**：入口 → 认证 → 事务 → PostgreSQL RLS 四层防线，跨租户一律 404，无上下文零可见零可写；
  2. **定制够细**：主题包 / 设计令牌 / 登录模板 / 组件变体 / 首页区块 Schema 五层组合，全部注册表驱动、白名单校验；
  3. **可演进**：Pool（共享库共享表）先落地，入口解析与租户上下文抽象为后续 Silo（独立库）留出路由位；配置契约 `/api/catalog` 为未来可视化搭建器 / 平台后台预留。
- **不是**：完整的计费、权限矩阵、消息通道或运维平台（见 README §8 留白）。

---

## 2. 总览

```
                        ┌──────────────────────── 浏览器 ────────────────────────┐
                        │  http://shop-a.localhost:8080/  或  /t/shop-a/...        │
                        │  React 19 SPA（Vite 构建产物，jar 内置静态资源）          │
                        └───────────────┬────────────────────────────────────────┘
                                        │ 同源 fetch /api/... 或 /t/<slug>/api/...
                                        ▼
┌───────────────────────────── Spring Boot 4（:8080） ─────────────────────────────┐
│  TenantEntryFilter (@Order HIGHEST+20)   ← 所有请求的第一道业务关卡               │
│    /t/{slug}/...（优先，剥前缀） 或 Host {slug}.<base-domain>                     │
│    → request attr: Tenant；未知/非法租户按 API/页面分别处理                        │
│            │                                                                     │
│  Spring Security 过滤器链（无状态）                                                │
│    JwtAuthFilter：验签 + 过期 + tid == 入口租户 id                                │
│    authorizeHttpRequests：公开接口 permitAll，其余 /api/** 需认证                  │
│            │                                                                     │
│  Controller（Auth / Public / Me / Booking / Platform）                            │
│    TenantContext.require(request) / AuthContext.current()                        │
│            │                                                                     │
│  Service（AuthService / BookingService / PlatformService）                        │
│    业务读写全部包在 TenantTx.inTenant(tenant.id, ...)                             │
│            │                                                                     │
│  JdbcClient（Spring JDBC，无 JPA）                                                │
└────────────┼────────────────────────────────────────────────────────────────────┘
             ▼
┌──────────────────────── PostgreSQL 16（:55432） ────────────────────────┐
│  应用连接：saas_app（NOSUPERUSER NOBYPASSRLS，非表属主）                   │
│  迁移连接：saas_owner（表属主，NOSUPERUSER NOBYPASSRLS，只给 Flyway）       │
│                                                                          │
│  tenants（全局目录，saas_app 只读）                                        │
│  users / bookings / tenant_pages：ENABLE + FORCE ROW LEVEL SECURITY      │
│    policy: tenant_id = nullif(current_setting('app.tenant_id', true),'')::bigint │
│  TenantTx 每个事务先 select set_config('app.tenant_id', :tid, true)       │
└──────────────────────────────────────────────────────────────────────────┘
```

运行拓扑（本地）：

| 进程 | 端口 | 启动方式 | 说明 |
|---|---|---|---|
| PostgreSQL 16.4（便携版） | 55432 | `scripts/db.ps1 start`（WMI 脱离会话） | 数据目录 `%LOCALAPPDATA%\Programs\pgsql\data-saas`；日志 `saas-pg-server.log`（在数据目录外） |
| 后端 jar（含前端静态资源） | 8080 | `scripts/app.ps1 start`（WMI 脱离会话） | 日志 `backend/target/app.log`；健康检查 `GET /api/health` |
| Vite dev server（可选） | 5173 | `cd frontend; npm run dev` | 代理 `/api` 与 `^/t/[A-Za-z0-9_-]+/api` 到 8080，`changeOrigin:false` 保留 Host |
| 旧 demo `saas-tenant-demo` | 8000 | 独立运行 | Python + SQLite，**不改动** |

---

## 3. 后端

### 3.1 包结构

| 包 | 职责 | 关键类 |
|---|---|---|
| `com.saasbase.tenancy` | 入口解析、租户上下文、租户作用域事务、认证主体 | `TenantEntryFilter`（含 `PrefixStrippedRequest`）、`TenantContext`、`TenantTx`、`TenantDirectory`、`Tenant`、`AuthContext` |
| `com.saasbase.auth` | 登录 / 注册 / 验证码、JWT 签发与验签、认证过滤器、用户仓储 | `AuthController`、`AuthService`、`AuthDtos`、`JwtService`、`JwtAuthFilter`、`UserRepository`、`UserRow` |
| `com.saasbase.booking` | 预约（受保护业务资源样例） | `BookingController`、`BookingService`、`BookingRepository`、`BookingRow` |
| `com.saasbase.brand` | 品牌配置类型与白名单校验 | `BrandConfig`（含 `Tokens`、`allowsMethod`）、`BrandConfigValidator` |
| `com.saasbase.page` | 区块目录契约、页面 Schema 校验、页面仓储 | `BlockCatalog`、`PageSchemaValidator`、`PageRepository` |
| `com.saasbase.platform` | 演示用平台导览数据（生产移除） | `PlatformController`、`PlatformService` |
| `com.saasbase.seed` | 启动时幂等播种 + 配置 fail-fast 校验 | `DemoSeeder`、`DemoSeedData`、`DemoPages` |
| `com.saasbase.web` | 公开接口、当前用户接口、SPA 回退 | `PublicController`、`MeController`、`SpaController` |
| `com.saasbase.config` | 安全配置、应用配置属性 | `SecurityConfig`、`AppProperties` |
| `com.saasbase.common` | 统一异常与错误响应 | `ApiException`、`GlobalExceptionHandler`、`ApiErrorController` |

### 3.2 一次请求的生命周期

以 `GET /t/shop-a/api/bookings/1`（带 A 店 Token）为例：

1. **Tomcat → `TenantEntryFilter`**（`@Order(Ordered.HIGHEST_PRECEDENCE + 20)`，`OncePerRequestFilter`）
   - 正则 `^/t/([A-Za-z0-9_-]+)(/.*)?$` 命中路径入口：`slug = Shop-A → shop-a`，`prefix = /t/Shop-A`（保留原始写法供浏览器/前端 basename），`strippedPath = /api/bookings/1`。
   - 没有路径入口时从 `Host` 解析 `{slug}.{app.tenancy.base-domain}`（只接受单级子域名；IPv6 字面量不解析）。
   - 用 `TenantDirectory.findBySlug` 查 `tenants`（全局只读目录，不走 RLS）。
   - 命中后写 request attribute：`TenantContext.ATTR_TENANT`、`ATTR_ENTRY`（`path`/`host`）、原始路径；路径入口再包装 `PrefixStrippedRequest`（覆盖 `getRequestURI()/getServletPath()/getRequestURL()`），使后续安全链与控制器只面对 `/api/bookings/1`。
2. **`JwtAuthFilter`**（位于 Spring Security 过滤器链内、`UsernamePasswordAuthenticationFilter` 之前；其 `@Component` 自动注册已被 `SecurityConfig` 禁用）
   - 读取 `Authorization: Bearer ...`，Nimbus `JwtDecoder` 验签 + 过期校验（HS256）。
   - 要求 request attribute 中的租户存在且 `tid` claim 等于该租户 id；再以 `sub`（用户 id）与 `email/name/role` 构造 `AuthContext.AuthPrincipal` 写入 `SecurityContext`。任何失败静默清空上下文。
3. **`SecurityFilterChain`**：`/api/bookings/**` 不在 permitAll 列表 → 需要认证；未认证由 EntryPoint 返回 `401 {"error":"未登录或凭证无效"}`。
4. **`BookingController.get`**：`TenantContext.require(request)` 取租户；`AuthContext.current()` 取主体；调用 `BookingService.get(tenant, id)`。
5. **`BookingService.get`**：`tenantTx.inTenant(tenant.id(), () -> bookings.findById(tenant.id(), id).orElseThrow(404 "预约不存在"))`。
6. **`TenantTx.inTenant`**：`TransactionTemplate` 开事务 → `select set_config('app.tenant_id', :tid, true)`（第三个参数 `true` = 事务局部，等同 `SET LOCAL`，连接归还连接池后不残留）→ 执行回调（回调里的 `JdbcClient` 与 `set_config` 共享同一个 Spring 事务连接）。
7. **PostgreSQL**：`bookings` 的 RLS 策略 `USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint)` 保证即使 SQL 漏写 `WHERE tenant_id = ?` 也只看到本租户的行；`WITH CHECK` 同样限制写入。`bookings.owner_user_id` 还受组合外键 `(tenant_id, owner_user_id) → users(tenant_id, id)` 约束。
8. **响应**：找到 → `200 BookingRow`；别家或不存在 → `BookingRow` 查不到 → `ApiException(404, "预约不存在")` → `GlobalExceptionHandler` → `{"error":"预约不存在"}`。

### 3.3 入口解析矩阵

`TenantEntryFilter` 处理所有请求（含静态资源与页面路由）：

| 请求形态 | 判定 | 行为 |
|---|---|---|
| `/t/{slug}` 或 `/t/{slug}/...`，slug 合法且存在 | 路径入口（优先于 Host） | 剥前缀后放行；API / 页面都可用；`/t/shop-a`（无尾斜杠）strippedPath = `/` → 落地页 |
| Host `{slug}.<base-domain>`，slug 合法且存在 | Host 入口 | 原样放行 |
| 无入口（裸 localhost / 127.0.0.1）且非 API | 平台 | 放行 → 导览页 `/` 或平台 404 页 |
| 无入口且 `/api/platform/**`、`/api/health`、`/api/catalog` | 平台级 API | 放行（SecurityConfig 亦 permitAll） |
| 无入口且其它 `/api/**` | 未识别租户入口 | `404 {"error":"未识别租户入口：请通过 <slug>.localhost 或 /t/<slug>/ 访问"}` |
| 未知 slug 或非法 slug，`strippedPath ∈ {"/","/login","/app"}` | 未知租户的页面路由 | 剥前缀（路径入口）后放行到 `SpaController`，返回 SPA 外壳；前端调 `brand-config` 得 404 后展示「未找到租户入口」React 错误页 |
| 未知 slug 或非法 slug，其余任何路径（所有 `/api/**` 与非页面路径） | 未知租户的非页面请求 | `404 {"error":"未找到租户入口：<slug>"}`（`Cache-Control: no-store`） |

补充：

- `slug` 匹配 `^[a-z0-9][a-z0-9_-]{0,39}$`（路径入口先转小写再匹配）；Host 解析出的子域名不匹配该正则则返回 `null`（视为无入口，走裸平台分支）。
- 未知/非法租户的页面放行**不会**写入租户 attribute，也不会触碰任何租户数据表；后续 `GET /api/brand-config` 仍然 404。
- 前端 `src/lib/tenant.ts` 的 `resolveEntry()` 与上表一一对应：路径入口 → `basename=/t/<slug>`、`apiBase=/t/<slug>`；Host 入口 → `basename=''`、`apiBase=''`；其余 → 平台模式。

### 3.4 SPA 回退：`SpaController`

```java
@GetMapping({"/", "/login", "/app"})
public ResponseEntity<Resource> index() {
    return ResponseEntity.ok().contentType(HTML_UTF8)
            .cacheControl(CacheControl.noCache()).body(new ClassPathResource("static/index.html"));
}
```

- **直接写回资源，不做 `forward:/index.html`**。原因：路径入口请求被 `PrefixStrippedRequest` 包装并覆盖了 `getRequestURI()/getServletPath()`；Servlet 容器 forward 时新 dispatch 的 requestURI 仍沿用被包装后的 `/login` 等路径，会再次命中本控制器 → 无限递归 `StackOverflowError`（历史 bug，已由 `ApiIntegrationTest.spaRoutesServeIndexHtmlForHostAndPathEntries` 覆盖）。
- 新增前端页面路由（如 `/settings`）时，必须同步三处：`SpaController` 的 `@GetMapping`、`TenantEntryFilter.isPagePath`、`frontend/src/App.tsx` 的 `<Route>`。

### 3.5 认证与 JWT

- **签发**（`JwtService.issue(UserRow)`）：HS256（Nimbus `NimbusJwtEncoder` + `ImmutableSecret`），`iss=saas-base`、`sub=userId`、`iat`、`exp=iat+ttl`、`tid`、`email`、`name`、`role`。密钥来自 `app.security.jwt-secret`（默认 `${SAAS_JWT_SECRET:...}`，代码强制 ≥ 32 字节，否则启动失败）；TTL 默认 480 分钟。
- **校验**：`NimbusJwtDecoder.withSecretKey(...).macAlgorithm(HS256)` 验签与过期；`JwtAuthFilter` 额外要求 `tid == 入口租户 id`。所以 A 店 Token 访问 B 店入口的受保护接口 = 401，而不是 403。
- **密码**：`Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8()`（依赖 BouncyCastle `bcprov-jdk18on:1.87`）。种子密码与注册密码写入前哈希；库内无明文。
- **登录方式开关**：`AuthService.login` 先检查 `tenant.brand().allowsMethod(loginType)`，不允许直接 403「本店未开启该登录方式」；`sendCode` 在 `phone_code` 未开启时 403。前端隐藏只是体验。
- **登录查询**：`account` 含 `@` 按 email 查，否则按 phone 查，全部在租户内的 `TenantTx` 中；失败提示统一「账号或密码不正确」/「手机号或验证码不正确」，不区分账号不存在与密码错误。
- **注册**：`(tenant_id, email)`、`(tenant_id, phone)` 唯一；注册前先在同一事务数成员数，超 `max_members` → 403「本店成员名额已满（<plan>上限 N 人）」；重复 → 409；并发由数据库唯一键兜底（`DuplicateKeyException` → 409「该邮箱或手机号已在本店注册」）。新用户角色固定 `member`。
- **验证码**：演示环境 `send-code` 直接返回 `demoCode = app.demo.sms-code`（`123456`），不发真实短信；生产需替换为服务端存储、限时、限频、一次性的真实通道。
- **请求体防注入**：`LoginRequest` / `RegisterRequest` / `SendCodeRequest` / `CreateBookingRequest` 都标注 `@JsonIgnoreProperties(ignoreUnknown = true)`，请求体里塞 `tenantId` 等字段不会被读取或回显。

### 3.6 数据库

**角色**（`db/00-bootstrap.sql`，幂等；每次执行都 `ALTER ROLE ... NOBYPASSRLS` 纠正属性）：

| 角色 | 用途 | 属性 / 权限 |
|---|---|---|
| `saas_owner` | Flyway 迁移账号（表属主） | `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`；拥有表/策略/序列 |
| `saas_app` | 应用运行账号 | `LOGIN NOSUPERUSER NOCREATEDB NOCREATEROLE NOBYPASSRLS`；非表属主；`GRANT SELECT ON tenants`；`GRANT SELECT, INSERT, UPDATE, DELETE ON users, bookings, tenant_pages`；`GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public` |
| `postgres` | 本地超级用户 | 仅用于 `00-bootstrap.sql`、本地排查与测试写入清理（trust 认证，仅本地开发） |

**数据库**：`saas_base`（主库，属主 `saas_owner`）、`saas_base_test`（测试库，属主 `saas_owner`，Flyway clean 后重建，`application-test.yml` 允许 clean）。

**表结构**（`V1__schema.sql`）：

| 表 | 列 | 约束 / 索引 | RLS |
|---|---|---|---|
| `tenants` | `id`（identity PK）、`slug`（unique）、`name`、`plan`、`max_members`（>0）、`max_bookings`（>0）、`brand_config`（jsonb）、`created_at` | 全局目录 | 不适用（`saas_app` 只读） |
| `users` | `id`、`tenant_id`、`name`、`email`、`phone`（nullable）、`password_hash`、`role`（`owner`/`member`）、`created_at` | `UNIQUE (tenant_id, email)`、`UNIQUE (tenant_id, phone)`、`UNIQUE (tenant_id, id)`；`users_tenant_idx (tenant_id)` | `ENABLE` + `FORCE`，策略 `users_tenant_isolation` |
| `bookings` | `id`、`tenant_id`、`title`（1~60）、`note`（≤200，nullable）、`owner_user_id`、`status`（`pending`/`confirmed`/`done`/`cancelled`）、`created_at` | 组合外键 `(tenant_id, owner_user_id) → users (tenant_id, id)`；`bookings_tenant_idx (tenant_id, id DESC)` | `ENABLE` + `FORCE`，策略 `bookings_tenant_isolation` |
| `tenant_pages` | `tenant_id`、`page_key`（`^[a-z0-9_-]{1,32}$`）、`schema`（jsonb）、`updated_at` | 主键 `(tenant_id, page_key)` | `ENABLE` + `FORCE`，策略 `tenant_pages_tenant_isolation` |

策略统一为：

```sql
USING      (tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint)
WITH CHECK (tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint)
```

**为什么无上下文 = 零可见零可写**：`current_setting('app.tenant_id', true)` 在未设置时返回 NULL（`missing_ok=true`），`nullif(NULL,'')::bigint` 为 NULL，`tenant_id = NULL` 的结果是 NULL（不通过），所以 USING 过滤掉所有行、WITH CHECK 拒绝所有 INSERT/UPDATE。`saas_app` 不是表属主且无 `BYPASSRLS`，`FORCE ROW LEVEL SECURITY` 确保即使将来角色成为属主也仍受策略约束。

**迁移与种子**：

- `V1__schema.sql`：建表、索引、RLS、策略、授权。
- `V2__seed_tenants.sql`：插入三个演示租户（id 1/2/3，`brand_config` 完整 JSON）。用 `$json$...$json$` 美元引用；`application.yml` 关闭 Flyway 占位符替换以免冲突。
- `DemoSeeder`（`ApplicationRunner`，仅 `app.demo.seed-on-startup=true`）：对每个租户先 `BrandConfigValidator.validate` 与 `PageSchemaValidator.validate(seed/pages/<slug>.json)`（**fail fast**）；再在 `TenantTx` 中播种：若该租户 `users` 已有数据则只 upsert 首页 Schema（因此改种子页面文件后重启即可生效），否则插入种子用户（Argon2id 哈希）与预约并 upsert 页面。`DemoSeedData.USERS/BOOKINGS` 的 `Map.of` 无序，但播种按 `tenants.findAll()`（`ORDER BY id`）逐租户进行，所以干净库上预约 id 固定为 1..6。
- 页面仓储 `PageRepository`：`findSchema(tenantId, pageKey)`、`upsert(tenantId, pageKey, schema)`，全部带 `tenant_id` 条件并运行在 RLS 之下。

### 3.7 安全配置（`SecurityConfig`）

- 无状态（`SessionCreationPolicy.STATELESS`）；关闭 CSRF / CORS / httpBasic / formLogin / logout（同源 SPA + Bearer Token）。
- `permitAll`：`/api/platform/**`、`/api/health`、`/api/catalog`、`/api/brand-config`、`/api/pages/**`、`/api/auth/**`。
- 其余 `/api/**`：`authenticated()`。
- 其余任意路径（SPA 静态资源 `/assets/**`、`/`、`/login`、`/app` 等）：`permitAll`，由 `SpaController` / 静态资源 / 前端路由接管。
- 401 EntryPoint：`{"error":"未登录或凭证无效"}`；403 AccessDeniedHandler：`{"error":"无权访问"}`。
- `JwtAuthFilter` 的自动 Servlet 注册通过 `FilterRegistrationBean.setEnabled(false)` 禁用，保证它只在安全链里、且在 `TenantEntryFilter` 之后执行。

### 3.8 错误格式

所有错误统一 `{"error": "中文消息"}`，`Cache-Control: no-store`（过滤器与安全链直接写出的响应）或普通 JSON：

- `ApiException`（400 / 401 / 403 / 404 / 409）→ `GlobalExceptionHandler.handleApi`。
- 请求体不可解析 → 400「请求体格式不正确」；路径/参数类型错误 → 400「参数格式不正确」；Bean Validation → 400 首条错误；未知静态资源 → 404「资源不存在」；方法不支持 → 405；Content-Type 不支持 → 415；兜底 `Exception` → 500「服务器内部错误」（堆栈只进日志，不进响应；`server.error.include-stacktrace/include-message: never`）。
- 容器级 `/error` → `ApiErrorController` 按状态码给出同格式 JSON。

### 3.9 HTTP API

租户级接口既可以走 Host 入口（`http://shop-a.localhost:8080/api/...`），也可以走路径入口（`http://localhost:8080/t/shop-a/api/...`，由 `TenantEntryFilter` 剥前缀）。下表的「需 Token」指需要 `Authorization: Bearer <JWT>`，且 Token 的 `tid` 必须等于入口租户。

| 方法 | 路径 | 租户级 | 需 Token | 请求 / 说明 | 主要响应 |
|---|---|---|---|---|---|
| GET | `/api/health` | 否 | 否 | 健康检查（也由 Spring Actuator 暴露 `/actuator/health`） | `{"status":"ok","service":"saas-base"}` |
| GET | `/api/catalog` | 否 | 否 | 注册表契约：主题包 / 登录模板 / 按钮形状 / 登录方式 / 8 种区块定义与 props 元数据 | `{registry:{...}, blocks:[...]}` |
| GET | `/api/platform/demo-info` | 否（裸 localhost） | 否 | **仅演示**：`smsCode` + 三个租户的公开品牌配置、演示账号明文、种子预约 id、越权测试 id | `{smsCode, tenants:[...]}` |
| GET | `/api/brand-config` | 是 | 否 | 当前入口租户的公开配置 | `{slug,name,plan,limits:{maxMembers,maxBookings},brand:{...}}` |
| GET | `/api/pages/{pageKey}` | 是 | 否 | 当前租户页面 Schema；`pageKey` 匹配 `^[a-z0-9_-]{1,32}$` | 页面 Schema JSON；不存在 → 404「页面不存在：xxx」 |
| POST | `/api/auth/login` | 是 | 否 | `{"loginType":"password","account","password"}` 或 `{"loginType":"phone_code","phone","code"}` | 200 `{token, user}`；方式未开启 403；凭证错 401；缺字段 400 |
| POST | `/api/auth/register` | 是 | 否 | `{"name","email","phone"?,"password"}`（姓名 1~30、邮箱格式、手机号可选 11 位 1 开头、密码 6~72） | 201 `{token, user}`；超成员上限 403；本店重复 409；格式错 400 |
| POST | `/api/auth/send-code` | 是 | 否 | `{"phone"}` | `{sent:true, demoCode:"123456", message}`；未开启验证码登录 403 |
| GET | `/api/me` | 是 | 是 | 当前用户 + 租户 + 用量 + JWT 载荷 + 越权测试提示 | `{user, tenant, usage:{members,bookings}, token:{...}, demo:{foreignBookingId}}` |
| GET | `/api/bookings` | 是 | 是 | 本租户预约列表（含 `ownerName`） | `BookingRow[]` |
| POST | `/api/bookings` | 是 | 是 | `{"title","note"?}`（标题 1~60，备注 ≤200） | 201 `BookingRow`；超预约上限 403「预约数量已达套餐上限（N 条）」 |
| GET | `/api/bookings/{id}` | 是 | 是 | 单条预约；别家或不存在一律 404「预约不存在」 | 200 `BookingRow` / 404 |
| GET | `/`、`/login`、`/app` | — | 否 | SPA 外壳（`SpaController`，`text/html;charset=UTF-8`，`Cache-Control: no-cache`） | `index.html` |
| GET | `/assets/**` | — | 否 | Vite 构建出的 JS/CSS 静态资源 | 静态文件 |

`BookingRow` 字段：`id, tenantId, title, note, ownerUserId, status, ownerName, createdAt`。
`DemoSeeder` 的种子用户与预约见 `docs/catalog.md` 或 README §2。

---

## 4. 前端

### 4.1 启动与入口分派

```
index.html（<html data-theme="default" data-button="rounded">，内联 SVG favicon）
  └─ src/main.tsx
       resolveEntry()  // lib/tenant.ts：path / host / platform
       QueryClient（retry 1，refetchOnWindowFocus false，staleTime 15s）
       <BrowserRouter basename={entry.basename || undefined}>
         <App entry={entry} />
```

- **平台模式**（裸 localhost）：`/` → `LauncherPage`（导览页：租户卡片、演示账号、`/api/catalog` 区块目录、隔离说明与 curl 示例）；`*` → `PlatformNotFound`。
- **租户模式**：`TenantApp` 先用 react-query 请求 `GET {apiBase}/api/brand-config`（`retry:false`）：
  - 加载中：`BootScreen`；
  - 成功：`useEffect` 调 `applyTheme(config.brand)`，再用 `TenantRuntimeContext.Provider` 提供 `{entry, config}`，渲染路由 `/`（`TenantLandingPage`）、`/login`（`LoginPage`）、`/app`（`DashboardPage`）、`*`（`TenantNotFound`）；
  - 失败：`EntryErrorScreen`——404 显示「未找到租户入口」（说明「没有名为「{slug}」的租户…」+「返回平台导览」按钮指向 `${protocol}//localhost${port}/`）；其它错误显示「暂时无法加载品牌配置」+ 重试 + 返回平台导览。未知租户页面能显示这个 React 页面，依赖后端对未知 slug 的页面路由放行 SPA 外壳（见 §3.3）。
- **`LoginPage`**：若 `localStorage` 已有本店 Token（`saas-base.token.<slug>`）直接 `<Navigate to="/app" replace />`；否则按 `config.brand.loginTemplate` 从 `LOGIN_TEMPLATES` 选模板（`split` / `editorial`，未知回退 `split`）。
- **`DashboardPage`**：请求 `/api/me`、`/api/bookings`；401 时自动清除本店 Token 并跳回 `/login`；展示身份 / Token 载荷 / 用量进度 / 本店预约 / 新建预约（403 限额提示）/ 越权探测（预填 `demo.foreignBookingId`，请求 `/api/bookings/{id}`，展示 404 等结果）。`fetchPage` 等请求失败时只读错误信息。
- **Token 存储**（`lib/auth.ts`）：`localStorage` 键 `saas-base.token.<slug>`，按租户隔离；同一浏览器可同时打开多家店，互不覆盖。把 A 店 Token 拷到 B 店入口，后端因 `tid` 不一致返回 401。

### 4.2 主题与令牌管线

```
tenants.brand_config.tokens (#RRGGBB)
   │  applyTheme()（lib/theme.ts）写 <html> 行内 CSS 变量
   ▼
--brand-primary / --brand-primary-dark / --brand-accent / --brand-background / --brand-foreground / --brand-on-primary
   │  index.css :root 映射
   ▼
--primary / --primary-dark / --primary-foreground / --accent / --background / --foreground / --ring
   │  @theme inline
   ▼
Tailwind 工具类：bg-primary / text-primary-foreground / bg-accent / bg-background / text-foreground / text-primary-dark / ring-ring ...
```

- `applyTheme(brand)`：
  - `html.dataset.theme = KNOWN_THEME_PACKS.includes(brand.themePack) ? brand.themePack : 'default'`（`KNOWN_THEME_PACKS = ['default','ink']`）；
  - `html.dataset.button = brand.buttonShape`；
  - 写 `--brand-*`；可选令牌缺省回退：`primaryDark ?? primary`、`accent ?? primary`、`onPrimary ?? '#FFFFFF'`；
  - `document.title = brand.displayName`。
- **主题包**（`src/themes/default.css`、`src/themes/ink.css`，全部选择器限定 `html[data-theme="<id>"]`）负责令牌预设与默认视觉风格：
  - `default`：白卡片 `--card`、从品牌色用 `color-mix` 派生的 `--muted/--border/--muted-foreground`、大圆角 `--card-radius: 1.1rem`、柔和双径向渐变 `.page-canvas`、无衬线 `--display-font`、毛玻璃 `.site-header`、渐变 `.hero-showcase`、`.login-brand-panel` 渐变。
  - `ink`：深色卡片 `#151210`、暖灰弱文本 `#a8a29e`、近直角（`--card-radius/--input-radius: 0.25rem`）、中文衬线 `--display-font`（Noto Serif SC / Songti SC / STSong / SimSun…）、橙色径向光晕、纸张噪点 `.theme-noise`、`.editorial-rule` 栏目线、`.ink-display` 衬线加粗、`.login-editorial-panel`、更亮的 `--danger/--success`。
  - 主题包**不写死某家租户的品牌色**：A（紫）、B（蓝）共用 `default`，只靠令牌与区块配置区分。
- **组件变体**：`[data-button="rounded"] { --button-radius: 0.65rem }`，`[data-button="pill"] { --button-radius: 9999px }`。`Button`、`Tabs`、Logo 方块、输入框/卡片分别用 `rounded-[var(--button-radius)]`、`rounded-[var(--input-radius)]`、`rounded-[var(--card-radius)]` 消费。
- **工具类**（`index.css`）：`.alert/.alert-danger/.alert-info/.alert-success`（从 `--danger/--primary/--success` 用 `color-mix` 派生，明暗通用）、`.terminal-box`（JSON/HTTP 响应展示框，ink 下更深）、`.thin-scroll`、`.text-gradient-brand`（仅导览页）。
- `body` 不设 `background-color/color` 过渡：品牌配置到达后令牌应立即切换，否则暗色租户会先闪亮色再渐变（E2E 也曾因此采到过渡中间色）。全局 `@media (prefers-reduced-motion: reduce)` 降低动画/过渡时长与平滑滚动。
- `index.html` 默认 `data-theme="default" data-button="rounded"`，BootScreen 阶段用兜底令牌；`applyTheme` 生效后整套令牌原子切换。

### 4.3 区块 Schema 渲染管线

```
GET {apiBase}/api/pages/home
   │  fetchPage()
   │  1) zod pageSchemaSchema.safeParse(raw)  ← 与后端 PageSchemaValidator 一一对应（strictObject + 长度/数量/链接规则）
   │     失败 → Error("页面 Schema 未通过前端校验（path）：message") → 落地页显示「落地页加载失败」+ 重试
   ▼
PageSchema { version: 1, blocks: Block[] }
   │  TenantLandingPage：footer 区块单独放到页脚容器，其余进入 <main>
   ▼
BlockRenderer（每个区块）
   ├─ BlockErrorBoundary：单个区块渲染异常只影响自己（显示「区块 xxx 渲染失败，已跳过」）
   ├─ <motion.section id={block.id}>：motion 滚动入场（initial opacity 0 / y 18 → whileInView opacity 1 / y 0，once，amount 0.1，stagger delay ≤ 0.2s）
   └─ BLOCK_RENDERERS[block.type](block, { brand })
        ├─ 按 block.variant 选择版式（如 Hero 的 split / centered / editorial）
        ├─ 文本全部走 React 文本节点（自动转义），不拼 HTML / className / style
        └─ 链接统一走 SmartLink：
             "/xxx"（非 //）→ React Router <Link to>（在 /t/<slug>/ 下自动带 basename）
             "#xxx"         → 原样锚点
             "https://..."  → <a target="_blank" rel="noreferrer">
```

- 顶栏（`.site-header`）是壳：品牌 Logo 方块（`logoText`）+ `displayName` + 登录/工作台入口（有本店 Token 时显示「切换账号」「进入工作台」，否则「会员登录」「登录 / 注册」）；不参与区块 Schema。
- 区块注册表是 `BLOCK_RENDERERS`（`src/registry/blocks.tsx`），类型来自 `src/lib/schemas.ts` 的 `Block` 判别联合；新增 type/variant 编译期即会强制补全注册表。
- 种子页面（`backend/src/main/resources/seed/pages/`）：
  - `shop-a.json`：hero@split、stats@row、features@grid、pricing@cards、testimonials@cards、cta@banner、footer@simple（7 块）
  - `shop-b.json`：hero@centered、stats@cards、menu@cards（团课表）、features@list、pricing@cards、cta@banner、footer@simple（7 块）
  - `shop-c.json`：hero@editorial、stats@cards、menu@list（咖啡菜单）、features@list、testimonials@quotes、cta@boxed、footer@columns（7 块）

### 4.4 登录模板

- `LOGIN_TEMPLATES`（`src/registry/loginTemplates.tsx`）：`split`（左品牌面板 `.login-brand-panel` + 右表单 `.login-form-panel`）与 `editorial`（杂志刊头 + `.editorial-rule` + `.ink-display` 衬线大标题 + 右侧单栏表单卡片 `.login-editorial-panel`）。
- 模板只决定版式与文案位置；表单逻辑全部在 `components/auth/LoginForm.tsx` 共用：登录/注册切换、按 `brand.loginMethods` 显示方式选项卡（只开启一种时不显示切换、也不显示未开启方式的输入）、获取验证码（自动填入 `demoCode`）、演示账号一键填入（来自 `demo-info`，仅在导览演示环境可用）、提交后 `setToken(slug, token)` 并跳 `/app`。
- `editorial` 模板在移动端会折叠为单栏（标题 + 表单卡片），390px 无横向溢出。

### 4.5 构建与开发代理

- `vite.config.ts`：`build.outDir = ../backend/src/main/resources/static`，`emptyOutDir: true`；`resolve.alias['@'] = ./src`；dev server 端口 5173，代理 `/api` 与 `^/t/[A-Za-z0-9_-]+/api` 到 `http://localhost:8080`，`changeOrigin: false`（保留 Host 头，`shop-a.localhost:5173` 的子域名入口才能被后端正确解析）。
- `npm run build` = `tsc --noEmit && vite build`；Vite 会提示主 chunk 超过 500 kB（motion + zod + Radix 等），目前不做代码分割（可演进项）。
- 生产形态：一个 Spring Boot fat jar 同时提供 SPA 静态资源、页面路由回退与 `/api/**`；静态资源带 Vite 哈希文件名，`index.html` 由 `SpaController` 以 `no-cache` 返回。

---

## 5. 配置驱动的五层定制

| 层 | 配置位置 | 受控值 | 实现位置 | 租户示例 |
|---|---|---|---|---|
| 主题包 | `brand.themePack` | 注册表 ID（`default` / `ink`；未知回退 `default`） | `src/themes/*.css`、`registry/themes.ts`、`lib/theme.ts` | A/B=`default`，C=`ink` |
| 设计令牌 | `brand.tokens` | 6 个 `#RRGGBB`（主/深主/强调/背景/前景/主色上文字；后 3 者可省） | `lib/theme.ts` 写 `--brand-*` → `index.css` 语义变量 | A 紫、B 蓝、C 墨黑+熔岩橙 |
| 登录模板 | `brand.loginTemplate` | 注册表 ID（`split` / `editorial`；未知回退 `split`） | `registry/loginTemplates.tsx` | A/B=`split`，C=`editorial` |
| 组件变体 | `brand.buttonShape` | 枚举 `rounded` / `pill` | `index.css` `[data-button]` → `--button-radius` | A=`rounded`，B/C=`pill` |
| 首页区块 Schema | `tenant_pages.schema`（`page_key='home'`） | 8 种区块 × 17 个变体 × 白名单 props | `page/BlockCatalog` + `PageSchemaValidator` + `lib/schemas.ts` + `registry/blocks.tsx` | A/B/C 三套完全不同的区块树 |

另外两个配置：`brand.loginMethods`（登录方式开关，前端控制显示 + 服务端强制）与 `brand` 的文案字段（`displayName / logoText / welcomeText / subText / footerNote`，均有长度上限）。

各层的字段、类型、默认值与校验规则见 [`config-schema.md`](./config-schema.md)；可用 ID 与变体清单见 [`catalog.md`](./catalog.md)。

---

## 6. 演进预留

- **Silo 模式**：当前 `Tenant` 只有 `id/slug/...`，数据源固定为单一 `DataSource`。入口解析（`TenantEntryFilter`）与租户上下文（`TenantContext` + `TenantTx`）已经把「租户 → 数据访问」收敛到两个类：
  - 预期做法：在 `tenants` 目录增加 `isolation_mode`（`pool` / `silo`）与 `datasource_key`；`TenantEntryFilter` 解析后由路由/`TenantTx` 按 `Tenant` 选择 `DataSource`（独立库同样执行 `set_config` 并保留 RLS 迁移模板）；API 契约与前端无需变化。
  - 当前**未实现**，也没有对应迁移；文档与代码注释提到 Silo 仅指该预留点。
- **配置写入 API 与搭建器**：`/api/catalog` 已给出区块 type / variants / defaultVariant / props 元数据，`BrandConfigValidator` 与 `PageSchemaValidator` 注释标明与未来配置写入接口共用。后续加 `PUT /api/admin/brand-config`、`PUT /api/admin/pages/{pageKey}` 时，必须走同一套校验器、受 owner/平台鉴权与审计，且仍禁止任意 JS/HTML/CSS/className。
- **平台后台**：`PlatformController` / `PlatformService` / `/api/platform/demo-info` 仅演示用，生产应移除或迁到独立鉴权的平台管理服务。
- **可观测性与 CI**：目前只有 Actuator health 与 `backend/target/app.log`；E2E 夹具在临时目录。下一步可将 `mvn test`、`npm run build`、E2E 搬进 CI 作为合入门禁。

---

## 7. 已知取舍

- 无 JPA：JDBC + 显式 SQL 让「每次租户查询都在 `TenantTx` 的同一事务连接上」一目了然，也避免 ORM 二级缓存/连接切换导致 `SET LOCAL` 失效；代价是手写映射（`RowMapper` 很短）。
- 关闭 CORS：前后端同源部署（Vite dev 用代理），无需放宽跨域。
- Token 存 `localStorage`（按 slug 分键）：便于刷新保持会话与多标签页演示；XSS 风险由「无 `dangerouslySetInnerHTML` + 配置白名单」缓解，生产可升级为 HttpOnly Cookie + CSRF 策略。
- `DemoSeeder` 每次启动都会用 `seed/pages/<slug>.json` 覆盖种子租户的首页 Schema：换来「改 JSON 重启即生效」，代价是种子租户的首页改动不能只留在数据库里（非种子租户不受影响）。
- 首页区块入场动画使用 `whileInView`：区块在进入视口时才从 `opacity:0` 淡入，真实滚动正常；无滚动的整页截图需先滚动到底（E2E 的 `scrollThrough()` 已处理）。
- 旧 demo `saas-tenant-demo` 的 SQLite 版没有 RLS，本仓库的 RLS 是它「生产建议」的落地，两者互不影响。
