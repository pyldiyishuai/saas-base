# ADR-0003：前端选型 —— React 19 + Vite + Tailwind v4 + shadcn 风格注册表，组件主要来源 21st.dev

- **状态**：已采纳（2026-12）
- **相关**：`frontend/package.json`、`frontend/vite.config.ts`、`frontend/src/index.css`、`frontend/src/components/`、`docs/components.md`

## 背景

前端要同时做到：
1. 同一个构建产物服务多家租户，外观差异全部来自运行时配置（主题包 / 令牌 / 登录模板 / 按钮形状 / 首页区块 Schema）；
2. 租户可以「定制得很细」，但绝不能把租户提供的 JS / HTML / CSS 带进页面；
3. 组件要达到现代 SaaS 的观感，主要来源 21st.dev（React + TypeScript + Tailwind + shadcn/ui 风格），复制进仓库后能按统一约定做「令牌化」改造；
4. 构建产物简单：一个 jar 同时提供 SPA 与 API，本地开发有热更新。

## 决策

- **框架**：React 19.3.1 + TypeScript 5.9.3 + Vite 7.3.8（`@vitejs/plugin-react`）。
- **路由**：`react-router-dom` 7（`BrowserRouter`，路径入口时 `basename="/t/<slug>"`）。
- **数据请求**：`@tanstack/react-query` 5（品牌配置、页面 Schema、`/api/me`、预约列表；`retry: false` 用于 `brand-config` 以便快速进入错误页）。
- **校验**：`zod` 4，作为后端 `BrandConfigValidator` / `PageSchemaValidator` 的**镜像**（`strictObject`、`safeParse`），只做前端早失败与防脏数据，不替代后端。
- **样式**：Tailwind CSS 4（`@tailwindcss/vite` 插件，CSS-first 配置）+ `src/index.css`：
  - 语义变量（`--background`、`--foreground`、`--primary`、`--primary-foreground`、`--accent`、`--card`、`--muted`、`--muted-foreground`、`--border`、`--ring`、`--danger`、`--success` 等）在 `:root` 用 `var(--brand-*, fallback)` 定义，`html[data-theme=<id>]` 主题包可覆盖；
  - `@theme inline` 把语义变量映射为 Tailwind 工具类（`bg-background`、`text-foreground`、`bg-primary`、`rounded-[var(--card-radius)]` 等）；
  - 主题包放在 `src/themes/<id>.css`，所有选择器限定 `html[data-theme="<id>"]`，只放令牌预设与视觉装饰类，不写死品牌色；
  - 组件变体通过 `<html data-button="rounded|pill">` → `--button-radius`（`0.65rem` / `9999px`）。
- **组件**：shadcn/ui 约定（`src/components/ui/*`，CVA + `cn()` + Radix 原语 + `asChild`）。基础组件先手写；**21st.dev 作为租户侧视觉组件的主要来源**，复制进仓库后必须：删除 `"use client"`、改用语义令牌、动画统一用 `motion`、在 `docs/components.md` 登记来源/作者/License/改动；License 不清晰的拒绝合入。
- **图标 / 动画**：`lucide-react`（ISC）；`motion` 15（`motion/react`，区块滚动入场 `whileInView`）。
- **UI 原语**：`@radix-ui/react-slot`、`react-label`、`react-tabs`（MIT），其余基础组件用原生元素 + Tailwind。
- **不使用**：Next.js（无 SSR/SEO 需求、要打成单个 jar）、组件库整包（MUI/Antd/Chakra —— 定制主题需要覆盖大量内部样式，体积大，与「令牌驱动 + 注册表」的路线冲突）、CSS-in-JS 运行时（与 Tailwind 语义令牌体系重复）。
- **构建集成**：`vite.config.ts` 的 `build.outDir = ../backend/src/main/resources/static`（`emptyOutDir: true`）；dev server 5173 代理 `/api` 与 `^/t/[A-Za-z0-9_-]+/api` 到 `http://localhost:8080`，`changeOrigin: false` 保留 `Host`（否则 `shop-a.localhost:5173` 的 Host 入口会被改写为 `localhost` 而失效）。
- **入口**：Vite 构建产物被 Spring Boot 作为静态资源直接提供；`/`、`/login`、`/app` 由 `SpaController` 返回 `index.html`（见 ADR-0006）。
- **Token 存储**：`localStorage`，键 `saas-base.token.<slug>`，按租户隔离，同一浏览器可同时登录多家店。

## 后果

**正面**
- 换主题包 / 令牌 / 按钮形状不需要改任何组件代码，只改数据库配置 + 刷新；组件只消费语义令牌。
- 组件来源不锁定：手写 shadcn 风格与 21st.dev 复制件遵循同一套「语义令牌 + `cn()` + CVA」约定，可以逐个替换。
- 一个 `npm run build` 直接产出到后端静态目录，`app.ps1 build` 打包成单个 jar。
- 类型安全：区块注册表 `BLOCK_RENDERERS` 是 `Record<Block['type'], ...>`，新增 type 时编译期提示补全；zod 类型由 schema 推导。

**代价 / 约束**
- Tailwind v4 的 CSS-first 配置与 v3 的 `tailwind.config.js` 写法不同，需要熟悉 `@theme inline` 与 `@import "tailwindcss"`。
- 主 chunk 目前 > 500 kB（motion + zod + Radix + 区块渲染都在一个包里），未做代码分割；作为作品集可接受，生产可对落地页/工作台做 `React.lazy` 拆分。
- 21st.dev 免费账号拉取有限次，目前 `components/ui/*` 全部手写；`docs/components.md` 如实记录，未虚构已复制组件。
- Vite dev 代理必须保留 Host（`changeOrigin: false`），否则 Host 入口在 dev 下不可用。

## 被否决的选项

| 选项 | 否决原因 |
|---|---|
| Next.js（App Router） | 需要 Node 运行时或静态导出；本项目要一个 Spring Boot jar 同时服务 SPA 与 API；租户是运行时由 Host/路径决定的，SSG 不适用 |
| 整包组件库（MUI / Ant Design / Chakra） | 主题化成「每租户不同令牌 + 不同圆角 + 暗色/亮色主题包」需要大量内部样式覆盖；与 21st.dev/shadcn「源码在仓库里、直接用 Tailwind 类」的定制粒度不符 |
| CSS Modules / styled-components | 与 Tailwind 语义工具类重复；运行时 CSS-in-JS 增加包体与 SSR 心智负担（虽无 SSR） |
| 直接让租户提供 CSS 变量之外的样式表 | 无法白名单校验，XSS/界面破坏风险；与 ADR-0004 的「注册表 + 白名单」冲突 |
| 组件库整包引入 21st.dev 依赖清单里的所有 Radix 包 | 体积膨胀；按需只装 `slot/label/tabs`，需要新的原语时再逐项加入并登记 |
