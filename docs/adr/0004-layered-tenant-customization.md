# ADR-0004：租户定制分层 —— 主题包 / 令牌 / 登录模板 / 组件变体，全部注册表驱动、白名单取值

- **状态**：已采纳（2026-12）
- **相关**：`brand/BrandConfig.java`、`brand/BrandConfigValidator.java`、`tenants.brand_config`、`frontend/src/lib/theme.ts`、`frontend/src/index.css`、`frontend/src/themes/*.css`、`frontend/src/registry/themes.ts`、`frontend/src/registry/loginTemplates.tsx`

## 背景

旧 demo `saas-tenant-demo` 的定制粒度较粗（基本是主题 + 少量颜色/文案）。基座要求「比主题包更细的定制粒度」，同时**不能**因此变成「租户可以上传模板 / 写 CSS / 注入 HTML」——那等于把 XSS 和不可维护的样式债写进产品。
需要回答：租户能改什么？每一层由谁实现？怎样保证租户配置永远是数据、不是代码？

## 决策

把租户可定制的内容分成**五层**（前四层在 `brand_config`，第五层是首页区块 Schema，见 ADR-0005）：

| 层 | 字段 | 取值 | 实现 |
|---|---|---|---|
| 1. 主题包 | `themePack` | 注册表 ID（`default` / `ink`） | `src/themes/<id>.css`（选择器限定 `html[data-theme="<id>"]`）定义令牌预设与视觉装饰类；`lib/theme.ts` 写入 `html[data-theme]`；未知 ID 回退 `default` |
| 2. 设计令牌 | `tokens.{primary, primaryDark, accent, background, foreground, onPrimary}` | 仅 `^#[0-9A-Fa-f]{6}$` | `applyTheme()` 写 `<html>` 行内 `--brand-*`；`index.css` `:root` 映射为语义变量；`@theme inline` 映射为 Tailwind 工具类；可选令牌有回退（`primaryDark→primary`、`accent→primary`、`onPrimary→#FFFFFF`） |
| 3. 登录模板 | `loginTemplate` | 注册表 ID（`split` / `editorial`） | `registry/loginTemplates.tsx` 的 `LOGIN_TEMPLATES`；模板只决定版式与文案位置，表单逻辑共用 `LoginForm`；未知 ID 回退 `split` |
| 4. 组件变体 | `buttonShape` | 枚举 `rounded` / `pill`（服务端校验拒绝其它值） | `html[data-button]` → `--button-radius`（`0.65rem` / `9999px`）；`Button`、`Tabs`、Logo 方块、区块按钮消费 `rounded-[var(--button-radius)]` |
| 5. 首页区块 Schema | `tenant_pages.schema`（`page_key='home'`） | 8 种区块 × 17 变体 × 白名单 props | 见 ADR-0005 |

另外：
- **登录方式开关** `loginMethods ⊆ {password, phone_code}`（非空）：前端按它显示选项卡/表单，**服务端**在 `AuthService.login` / `sendCode` 强制拒绝未开启方式（403）。
- **文案字段** `displayName`（1~40）、`logoText`（1~3）、`welcomeText`（1~80）、`subText`（0~200）、`footerNote`（0~120）：纯文本，React 文本节点渲染（自动转义）。
- **校验**：后端 `BrandConfigValidator`（启动时 `DemoSeeder` 调用 → 非法则启动失败；未来写入接口复用）；前端 `brandConfigSchema` 是 `z.strictObject` 镜像。
- **layering 不强制搭配**：主题包、登录模板、按钮形状可自由组合（推荐搭配写在 `docs/catalog.md`）。演示中 A/B 共用 `default` 主题（不同令牌/按钮/登录方式），C 用 `ink` + `editorial` + `pill` + 深色 `onPrimary`。
- **硬边界**：`brand_config` 里没有、也不允许出现 `customCss`、`customJs`、`html`、`className`、`style`、`imageUrl`、`fontUrl` 等字段；新增能力必须走「注册表 + 受控值 + 校验器 + 文档」的流程（`AGENTS.md` §2.3）。

## 后果

**正面**
- 定制粒度足够细：同一套代码下，A（紫、圆角、密码+验证码、`split`、7 个区块）与 B（蓝、胶囊、仅密码、`centered` hero）共用 `default` 主题包却观感完全不同；C 是完全不同的暗色杂志风。
- 主题与租户解耦：主题包不写死品牌色，只写「令牌预设 + 装饰风格」，因此 `default` 可同时服务紫/蓝/任意色；`ink` 也适用于任何主色（演示为熔岩橙）。
- 安全边界清晰：租户配置永远是受控数据，前端没有 `dangerouslySetInnerHTML`，没有租户可控的 `className`/`style`；新增能力必须评审。
- 可视化配置（未来）有明确契约：`/api/catalog` 已给出主题包 / 登录模板 / 按钮形状 / 登录方式 / 区块变体清单。

**代价 / 约束**
- `themePack` 与 `loginTemplate` 的后端校验只查 ID 形状，不查是否已登记；拼错不会报错而是前端静默回退——这是「配置可先于代码发布」的取舍，登记清单需与 `/api/catalog`、`docs/catalog.md` 同步。
- 每个租户的定制上限由注册表大小决定（当前 2 主题 / 2 登录模板 / 2 按钮形状 / 2 登录方式 / 8 区块 17 变体）；要「更细」就得按清单加注册项，而不是放开自由值。
- 前端 `brandConfigSchema` 的 `strictObject` 比后端校验严格（后端反序列化到 record 时忽略未知字段）：往 `brand_config` 里塞额外字段会导致前端拒绝加载，这是有意的「宁可报错也不渲染未知配置」。
- 令牌派生色（`--card`、`--muted`、`--border` 等）由主题包用 `color-mix` 从品牌色派生，极端颜色组合（例如极亮主色 + 白色 `onPrimary`）对比度由配置者负责。

## 被否决的选项

| 选项 | 否决原因 |
|---|---|
| 租户上传完整 CSS / 模板 / 组件代码 | XSS、界面破坏、不可审计；与白名单路线根本冲突 |
| 只做主题包 + 令牌（旧 demo 粒度） | 无法体现「登录模板 / 组件变体 / 区块 Schema」的细粒度定制 |
| 允许任意 `className` 列表（如 `buttonClass`） | 等价于把 Tailwind 全量类暴露给租户，布局可被破坏且无法校验 |
| 主题包允许写死品牌色 | 主题无法复用（A/B 共用 `default` 就不可能） |
| 后端强校验主题/模板 ID 必须在注册表（用 Java 枚举） | 新增前端主题需改后端并发版；当前选择 ID 形状 + 前端注册表回退，新增时同步 catalog 即可（若未来要防止拼错，可加白名单并同步 `PublicController.catalog()`） |
| 前端用 `localStorage` 覆盖主题 | 多端不一致、绕过数据库校验；配置只信 `/api/brand-config` |
