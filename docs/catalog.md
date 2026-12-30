# 注册表目录 · saas-base

租户配置里能出现的**所有 ID** 都在这里登记。机器可读版本：`GET /api/catalog`（返回 `registry` 与 `blocks`，含每个区块的 `type / variants / defaultVariant / props` 元数据）；平台导览页直接渲染它。

「注册表」意味着：**只能是这里登记过的 ID / 变体 / 受控值**。拼错的主题包与登录模板会回退默认值；拼错的区块 type / variant / 未登记 props 会被后端 `PageSchemaValidator` 与前端 zod 拒绝。

| 注册表 | 登记位置（后端） | 登记位置（前端） |
|---|---|---|
| 主题包 | `PublicController.catalog()`（`themePacks`） | `src/registry/themes.ts` `THEME_PACKS`、`src/lib/theme.ts` `KNOWN_THEME_PACKS`、`src/themes/*.css` |
| 登录模板 | `PublicController.catalog()`（`loginTemplates`） | `src/registry/loginTemplates.tsx` `LOGIN_TEMPLATES` |
| 按钮形状（组件变体） | `BrandConfigValidator.BUTTON_SHAPES` + `catalog()` | `src/index.css` `[data-button=...]` |
| 登录方式 | `BrandConfigValidator.LOGIN_METHODS` + `catalog()` | `LoginForm.tsx`（按 `brand.loginMethods` 显示） |
| 区块 type / variant / props | `page/BlockCatalog.java` + `page/PageSchemaValidator.java` | `src/lib/schemas.ts`（zod）+ `src/registry/blocks.tsx`（`BLOCK_RENDERERS`） |

---

## 1. 主题包 `themePacks`

主题包 = **令牌预设**（`--card`、`--muted`、`--border`、圆角、展示字体等，用 `color-mix` 从租户 `--brand-*` 派生）+ **默认视觉风格**（背景装饰、排版、组件装饰类）。全部选择器限定在 `html[data-theme="<id>"]`。主题包不写死某家租户的品牌色。

| ID | 名称 | 定位 | 关键视觉 | 推荐搭配（仅推荐） |
|---|---|---|---|---|
| `default` | Default | 明亮、清爽的通用商业主题 | 白卡片 `#ffffff`、大圆角（卡片 `1.1rem` / 输入框 `0.65rem`）、双径向柔和品牌色渐变 `.page-canvas`、无衬线字体、毛玻璃 `.site-header`、Hero 图卡区品牌渐变卡 `.hero-showcase`、登录页左侧渐变品牌面板 `.login-brand-panel` | `loginTemplate=split` · `buttonShape=rounded` |
| `ink` | Ink | 墨色杂志风 | 深色卡片 `#151210`、暖灰弱文本 `#a8a29e`、近直角（`0.25rem`）、中文衬线展示字体（Noto Serif SC / Songti SC / STSong / SimSun / Georgia）、橙色径向光晕、纸张噪点 `.theme-noise`、栏目双线 `.editorial-rule`、衬线加粗标题 `.ink-display`、更亮的 `--danger/--success` | `loginTemplate=editorial` · `buttonShape=pill` |

未知 `themePack` → 前端回退 `default`。

主题包与其它层**可自由混搭**：例如 `default` + `pill`（B 店）、`ink` + `editorial` + `pill`（C 店）。`/api/catalog` 不返回令牌值，令牌值见 `docs/config-schema.md` §1.2。

---

## 2. 登录模板 `loginTemplates`

模板只决定登录页的版式与文案位置；表单逻辑（登录方式切换、注册、验证码、演示账号一键填入）全部由 `components/auth/LoginForm.tsx` 共用。

| ID | 版式 | 结构特征 | DOM 标记（E2E 用） | 演示租户 |
|---|---|---|---|---|
| `split` | 左右分栏 | 左侧品牌面板（Logo、`welcomeText` 大标题、`subText`、三个卖点、`footerNote`）+ 右侧表单（欢迎回来、表单、底部注脚）；移动端折叠为单栏并显示顶部品牌 | 左面板 `.login-brand-panel` · 右面板 `.login-form-panel` | A 店、B 店 |
| `editorial` | 杂志刊头单栏 | 顶部刊头（Logo + `Member Issue` + 返回落地页）+ 栏目线（`Member Access / Issue / Est. 2026`）+ 左侧衬线大标题（`.ink-display` + `.editorial-rule`）与右侧单栏表单卡片 + 页脚 | 根容器 `.login-editorial-panel`，栏目线 `.editorial-rule` | C 店 |

未知 `loginTemplate` → 前端回退 `split`。

---

## 3. 组件变体 `buttonShapes`

| ID | 效果 | CSS |
|---|---|---|
| `rounded` | 中等圆角（`0.65rem`） | `[data-button="rounded"] { --button-radius: 0.65rem }` |
| `pill` | 胶囊形（`9999px`） | `[data-button="pill"] { --button-radius: 9999px }` |

作用于 `<html data-button>`，被 `Button`、`Tabs`、Logo 方块、Hero/CTA 按钮等 `rounded-[var(--button-radius)]` 元素消费。`buttonShape` 只能是这两个值之一（服务端校验拒绝其它值；前端 `z.enum` 同步）。

---

## 4. 登录方式 `loginMethods`

| ID | 含义 | 演示租户 |
|---|---|---|
| `password` | 账号密码登录：`account` 含 `@` 按邮箱查、否则按手机号查 | A、B、C |
| `phone_code` | 手机号 + 验证码登录（演示环境验证码固定 `123456`，`send-code` 返回 `demoCode`） | A、C（B 未开启，服务端 403） |

`loginMethods` 必须非空；未开启的方式在服务端被强制拒绝（`/api/auth/login`、`/api/auth/send-code` → 403）。

---

## 5. 区块目录（8 种 type · 17 个 variant）

共 8 种区块，变体合计 `3 + 2 + 2 + 2 + 2 + 2 + 2 + 2 = 17`。
`默认变体` 仅为给搭建器的建议默认值；Schema 里 `variant` **必须显式写出**。
props 的完整类型 / 长度 / 数量规则见 [`config-schema.md`](./config-schema.md) §2.2，这里只列清单与视觉差异。

| type | 标题 | 变体（**粗体**为默认推荐） | props 概览 | A 店 | B 店 | C 店 |
|---|---|---|---|---|---|---|
| `hero` | 首屏 Hero | **`split`** · `centered` · `editorial` | `kicker?` `title*` `subtitle?` `primaryCta?` `secondaryCta?` `footnote?` | `split` | `centered` | `editorial` |
| `stats` | 数据指标 | **`row`** · `cards` | `title?` `items*`（1~4 个 `{value,label}`） | `row` | `cards` | `cards` |
| `features` | 服务特色 | **`grid`** · `list` | `title?` `subtitle?` `items*`（1~6 个 `{title,description?}`） | `grid` | `list` | `list` |
| `menu` | 价目 / 课程表 | **`list`** · `cards` | `title?` `subtitle?` `items*`（1~8 个 `{name,description?,price,tag?}`） | — | `cards`（团课表） | `list`（咖啡菜单） |
| `pricing` | 会员套餐 | **`cards`** · `compact` | `title?` `subtitle?` `tiers*`（1~4 个 `{name,price,period?,description?,features[1~6],highlighted?,cta?}`） | `cards` | `cards` | — |
| `testimonials` | 用户评价 | **`cards`** · `quotes` | `title?` `items*`（1~4 个 `{quote,author,role?}`） | `cards` | — | `quotes` |
| `cta` | 行动号召 | **`banner`** · `boxed` | `title*` `subtitle?` `button*`（`{label,href}`） | `banner` | `banner` | `boxed` |
| `footer` | 页脚 | **`simple`** · `columns` | `note*` `copyright?` `links?`（0~4 个 `{label,href}`） | `simple` | `simple` | `columns` |

（`*` = 必填；`?` = 可选。）

### 5.1 各变体的版式说明

**hero**
- `split`（参考 21st.dev Split Hero With Image Cards 改写）：上排左右两栏——左为 kicker + `title` 大标题（`text-balance`），右为 `subtitle` + 主/次 CTA + `footnote`；下排两张 16:10「图卡」：左卡为品牌渐变卡 `.hero-showcase`（`logoText` / `displayName` / `welcomeText` / `subText` + 三个卖点胶囊），右卡为预约面板插画（本周可约日历 + 时段胶囊 + 提示）。无外链图片。移动端堆叠为单栏。
- `centered`（参考 21st.dev 3D Barbell Loader Hero 的版式与交互概念原创实现）：整张 `bg-primary` 大卡——左栏 kicker 胶囊、超大粗体 `title`、`subtitle`、主/次按钮；右栏 2D 杠铃片（CSS/SVG，弧排 `logoText` 与最大片重）；底部条为总重量（kg/lb）、每侧杠铃片多选（25/20/15/10/5，可点击切换）与「长按举起」按钮（按住约 1.1s 触发抬起反馈）。脚注置于卡片下方；**不渲染** `.hero-showcase`（E2E 断言 B 店无该元素）。
- `editorial`（参考 21st.dev Editorial Image Hero 改写）：顶部刊头行（kicker / ISSUE / Est. 2026）→ 通栏横向「刊头图带」（语义令牌渐变 + 内联 SVG 日出/蒸汽/山丘，下沿渐隐 `.editorial-band-fade`）→ 12 栏网格：左 4 栏 tagline（`footerNote` + `footnote`），右 6 栏超大衬线标题（`.ink-display`）+ 副标题 + 主按钮 / 链接式次按钮 → 底部 `.editorial-rule`（E2E 断言 C 店存在该元素）。`ink` 主题下最出效果，但其它主题也可用。

**stats**
- `row`：一行 2~4 个指标，大数字 + 标签，轻分隔。
- `cards`：2~4 张独立卡片（圆角 `--card-radius`、`bg-card`、边框），带可选标题。

**features**
- `grid`：1~6 张卖点卡片，响应式网格（1/2/3 列），可选标题/副标题。
- `list`：纵向列表，每项带序号或图标，左标题右描述，更紧凑。

**menu**
- `list`：菜单/课程列表行：名称 + 描述 + 右侧价格与标签（`tag`），行间细分隔线；可选标题/副标题。
- `cards`：每项一张卡片（`bg-card`、圆角、边框），适合课程表等并列条目。

**pricing**
- `cards`：1~4 个套餐卡片并排；`highlighted: true` 的套餐用主色描边/强调（如 A 店「洗剪护」、B 店「免费版」）；每张卡片含名称、价格、周期、描述、特性清单、可选 CTA。
- `compact`：更紧凑的套餐行/小卡，适合空间有限或套餐较少时。

**testimonials**
- `cards`：评价卡片网格（引号、quote、作者、角色）。
- `quotes`：大号引用排版，逐条纵向排列，更偏杂志/编辑风格。

**cta**
- `banner`：通栏主色横幅（主色背景 + `primary-foreground` 文字 + 按钮）。
- `boxed`：带圆角边框的独立盒子（`bg-card` 或主色淡化背景），与页面边缘留白。

**footer**
- `simple`：单行/居中页脚：`note`、链接行、版权。
- `columns`：多栏页脚：品牌说明 + 链接分组 + 版权，适合内容较多的站点（C 店）。

> 视觉实现全部在 `frontend/src/registry/blocks.tsx`；所有颜色 / 圆角使用语义令牌，自动跟随主题包与令牌。区块外层由 `BlockRenderer` 的 `motion.section` 包装（`id={block.id}`、滚动入场）。

### 5.2 种子页面用到的组合

| 租户 | 区块序列（`seed/pages/<slug>.json`） | 区块数 |
|---|---|---|
| `shop-a` | `hero@split` → `stats@row` → `features@grid` → `pricing@cards` → `testimonials@cards` → `cta@banner` → `footer@simple` | 7 |
| `shop-b` | `hero@centered` → `stats@cards` → `menu@cards`（本周团课，id=`classes`）→ `features@list` → `pricing@cards` → `cta@banner` → `footer@simple` | 7 |
| `shop-c` | `hero@editorial` → `stats@cards`（id=`numbers`）→ `menu@list`（今日菜单，id=`menu`）→ `features@list` → `testimonials@quotes`（id=`voices`）→ `cta@boxed`（id=`join`）→ `footer@columns` | 7 |

`menu` 的复用是「同一种区块在不同行业被配置成不同内容」的例子：B 店是团课表（`price: "团课"` + `tag: "热门"/"新手"`），C 店是咖啡菜单（`price: "¥38"` + `tag: "花香"/"限定"`）。
17 个变体中，演示页面实际用到了 11 个（`hero` 3 个全用、`stats` 2 个全用、`features` 2 个全用、`menu` 2 个全用、`testimonials` 2 个全用、`cta` 2 个全用、`footer` 2 个全用、`pricing` 的 `cards`）；其余（`pricing@compact`）已实现并登记，可在任意页面 Schema 中直接引用。

---

## 6. 各租户配置总览

| 项 | A 理发店 `shop-a` | B 健身房 `shop-b` | C 咖啡 `shop-c` |
|---|---|---|---|
| id | 1 | 2 | 3 |
| 套餐 / 限额 | 专业版 · 20 人 / 500 条 | 免费版 · 3 人 / 3 条 | 专业版 · 50 人 / 2000 条 |
| `themePack` | `default` | `default` | `ink` |
| `loginTemplate` | `split` | `split` | `editorial` |
| `buttonShape` | `rounded` | `pill` | `pill` |
| `loginMethods` | `phone_code`, `password` | `password` | `password`, `phone_code` |
| 主色 / 背景 / 前景 / 主色上文字 | `#7C3AED` / `#FBFAFF` / `#17112B` / `#FFFFFF` | `#2563EB` / `#F8FAFF` / `#0F172A` / `#FFFFFF` | `#FF7A2F` / `#0C0A09` / `#F5F1EA` / `#1C1917` |
| 种子用户 | 张伟（owner，13800000001）、李娜（member，13800000002） | 张伟（owner，13800000001）、王芳（member，13800000002） | 陈默（owner，13800000003） |
| 种子预约 id | 1, 2 | 3, 4 | 5, 6 |
| 越权测试预填 id | 3（B 店） | 1（A 店） | 1（A 店） |
| 首页区块数 | 7 | 7 | 7 |

---

## 7. 新增登记项清单

**新增区块 / 变体**（详见 `AGENTS.md` §2.3）：

1. `BlockCatalog.java` 定义 type / variants / defaultVariant / props
2. `PageSchemaValidator.java` 增加校验分支（新 type）或把变体加入清单（新 variant）
3. `frontend/src/lib/schemas.ts` 增加 zod 分支 / 变体枚举（`z.discriminatedUnion`）
4. `frontend/src/registry/blocks.tsx` 实现渲染并登记 `BLOCK_RENDERERS`（`Record` 类型会在编译期检查完整性）
5. 本文档 §5 + `config-schema.md` §2.2 + `PageSchemaValidatorTest`（必要时 `ApiIntegrationTest` 与种子页面）

**新增主题包**：`src/themes/<id>.css` → `src/index.css` `@import` → `registry/themes.ts` → `lib/theme.ts` `KNOWN_THEME_PACKS` → `PublicController.catalog()` → 本文档 §1。

**新增登录模板**：`registry/loginTemplates.tsx` 写模板并登记 `LOGIN_TEMPLATES` → `PublicController.catalog()` → 本文档 §2。

**新增按钮形状 / 登录方式**：`BrandConfigValidator` 枚举 + `PublicController.catalog()` + 前端对应逻辑（`index.css` `[data-button]` / `LoginForm.tsx`）+ `config-schema.md` + 本文档 + 测试。
