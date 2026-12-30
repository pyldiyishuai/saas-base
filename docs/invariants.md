# 不变量 · saas-base

「不变量」= 无论怎么重构、加功能、换组件，都**必须一直成立**的性质。每条都标注了强制位置与自动化验证。
改代码前先对照本文；任何一条被打破，测试或数据库必须拦下来——如果没有拦下来，先补测试再改。

验证基线：`mvn -f backend/pom.xml test`（32 个测试，需 PostgreSQL 55432 运行，只 clean `saas_base_test`）+ 无头 Chrome E2E（临时夹具，91 项断言，写入主库后需清理）。

---

## A. 租户与隔离

| 编号 | 不变量 | 强制位置 | 自动化验证 |
|---|---|---|---|
| **I-01** | `tenant_id` 只来自入口解析（路径 `/t/{slug}` 或 Host `{slug}.<base-domain>`）；请求体、查询参数、请求头、Cookie 中的任何租户字段都不参与 | `TenantEntryFilter` 写 request attribute；`TenantContext.require(request)` 只读 attribute；请求 DTO `@JsonIgnoreProperties(ignoreUnknown = true)`；前端只按入口拼 API 前缀，不传 tenant_id | `ApiIntegrationTest.bookingsAreIsolatedAndBodyTenantIdIsIgnored`（请求体注入 `tenantId` 无效） |
| **I-02** | 未识别入口（裸 localhost）访问非平台 `/api/**` 一律 404，不落到任何租户 | `TenantEntryFilter` 的 `isTenantlessApi` 白名单 | `ApiIntegrationTest.platformEndpointsAndTenantEntryResolution` |
| **I-03** | 每张租户业务表（`users`、`bookings`、`tenant_pages`）都有 `tenant_id NOT NULL`、`ENABLE` + `FORCE ROW LEVEL SECURITY`、带 `USING`/`WITH CHECK` 的隔离策略 | `db/migration/V1__schema.sql`；新增表必须写同类迁移（`AGENTS.md` §2.2） | `TenancyRlsIntegrationTest` + 人工 SQL 检查（见 §D） |
| **I-04** | 没有设置 `app.tenant_id` 时，所有租户业务表**零可见、零可写** | 策略 `tenant_id = nullif(current_setting('app.tenant_id', true), '')::bigint`（NULL 比较不通过） | `TenancyRlsIntegrationTest.withoutTenantContextNoTenantRowIsVisible`、`withoutTenantContextNoTenantRowCanBeWritten` |
| **I-05** | 设置 `app.tenant_id=1` 后，即使 SQL 不带 `WHERE tenant_id`，也只能看到租户 1 的行 | 同上 RLS 策略（`USING`） | `TenancyRlsIntegrationTest.tenantContextOnlySeesItsOwnRowsEvenWithoutWhereClause` |
| **I-06** | `app.tenant_id` 是事务局部的：事务结束后不会泄漏给连接池的下一位借用人 | `TenantTx` 使用 `select set_config('app.tenant_id', :tid, true)`（第三个参数 `true`） | `TenancyRlsIntegrationTest.tenantSettingNeverLeaksToTheNextBorrowerOfTheConnection` |
| **I-07** | 跨租户写入（INSERT 别家 `tenant_id`、UPDATE/DELETE 别家行）被 RLS `WITH CHECK` 拒绝或影响 0 行；用别家用户 id 建预约被组合外键拒绝 | RLS `WITH CHECK` + `bookings_owner_same_tenant_fk (tenant_id, owner_user_id) → users (tenant_id, id)` | `TenancyRlsIntegrationTest.crossTenantWritesAreRejectedOrAffectZeroRows` |
| **I-08** | 应用账号 `saas_app` 不能绕过 RLS、不是表属主、不是 superuser；`tenants` 对 `saas_app` 只读 | `db/00-bootstrap.sql`（角色属性每次幂等重设）+ `V1__schema.sql` 的 `GRANT`；`application.yml` 运行账号 `saas_app`、Flyway 账号 `saas_owner` | `TenancyRlsIntegrationTest.appRoleCannotBypassRlsAndIsNotTableOwner` |
| **I-09** | 所有对 `users` / `bookings` / `tenant_pages` 的读写都发生在 `TenantTx.inTenant` 内，且 SQL 显式带 `tenant_id` 条件（不依赖 RLS 单点） | `AuthService`、`BookingService`、`MeController`、`PublicController`、`PageRepository`、`UserRepository`、`BookingRepository`、`DemoSeeder` | 代码评审 + `TenancyRlsIntegrationTest`（应用层与数据库层双重） |
| **I-10** | 唯一键按租户隔离：`UNIQUE (tenant_id, email)`、`UNIQUE (tenant_id, phone)`；A、B 店可以有同一个 `zhang@demo.local`（不同密码、不同 `tenant_id`），且互不可登录 | `V1__schema.sql` 唯一约束；`AuthService` 的查询与重复判断均限定当前租户 | `ApiIntegrationTest.sameEmailIsIsolatedPerTenant`、`sameEmailCanRegisterSeparatelyInAnotherTenant`；E2E 同名邮箱登录 |
| **I-11** | 套餐限额由服务端在租户事务内强制：成员数 ≥ `max_members` 时注册 403；预约数 ≥ `max_bookings` 时新建 403，且数据不增长 | `AuthService.register`、`BookingService.create` 在 `TenantTx` 内计数 | `ApiIntegrationTest.freePlanLimitsAreEnforcedOnShopB`；E2E B 店第 4 人 / 第 4 条预约 |
| **I-12** | 登录方式开关由服务端强制：`loginMethods` 未开启的方式，登录与发送验证码都 403（不只是前端隐藏） | `BrandConfig.allowsMethod` + `AuthService.login` / `sendCode` | `ApiIntegrationTest.loginMethodsAreEnforcedByServerNotJustHiddenInUi` |
| **I-13** | 种子数据完整且幂等：干净库上租户 1/2/3、用户 5 行、预约 6 行（A=1,2；B=3,4；C=5,6）、页面 3 行；重复启动不会重复插入用户/预约 | `V2__seed_tenants.sql`、`DemoSeedData`、`DemoSeeder`（按 `users.countByTenant > 0` 跳过播种） | `TenancyRlsIntegrationTest.seededTenantsHaveValidBrandConfigsAndSeederIsIdempotent` |

## B. 凭证与接口语义

| 编号 | 不变量 | 强制位置 | 自动化验证 |
|---|---|---|---|
| **I-14** | JWT 必须 HS256 签名且未过期；密钥 ≥ 32 字节（否则启动失败）；载荷含 `tid`、`sub`、`email`、`name`、`role` | `JwtService`（Nimbus `NimbusJwtEncoder`/`NimbusJwtDecoder`）；`app.security.jwt-secret` 支持 `SAAS_JWT_SECRET` 覆盖 | `ApiIntegrationTest.tokenIsBoundToTenantEntryAndTamperingFails` |
| **I-15** | Token 的 `tid` 必须等于入口租户 id：拿 A 店 Token 访问 B 店入口的受保护接口 → 401「未登录或凭证无效」（不是 403，也不是成功） | `JwtAuthFilter` + `SecurityConfig` EntryPoint | `ApiIntegrationTest.tokenIsBoundToTenantEntryAndTamperingFails`、`bookingsAreIsolatedAndBodyTenantIdIsIgnored`；E2E |
| **I-16** | 篡改 Token 任意字符、缺 Token、伪造签名 → 401；错误信息不暴露内部细节 | `JwtAuthFilter` 清空上下文 → EntryPoint；`GlobalExceptionHandler` | 同上 |
| **I-17** | 跨租户读取一律 **404**「预约不存在」，与「不存在」不可区分；不返回 403 泄露存在性 | `BookingService.get` 通过 RLS 作用域查询后统一 `ApiException.notFound` | `ApiIntegrationTest.bookingsAreIsolatedAndBodyTenantIdIsIgnored`；E2E 三店越权探测 |
| **I-18** | 登录失败统一文案（不区分账号不存在 / 密码错误 / 别家才有该账号）；密码只存 Argon2id 哈希 | `AuthService.login`；`SecurityConfig.passwordEncoder()`（`Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8`）；`DemoSeeder` 入库前哈希 | `ApiIntegrationTest.sameEmailIsIsolatedPerTenant`；`DemoSeedData` 是唯一明文位置 |
| **I-19** | 未公开的 `/api/**` 默认需要认证；公开接口只有显式许可名单（`/api/platform/**`、`/api/health`、`/api/catalog`、`/api/brand-config`、`/api/pages/**`、`/api/auth/**`） | `SecurityConfig.authorizeHttpRequests` | `ApiIntegrationTest.bookingsAreIsolatedAndBodyTenantIdIsIgnored` 等 |
| **I-20** | 所有错误响应是 JSON `{"error":"..."}`（含 400/401/403/404/405/409/415/500），不包含堆栈 | `GlobalExceptionHandler`、`ApiErrorController`、`SecurityConfig`、`TenantEntryFilter`、`application.yml`（`include-stacktrace/include-message: never`） | `ApiIntegrationTest.unknownApiRoutesAndWrongMethodsReturnJsonErrors` 等 |
| **I-21** | 未知 / 非法租户：所有 `/api/**` 与其它非页面路径 404 JSON「未找到租户入口：{slug}」；仅 `/`、`/login`、`/app`（路径入口剥前缀后）返回 SPA 外壳，由前端展示「未找到租户入口」页 | `TenantEntryFilter.handleUnknownTenant` / `isPagePath` | `ApiIntegrationTest.platformEndpointsAndTenantEntryResolution`、`spaRoutesServeIndexHtmlForHostAndPathEntries`；E2E 未知租户 |
| **I-22** | SPA 回退直接返回 `static/index.html` 资源，不用 `forward:`；`/`、`/login`、`/app` 在平台、Host、路径入口下都返回 200 `text/html` | `SpaController` | `ApiIntegrationTest.spaRoutesServeIndexHtmlForHostAndPathEntries`（含 `/t/shop-a/`、`/t/shop-a`、`/t/shop-b/login`、`/t/shop-c/app`） |

## C. 配置与前端安全

| 编号 | 不变量 | 强制位置 | 自动化验证 |
|---|---|---|---|
| **I-23** | 租户配置（`brand_config`、`schema`）里只有注册表 ID、受控枚举、受控格式的文本与颜色；**永远没有**自定义 JS / HTML / CSS / `className` / 未白名单的 URL | `BrandConfigValidator`（`#RRGGBB`、`buttonShape`、`loginMethods`、长度、ID 形状）；`PageSchemaValidator`（白名单）；`AGENTS.md` §2.3 | `BrandConfigValidatorTest`（4）、`PageSchemaValidatorTest`（9） |
| **I-24** | 页面 Schema 结构限制：顶层只允许 `version`（必须为数字 1）与 `blocks`（1~20 个）；区块只允许 `id/type/variant/props`；`id` 唯一且匹配 `^[a-z0-9][a-z0-9_-]{0,39}$`；`type` 必须在 `BlockCatalog`；`variant` 必须属于该 type 的已登记变体；`props` 及其嵌套对象不允许未知字段；所有文本禁止控制字符并满足长度上限；`href` 仅允许 `https://…`、`/…`（非 `//`）、`#…` 且不能含空白，长度 1~200 | `PageSchemaValidator` + `BlockCatalog` | `PageSchemaValidatorTest`；`ApiIntegrationTest.landingPageSchemaIsServedPerTenant` |
| **I-25** | 前端对 `brand-config` 与页面 Schema 做镜像 zod 校验（`strictObject` + 同样的长度/数量/链接规则），校验失败不渲染脏数据 | `lib/schemas.ts`、`lib/api.ts`（`brandConfigSchema.parse`、`pageSchemaSchema.safeParse`） | `npm run build`（类型）+ E2E 正常渲染路径；不通过时落地页显示「落地页加载失败」 |
| **I-26** | 配置非法时应用**启动失败**（fail fast），不把脏配置带进运行期 | `DemoSeeder.run` 先校验 `brand_config` 与种子页面，再播种 | 启动日志；改坏 `seed/pages/*.json` 或 `brand_config` 重启即可验证（恢复后重启） |
| **I-27** | 前端渲染租户内容不执行 HTML/脚本：文本走 React 文本节点；无 `dangerouslySetInnerHTML`；`href` 由 `SmartLink` 处理（站内 `/` → React Router，`#` → 锚点，`https://` → `target=_blank rel=noreferrer`）；租户值不进入 `className` / `style` | `registry/blocks.tsx`、`registry/BlockRenderer.tsx`、`registry/loginTemplates.tsx`、`components/auth/LoginForm.tsx` | 代码评审 + `grep -rn dangerouslySetInnerHTML frontend/src` 应为空 |
| **I-28** | 单个区块渲染异常不影响其它区块（错误边界隔离） | `BlockRenderer.tsx` 的 `BlockErrorBoundary` | 代码评审 / 手工注入异常验证 |
| **I-29** | 主题只通过 `<html data-theme data-button>` 与 `--brand-*` 变量生效：主题包样式全部限定在 `html[data-theme="<id>"]`；组件变体通过 `[data-button]` 改 CSS 变量；租户页面颜色只用语义令牌（无硬编码品牌色）；`body` 无颜色过渡 | `lib/theme.ts`、`index.css`、`themes/default.css`、`themes/ink.css` | E2E 计算样式断言（A 主色 `rgb(124,58,237)`、圆角、C 主按钮 `rgb(255,122,47)` / 文字 `rgb(28,25,23)` / 暗色背景等） |
| **I-30** | 未知 `themePack` / `loginTemplate` 回退到 `default` / `split`；`buttonShape` 与 `loginMethods` 非法值在服务端校验阶段即被拒绝 | `lib/theme.ts`、`registry/loginTemplates.tsx`、`BrandConfigValidator` | `BrandConfigValidatorTest`；E2E 渲染 |
| **I-31** | 从 21st.dev / shadcn 等外部来源复制的组件已改成语义令牌，并在 `docs/components.md` 登记来源与 License | `docs/components.md` | 代码评审 / 合入清单 |

## D. 手工验证片段

```bash
# 1) 无租户上下文：应用账号看不到、写不进任何业务行（应为 0 / 报错或 0 行受影响）
PGPASSWORD=saas_app_dev_password psql -h localhost -p 55432 -U saas_app -d saas_base \
  -c "select count(*) from users;" -c "select count(*) from bookings;" -c "select count(*) from tenant_pages;"

# 2) 角色属性：两个角色都必须是 nobypassrls、非 superuser；users/bookings/tenant_pages 的属主必须是 saas_owner
psql -h localhost -p 55432 -U postgres -d saas_base -c \
  "select rolname, rolsuper, rolbypassrls from pg_roles where rolname in ('saas_owner','saas_app');" \
  -c "select tablename, tableowner, rowsecurity from pg_tables where schemaname='public';"

# 3) RLS 策略：三张业务表都应有 ENABLE + FORCE 与 *_tenant_isolation 策略
psql -h localhost -p 55432 -U postgres -d saas_base -c \
  "select relname, relrowsecurity, relforcerowsecurity from pg_class where relname in ('users','bookings','tenant_pages');" \
  -c "select tablename, policyname, qual, with_check from pg_policies where schemaname='public';"

# 4) 跨租户 HTTP：A 店 Token 读 B 店预约 -> 404；拿 A 店 Token 访问 B 店入口 -> 401；B 店未开启验证码 -> 403
TOKEN_A=$(curl -s http://localhost:8080/t/shop-a/api/auth/login -H 'Content-Type: application/json' \
  -d '{"loginType":"password","account":"zhang@demo.local","password":"demo1234"}' | sed -E 's/.*"token":"([^"]+)".*/\1/')
curl -s -o /dev/null -w "A token -> A booking#3 : %{http_code}\n" -H "Authorization: Bearer $TOKEN_A" http://localhost:8080/t/shop-a/api/bookings/3
curl -s -o /dev/null -w "A token -> B entry /me  : %{http_code}\n" -H "Authorization: Bearer $TOKEN_A" http://localhost:8080/t/shop-b/api/me
curl -s -w "\nB send-code status: %{http_code}\n" http://localhost:8080/t/shop-b/api/auth/send-code -H 'Content-Type: application/json' -d '{"phone":"13800000001"}'

# 5) 未知租户：API 404 JSON，页面路由 200 HTML（由前端显示错误页），其它路径 404
curl -s -o /dev/null -w "/t/nope/            : %{http_code} %{content_type}\n" http://localhost:8080/t/nope/
curl -s -w "\n" http://localhost:8080/t/nope/api/brand-config
curl -s -o /dev/null -w "nope.localhost/other: %{http_code} %{content_type}\n" -H "Host: nope.localhost:8080" http://localhost:8080/other

# 6) 主库种子基线（postgres 超级用户）
psql -h localhost -p 55432 -U postgres -d saas_base -At -c \
  "select 'users='||count(*) from users union all select 'bookings='||count(*) from bookings union all select 'pages='||count(*) from tenant_pages;"
# 期望：users=5, bookings=6, pages=3
```

> Windows PowerShell 下 `curl` 是 `Invoke-WebRequest` 的别名；以上片段适用于 bash / Git Bash / WSL，或使用 `curl.exe`。E2E 夹具 `%LOCALAPPDATA%\Temp\opencode\saas-e2e\e2e.mjs` 用 Node 内置 WebSocket 直连 Chrome CDP，不依赖这些 shell 差异。

---

## E. 威胁模型与防线映射

| 攻击 / 故障场景 | 会被哪层拦住 | 最终表现 |
|---|---|---|
| 请求体 / 查询参数塞 `tenantId=2` | DTO 不读取该字段；`TenantContext` 只信入口 attribute | 无效；仍按入口租户处理 |
| 用 A 店 Token 访问 B 店入口 | `JwtAuthFilter` 校验 `tid == 入口租户 id` | 401「未登录或凭证无效」 |
| 篡改 / 伪造 / 过期 Token | Nimbus 验签 + 过期校验 | 401 |
| A 店用户读 B 店预约 `GET /api/bookings/3` | 应用层 `TenantTx` + RLS 都限定租户 1；查不到统一 404 | 404「预约不存在」 |
| 应用代码漏写 `WHERE tenant_id` | RLS `USING` 过滤 | 只返回本租户行（见 I-05 测试） |
| 应用代码漏包 `TenantTx`（无上下文） | RLS 策略 NULL 比较 | 0 行可见、写被拒（I-04） |
| 应用 SQL 故意写别家 `tenant_id` | RLS `WITH CHECK`；组合外键 | 报错或 0 行受影响（I-07） |
| 别家 `owner_user_id` 写进本店预约 | 组合外键 `(tenant_id, owner_user_id) → users(tenant_id, id)` | 数据库外键错误 |
| 应用账号被误配 BYPASSRLS / 成为表属主 | `00-bootstrap.sql` 幂等纠正；`FORCE RLS` 即使属主也生效 | 测试 `appRoleCannotBypassRlsAndIsNotTableOwner` 失败；RLS 仍生效 |
| 连接池复用上一个请求的租户设置 | `set_config(..., true)` 事务局部 | 事务结束失效（I-06） |
| 同名邮箱跨租户撞库 / 登录串店 | 唯一键带 `tenant_id`；登录查询限定当前租户；统一错误文案 | A 店密码登不进 B 店；B 店可注册同名邮箱 |
| 注册第 N+1 人 / 第 N+1 条预约 | 服务端事务内限额检查 | 403；数据不变 |
| 前端隐藏的验证码登录被直接调用 | 服务端 `allowsMethod` 检查 | 403「本店未开启该登录方式」 |
| 租户配置注入 `<script>` / `onerror` / `javascript:` | 后端白名单 + zod 镜像 + React 文本转义 + `href` 协议白名单 + `SmartLink` | 配置校验 400/启动失败；即使到达前端也只作为文本渲染，`javascript:` 链接被拒 |
| 租户在 `className` / `style` 里塞任意 CSS | 配置结构里没有这些字段；`strictObject` 拒绝未知字段 | 校验失败 |
| 未知租户页面 / API 探测 | 未知租户 API 404；页面只给 SPA 外壳且 `brand-config` 仍 404 | 浏览器看到「未找到租户入口」；不触达任何租户数据 |
| 路径入口 SPA 回退死循环 | `SpaController` 直接写回资源 | 所有入口 200；`ApiIntegrationTest` order 11 覆盖 |
| 单个区块数据/渲染异常拖垮整页 | `BlockErrorBoundary` | 该区块显示占位提示，其余正常 |
| 错误响应泄露堆栈 / 内部信息 | `GlobalExceptionHandler` + `server.error.*: never` | 只返回统一 `{"error":"..."}` |

---

## F. 反模式（出现即打回）

- ❌ 在 Controller / Service 里从 `request.getParameter("tenantId")`、请求体、Header（除入口解析用的 `Host`）取租户。
- ❌ 新增业务表不写 RLS / 只 `ENABLE` 不 `FORCE` / 给 `saas_app` 授权表属主或 `BYPASSRLS`。
- ❌ 脱离 `TenantTx` 直接用 `JdbcClient` 查 `users` / `bookings` / `tenant_pages`；或把 `set_config` 写成非事务局部（第三个参数不是 `true`）。
- ❌ 跨租户返回 403「无权访问」或「该预约属于其他租户」——泄露存在性；必须统一 404。
- ❌ 在 `tenants.brand_config` / `tenant_pages.schema` 里加自由 HTML、脚本、任意 CSS、任意 `className`、`javascript:` / `data:` 链接或未登记的主题/模板/区块 ID。
- ❌ 只改前端 zod 或只改后端校验器另一端；新增区块不同步 `BlockCatalog` / `PageSchemaValidator` / `schemas.ts` / `blocks.tsx` / `docs/catalog.md` / 测试。
- ❌ 在租户页面组件里硬编码 `#7C3AED`、`#2563EB`、`#FF7A2F` 等品牌色，或绕过语义令牌直接写 Tailwind 色板（`bg-violet-600`）。
- ❌ 把 `SpaController` 改回 `forward:/index.html`；新增页面路由不改 `isPagePath` / `SpaController` / `App.tsx` 三处。
- ❌ 给 `body` 加 `background-color` / `color` 的 transition（暗色租户首屏闪亮色）。
- ❌ 修改已应用的 Flyway 迁移文件（校验和会变）；或在迁移里使用 Flyway `${...}` 占位符。
- ❌ 把外部组件原样复制进来（硬编码色、默认色板、无 License 登记、`dangerouslySetInnerHTML`）。
- ❌ 修改旧 demo `../saas-tenant-demo`；或把 E2E 写入留在主库 `saas_base`。
