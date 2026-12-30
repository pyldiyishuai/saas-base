# 组件来源与 License 登记 · saas-base

本文件记录 `frontend/src/components/` 里每个组件的**真实来源**、License 与改动说明，以及从 21st.dev / shadcn 等外部来源合入组件的规则与模板。
原则：**不虚构来源**——自己写的就写「手写（shadcn/ui 约定）」；复制/改写的就必须给出原始 URL、作者、License、合入日期与改动清单。

> 规则（同样写在 [`../AGENTS.md`](../AGENTS.md) §2.4 与 [`invariants.md`](./invariants.md) I-31）：
> 1. 从外部复制的组件必须改写为使用本仓库的语义令牌（禁止带入 Tailwind 默认色板如 `bg-zinc-900`、硬编码品牌色、任意 `className` 注入点）；
> 2. 必须在本文 §2 登记；License 不明确或与本项目不兼容（如 GPL/AGPL、无 License 声明、来源不明）的组件**不得合入**；
> 3. 禁止把 `dangerouslySetInnerHTML`、内联 `<style>`、租户可控的 `className`/`style` 带进组件。

---

## 1. 当前仓库内的组件（如实登记）

### 1.1 `src/components/ui/`（基础 UI 组件）

这些文件是**手写**的，遵循 shadcn/ui 的目录与命名约定（`components/ui/<name>.tsx`、CVA 变体、`cn()` 合并类名、`asChild` 用 Radix Slot），**不是从 21st.dev 复制来的**。
21st.dev 的组件拉取需要 API key 且免费账号每天限次；当前阶段先用同约定的手写组件打通注册表与主题管线，后续从 21st.dev 复制的组件按 §2 登记并逐步替换/补充。

| 文件 | 来源 | 依赖（均为 MIT） | 语义令牌化 / 改动说明 |
|---|---|---|---|
| `ui/button.tsx` | 手写（shadcn/ui 约定） | `@radix-ui/react-slot`（`asChild`）、`class-variance-authority`、`cn` | 颜色只用 `bg-primary/text-primary-foreground`、`bg-accent`、`border-[var(--border)]`、`bg-muted`、`bg-[var(--danger)]`；圆角由 `rounded-[var(--button-radius)]`（`shape="button"`，受 `<html data-button>` 控制）或 `rounded-full`（`shape="circle"`）决定；`variant`: default/secondary/outline/ghost/link/danger；`size`: sm/default/lg/icon |
| `ui/badge.tsx` | 手写（shadcn/ui 约定） | `class-variance-authority`、`cn` | `variant`: default/secondary/outline/muted/success/danger；success/danger 用 `color-mix` 从 `--success/--danger` 派生底色 |
| `ui/card.tsx` | 手写（shadcn/ui 约定） | `cn` | `bg-card`、`rounded-[var(--card-radius)]`、`border-[var(--border)]`；`Card/CardHeader/CardTitle/CardDescription/CardContent/CardFooter` |
| `ui/input.tsx` | 手写（shadcn/ui 约定） | `cn` | `rounded-[var(--input-radius)]`、`bg-[var(--input-bg)]`、`border-[var(--border)]`、focus `ring-[var(--ring)]` |
| `ui/label.tsx` | 手写（shadcn/ui 约定） | `@radix-ui/react-label` | 文本 `text-foreground`，无硬编码色 |
| `ui/progress.tsx` | 手写（shadcn/ui 约定） | `cn` | 用量进度条：轨道 `bg-muted`、指示条 `bg-primary`，高度/圆角由调用方通过 `className` 传入（仅本仓库代码传入，租户不可控） |
| `ui/skeleton.tsx` | 手写（shadcn/ui 约定） | `cn` | `bg-muted` + `animate-pulse` 占位 |
| `ui/tabs.tsx` | 手写（shadcn/ui 约定） | `@radix-ui/react-tabs` | `TabsList`/`TabsTrigger` 用 `rounded-[var(--button-radius)]`、`bg-muted`、选中态 `bg-card text-foreground` |

### 1.2 `src/components/auth/LoginForm.tsx`

- **来源**：手写（本仓库原创）。**License**：随本仓库。
- **职责**：登录 / 注册表单逻辑（登录方式选项卡按 `brand.loginMethods` 显示、密码登录、验证码登录 + 获取验证码自动填入 `demoCode`、注册、演示账号一键填入、错误提示）。
- **约束**：不接收租户的 HTML/CSS；所有租户文案走 React 文本节点；被 `registry/loginTemplates.tsx` 的 `split` / `editorial` 两个模板共用，模板只决定版式。

### 1.3 `src/registry/`（区块与模板渲染，非通用 UI 组件）

| 文件 | 来源 | 说明 |
|---|---|---|
| `registry/blocks.tsx` | 手写 | 8 种区块 × 17 个变体的渲染函数 + `SmartLink`；`BLOCK_RENDERERS` 注册表；只用语义令牌，无硬编码品牌色 |
| `registry/BlockRenderer.tsx` | 手写 | 区块错误边界 `BlockErrorBoundary` + `motion.section` 滚动入场（`whileInView`、`once`、`amount: 0.1`） |
| `registry/loginTemplates.tsx` | 手写 | `split` / `editorial` 两个登录模板 + `LOGIN_TEMPLATES` 注册表 |
| `registry/themes.ts` | 手写 | `THEME_PACKS` 主题包元数据（`default` / `ink`） |

### 1.4 图标与字体

- 图标：`lucide-react`（**ISC License**），按需具名导入（`ArrowRight`、`Check`、`Sparkles`、`ShieldCheck`、`Quote`、`Users`、`Clock`、`Heart` 等）。
- 字体：不打包字体文件，全部走系统字体栈；`ink` 主题的展示字体为 `Noto Serif SC / Songti SC / STSong / SimSun / Georgia / serif` 回退链（不引入外部字体请求）。

---

## 2. 直接依赖与 License（`frontend/package.json`）

> 以下是运行时/构建期 npm 依赖的许可证摘要，供合规审阅参考；精确条款以各包 `node_modules/<pkg>/LICENSE` 与上游仓库为准。
> 全部为宽松开源许可证（MIT / ISC / Apache-2.0 / BSD-3-Clause），没有 GPL/AGPL 类传染性许可证。

| 包 | 版本（package.json） | License | 用途 |
|---|---|---|---|
| `react` / `react-dom` | ^19.3.1 | MIT | UI 运行时 |
| `react-router-dom` | ^7.18.8 | MIT | SPA 路由（路径入口 basename） |
| `@tanstack/react-query` | ^5.109.0 | MIT | 数据请求与缓存（品牌配置、页面 Schema、预约） |
| `zod` | ^4.6.7 | MIT | 配置镜像校验（品牌配置 / 页面 Schema） |
| `motion` | ^15.0.3 | MIT | 区块滚动入场动画（`motion/react`） |
| `lucide-react` | ^0.577.0 | ISC | 图标 |
| `@radix-ui/react-slot` / `react-label` / `react-tabs` | ^1.5.6 / ^2.1.23 / ^1.2.8 | MIT | 无样式可访问原语（shadcn/ui 风格组件底层） |
| `class-variance-authority` | ^0.7.1 | Apache-2.0 | 组件变体（CVA） |
| `clsx` | ^2.1.1 | MIT | 条件类名 |
| `tailwind-merge` | ^3.7.3 | MIT | 合并 Tailwind 类名（`cn()`） |
| `tailwindcss` / `@tailwindcss/vite` | ^4.3.5 | MIT | 样式引擎与 Vite 插件 |
| `vite` | ^7.3.8 | MIT | 构建 / dev server（**devDependency**） |
| `@vitejs/plugin-react` | ^5.2.0 | MIT | React 插件（devDependency） |
| `typescript` | ~5.9.3 | Apache-2.0 | 类型检查（devDependency） |
| `@types/react` / `@types/react-dom` / `@types/node` | ^19.3.4 / ^19.3.0 / ^22.0.0 | MIT | 类型声明（devDependency） |

设计约定参考：**shadcn/ui**（https://ui.shadcn.com ，MIT）的组件结构与命名；本仓库代码为手写，不直接包含 shadcn/ui 仓库源码文件。

### 后端依赖 License 摘要（`backend/pom.xml`）

| 依赖 | 版本 | License |
|---|---|---|
| Spring Boot（webmvc / security / jdbc / validation / actuator / flyway / oauth2-resource-server 等 starter） | 4.2.1（Spring Framework 7.1.1 / Spring Security 7.2.1） | Apache-2.0 |
| Flyway（core + `flyway-database-postgresql`） | 12.11.0 | Apache-2.0 |
| PostgreSQL JDBC Driver | 随 Spring Boot BOM（42.x） | BSD-2-Clause |
| BouncyCastle `bcprov-jdk18on` | 1.87 | MIT（Bouncy Castle License，类 MIT） |
| Jackson（`tools.jackson`） | 3.1.9（由 Spring Boot BOM 管理） | Apache-2.0 |
| Nimbus JOSE+JWT（`oauth2-resource-server` 传递引入） | 由 Spring Security BOM 管理 | Apache-2.0 |
| Tomcat（`spring-boot-starter-webmvc` 内嵌） | 由 Spring Boot BOM 管理 | Apache-2.0 |
| JUnit / AssertJ / Mockito / Spring Test | test scope | EPL-2.0 / Apache-2.0 / MIT / Apache-2.0 |

---

## 3. 21st.dev 组件接入规范

21st.dev（https://21st.dev ）是 shadcn/ui 风格的 React + TypeScript + Tailwind 组件注册表，组件通常带 `"use client"`、Tailwind 默认色板与 `framer-motion`/`motion` 动画。本基座把 21st.dev 作为租户侧视觉组件的主要参考来源（配合已经手写的 `components/ui/*` 打底）。截至 2026-12-30，落地页三个 hero 变体已按 21st.dev 三个 hero 组件参考改写（见 §4），其余组件仍为手写；**没有整段复制任何组件的源码文件**。接入时必须遵守以下步骤：

### 3.1 合入前检查

1. **License 先看**：组件页 / 源码头部声明的 License 必须是 MIT / Apache-2.0 / ISC / BSD 等宽松许可证，或作者明确授权；GPL/AGPL、无 License 声明、来源不明（无法确认作者）的**一律拒绝**。
2. **不直接带入 `"use client"`**：本项目是 Vite SPA，没有 Next.js Server Components；如组件带 `"use client"` 指令请删除。
3. **依赖收敛**：组件若依赖新包（如 `embla-carousel-react`、`@radix-ui/react-dialog`），先确认其 License 与体积，加入 `package.json`（`--registry=https://registry.npmmirror.com`），并在本文 §2 依赖表登记。
4. **动画库统一**：只用已安装的 `motion`（`import { motion } from 'motion/react'`），不引入 `framer-motion` 第二份。

### 3.2 令牌化改造（必须）

复制进 `src/components/ui/`（或 `src/components/<feature>/`）后，逐项替换：

| 组件里的写法 | 改为 |
|---|---|
| `bg-white`、`bg-zinc-950`、`bg-slate-50`、`text-gray-900` 等默认色板 | `bg-card`、`bg-background`、`text-foreground`、`text-muted-foreground` |
| `bg-violet-600`、`text-blue-500`、`from-indigo-500 to-purple-600` 等硬编码品牌/渐变 | `bg-primary`、`text-primary`、`text-primary-foreground`、`bg-accent`、`from-primary to-primary-dark` |
| `border-zinc-200`、`border-white/10` | `border-[var(--border)]` |
| `rounded-xl` / `rounded-2xl`（按钮/输入框/卡片） | `rounded-[var(--button-radius)]` / `rounded-[var(--input-radius)]` / `rounded-[var(--card-radius)]` |
| `text-red-600`、`bg-emerald-500`（状态色） | `text-[var(--danger)]`、`bg-[var(--success)]` |
| 固定 `shadow-lg` + 白底 | 保留阴影但底色走 `bg-card`，必要时用 `.shadow-elevated`（主题包会按 `data-theme` 调整） |
| 内联 `style={{ background: 'linear-gradient(...)' }}` | 改为 CSS 变量或主题类（如 `.page-canvas`、`.hero-showcase`）；租户不可控的内联渐变可保留，但不得写死某家租户品牌色 |
| `dangerouslySetInnerHTML` / 渲染 `children` 为 HTML 字符串 | **禁止**；内容一律 React 文本节点 |

### 3.3 登记（必须）

在本文 §4 的登记表中新增一行，**复制后立即填写**，缺项不合入：

```markdown
| 合入日期 | 组件（仓库路径） | 来源 URL / 作者 | License | 改动摘要 | 语义令牌化 | 引入的新依赖 |
|---|---|---|---|---|---|---|
| 2026-12-30 | `components/ui/example.tsx` | https://21st.dev/<author>/<component> · <Author> | MIT | 去掉 `"use client"`；删除内置 mock 数据；接入 `--button-radius` | 是（bg-zinc-900 → bg-card 等） | 无 |
```

### 3.4 验证

- `npm run build`（`tsc --noEmit && vite build`）通过；
- 在 A（紫/亮）、B（蓝/亮/胶囊）、C（橙/暗/近直角）三个租户下目视检查组件不「跳出主题」（尤其 C 店暗色：任何 `bg-white` 都会刺眼）；
- 若组件用于租户落地页区块，仍遵守区块五处同步（`AGENTS.md` §2.3），且不要给组件加接收租户 `className`/`style` 的入口。

---

## 4. 外部组件登记表

> 2026-12-30 起：落地页三个 hero 变体按 21st.dev 的三份 hero 参考**重写为原创实现**（未复制外部源码文件）。
> License 来源说明：`find({id})` 返回的源码载荷没有 License 字段，下表 License 以组件公开页（`https://21st.dev/@<author>/components/<slug>`）顶部的 License 声明为准（三份均为 MIT）。
> 第 3 行 B 店参考组件当日源码解锁次数已用完（`unlock_limit_reached`，每日 2 次），只依据公开页描述与预览图实现 2D 版，未拿到源码；解锁额度重置后如需对照可再补一轮 diff。

| 合入日期 | 组件（仓库路径） | 来源 URL / 作者 | License | 改动摘要 | 语义令牌化 | 引入的新依赖 |
|---|---|---|---|---|---|---|
| 2026-12-30 | `registry/blocks.tsx` → `HeroSplitCards`（`hero@split`，A 店首屏） | https://21st.dev/@felipemenezes098/components/hero-08 · @felipemenezes098（Split Hero With Image Cards） | MIT（组件页声明） | 按参考版式**改写**：上排左标题 / 右副标题 + 主次 CTA + 脚注；下排两张 `aspect-[16/10]` 图卡（左：品牌渐变卡 `.hero-showcase`，右：预约面板插画卡）。无外链图片；去掉 `react-wrap-balancer`（改 `text-balance`）、`@radix-ui/react-avatar`（改首字母圆徽）与演示 mock 文案；接入真实 `brand` / hero props | 是（`bg-card`/`bg-primary`/`text-primary-foreground`/`text-muted-foreground`/`border-[var(--border)]`、`rounded-[var(--card-radius)]` 等；无默认色板与品牌硬编码） | 无 |
| 2026-12-30 | `registry/blocks.tsx` → `HeroEditorialBand` + `hero@editorial`（C 店首屏） | https://21st.dev/@felipemenezes098/components/hero-07 · @felipemenezes098（Editorial Image Hero） | MIT（组件页声明） | 按参考版式**改写**：顶部通栏横向「刊头图带」（令牌渐变 + 内联 SVG 日出/蒸汽/山丘，下沿渐隐 `.editorial-band-fade`）；下方 12 栏网格：左 4 栏 tagline（`footerNote` + 脚注），右 6 栏 `.ink-display` 衬线大标题 + 副标题 + 主按钮 / 链接式次按钮；保留顶部刊头线与底部 `.editorial-rule`。无外链图片；去掉 `react-wrap-balancer` 与 mock 文案 | 是（`--primary`/`--foreground`/`--card`/`--background` 经 `color-mix` 派生；`text-muted-foreground`、`border-[var(--border)]`；无品牌硬编码） | 无 |
| 2026-12-30 | `registry/blocks.tsx` → `BarbellHero`（`hero@centered`，B 店首屏） | https://21st.dev/@emiralbayrak038/components/barbell-loader · Emirhan Albayrak（3D Barbell Loader Hero） | MIT（组件页声明；**未取到源码**：当日解锁上限，仅参考公开描述与预览图） | **原创实现**，只借鉴版式与交互概念：品牌色大卡内超大粗体标题 + 2D 杠铃片（CSS/SVG 绘制，弧排 logo 与最大片重）；底部条显示总重量（kg/lb）、每侧杠铃片多选（25/20/15/10/5，可点击）与「长按举起」按钮（按住约 1.1s 触发抬起反馈）。原组件用 Three.js，这里不引入 `three`；保留 `.barbell-*` 样式在 `src/index.css`，且不渲染 `.hero-showcase` | 是（`bg-primary`/`text-primary-foreground`/`text-background`/`bg-foreground`、`.barbell-*` 由 `--primary`/`--foreground` `color-mix` 派生） | 无 |

---

## 5. 新增/替换基础组件的检查单

- [ ] 在本文 §1 或 §4 登记来源与 License（手写也登记）
- [ ] 无默认 Tailwind 色板、无硬编码租户品牌色、无 `bg-white`（`ink` 暗色主题会破功）
- [ ] 圆角来自 `--button-radius` / `--input-radius` / `--card-radius`（或明确的 `rounded-full` 圆形例外）
- [ ] 颜色只用 `index.css` 里登记过的语义变量 / 工具类（新增变量时同步 `index.css` 与 `config-schema.md`）
- [ ] `npm run build` 通过；三租户（A/B/C）目视与 E2E 截图无回归
- [ ] 不引入 `dangerouslySetInnerHTML`、不接收租户可控 `className`/`style`
