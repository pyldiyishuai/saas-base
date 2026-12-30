# AGENTS.md · saas-base 开发规则与约束

本文件是给在本仓库里工作的人（以及 AI Agent）的**硬约束清单**。它描述这套 SaaS 基座
「什么能做、什么绝不能做、改完怎么验证」。更细的设计说明见 `docs/`，改动前请先读本文件。

> 一句话定位：**作品集 + 长期演进的 SaaS 基座**。同一份代码服务多家租户；
> 入口决定租户，配置决定外观与页面，凭证决定身份，Token 的 `tid` 与 PostgreSQL RLS 共同决定数据边界。
>
> 旧的 `../saas-tenant-demo`（Python + SQLite，端口 8000）是独立的历史 demo，**不要改动它**。

---

## 1. 技术栈（不要无故更换）

| 层 | 选型 |
|---|---|
| 后端 | Java 21 · Spring Boot 4.2.1（Spring Framework 7.1.1 / Security 7.2.1 / Flyway 12.11.0 / Jackson 3.1.9 `tools.jackson`）· Maven 3.9.16 · Spring MVC · JdbcClient（**不用 JPA**）· Bean Validation · Argon2id（`Argon2PasswordEncoder` + `bcprov-jdk18on:1.87`）· JWT HS256（Nimbus） |
| 数据库 | PostgreSQL 16.4（本地便携版，端口 **55432**）· 共享库共享表（Pool）+ RLS · 预留 Silo 路由能力 |
| 前端 | React 19.3.1 · react-router-dom 7 · @tanstack/react-query 5 · zod 4 · motion 15 · lucide-react · Radix（slot/label/tabs）· CVA/clsx/tailwind-merge · Vite 7 · TypeScript 5.9 · Tailwind CSS 4（`@tailwindcss/vite`） |
| 组件风格 | shadcn/ui 约定（`src/components/ui`），组件主要来源 21st.dev / shadcn/ui，登记规则见 `docs/components.md` |
| 构建 | Vite 构建产物直接写入 `backend/src/main/resources/static`；一个 jar 同时提供 SPA 与 API |

版本升级、引入新的框架/状态库/UI 库/数据库访问方式，先写一份 `docs/adr/` 再动代码。

---

## 2. 非协商规则（MUST / NEVER）

### 2.1 多租户隔离（最高优先级）

1. **入口决定租户**：`tenant_id` 只能来自 `TenantEntryFilter` 的入口解析结果（路径 `/t/{slug}` 优先，其次 Host `{slug}.<base-domain>`）。**绝不**从请求体、查询参数、请求头或前端传参里读取 `tenant_id`。服务层一律通过 `TenantContext.require(request)` 拿 `Tenant`。
2. **每张租户业务表**（当前：`users`、`bookings`、`tenant_pages`）必须：
   - 带 `tenant_id BIGINT NOT NULL REFERENCES tenants(id)`；
   - `ALTER TABLE ... ENABLE ROW LEVEL SECURITY` **并且** `FORCE ROW LEVEL SECURITY`；
   - 策略固定为
     `USING (tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint)`
     与同款 `WITH CHECK`。没有设置租户上下文时，结果必须是**零可见、零可写**。
   - 唯一键一律带 `tenant_id` 前缀，例如 `UNIQUE (tenant_id, email)`、`UNIQUE (tenant_id, phone)`、`UNIQUE (tenant_id, id)`；
   - 跨表引用使用 `(tenant_id, xxx_id)` **组合外键**（如 `bookings (tenant_id, owner_user_id) → users (tenant_id, id)`），数据库层面禁止引用别家租户的行。
3. **数据库账号分离**（`db/00-bootstrap.sql`）：
   - `saas_owner`：表 / 迁移属主，只给 Flyway；`NOSUPERUSER NOBYPASSRLS`。
   - `saas_app`：应用运行账号；`NOSUPERUSER NOBYPASSRLS`、**不是表属主**；只有 `tenants` 的 `SELECT` + 业务表 DML + 序列 `USAGE`。
   - 永远不要给 `saas_app` 授予 `BYPASSRLS`、`SUPERUSER`、表属主身份或建表权限。
4. **业务表访问必须包在 `TenantTx.inTenant(tenantId, ...)` 里**：它开启事务后立刻 `select set_config('app.tenant_id', :tid, true)`（事务局部，连接归还连接池后自动失效）。**禁止**在 `TenantTx` 之外用 `JdbcClient` 直接查询/写入 `users`、`bookings`、`tenant_pages`。`tenants` 是全局目录表（RLS 不适用），只允许只读、只用于入口解析与公开品牌配置。
5. **跨租户访问一律 404**（`ApiException.notFound("预约不存在")`），不区分「不存在」与「属于别家」，不要用 403 泄露别家数据是否存在。
6. **JWT 入口一致性**：Token 载荷带 `tid`；`JwtAuthFilter` 要求 `tid == 当前入口租户 id`，否则清空认证上下文，最终 401「未登录或凭证无效」。拿 A 店的 Token 访问 B 店入口的任何受保护接口都必须 401。
7. **错误信息不泄露跨租户信息**：登录失败统一「账号或密码不正确」/「手机号或验证码不正确」；注册重复只在本租户内判断（`UNIQUE (tenant_id, email)` / `(tenant_id, phone)`，并发由 `DuplicateKeyException` → 409 兜底）。
8. **套餐限额在服务端校验**：注册人数上限 `tenants.max_members`、预约条数上限 `tenants.max_bookings` 必须在 `TenantTx` 事务内检查，超限 403。前端隐藏按钮不算数。
9. **登录方式开关由服务端强制**：`brand_config.loginMethods` 未包含的方式，`/api/auth/login`、`/api/auth/send-code` 直接 403。
10. **演示 / 生产边界**：`/api/platform/demo-info`、固定验证码 `123456`、种子账号明文只用于本地演示。生产部署必须 `app.demo.seed-on-startup=false`、移除 demo 接口、用环境变量 `SAAS_JWT_SECRET`（≥ 32 字节）替换默认密钥。不要在业务代码里依赖 `DemoSeedData`（`MeController` 的 `demo.foreignBookingId` 是唯一例外，迁移生产时一并移除）。

### 2.2 迁移与数据库

- 迁移脚本位于 `backend/src/main/resources/db/migration/`，由 Flyway 以 `saas_owner` 执行。**已应用的迁移文件不可修改**（校验和会变）；新增变更写 `V3__xxx.sql`、`V4__xxx.sql`……
- 迁移脚本里不要使用 Flyway 占位符（`application.yml` 已设 `placeholder-replacement: false`，避免与 `$json$...$json$` 冲突）。
- 新租户业务表必须同时提交：`tenant_id` + `ENABLE/FORCE RLS` + 策略 + `GRANT ... TO saas_app` + 序列授权 + `tenant_id` 前缀唯一键/组合外键 + 对应测试。
- 测试用 `saas_base_test`，`src/test/resources/application-test.yml` 允许 Flyway clean（`CleanMigrateConfig`），**不影响**主库 `saas_base`。`mvn test` 前 PostgreSQL 必须已启动。

### 2.3 租户配置：注册表 + 白名单，绝不执行租户代码

- 租户配置（`tenants.brand_config` 与 `tenant_pages.schema`）里**只能**出现受控枚举、受控 ID 与受控格式值。**绝不能**出现自定义 JS、HTML、内联样式、任意 CSS、任意 `className`、任意 URL 协议或模板字符串。
- `brand_config` 的校验在 `BrandConfigValidator`：文本有长度区间、`tokens` 只允许 `#RRGGBB`、`buttonShape ∈ {rounded, pill}`、`loginMethods` 非空且 ⊆ `{password, phone_code}`。`themePack` / `loginTemplate` 只校验 ID 形状（`^[a-z0-9][a-z0-9-]{0,29}$`）；前端遇到未登记的 ID 分别回退到 `default` / `split`。新增主题包或登录模板时，同步 `/api/catalog`、前端注册表与 `docs/catalog.md`。
- 页面 Schema 的**后端权威闸门**是 `PageSchemaValidator`（配合 `BlockCatalog`）：顶层只允许 `version=1` 与 `blocks`（1~20 个）；区块只允许 `id/type/variant/props`；`id` 唯一且匹配 `^[a-z0-9][a-z0-9_-]{0,39}$`；`type` 必须在 `BlockCatalog`；`variant` 必须是该 type 的已登记变体；`props` 及其嵌套对象不允许未知字段；文本禁止控制字符并遵守长度上限；`href` 只允许 `https://…`、`/…`（非 `//`）、`#…` 且不含空白。**前端 zod（`src/lib/schemas.ts`）是镜像，不是替代**。
- 前端渲染：所有租户文本走 React 文本节点（自动转义）；`href` 由 `SmartLink` 统一处理（`/` 开头的站内路径走 React Router 并保留路径入口 basename，`#` 锚点原样，`https://` 仅通过 `target="_blank" rel="noreferrer"` 外链）；**禁止 `dangerouslySetInnerHTML`**、禁止把租户值拼进 `className` / `style`。
- **新增一个区块 / 变体必须五处同步**：
  1. 后端 `page/BlockCatalog.java`（type / variants / props 元数据）
  2. 后端 `page/PageSchemaValidator.java`（switch 分支与具体规则）
  3. 前端 `src/lib/schemas.ts`（zod 严格 schema）
  4. 前端 `src/registry/blocks.tsx`（`BLOCK_RENDERERS` 渲染函数）
  5. `docs/catalog.md` + 测试（`PageSchemaValidatorTest`，必要时 `ApiIntegrationTest`）
  种子页面若要使用新变体，同步 `backend/src/main/resources/seed/pages/*.json`（启动时会校验并 upsert）。
- 启动时 `DemoSeeder` 会校验全部 `brand_config` 与种子页面 Schema；配置非法会让应用**启动失败**（fail fast），这是有意的。

### 2.4 前端样式与主题

- 租户页面的颜色只能来自语义令牌工具类：`bg-background`、`text-foreground`、`bg-primary`、`text-primary-foreground`、`bg-accent`、`bg-card`、`text-muted-foreground`、`border-[var(--border)]`、`bg-muted`、`text-danger` 等；圆角用 `rounded-[var(--card-radius)]` / `rounded-[var(--button-radius)]` / `rounded-[var(--input-radius)]`。**不要**在租户页面里写死某家租户的品牌色（如 `#7C3AED`、`#FF7A2F`）。
- 令牌链路：`brand_config.tokens` → `applyTheme()` 写 `<html>` 行内 `--brand-*` → `src/index.css` 映射为语义变量 → `@theme inline` 映射为 Tailwind 工具类。主题包在 `src/themes/<id>.css` 中以 `html[data-theme="<id>"]` 限定；组件变体通过 `<html data-button="rounded|pill">` 控制 CSS 变量。**不要给 `body` 加 `background-color/color` 过渡**（暗色租户会先闪亮色）。
- 主题包注册表是 `src/registry/themes.ts` 的 `THEME_PACKS`；登录模板注册表是 `src/registry/loginTemplates.tsx` 的 `LOGIN_TEMPLATES`（`split` / `editorial`）。未知主题回退 `default`，未知登录模板回退 `split`。
- 从 21st.dev / shadcn 等来源复制的组件，必须改写为使用语义令牌（不要把 Tailwind 默认色板或硬编码色带入租户页面），并在 `docs/components.md` 登记来源、作者、License 与改动说明；License 不明确或不兼容（如 GPL/AGPL、无 License）的组件不得合入。

### 2.5 入口、SPA 回退与路由

- 入口解析规则（`TenantEntryFilter`，与前端 `src/lib/tenant.ts` 一一对应）：
  - 路径入口 `/t/{slug}/...` **优先**；命中后剥掉 `/t/{slug}` 前缀（`PrefixStrippedRequest`），后续控制器与 Spring Security 只看到 `/api/...`、`/login` 等规范路径。
  - 否则看 Host：`{slug}.<app.tenancy.base-domain>`（本地 `shop-a.localhost`），只接受单级子域名。
  - 裸 `localhost` / `127.0.0.1` 是平台导览页，只允许访问 `/api/platform/**`、`/api/health`、`/api/catalog` 这些平台级接口；其余 `/api/**` 直接 404 JSON。
- 未知 / 非法租户：所有 `/api/**` 与其它路径一律 404 JSON「未找到租户入口：{slug}」；**只有**页面路由 `/`、`/login`、`/app`（路径入口先剥前缀）返回 SPA 外壳，由前端调 `brand-config` 拿到 404 后显示「未找到租户入口」错误页。新增页面路由时必须同时改 `TenantEntryFilter.isPagePath`、`SpaController` 映射和 `App.tsx` 路由。
- `SpaController` **必须直接返回 `ClassPathResource("static/index.html")` 资源**（`text/html;charset=UTF-8`、`Cache-Control: no-cache`）。**禁止改回 `forward:/index.html`**：路径入口的 `PrefixStrippedRequest` 覆盖了 `getRequestURI()/getServletPath()`，Tomcat forward 后新 dispatch 仍报 `/login` 等路径，会再次命中控制器导致无限递归 `StackOverflowError`。
- Spring Security 的 permitAll 列表在 `config/SecurityConfig.java`；新增公开接口必须显式登记并同步 `docs/architecture.md` 的 API 表与测试。`JwtAuthFilter` 只允许存在于 Security 过滤器链内（自动注册已禁用），不要再注册成普通 Servlet Filter。
- 统一错误格式 `{"error": "..."}`（业务异常、安全异常、容器级错误都如此）；不把堆栈或内部异常信息返回给客户端。
- 前端 Token 存在 `localStorage`，键为 `saas-base.token.<slug>`（`src/lib/auth.ts`）；不要改成跨租户共享的单一 key。

### 2.6 演示数据与测试基线（改动时保持同步）

- 种子数据：`V2__seed_tenants.sql`（3 个租户，id 固定 1/2/3）+ `DemoSeedData.java`（用户、预约、越权测试 ID）+ `seed/pages/{shop-a,shop-b,shop-c}.json`。干净库上的固定事实：
  - 租户：`shop-a`(1, default/split/rounded, phone_code+password, 20/500) · `shop-b`(2, default/split/pill, 仅 password, 3/3) · `shop-c`(3, ink/editorial/pill, password+phone_code, 50/2000)。
  - 用户 5 行：A `zhang@demo.local`/`demo1234`、`li@demo.local`/`demo1234`；B `zhang@demo.local`/`gym5678`、`wang@demo.local`/`gym5678`；C `chen@demo.local`/`coffee123`。A、B 同邮箱不同密码是有意设计，用来证明 `(tenant_id, email)` 唯一键。
  - 预约 6 行：A=1,2 · B=3,4 · C=5,6；`FOREIGN_BOOKING_ID`：A→3、B→1、C→1。
  - 验证码固定 `123456`（`app.demo.sms-code`）。
- 这些 ID 被 `ApiIntegrationTest`、`TenancyRlsIntegrationTest` 与导览页依赖；改动种子必须同步测试与文档。
- E2E 会向主库写数据（如 `third@demo.local`、id=7/8 的预约）。跑完必须清理并复位序列，主库应保持 **5 用户 / 6 预约 / 3 页面**。**不要把测试写入留在主库 `saas_base`**。

### 2.7 提交信息规范（中文 + Conventional Commits）

- **格式**：`<type>(<scope>): <中文摘要>`（`scope` 可省略），例：`feat(landing): 按 21st.dev 参考重构落地页三个 hero 变体`。
- **type** 只用：`feat` 新功能 · `fix` 缺陷修复 · `docs` 文档 · `style` 样式/格式（不改逻辑）· `refactor` 重构 · `perf` 性能 · `test` 测试 · `build` 构建/依赖/产物 · `chore` 杂项/初始化 · `revert` 回滚。破坏性变更在 type 后加 `!` 并在正文写明。
- **语言**：摘要与正文一律用中文（专有名词、文件名、命令、代码标识符可保留原文）；摘要动词开头、不超过 50 字、结尾不加句号。
- **正文**：用 `- ` 分点写清「改了什么、为什么、影响范围」，每行尽量不超过 72 字；一次提交只做一件事，前端源码与重新构建的 `backend/src/main/resources/static` 产物放在同一个提交。
- 不要擅自改写已推送的历史（`push --force`）；写错了先与维护者确认，或追加修正提交。
- 例：

  ```
  feat(landing): 按 21st.dev 参考重构落地页三个 hero 变体

  - A 店 hero@split：改为左标题 / 右文案分栏 + 两张 16:10 图卡
  - 样式只用语义令牌，不新增 npm 依赖
  ```

---

## 3. 常用命令（Windows PowerShell 5.1）

```powershell
# 0) 加载便携工具链（JDK 21 / Maven 3.9.16 / Node 22 / PostgreSQL 16）
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
. .\scripts\env.ps1        # 在仓库根目录执行；脚本均为纯 ASCII

# 1) 数据库（端口 55432）
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\db.ps1 status
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\db.ps1 start
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\db.ps1 init    # 首次：initdb + 00-bootstrap.sql（幂等）
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\db.ps1 psql "select count(*) from tenants;"

# 2) 后端测试（32 个；需 PostgreSQL 已启动；只 clean 测试库 saas_base_test）
& mvn -f .\backend\pom.xml test

# 3) 前端类型检查 / 构建（产物写入 backend/src/main/resources/static；首次克隆先 cd frontend; npm ci）
Push-Location .\frontend; npm run build; Pop-Location

# 4) 打包 + 启停（端口 8080；日志 backend/target/app.log）
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\app.ps1 build
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\app.ps1 start | stop | restart | status

# 5) 直连数据库排查（postgres 超级用户，可绕过 RLS；仅用于本地排查/清理测试写入）
& psql -h localhost -p 55432 -U postgres -d saas_base -c "select count(*) from bookings;"
```

- `scripts/*.ps1` 必须保持**纯 ASCII**（Windows PowerShell 5.1 会把无 BOM 的 UTF-8 当 ANSI 读）。
- 后端与 PostgreSQL 由脚本通过 WMI 脱离会话启动（后台 shell 退出不会杀掉它们）。不要用普通子进程方式在后台启动它们。
- 端口：PostgreSQL `55432`、后端 `8080`、Vite dev `5173`、旧 demo `8000`（占用中，勿动）。
- npm 安装如遇网络问题：`npm install --registry=https://registry.npmmirror.com`；curl 访问外网需 `--ssl-no-revoke`。
- 无头 Chrome E2E 夹具在临时目录 `%LOCALAPPDATA%\Temp\opencode\saas-e2e\e2e.mjs`（不属于仓库，截图在 `shots\`）。它验证 90+ 项断言（导览页、三租户主题/登录/限额/越权、路径入口、未知租户错误页、移动端 390px 无溢出）。跑完记得清理主库写入。

---

## 4. 改动检查清单

**改后端 / 数据库**
- [ ] 新表有 `tenant_id`、`ENABLE+FORCE RLS`、策略、`GRANT`、序列权限、`tenant_id` 前缀唯一键 / 组合外键
- [ ] 所有业务表读写都在 `TenantTx.inTenant` 内；`tenant_id` 来自 `TenantContext.require(request)`
- [ ] 跨租户读取返回 404；新增受保护接口在 SecurityConfig 默认策略下（`/api/**` 需认证）
- [ ] 已应用迁移未修改；新增 `V{n}__*.sql`
- [ ] `mvn test` 全绿（新增/调整测试；RLS 用例证明无上下文零可见）

**改前端**
- [ ] 租户页面只用语义令牌，无硬编码品牌色；主题包样式限定在 `html[data-theme=...]`
- [ ] 新增页面路由同步 `TenantEntryFilter.isPagePath` + `SpaController` + `App.tsx`
- [ ] `npm run build` 通过（含 `tsc --noEmit`）
- [ ] 复制的外部组件已登记 `docs/components.md`（来源 / License / 改动）

**改区块 / 主题 / 登录模板**
- [ ] 按 §2.3 五处同步（+ 主题/模板的注册表与 `/api/catalog`）
- [ ] 更新 `docs/catalog.md`（及 `docs/config-schema.md` 若规则变化）
- [ ] 种子页面与测试通过（启动校验 fail fast）

**收尾**
- [ ] `scripts\app.ps1 restart` 后手工/脚本验证关键入口（`/`、`/t/shop-a/`、`/t/shop-a/login`、`/t/nope/`、三租户落地页）
- [ ] 主库 `saas_base` 恢复种子状态（5 用户 / 6 预约 / 3 页面），无 E2E 残留
- [ ] 旧 demo 8000 仍正常，未被改动
- [ ] 文档与实现一致
- [ ] 提交信息符合 §2.7（中文 + Conventional Commits）

---

## 5. 文档地图

| 文件 | 内容 |
|---|---|
| `README.md` | 快速上手、演示账号、玩法、how-to（主题 / 区块 / 新租户）、脚本与测试 |
| `docs/architecture.md` | 架构、请求生命周期、数据库角色与表、API 参考、前端渲染管线、Silo 预留 |
| `docs/invariants.md` | 隔离与配置安全不变量（编号 + 强制位置 + 验证方式）、威胁模型 |
| `docs/config-schema.md` | `brand_config` 与页面 Schema 的字段、规则、限制、示例 |
| `docs/catalog.md` | 注册表目录：主题包 / 登录模板 / 按钮变体 / 8 种区块 17 个变体及各租户用法 |
| `docs/components.md` | 组件来源与 License 登记（21st.dev / shadcn / 依赖清单 / 新增规则） |
| `docs/adr/` | 架构决策记录（隔离、后端选型、前端选型、分层定制、区块 Schema、入口与 SPA 回退） |
