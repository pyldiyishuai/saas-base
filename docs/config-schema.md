# 租户配置 Schema · saas-base

租户可配置的东西只有两份 JSON，都在数据库里，**都是白名单结构**：

1. **品牌配置** `tenants.brand_config`（JSONB）——主题包、设计令牌、登录模板、组件变体、登录方式、文案。
2. **页面 Schema** `tenant_pages.schema`（JSONB，`page_key='home'` 为首页落地页）——JSON 区块树。

校验位置：

| 配置 | 后端权威校验 | 前端镜像校验 | 生效时机 |
|---|---|---|---|
| `brand_config` | `brand/BrandConfigValidator.java`（启动播种时 + 未来写入接口） | `frontend/src/lib/schemas.ts` 的 `brandConfigSchema`（`strictObject`，`fetchBrandConfig` 时 `parse`） | 每次请求 `GET /api/brand-config` 时从 `tenants` 读取（无缓存）；刷新页面即生效 |
| 页面 Schema | `page/PageSchemaValidator.java` + `BlockCatalog.java`（启动播种时 + 未来写入接口） | `pageSchemaSchema`（`strictObject` + `safeParse`，`fetchPage` 时） | 每次 `GET /api/pages/home` 从 `tenant_pages` 读取；刷新页面即生效 |

> 后端校验是**闸门**（不合法 → 写入被拒 / 应用启动失败）；前端 zod 是**第二道保险**（防御配置被绕过 API 直接改坏）。
> 两端规则以本文为准；改规则时两处 + 本文 + 测试必须同步。

---

## 1. 品牌配置 `brand_config`

对应 Java record `com.saasbase.brand.BrandConfig`：

```json
{
  "displayName": "A 理发店",
  "logoText": "A",
  "welcomeText": "你好，欢迎来到 A 理发店",
  "subText": "预约、会员与造型服务，一个入口全部搞定。",
  "footerNote": "A 理发店 · 城市里的剪艺沙龙",
  "themePack": "default",
  "loginTemplate": "split",
  "buttonShape": "rounded",
  "loginMethods": ["phone_code", "password"],
  "tokens": {
    "primary": "#7C3AED",
    "primaryDark": "#5B21B6",
    "accent": "#EDE9FE",
    "background": "#FBFAFF",
    "foreground": "#17112B",
    "onPrimary": "#FFFFFF"
  }
}
```

### 1.1 字段规则

| 字段 | 类型 | 必填 | 规则（`BrandConfigValidator`） | 说明 / 使用位置 |
|---|---|---|---|---|
| `displayName` | string | 是 | 长度 1~40 | 品牌名：页面标题 `document.title`、落地页顶栏、登录模板、工作台 |
| `logoText` | string | 是 | 长度 1~3 | Logo 方块里的字母/短字（如 `A`） |
| `welcomeText` | string | 是 | 长度 1~80 | 登录页主标题 |
| `subText` | string | 否 | 长度 0~200；可省略 / `null` | 登录页与落地页副文案 |
| `footerNote` | string | 否 | 长度 0~120；可省略 / `null` | 登录页 / 模板页脚注 |
| `themePack` | string | 是 | ID 形状 `^[a-z0-9][a-z0-9-]{0,29}$` | 主题包 ID；已登记 `default`、`ink`；未登记值前端回退 `default`。见 `catalog.md` |
| `loginTemplate` | string | 是 | 同上 | 登录模板 ID；已登记 `split`、`editorial`；未登记值前端回退 `split` |
| `buttonShape` | string | 是 | 枚举 `rounded` \| `pill` | 组件变体：`<html data-button>` → `--button-radius`（`0.65rem` / `9999px`） |
| `loginMethods` | string[] | 是 | 非空，且每个元素 ∈ `{password, phone_code}` | 登录方式开关；前端决定显示，服务端 `allowsMethod` 强制 |
| `tokens` | object | 是 | 见 §1.2；`primary`、`background`、`foreground` 必填，其余可选 | 设计令牌，只能 `#RRGGBB` |

说明：

- 文本字段在后端按 `String.length()` 检查（不 trim，但空字符串对必填字段长度为 0 → 拒绝；可选字段空字符串合法）；前端 zod 用 `.min/.max` 同规则。不要放控制字符（换行等）—— 页面 Schema 明确禁止控制字符，品牌文案建议同样保持单行纯文本。
- 后端 `BrandConfigValidator` 只校验已有字段的**值与长度**；前端 `brandConfigSchema` 是 `z.strictObject`，**多出未登记字段会被前端 zod 拒绝**（落地页显示「暂时无法加载品牌配置」）。所以不要往 `brand_config` 里塞额外字段。
- 后端不校验 `themePack` / `loginTemplate` 是否属于已登记注册表（只校验 ID 形状）；拼错不会导致 500，而是前端回退到 `default` / `split`。新增注册表项时同步 `/api/catalog` 与 `docs/catalog.md`。
- 品牌配置里**永远不能**出现自定义 JS、HTML、CSS、`className`、URL、图片 URL 等字段；需要新能力时按「注册表 + 受控值」扩展并更新本文档与校验器。

### 1.2 设计令牌 `tokens`

所有值必须匹配 `^#[0-9A-Fa-f]{6}$`（6 位十六进制，`#RRGGBB`）。写入后由 `applyTheme()` 设置到 `<html>` 的行内 CSS 变量，再经 `index.css` 映射为语义色：

| 令牌字段 | 必填 | CSS 变量 | 缺省回退（`applyTheme`） | 语义变量（`index.css`） | Tailwind 语义类示例 |
|---|---|---|---|---|---|
| `primary` | 是 | `--brand-primary` | — | `--primary`、`--ring` | `bg-primary`、`text-primary`、`border-primary` |
| `primaryDark` | 否 | `--brand-primary-dark` | `primary` | `--primary-dark` | `bg-primary-dark`、`text-primary-dark` |
| `accent` | 否 | `--brand-accent` | `primary` | `--accent` | `bg-accent` |
| `background` | 是 | `--brand-background` | — | `--background` | `bg-background` |
| `foreground` | 是 | `--brand-foreground` | — | `--foreground`、默认 `--card-foreground`（主题包可覆盖） | `text-foreground` |
| `onPrimary` | 否 | `--brand-on-primary` | `#FFFFFF` | `--primary-foreground` | `text-primary-foreground`（主色按钮/选中文本上的文字色） |

派生色（不需要租户配置）：`--card`、`--muted`、`--muted-foreground`、`--border`、`--input-bg`、`--danger`、`--success`、`--card-radius`、`--input-radius`、`--display-font`、`--body-font` 由主题包（`html[data-theme=...]`）与 `:root` 兜底决定；`--button-radius` 由 `buttonShape` 决定。

三套演示令牌（完整值见 `V2__seed_tenants.sql`）：

| 租户 | primary | primaryDark | accent | background | foreground | onPrimary |
|---|---|---|---|---|---|---|
| shop-a | `#7C3AED` | `#5B21B6` | `#EDE9FE` | `#FBFAFF` | `#17112B` | `#FFFFFF` |
| shop-b | `#2563EB` | `#1E3A8A` | `#DBEAFE` | `#F8FAFF` | `#0F172A` | `#FFFFFF` |
| shop-c | `#FF7A2F` | `#0C0A09` | `#FFB347` | `#0C0A09` | `#F5F1EA` | `#1C1917` |

> `onPrimary` 在暗色/高亮主色上很重要：C 店主按钮背景 `#FF7A2F`、文字 `#1C1917`（深色），而不是白色。
> 未填 `onPrimary` 时回退白色，在浅主色（如亮黄）上对比度可能不足，配置时需自行保证可读性。

### 1.3 品牌配置的校验错误

- 后端抛 `IllegalArgumentException`，消息形如：`tokens.primary 必须是 #RRGGBB 颜色`、`buttonShape 只能是 [...]`（`Set.of("rounded","pill")` 的集合输出，顺序不定）、`loginMethods 只能包含 [...] 且不能为空`、`displayName 不能为空`、`displayName 长度需在 1~40 之间`、`themePack 格式不合法：xxx`。种子阶段抛出会让应用启动失败（fail fast）。
- 前端 zod 失败消息形如：`tokens.primary 必须是 #RRGGBB`；落地页进入 `EntryErrorScreen`「暂时无法加载品牌配置」。

---

## 2. 页面 Schema（`tenant_pages.schema`）

首页是**数据**，不是写死的前端页面。结构：

```json
{
  "version": 1,
  "blocks": [
    { "id": "hero", "type": "hero", "variant": "split", "props": { "title": "……" } },
    { "id": "footer", "type": "footer", "variant": "simple", "props": { "note": "……" } }
  ]
}
```

### 2.1 顶层与区块通用规则

| 位置 | 规则 |
|---|---|
| 顶层对象 | 只允许 `version`、`blocks` 两个键（未知键拒绝） |
| `version` | 必须存在、必须是数字且整数值为 `1`（字符串 `"1"`、`2` 均拒绝） |
| `blocks` | 必须是数组，**1~20 个**元素；空数组拒绝 |
| 区块对象 | 只允许 `id`、`type`、`variant`、`props` 四个键；`props` 必须是对象 |
| `id` | 字符串，去首尾空白后长度 1~40，匹配 `^[a-z0-9][a-z0-9_-]{0,39}$`；在整页内**唯一**（重复即拒绝）。用作 DOM `id` 与 `#anchor` 目标（`scroll-mt-24`） |
| `type` | 必须已登记在 `BlockCatalog`：`hero`、`stats`、`features`、`menu`、`pricing`、`testimonials`、`cta`、`footer` |
| `variant` | **必填**，必须是该 `type` 的已登记变体之一（`catalog.md` 有清单；`BlockCatalog.defaultVariant` 只是给搭建器的建议默认值，Schema 里必须显式写出） |
| `props` | 只允许该区块登记的字段（未知字段拒绝）；每个嵌套对象（数组元素、CTA、tier、link 等）也只允许登记键 |
| 文本 | 必须是字符串；**禁止控制字符**（`\p{Cntrl}`，换行/制表/`\u0000` 等都不行）；按 `trim()` 后的长度判断上下限 |
| 必填文本 | 不能缺失、不能 `null`、trim 后长度 ≥ 1，且 ≤ 对应上限 |
| 可选文本 | 可省略、可为 `null`、可为空字符串；非空时 trim 后长度 ≤ 上限（长度按 0~max 校验） |
| 可选对象 / 数组（`primaryCta`、`secondaryCta`、`tier.cta`、`footer.links`） | **建议直接省略**。后端对显式 `null` 的 CTA/links 不当作缺省（会校验失败）；前端 zod 的 `.nullish()` 允许 `null`——以更严格的后端为准，不要写 `null` |
| `cta` 对象 | 只允许 `{label, href}`：`label` 必填字符串 1~40；`href` 必填并按链接规则校验 |
| `href` | 字符串 1~200，**不含任何空白**，且只允许三种前缀：`https://…`、`/…` 且不以 `//` 开头（站内路径）、`#…`（锚点）。`http://`、`javascript:`、`data:`、`//host`、相对路径 `foo` 全部拒绝 |
| 数组项数 | 各区块见 §2.2；少于下限或多于上限都拒绝 |
| 数值 / 布尔 | 只有 `pricing.tiers[].highlighted` 允许布尔（`true`/`false`）；其它字段没有数字类型（价格、数字指标都是字符串） |

**链接在渲染端如何工作**（`registry/blocks.tsx` 的 `SmartLink`）：

- `/login`、`/` 等站内路径 → React Router `<Link>`，在路径入口 `/t/shop-a/` 下自动带 basename（渲染为 `/t/shop-a/login`），在 Host 入口下为 `/login`。
- `#pricing`、`#classes` 等 → 原样 `<a href="#...">` 锚点（配合区块 `id` 平滑滚动）。
- `https://...` → `<a target="_blank" rel="noreferrer">` 外链。

### 2.2 区块与 props 规则（与 `PageSchemaValidator` 逐条对应）

> 所有区块的 `props` 只允许下表列出的键；`variant` 清单见「变体」列。完整变体视觉说明见 [`catalog.md`](./catalog.md)。

#### `hero` — 首屏 Hero

| 项 | 规则 |
|---|---|
| 变体 | `split`（默认推荐）· `centered` · `editorial` |
| `kicker` | 可选文本 ≤ 40（眉题小字） |
| `title` | **必填**文本 ≤ 80 |
| `subtitle` | 可选文本 ≤ 200 |
| `primaryCta` | 可选 `cta` `{label ≤ 40, href}`（主按钮） |
| `secondaryCta` | 可选 `cta`（次按钮） |
| `footnote` | 可选文本 ≤ 160（底部注脚） |

#### `stats` — 数据指标

| 项 | 规则 |
|---|---|
| 变体 | `row` · `cards` |
| `title` | 可选文本 ≤ 60 |
| `items` | **必填数组 1~4 项**，每项只允许 `{value, label}`：`value` 必填文本 ≤ 16（如 `"92%"`、`"< 5 分钟"`）；`label` 必填文本 ≤ 40 |

#### `features` — 服务特色 / 卖点

| 项 | 规则 |
|---|---|
| 变体 | `grid` · `list` |
| `title` | 可选文本 ≤ 60 |
| `subtitle` | 可选文本 ≤ 160 |
| `items` | **必填数组 1~6 项**，每项只允许 `{title, description}`：`title` 必填文本 ≤ 40；`description` 可选文本 ≤ 120 |

#### `menu` — 价目 / 课程表（咖啡菜单、课程表通用）

| 项 | 规则 |
|---|---|
| 变体 | `list` · `cards` |
| `title` | 可选文本 ≤ 60 |
| `subtitle` | 可选文本 ≤ 160 |
| `items` | **必填数组 1~8 项**，每项只允许 `{name, description, price, tag}`：`name` 必填文本 ≤ 40；`description` 可选文本 ≤ 120；`price` 必填文本 ≤ 16（自由文本，如 `"¥38"`、`"团课"`）；`tag` 可选文本 ≤ 12（如 `"热门"`） |

#### `pricing` — 会员套餐

| 项 | 规则 |
|---|---|
| 变体 | `cards` · `compact` |
| `title` | 可选文本 ≤ 60 |
| `subtitle` | 可选文本 ≤ 160 |
| `tiers` | **必填数组 1~4 项**，每项只允许 `{name, price, period, description, features, highlighted, cta}`： |
| ├ `name` | 必填文本 ≤ 30 |
| ├ `price` | 必填文本 ≤ 16 |
| ├ `period` | 可选文本 ≤ 20（如 `"/ 次"`） |
| ├ `description` | 可选文本 ≤ 120 |
| ├ `features` | **必填数组 1~6 项**，每项必填文本 ≤ 40（字符串数组，不是对象） |
| ├ `highlighted` | 可选布尔（`true` 高亮推荐套餐） |
| └ `cta` | 可选 `cta` |

#### `testimonials` — 用户评价

| 项 | 规则 |
|---|---|
| 变体 | `cards` · `quotes` |
| `title` | 可选文本 ≤ 60 |
| `items` | **必填数组 1~4 项**，每项只允许 `{quote, author, role}`：`quote` 必填文本 ≤ 200；`author` 必填文本 ≤ 30；`role` 可选文本 ≤ 40 |

#### `cta` — 行动号召横幅

| 项 | 规则 |
|---|---|
| 变体 | `banner` · `boxed` |
| `title` | **必填**文本 ≤ 80 |
| `subtitle` | 可选文本 ≤ 200 |
| `button` | **必填** `cta` `{label ≤ 40, href}` |

#### `footer` — 页脚

| 项 | 规则 |
|---|---|
| 变体 | `simple` · `columns` |
| `note` | **必填**文本 ≤ 120（品牌一句话） |
| `copyright` | 可选文本 ≤ 120 |
| `links` | 可选数组 **最多 4 项**（0 项也合法），每项只允许 `{label, href}`：`label` 必填文本 ≤ 30；`href` 必填并按链接规则校验 |

### 2.3 完整示例（最小两区块）

```json
{
  "version": 1,
  "blocks": [
    {
      "id": "hero",
      "type": "hero",
      "variant": "centered",
      "props": {
        "kicker": "D 花店 · 专业版",
        "title": "把今天包成一束花",
        "subtitle": "线上下单，同城两小时送达。",
        "primaryCta": { "label": "登录 / 注册", "href": "/login" },
        "secondaryCta": { "label": "看看花束", "href": "#menu" }
      }
    },
    {
      "id": "menu",
      "type": "menu",
      "variant": "cards",
      "props": {
        "title": "本周花束",
        "items": [
          { "name": "春日郁金香", "description": "10 支 · 含花瓶", "price": "¥128", "tag": "当季" },
          { "name": "白色洋桔梗", "description": "手扎花束", "price": "¥98" }
        ]
      }
    },
    {
      "id": "footer",
      "type": "footer",
      "variant": "simple",
      "props": {
        "note": "D 花店 · 同城鲜花",
        "links": [{ "label": "会员登录", "href": "/login" }],
        "copyright": "© 2026 D 花店"
      }
    }
  ]
}
```

### 2.4 常见错误与消息

后端校验失败统一抛 `ApiException(400, "页面 Schema 不合法：" + 原因)`。原因示例（与 `PageSchemaValidator` 文案一致）：

- `Schema 必须是对象` / `version 必须为 1` / `blocks 必须是 1~20 个元素的数组`
- `schema 不允许字段：head` / `blocks[0] 不允许字段：className`
- `blocks[0].id 只能包含小写字母、数字、-、_` / `blocks[1].id 重复：hero`
- `blocks[0].type 未登记：carousel` / `blocks[0].variant 不在 [split, centered, editorial] 中：wide`
- `blocks[0].props 不允许字段：html` / `blocks[0].props.title 不能为空` / `blocks[0].props.title 长度需在 1~80 之间`
- `blocks[0].props.items 必须是 1~4 项的数组` / `blocks[0].props.tiers[].features 必须是 1~6 项的数组`
- `blocks[0].props.primaryCta.href 只允许 https://、/ 开头站内路径或 # 锚点`
- `blocks[0].props.title 不能包含控制字符` / `blocks[0].props.tiers[].highlighted 必须是布尔值`

前端 zod 失败消息：`页面 Schema 未通过前端校验（blocks.0.props.title）：Too big: expected string to have <=80 characters`（路径取第一条 issue），落地页显示「落地页加载失败」。

> 种子页面不合法时，`DemoSeeder` 在启动阶段抛出同样的异常，应用**启动失败**并在日志/控制台打印原因；修正 JSON 后重启即可。
> 直接改库（非种子租户）时，非法 Schema 不会被启动校验发现（`DemoSeeder` 只校验 `seed/pages/<slug>.json`），但 `GET /api/pages/home` 返回的非法 Schema 会被前端 zod 拦截——所以写库前务必用校验器或本地测试校验。

---

## 3. 校验实现对照

| 规则 | 后端 | 前端镜像 |
|---|---|---|
| 顶层 / 区块 / 嵌套对象未知字段 | `PageSchemaValidator.requireOnlyKeys` | `z.strictObject` |
| 版本 | `version.isNumber() && intValue()==1` | `z.literal(1)` |
| 区块数量 1~20 | `MAX_BLOCKS = 20` | `MAX_BLOCKS = 20` |
| id 唯一 | `HashSet<String> ids` | `.refine(new Set(...).size === blocks.length)` |
| 文本长度 / 控制字符 | `text()`：`trim().length()` 区间 + `CONTROL` 正则 | `reqText/optText` 的 `.min/.max`（不 trim、不查控制字符 → 以后端为准） |
| href | `href()`：前缀 + 无空白 + 长度 1~200 | `hrefSchema`：同样的 `refine` |
| 品牌配置未知字段 | 不检查（Jackson 反序列化到 record） | `z.strictObject` 拒绝 |
| 品牌配置文本 | `requireText`（不 trim） | `.min/.max` |

前端镜像的定位是「早失败 + 防脏数据直入渲染」，**不是**后端校验的替代；两份规则不一致时以 `PageSchemaValidator` / `BrandConfigValidator` 为准并修前端。

---

## 4. 扩展配置的规则

1. **先改契约，再改实现**：本文档 + `BlockCatalog`（如涉及区块）+ 后端校验器 + 前端 zod + 文档 `catalog.md`。
2. **新增字段必须是受控类型**：字符串（带长度上限）、枚举、布尔、受控数组；永远不要接受自由 HTML / CSS / URL 列表 / 任意对象。
3. **新 URL 能力要单独评审**：当前只允许 `https://`、站内 `/`（非 `//`）、`#`；图片等需要新字段与新的协议白名单（如 `https://` 图片 + 受限域名），不能复用 `href` 绕过。
4. **配置写入接口**（未来）必须复用 `BrandConfigValidator` / `PageSchemaValidator`，并要求 owner 或平台管理员权限 + 审计日志；不要在 Controller 里手写第二套校验。
5. **Schema 版本**：`version` 目前只接受 `1`。做不兼容变更时新增 `version: 2` 的校验与渲染路径，并保留 v1 读取能力。
