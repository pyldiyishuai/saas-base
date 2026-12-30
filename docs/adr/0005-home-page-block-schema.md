# ADR-0005：首页 = JSON 区块 Schema + 注册表渲染器，前后端双重校验

- **状态**：已采纳（2026-12）
- **相关**：`backend/.../page/BlockCatalog.java`、`page/PageSchemaValidator.java`、`page/PageRepository.java`、`seed/pages/*.json`、`frontend/src/lib/schemas.ts`、`frontend/src/registry/blocks.tsx`、`frontend/src/registry/BlockRenderer.tsx`、`frontend/src/pages/TenantLandingPage.tsx`

## 背景

每个租户的首页是**对外落地页**（不是工作台），行业差异大：理发店有会员套餐 + 评价；健身房有团课表；咖啡店有菜单。如果用 React 写三家店的三个页面组件，新增租户/改布局都要改代码、发版；如果让租户写 HTML/Markdown，就无法白名单校验且容易 XSS。
需要一个「**页面是数据、渲染器是注册表**」的模型：租户只选已登记的区块与变体并填受控 props；布局组合自由，但代码永远在平台手里。

## 决策

1. **页面 Schema 是一棵 JSON 区块树**，存 `tenant_pages.schema`（JSONB，主键 `(tenant_id, page_key)`，当前 `page_key='home'`）：
   ```json
   { "version": 1, "blocks": [ { "id": "hero", "type": "hero", "variant": "split", "props": { ... } } ] }
   ```
   - 顶层只允许 `version=1` 与 `blocks`；`blocks` 1~20 个；区块只允许 `id/type/variant/props`；`id` 唯一且匹配 `^[a-z0-9][a-z0-9_-]{0,39}$`（同时是 DOM `id` 与 `#anchor` 目标）。
   - `type` 必须在 `BlockCatalog`；`variant` 必须显式写出并属于该 type 的已登记变体；`props` 及其嵌套对象**不允许未知字段**；文本禁止控制字符并带长度上限；`href` 只允许 `https://…`、`/…`（非 `//`）、`#…` 且无空白（长度 1~200）。
2. **区块目录**：8 种 type — `hero`（`split/centered/editorial`）、`stats`（`row/cards`）、`features`（`grid/list`）、`menu`（`list/cards`）、`pricing`（`cards/compact`）、`testimonials`（`cards/quotes`）、`cta`（`banner/boxed`）、`footer`（`simple/columns`），共 17 个变体。`BlockCatalog` 提供 type / variants / defaultVariant / props 元数据，并通过 `GET /api/catalog` 对外暴露（供导览页与未来搭建器使用）；`defaultVariant` 仅作建议，Schema 必须显式写 `variant`。
3. **后端权威校验**：`PageSchemaValidator.validate(JsonNode)` 与 `BlockCatalog` 配合，逐条校验上述规则，失败抛 `ApiException(400, "页面 Schema 不合法：…")`；`DemoSeeder` 启动时校验 `seed/pages/<slug>.json`，非法则应用启动失败（fail fast）；未来配置写入接口复用同一校验器。
4. **前端镜像校验**：`src/lib/schemas.ts` 用 zod 4 定义 `z.discriminatedUnion('type', …)` 的 `pageSchemaSchema`（`strictObject`、同样的长度/数量/href 规则），`fetchPage` 时 `safeParse`，失败显示「落地页加载失败」而非渲染脏数据。
5. **注册表渲染**：`src/registry/blocks.tsx` 的 `BLOCK_RENDERERS: Record<Block['type'], …>` 映射到渲染函数，函数内部按 `variant` 分支；Props 类型由 zod schema 推导，新增 type 时编译期强制补全。
   - 文本一律 React 文本节点（自动转义）；**禁止** `dangerouslySetInnerHTML`；渲染函数不接收租户的 `className`/`style`。
   - 链接统一走 `SmartLink`：`/` 开头（非 `//`）→ React Router `<Link>`（路径入口下自动带 basename）；`#` → 原样锚点；`https://` → `target="_blank" rel="noreferrer"`。
   - 每个区块由 `BlockRenderer` 包一层 `BlockErrorBoundary`（单区块异常只显示占位提示，不影响其它区块）和 `motion.section` 滚动入场（`whileInView`、`once: true`、`amount: 0.1`）。
6. **种子与多租户**：`backend/src/main/resources/seed/pages/shop-{a,b,c}.json` 各 7 个区块，三套完全不同的组合（见 `docs/catalog.md` §5.2）；启动时由 `DemoSeeder` 在 `TenantTx` 内 upsert 到 `tenant_pages`（种子租户每次启动覆盖首页 Schema；非种子租户不受影响）。
7. **`menu` 区块复用**：同一 type 通过 props 表达团课表（B）与咖啡菜单（C），说明 schema 的「行业无关、内容驱动」。
8. **新增区块/变体五处同步**：`BlockCatalog.java` → `PageSchemaValidator.java` → `src/lib/schemas.ts` → `src/registry/blocks.tsx` → `docs/catalog.md` + `PageSchemaValidatorTest`（必要时 `ApiIntegrationTest` 与种子页面）。

## 后果

**正面**
- 改首页布局 = 改一份 JSON（种子文件或 `UPDATE tenant_pages`），刷新即生效，不改代码不发版。
- 租户无法通过页面配置注入脚本或任意样式：没有 HTML 字段、没有 `className`/`style`、`href` 协议白名单、未知字段直接拒绝。
- 一份渲染器服务所有租户；默认主题 / ink 主题、亮 / 暗令牌自动作用于所有区块（全部用语义令牌）。
- 单区块错误边界 + 前端 zod 校验 + 后端 Sanitizer 三层防御。

**代价 / 约束**
- Schema 能表达的布局受注册表限制（当前 8 种区块）；「全新版式」仍然要写渲染函数（这是有意的边界）。
- 每次新增变体都要改 5 处并同步文档与测试。
- `footer` 区块由 `TenantLandingPage` 单独放到页脚容器，其余进入 `<main>`；页面顶部品牌栏（`.site-header`）不在 Schema 内。
- 区块入场动画是 `whileInView`（初始 `opacity: 0`），整页截图类工具需要先滚动到底（E2E `scrollThrough()` 已处理）。
- 种子租户首页改动必须落到 `seed/pages/*.json`，否则重启后被种子覆盖。

## 被否决的选项

| 选项 | 否决原因 |
|---|---|
| 每家租户写一个 React 页面组件 | 新增租户/改布局都要改代码发版，无法「配置决定页面」 |
| 存 Markdown / 富文本 / HTML 片段 | 无法白名单校验，XSS 风险，样式脱离令牌体系 |
| 低代码全自由布局（任意 CSS 属性、任意组件树） | 等价于托管租户代码，复杂度与风险不可控；注册表 + 固定 props 已能满足「选区块 + 填内容 + 选变体 + 排序」 |
| 直接存 React JSX / 组件名 | 服务端无法校验可渲染性，前端需要动态 eval，违反白名单原则 |
| 只做前端校验 | 配置可绕过 API 写入数据库；必须有后端权威校验（启动 fail-fast） |
| 把 `props` 存成自由 `Map<String, Object>` | 无法拒绝未知字段、无法保证类型与长度；必须每种区块显式白名单 |
| `href` 也允许 `http://` / 相对路径 | `http://` 明文外链与 `//host` 协议相对链接、`javascript:` 混入面过大；只允许 `https://`、站内 `/`、`#` |
