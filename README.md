# saas-base · 多租户 SaaS 基座

> **入口决定租户，配置决定外观与页面，凭证决定身份，`tid` + PostgreSQL RLS 决定数据边界。**

`saas-base` 是继 `saas-tenant-demo`（Python + SQLite 教学 demo）之后新建的**长期演进基座**：
Java 21 + Spring Boot 4 + PostgreSQL 16（共享库共享表 + 行级安全 RLS）做后端隔离，
React 19 + Vite + Tailwind v4 + shadcn/ui 风格组件做前端，把「主题包 / 设计令牌 / 登录模板 / 组件变体 / 首页区块 Schema」做成**注册表驱动的白名单定制**——
租户可以换得很细，但永远写不进一行可执行代码。

旧 demo 仍在 `../saas-tenant-demo`（端口 8000）独立运行，本仓库不依赖也不修改它。

- 开发规则与硬约束：**先读 [`AGENTS.md`](./AGENTS.md)**
- 架构 / 不变量 / 配置 Schema / 目录 / 组件来源 / ADR：见 [`docs/`](./docs/)（地图在文末）

---

## 1. 快速开始

环境：Windows + PowerShell 5.1（脚本纯 ASCII），便携工具链由 `scripts/env.ps1` 加载
（JDK 21、Maven 3.9.16、Node 22、PostgreSQL 16.4）。数据库端口 **55432**，后端端口 **8080**。

```powershell
# 在仓库根目录（本 README 所在目录）执行
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass -Force
. .\scripts\env.ps1

# 1) 数据库：首次初始化（initdb + db/00-bootstrap.sql，幂等），之后只需 start
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\db.ps1 init
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\db.ps1 status

# 2) 首次克隆后安装前端依赖（node_modules 不入库）
Push-Location .\frontend; npm ci; Pop-Location   # 国内网络可加 --registry=https://registry.npmmirror.com

# 3) 构建前端（写入 backend/src/main/resources/static）并打包后端 jar
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\app.ps1 build

# 4) 启动 / 重启 / 状态 / 停止（日志：backend\target\app.log）
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\app.ps1 start
powershell -NoProfile -ExecutionPolicy Bypass -File .\scripts\app.ps1 status
```

打开 **<http://localhost:8080/>** 进入平台导览页。

> 三个入口：
> 子域名 `http://shop-a.localhost:8080/`（`*.localhost` 在多数系统直接解析到 127.0.0.1），
> 或路径入口 `http://localhost:8080/t/shop-a/`（两者等价；路径入口优先级更高）。
> 若需要前端热更新：`cd frontend; npm run dev` → `http://shop-a.localhost:5173/`（Vite 代理 `/api` 与 `/t/<slug>/api` 到 8080，`changeOrigin:false` 保留 Host）。

`scripts/app.ps1` 用 WMI 启动后端（脱离当前 shell 会话，关掉终端也不会停）；
`scripts/db.ps1` 同理启动 PostgreSQL。`scripts/app.ps1 build` = `npm run build` + `mvn -DskipTests package`。

> 仓库内保留了一份前端构建产物 `backend/src/main/resources/static/`（Vite 输出，约 0.7 MB），
> 因此克隆后 `mvn test`、打包、启动无需先装 Node 依赖；改动前端后请重新 `npm run build` 或 `scripts/app.ps1 build` 生成新产物。
> `node_modules`、`backend/target`、日志不入库。

---

## 2. 三个演示租户

| 租户 | 入口 | 主题包 / 登录模板 / 按钮 | 登录方式 | 套餐限额 | 令牌（primary / bg / fg / onPrimary） |
|---|---|---|---|---|---|
| **A 理发店**（id=1） | <http://shop-a.localhost:8080/> · `/t/shop-a/` | `default` / `split` / `rounded` | 验证码 + 密码 | 专业版 20 人 / 500 条 | `#7C3AED` / `#FBFAFF` / `#17112B` / `#FFFFFF` |
| **B 健身房**（id=2） | <http://shop-b.localhost:8080/> · `/t/shop-b/` | `default` / `split` / `pill` | 仅密码 | 免费版 3 人 / 3 条 | `#2563EB` / `#F8FAFF` / `#0F172A` / `#FFFFFF` |
| **C 咖啡**（id=3） | <http://shop-c.localhost:8080/> · `/t/shop-c/` | `ink` / `editorial` / `pill` | 密码 + 验证码 | 专业版 50 人 / 2000 条 | `#FF7A2F` / `#0C0A09` / `#F5F1EA` / `#1C1917` |

三家共用同一份代码、同一套表、同一个渲染引擎；差异全部来自 `tenants.brand_config` 与 `tenant_pages.schema`。
A、B 共用 `default` 主题包（换令牌、文案、登录方式、按钮形状、首页区块 Schema），C 用 `ink` 主题包 + `editorial` 登录模板。

### 演示账号（验证码固定 `123456`，点「获取验证码」会自动填入）

| 租户 | 姓名 | 邮箱 | 手机号 | 密码 | 角色 |
|---|---|---|---|---|---|
| A 理发店 | 张伟 | `zhang@demo.local` | 13800000001 | `demo1234` | owner |
| A 理发店 | 李娜 | `li@demo.local` | 13800000002 | `demo1234` | member |
| B 健身房 | 张伟 | **`zhang@demo.local`** | 13800000001 | **`gym5678`** | owner |
| B 健身房 | 王芳 | `wang@demo.local` | 13800000002 | `gym5678` | member |
| C 咖啡 | 陈默 | `chen@demo.local` | 13800000003 | `coffee123` | owner |

> A、B 各有一个 `zhang@demo.local`：`UNIQUE (tenant_id, email)` 让同名邮箱互不相通，密码也不同。
> 演示账号明文只出现在 `DemoSeedData`（导览页展示用）；库内存的是 Argon2id 哈希。

种子预约 id 固定：A = `#1 #2`，B = `#3 #4`，C = `#5 #6`；每个租户的「越权测试」预填的是别家 id（A→3、B→1、C→1）。
干净主库固定为 **5 用户 / 6 预约 / 3 页面**。

---

## 3. 建议体验顺序（也是 E2E 覆盖的路径）

1. **导览页 `http://localhost:8080/`**：展示三个租户的入口、演示账号、`/api/catalog` 区块目录、隔离说明与越权 curl 示例。
2. **A 店落地页**：`default` 主题 + 紫色令牌 + 中等圆角；`hero@split` + `stats@row` + `features@grid` + `pricing@cards` + `testimonials@cards` + `cta@banner` + `footer@simple`。
   登录页是 `split` 模板（左品牌面板 + 右表单），可用演示账号一键填入；登录后进入 `/app` 工作台。
3. **越权探测**：工作台「越权探测」预填 `3`（B 店的预约），用 A 店 Token 请求 `GET /api/bookings/3` → **404「预约不存在」**。
   同一 Token 请求 `/api/bookings/1` → 200 自己的预约；新建预约超出 500 条才会 403（A 店不会触发）。
4. **B 店**：同一 `default` 主题包但 `buttonShape=pill`、蓝色令牌、`hero@centered`；登录页**没有**验证码切换（`loginMethods=["password"]`，直接调 `send-code` 也是 403）。
   免费版上限 3 人 / 3 条：注册第 4 人 → 403「本店成员名额已满」；新建第 4 条预约 → 403「预约数量已达套餐上限」且列表仍为 3 条。
5. **C 店**：`ink` 主题（近直角、衬线大标题、纸张噪点、熔岩橙）+ `editorial` 登录页 + `onPrimary=#1C1917` 深色主按钮文字；首页完全不同的区块组合（`hero@editorial`、`menu@list`、`testimonials@quotes`、`cta@boxed`、`footer@columns`）。
6. **路径入口**：`http://localhost:8080/t/shop-a/`、`/t/shop-c/login`、`/t/shop-a/app`（未登录会重定向到 `/t/shop-a/login`）；所有请求前缀自动切换为 `/t/<slug>/api/...`。
7. **未知租户**：`http://localhost:8080/t/nope/` 或 `http://nope.localhost:8080/login` 会显示前端 React 错误页「未找到租户入口」（不是一坨原始 JSON）；但它背后的 `/t/nope/api/brand-config` 仍是 404 JSON。
8. **移动端 390px**：A / C 落地页、C 登录页无横向溢出。
9. **旧 demo**：<http://localhost:8000/> 仍可用，风格与实现独立。

---

## 4. 这个基座回答了什么

| 问题 | 做法 | 看哪里 |
|---|---|---|
| 入口如何认出租户？ | `TenantEntryFilter`：`/t/{slug}` 优先，否则 Host `{slug}.<base-domain>`；裸 localhost 为平台；路径入口剥前缀 | `backend/.../tenancy/TenantEntryFilter.java`、`frontend/src/lib/tenant.ts` |
| 数据隔离靠什么兜底？ | 两层：应用层 `TenantTx`（`SET LOCAL` 语义）+ 数据库 `ENABLE/FORCE RLS`；应用账号 `saas_app` 非属主、`NOBYPASSRLS` | `V1__schema.sql`、`TenantTx.java`、`TenancyRlsIntegrationTest.java` |
| 跨租户访问返回什么？ | 一律 404（不泄露别家是否存在）；Token 的 `tid` 与入口不一致直接 401 | `BookingService.java`、`JwtAuthFilter.java` |
| 配置能改多细？ | 五层：主题包 / 令牌 / 登录模板 / 组件变体 / 首页区块 Schema；全部是注册表 ID 与受控值 | `docs/config-schema.md`、`docs/catalog.md` |
| 租户配置会不会变成 XSS？ | 后端 `BrandConfigValidator` + `PageSchemaValidator` 白名单；前端 zod 镜像校验；React 文本转义；`href` 协议白名单；`SmartLink` | `docs/invariants.md` §配置安全 |
| 首页怎么搭？ | 页面是 JSON 区块树（`version:1, blocks:[...]`），由注册表渲染器按 `type` + `variant` 渲染；8 种区块 17 个变体 | `frontend/src/registry/blocks.tsx`、`seed/pages/*.json` |
| 主题如何落到 DOM？ | `applyTheme()` 写 `<html data-theme data-button>` + `--brand-*` 变量 → `@theme inline` → Tailwind 语义类 | `frontend/src/lib/theme.ts`、`src/index.css`、`src/themes/*.css` |
| 为什么不用 JPA / 不用 `forward:`？ | 见 ADR | `docs/adr/` |

---

## 5. How-to

### 5.1 给租户换主题 / 令牌 / 登录模板 / 按钮（不改代码）

配置都在 `tenants.brand_config`（JSONB）。示例（在 `saas_base` 上以超级用户或 `saas_owner` 执行）：

```sql
UPDATE tenants
SET brand_config = jsonb_set(
      jsonb_set(brand_config, '{themePack}', '"ink"'),
      '{buttonShape}', '"pill"')
WHERE slug = 'shop-a';
```

- 登录后重启不是必须的：`/api/brand-config` 每次从 `tenants` 读 `brand_config`（`TenantDirectory`），刷新页面即生效。
- 可选值以 `docs/catalog.md` 为准；`tokens` 只能 `#RRGGBB`；`loginMethods` 非空且 ⊆ `{password, phone_code}`。
- 写完可重启后端触发 `DemoSeeder` 的 fail-fast 校验，确认配置合法。**不要把租户的独有值写进前端代码**。

### 5.2 新增 / 修改首页区块 Schema

1. 改 `backend/src/main/resources/seed/pages/<slug>.json`（或直接 `UPDATE tenant_pages SET schema = $json$...$json$::jsonb WHERE tenant_id = 1 AND page_key = 'home';`）。
2. 重启后端：`DemoSeeder` 会用 `PageSchemaValidator` 校验，非法则启动失败并给出原因；合法则 upsert 进 `tenant_pages`（每次启动都会覆盖种子页面）。
3. 刷新落地页即可看到新布局。规则与可用变体见 `docs/config-schema.md` 与 `docs/catalog.md`（例如最多 20 个区块、id 唯一、`href` 只允许 `https://`、`/`（非 `//`）、`#`）。
4. 前端拿到 `GET /api/pages/home` 后还会用 zod 再校验一次；失败会显示「落地页加载失败」而不是渲染脏数据。

### 5.3 新增一个区块或变体（需要改代码）

按 `AGENTS.md` §2.3 的**五处同步**：`BlockCatalog.java` → `PageSchemaValidator.java` → `src/lib/schemas.ts` → `src/registry/blocks.tsx` → `docs/catalog.md` + 测试。
渲染函数只能用语义令牌；链接用 `SmartLink`（自动处理路径入口 basename、`#` 锚点、`https://` 外链）。
改完运行 `mvn test`、`npm run build`。

### 5.4 新增主题包 / 登录模板

- **主题包**：新建 `frontend/src/themes/<id>.css`（所有选择器以 `html[data-theme="<id>"]` 限定，只放令牌预设与视觉风格，不写死品牌色）→ 在 `src/index.css` `@import` → 在 `src/registry/themes.ts` 的 `THEME_PACKS` 登记 → 在 `src/lib/theme.ts` 的 `KNOWN_THEME_PACKS` 加入 → 更新后端 `PublicController.catalog()` 的 `themePacks`、`docs/catalog.md`。
- **登录模板**：在 `frontend/src/registry/loginTemplates.tsx` 写模板（共用 `LoginForm`，模板只决定版式与文案位置）→ 登记进 `LOGIN_TEMPLATES` → 更新 `PublicController.catalog()`、`docs/catalog.md`。
- 主题包、登录模板、按钮形状三者**可以自由混搭**（推荐搭配只是推荐）。

### 5.5 新增一个租户

最小步骤（Pool 模式）：

1. 在 `tenants` 插入一行（`slug` 唯一、`brand_config` 完整）。例如：

   ```sql
   INSERT INTO tenants (slug, name, plan, max_members, max_bookings, brand_config)
   VALUES ('shop-d', 'D 花店', '专业版', 30, 800,
           $json$ { "displayName": "D 花店", "logoText": "D", "welcomeText": "把今天包成一束花", "subText": "", "footerNote": "D 花店", "themePack": "default", "loginTemplate": "split", "buttonShape": "pill", "loginMethods": ["password"], "tokens": { "primary": "#059669", "background": "#F7FEFB", "foreground": "#0B1F17" } } $json$::jsonb);
   ```

2. 准备首页 Schema。演示种子开启时（默认 `app.demo.seed-on-startup=true`），`DemoSeeder` 会遍历**所有**租户，强制读取并校验 `seed/pages/<slug>.json`（缺文件会启动失败「缺少种子页面文件」），所以需要新建 `backend/src/main/resources/seed/pages/shop-d.json`（可复制现有文件改内容，并经 `PageSchemaValidator` 校验）；`DemoSeedData` 里没有 `shop-d` 时不会创建用户/预约，只 upsert 首页 Schema（要演示账号就在 `DemoSeedData.USERS/BOOKINGS` 加条目后重新打包）。不想走种子时把 `seed-on-startup` 设为 `false`，再用 SQL 写入 `tenant_pages (tenant_id, page_key='home', schema)`。
3. 重启后端（`app.ps1 restart`）做 fail-fast 校验，然后访问 `http://shop-d.localhost:8080/` 或 `http://localhost:8080/t/shop-d/`。无需改代码，也无需改表结构。
4. 生产化时租户开通应做成受鉴权的平台管理接口（当前没有，只有 SQL/种子）；新租户业务数据同样必须走 `TenantTx`，每张新业务表都要 RLS（见 `AGENTS.md` §2.1/§2.2）。

### 5.6 接入 21st.dev 组件

见 `docs/components.md`：复制进 `src/components/` 后必须改成语义令牌变量、登记来源 URL / 作者 / License / 改动说明；License 不明确的不要合入。

---

## 6. 测试与验证

```powershell
# 后端：32 个测试（单元 + 集成 + 数据库 RLS；需 PostgreSQL 55432 运行；只 clean 测试库 saas_base_test）
& mvn -f .\backend\pom.xml test

# 前端：类型检查 + 构建
Push-Location .\frontend; npm run build; Pop-Location
```

后端测试构成：

| 测试类 | 数量 | 覆盖 |
|---|---|---|
| `ApiIntegrationTest` | 11 | 经过真实 Spring 上下文 + MockMvc 的 HTTP 行为：入口解析、Host/路径入口、JWT 入口一致性、登录方式开关、同名邮箱、限额 403、跨租户 404、Token 篡改 401、请求体注入 `tenant_id` 无效、错误格式、SPA 路由 |
| `TenancyRlsIntegrationTest` | 7 | 绕过 HTTP 直接用 `saas_app` 账号：无 `app.tenant_id` 零可见零可写、跨租户 INSERT/UPDATE 被 RLS 拒绝、组合外键、`tenants` 只读、应用账号无 BYPASSRLS、`TenantTx` 隔离、种子完整性 |
| `BrandConfigValidatorTest` | 4 | 品牌配置白名单（颜色、按钮形状、登录方式、长度、ID 格式） |
| `PageSchemaValidatorTest` | 9 | 页面 Schema 白名单（未知字段、未知区块/变体、链接协议、数量上限、id 重复、控制字符等） |
| `SaasBaseApplicationTests` | 1 | 上下文可启动 |

浏览器端 E2E（无头 Chrome CDP，本地临时夹具，尚未入库；截图不入库）。
最新一次运行 **91 项全部通过**：三租户落地页/登录/工作台、主题令牌计算样式（含 A `rgb(124,58,237)`、C 主按钮 `rgb(255,122,47)` + 文字 `rgb(28,25,23)`）、
滚动后全部区块显现、B 店 3 人/3 条限额、跨租户 404、未知租户 React 错误页、路径入口、移动端无溢出。
它会往主库写数据（第三位用户、id=7/8 的预约），跑完要清理：

```sql
DELETE FROM bookings WHERE id > 6;
DELETE FROM users WHERE id > 5;
SELECT setval(pg_get_serial_sequence('bookings','id'), 6);
SELECT setval(pg_get_serial_sequence('users','id'), 5);
-- 校验：users = 5, bookings = 6, tenant_pages = 3
```

---

## 7. 目录结构

```
saas-base/
├─ AGENTS.md                     # 开发规则与硬约束（先读）
├─ README.md
├─ db/00-bootstrap.sql           # postgres 超级用户执行：角色 / 数据库 / 最小权限（幂等）
├─ scripts/
│  ├─ env.ps1                    # 加载便携 JDK/Maven/Node/PostgreSQL
│  ├─ db.ps1                     # init|start|stop|status|psql（端口 55432）
│  └─ app.ps1                    # build|start|stop|restart|status（端口 8080，WMI 启动）
├─ docs/                         # architecture / invariants / config-schema / catalog / components / adr
├─ backend/
│  ├─ pom.xml
│  └─ src/main/
│     ├─ java/com/saasbase/
│     │  ├─ tenancy/             # TenantEntryFilter、TenantContext、TenantTx、TenantDirectory、AuthContext
│     │  ├─ auth/                # AuthController/Service、JwtService、JwtAuthFilter、UserRepository
│     │  ├─ booking/             # BookingController/Service/Repository
│     │  ├─ brand/               # BrandConfig、BrandConfigValidator
│     │  ├─ page/                # BlockCatalog、PageSchemaValidator、PageRepository
│     │  ├─ platform/            # 平台导览演示接口（生产应移除）
│     │  ├─ seed/                # DemoSeeder、DemoSeedData、DemoPages
│     │  ├─ web/                 # PublicController、MeController、SpaController
│     │  ├─ config/              # SecurityConfig、AppProperties
│     │  └─ common/              # ApiException、GlobalExceptionHandler、ApiErrorController
│     └─ resources/
│        ├─ application.yml
│        ├─ db/migration/        # V1__schema.sql、V2__seed_tenants.sql
│        ├─ seed/pages/          # shop-a.json / shop-b.json / shop-c.json（首页区块 Schema）
│        └─ static/              # 前端构建产物（Vite 输出）
└─ frontend/
   ├─ vite.config.ts             # 构建输出到后端 static；dev 代理保留 Host
   └─ src/
      ├─ main.tsx / App.tsx      # 入口解析、BrowserRouter basename、租户运行时、错误页
      ├─ pages/                  # LauncherPage（导览）/ TenantLandingPage / LoginPage / DashboardPage
      ├─ components/auth/LoginForm.tsx
      ├─ components/ui/          # shadcn/ui 风格基础组件（语义令牌）
      ├─ registry/               # themes.ts、loginTemplates.tsx、blocks.tsx、BlockRenderer.tsx
      ├─ themes/                 # default.css、ink.css（主题包）
      ├─ lib/                    # tenant / api / auth / schemas(zod) / theme / types
      ├─ index.css               # 令牌→语义色映射、@theme inline、工具类
      └─ runtime.tsx
```

主要依赖版本见 `backend/pom.xml` 与 `frontend/package.json`；摘要见 `AGENTS.md` §1。

---

## 8. 这是作品集基座，不是完整生产系统

已做到：真实 PostgreSQL RLS（两层隔离 + 测试证明）、Argon2id、Nimbus HS256 JWT、注册表白名单配置与双重校验、区块 Schema 渲染器、三租户差异化落地页/登录/工作台、Host 与路径两种入口、移动端适配。

刻意留白（生产前需要补）：

- 没有租户管理后台 / 配置写入 API（目前靠 SQL 与种子）；没有品牌配置编辑 UI 与区块可视化搭建器（`/api/catalog` 已是给未来搭建器准备的契约）。
- 只有 Pool 模式落地；Silo（独立库/独立 schema）只在路由与上下文层预留，未实现。
- 短信验证码固定 `123456` 且无频控/时效/一次性校验；没有邮箱验证、找回密码、刷新 Token。
- 没有限流、审计日志、租户枚举防护、CSP/安全响应头、HTTPS 与真实域名通配证书、自定义域名绑定。
- 没有 CI 流水线（测试与 E2E 目前本地跑）；E2E 夹具在临时目录，尚未入库。
- 演示接口 `/api/platform/demo-info`、种子账号明文只用于本地展示，部署公网前必须关闭/移除。

---

## 9. 文档地图

- [`AGENTS.md`](./AGENTS.md) — 开发规则、硬约束、命令、检查清单
- [`docs/architecture.md`](./docs/architecture.md) — 架构、请求生命周期、数据库、API、前端管线、Silo 预留
- [`docs/invariants.md`](./docs/invariants.md) — 不变量清单、强制位置、验证方式、威胁模型
- [`docs/config-schema.md`](./docs/config-schema.md) — `brand_config` 与页面 Schema 的字段与规则
- [`docs/catalog.md`](./docs/catalog.md) — 主题包 / 登录模板 / 按钮变体 / 区块目录（8 类 17 变体）
- [`docs/components.md`](./docs/components.md) — 组件与依赖来源、License 登记规则
- [`docs/adr/`](./docs/adr/README.md) — 架构决策记录索引
