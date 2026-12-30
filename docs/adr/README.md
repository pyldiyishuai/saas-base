# 架构决策记录（ADR）索引 · saas-base

每份 ADR 记录一个**已经落地**的架构选择：背景、决策、后果与被否决的选项。代码与文档冲突时，以 ADR + 代码为准并回头修正文档。
需要推翻某个决策时，不要改写历史 ADR，而是新增一份 ADR 并注明「Supersedes ADR-000x」。

| 编号 | 标题 | 状态 | 日期 |
|---|---|---|---|
| [0001](./0001-pool-shared-schema-with-rls.md) | 多租户隔离：Pool（共享库共享表）+ PostgreSQL RLS，路由层预留 Silo | 已采纳 | 2026-12 |
| [0002](./0002-backend-spring-boot-jdbc.md) | 后端选型：Spring Boot 4 + JDBC（`JdbcClient`），不用 JPA | 已采纳 | 2026-12 |
| [0003](./0003-frontend-react-vite-tailwind-registry.md) | 前端选型：React 19 + Vite + Tailwind v4 + shadcn 风格注册表，组件主要来源 21st.dev | 已采纳 | 2026-12 |
| [0004](./0004-layered-tenant-customization.md) | 租户定制分层：主题包 / 令牌 / 登录模板 / 组件变体，全部注册表驱动、白名单取值 | 已采纳 | 2026-12 |
| [0005](./0005-home-page-block-schema.md) | 首页 = JSON 区块 Schema + 注册表渲染器，前后端双重校验 | 已采纳 | 2026-12 |
| [0006](./0006-tenant-entry-and-spa-fallback.md) | 租户入口解析（路径优先 + Host）与 SPA 回退直接写回资源 | 已采纳 | 2026-12 |

## 相关文档

- [`../../AGENTS.md`](../../AGENTS.md) — 硬约束与检查清单
- [`../architecture.md`](../architecture.md) — 当前架构的完整描述
- [`../invariants.md`](../invariants.md) — 不变量与威胁模型
