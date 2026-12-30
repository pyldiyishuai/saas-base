# ADR-0006：租户入口解析（路径优先 + Host）与 SPA 回退直接写回资源

- **状态**：已采纳（2026-12）；未知租户页面处理于 2026-12 调整（见「决策 4」）
- **相关**：`backend/.../tenancy/TenantEntryFilter.java`、`web/SpaController.java`、`frontend/src/lib/tenant.ts`、`frontend/src/App.tsx`、`frontend/src/main.tsx`、`ApiIntegrationTest.spaRoutesServeIndexHtmlForHostAndPathEntries`

## 背景

同一个后端要服务多家租户，浏览器请求必须能以**可靠、不可伪造**的方式告诉后端「这次访问的是哪家店」：
- 生产形态通常是子域名（`shop-a.example.com`）或路径前缀（`/t/shop-a/`）；
- 本地 `*.localhost` 在多数系统直接解析到 127.0.0.1，但并非所有环境（CI、部分 Windows 配置、移动端调试）都方便用子域名，因此需要路径入口作为等价方案；
- 还需要一个不带租户的「平台」入口（裸 `localhost`）展示导览页；
- SPA 有 `/`、`/login`、`/app` 等前端路由，直接刷新或路径入口访问时后端要返回 `index.html`。

开发中曾把 `SpaController` 写成 `return "forward:/index.html"`，结果路径入口（`/t/shop-a/login`）访问时出现 `StackOverflowError`。

## 决策

1. **入口解析在 `TenantEntryFilter`（`OncePerRequestFilter`，`@Order(HIGHEST_PRECEDENCE + 20)`），先于 Spring Security**：
   - **路径入口优先**：`^/t/([A-Za-z0-9_-]+)(/.*)?$` → `slug` 规范化为小写去空白 → 查 `tenants`；命中则把 `/t/<slug>` 存入 `prefix`，用 `PrefixStrippedRequest` 包装请求（覆盖 `getRequestURI()/getServletPath()/getRequestURL()`，保留 query string、method、headers、attributes），使后续 Security 与 Controller 只看到 `/api/...`、`/login` 等规范路径。`/t/shop-a`（无尾斜杠）strippedPath = `/`。
   - **Host 入口**：没有路径入口时，取 `Host` 头去掉端口，要求是 `{slug}.{app.tenancy.base-domain}` 的单级子域名（`localhost` 为 base-domain；IPv6 字面量不解析）；`slug` 匹配 `^[a-z0-9][a-z0-9_-]{0,39}$` 后查 `tenants`。
   - **平台（无入口）**：裸 `localhost` / `127.0.0.1`；只允许 `/api/platform/**`、`/api/health`、`/api/catalog` 与页面/静态资源；其余 `/api/**` 直接 404 JSON。
   - 命中后写 request attribute：`TenantContext.ATTR_TENANT`（`Tenant`）、`ATTR_ENTRY`（`path`/`host`）；**`tenant_id` 只从这里来**。
2. **前端入口解析镜像**（`src/lib/tenant.ts` 的 `resolveEntry()`）：
   - 路径入口：`kind='path'`、`slug`、`basename='/t/<slug>'`、`apiBase='/t/<slug>'`（大小写/尾斜杠规范化，与后端一致）；
   - Host 入口：`kind='host'`、`slug`、`basename=''`、`apiBase=''`；
   - 否则：`kind='platform'`。
   - `BrowserRouter` 使用 `basename`；`apiBase` 拼在所有 API 请求前；Token 键 `saas-base.token.<slug>` 按 slug 隔离。
3. **SPA 回退直接写回资源**：
   ```java
   @GetMapping({"/", "/login", "/app"})
   public ResponseEntity<Resource> index() { ... new ClassPathResource("static/index.html") ... }
   ```
   返回 `text/html;charset=UTF-8`、`Cache-Control: no-cache`。**禁止 `forward:/index.html`**：路径入口请求被 `PrefixStrippedRequest` 包装后 `getRequestURI()` 恒为 stripped 路径（如 `/login`），Servlet forward 新 dispatch 再次命中 `@GetMapping("/login")` → 无限递归 `StackOverflowError`。直接写回资源不产生新的 dispatch。
4. **未知 / 非法租户的页面放行（2026-12 调整）**：
   - 原始实现：未知 slug 的所有请求（包括 `GET /t/nope/`）都返回 404 JSON，浏览器直接看到一坨 JSON。
   - 调整后：`TenantEntryFilter.handleUnknownTenant` 对页面路由 `/`、`/login`、`/app`（路径入口已规范化后的路径）**放行 SPA 外壳**（路径入口仍剥离前缀；不写租户 attribute，不触碰租户数据表），由前端 `TenantApp` 请求 `brand-config` 得到 404 后显示 React 错误页「未找到租户入口」+「返回平台导览」。
   - **所有 `/api/**` 与非页面路径维持 404 JSON**「未找到租户入口：{slug}」，`Cache-Control: no-store`。
   - 这是「浏览器体验」与「API 语义」的折中：页面路由的状态码是 200（SPA 外壳是静态资源），真实的 404 语义由随后的 `/api/brand-config` 承担；安全上不放行任何租户数据（未知 slug 不在 `tenants` 中，没有租户上下文）。
5. **新增页面路由三处同步**：`TenantEntryFilter.isPagePath`、`SpaController` 的 `@GetMapping`、`frontend/src/App.tsx` 的 `<Route>`。

## 后果

**正面**
- Host 与路径入口等价可用：`http://shop-a.localhost:8080/` 与 `http://localhost:8080/t/shop-a/` 渲染同一家店；路径入口下所有链接与 API 自动带 `/t/shop-a` 前缀（React Router basename + `apiBase`），刷新任意页面路由都可用。
- 入口决定租户，不可通过请求体/查询参数伪造；路径入口优先级高于 Host（`/t/shop-b/...` 即使 Host 是 `shop-a.localhost` 也按 B 处理）。
- 未知租户的浏览器体验是正常的产品错误页，而不是原始 JSON；API 仍是 404 JSON（curl/测试/爬虫看到的语义正确）。
- SPA 回退简单健壮，无 forward 递归。

**代价 / 约束**
- `PrefixStrippedRequest` 是自定义 `HttpServletRequestWrapper`，需要覆盖 `getRequestURI`、`getServletPath`、`getRequestURL`（并处理 contextPath），维护时注意与 Spring Security 的 `RequestMatcher` 配合（已在 `ApiIntegrationTest` 路径入口用例覆盖）。
- 路径入口下页面 URL 带 `/t/<slug>` 前缀；`<Link to="/">` 渲染为 `/t/<slug>`（无尾斜杠）——测试与 E2E 需接受两种写法。
- 前端 `resolveEntry()` 与后端 `TenantEntryFilter` 必须保持同一套规范化规则（小写、slug 正则、尾斜杠），改动一处要同步另一处。
- 非页面路径的 Host 入口 404 仍是 JSON（按设计）。

## 被否决的选项

| 选项 | 否决原因 |
|---|---|
| 只支持 Host 子域名 | 本地/CI/移动调试不便；`*.localhost` 并非处处可用；难以在单一 URL 下演示多家店 |
| 只支持路径入口 | 丢失「生产用子域名、每店独立域名感」的形态；无法演示自定义域名演进方向 |
| 通过查询参数 `?tenant=shop-a` 指定租户 | 易被伪造/分享链接带错；与「入口决定租户」冲突；缓存与 SEO 不友好 |
| `SpaController` 用 `forward:/index.html` | 路径入口下 `PrefixStrippedRequest` 导致无限递归 `StackOverflowError`（已踩坑） |
| 未知租户统统 404 JSON | 浏览器直接显示 JSON，体验差；改为页面路由给 SPA 外壳 + 前端错误页，API 维持 404 JSON |
| 把未知租户页面也返回 404 状态码 + HTML 外壳 | 需要自定义 ErrorController 写 HTML 且 `fetch`/测试要特殊处理；当前实现用 `brand-config` 的 404 驱动前端错误页更简单，语义由 API 承担 |
| 后端做 SPA 路由（Thymeleaf 等） | 与 React 前端重复；SPA 只需要 `index.html` |
