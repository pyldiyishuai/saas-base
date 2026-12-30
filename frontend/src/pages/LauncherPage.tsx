import { useEffect, type ReactNode } from 'react'
import { useQuery } from '@tanstack/react-query'
import {
  ArrowRight,
  Blocks,
  BookOpen,
  CalendarDays,
  Check,
  ChevronRight,
  Database,
  ExternalLink,
  Globe,
  KeyRound,
  Layers,
  Palette,
  RefreshCw,
  Server,
  ShieldCheck,
  Sparkles,
  Terminal,
} from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { errorMessage, fetchCatalog, fetchDemoInfo } from '@/lib/api'
import type { TenantEntry } from '@/lib/tenant'
import { hostEntryUrl, pathEntryUrl } from '@/lib/tenant'
import type { CatalogResponse, DemoTenant } from '@/lib/types'

const METHOD_LABEL: Record<string, string> = {
  password: '密码',
  phone_code: '验证码',
}

const LAYERS = [
  {
    icon: Palette,
    index: '01',
    title: '主题包 · Theme Pack',
    ids: 'default · ink',
    body: '令牌预设（卡片、边框、圆角、展示字体）+ 默认视觉风格（背景装饰、排版）。通过 <html data-theme> 切换，是"一套设计的整体气质"。',
    example: 'A、B 两店共用 default 主题包；C 咖啡用 ink（墨色杂志风）。',
  },
  {
    icon: Sparkles,
    index: '02',
    title: '设计令牌 · Tokens',
    ids: '6 个 #RRGGBB 颜色',
    body: '每个租户自己的主色、背景色、前景色等，写入 --brand-* CSS 变量，再映射成 Tailwind / shadcn 语义色。只接受颜色值，不接受任何代码。',
    example: 'A #7C3AED（紫）· B #2563EB（蓝）· C #FF7A2F（熔岩橙）+ 深色底。',
  },
  {
    icon: Layers,
    index: '03',
    title: '登录模板 · Login Template',
    ids: 'split · editorial',
    body: '登录页版式是独立于主题包的一层，可以自由混搭。模板只决定版式，表单逻辑（登录方式开关、注册、验证码）全部共用。',
    example: 'A、B 用 split（左品牌面板 + 右表单）；C 用 editorial（杂志刊头 + 衬线标题）。',
  },
  {
    icon: Blocks,
    index: '04',
    title: '组件变体 · Component Variant',
    ids: 'rounded · pill',
    body: '同一套 shadcn 风格组件，通过 <html data-button> 控制按钮、选项卡等控件形状。组件来源（21st.dev 等）进仓库前统一做令牌化改造。',
    example: 'A 用 rounded；B、C 用 pill（胶囊按钮）。',
  },
  {
    icon: BookOpen,
    index: '05',
    title: '区块 Schema · Block Schema',
    ids: '8 种区块 · 17 个变体',
    body: '租户对外落地页由 JSON 区块树描述，通用渲染器按 type + variant 渲染。前后端用同一份契约做严格校验，未知字段、非法链接一律拒绝。',
    example: 'A：hero@split；B：hero@centered（同一 default 主题）；C：hero@editorial + menu@list。',
  },
]

function methodLabels(methods: string[]): string {
  return methods.map((m) => METHOD_LABEL[m] ?? m).join(' · ')
}

/**
 * 平台导览页（裸 localhost / 127.0.0.1）：
 * 展示三家演示租户的配置差异、入口地址、演示账号，以及区块目录与隔离机制说明。
 * 数据来自 /api/platform/demo-info 与 /api/catalog —— 唯一允许"跨租户读元信息"的只读入口。
 */
export default function LauncherPage({ entry }: { entry: TenantEntry }) {
  const apiBase = entry.apiBase

  const demoQuery = useQuery({
    queryKey: ['platform', 'demo-info'],
    queryFn: ({ signal }) => fetchDemoInfo(apiBase, signal),
  })
  const catalogQuery = useQuery({
    queryKey: ['platform', 'catalog'],
    queryFn: ({ signal }) => fetchCatalog(apiBase, signal),
  })

  useEffect(() => {
    document.title = 'saas-base · 多租户 SaaS 基座演示'
    document.documentElement.dataset.theme = 'default'
    document.documentElement.dataset.button = 'rounded'
  }, [])

  return (
    <div className="page-canvas relative min-h-screen overflow-x-hidden bg-background text-foreground">
      <div className="relative z-10">
        <header className="sticky top-0 z-40 border-b border-[var(--border)] bg-background/80 backdrop-blur-xl">
          <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
            <a href="#top" className="flex items-center gap-2.5">
              <span className="flex size-9 items-center justify-center rounded-[var(--button-radius)] bg-primary font-display text-base font-bold text-primary-foreground">
                S
              </span>
              <span className="font-display text-base font-semibold tracking-tight">saas-base</span>
              <span className="hidden rounded-full border border-[var(--border)] px-2.5 py-0.5 text-[11px] text-muted-foreground sm:inline-flex">
                多租户基座演示
              </span>
            </a>
            <nav className="hidden items-center gap-1 text-sm md:flex">
              {[
                ['#tenants', '租户入口'],
                ['#layers', '定制层级'],
                ['#catalog', '区块目录'],
                ['#isolation', '隔离机制'],
              ].map(([href, label]) => (
                <a
                  key={href}
                  href={href}
                  className="rounded-full px-3 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                >
                  {label}
                </a>
              ))}
            </nav>
            <a
              href="#tenants"
              className="inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline md:hidden"
            >
              租户入口
              <ChevronRight className="size-4" aria-hidden />
            </a>
          </div>
        </header>

        <main id="top">
          {/* Hero */}
          <section className="relative overflow-hidden">
            <div className="mx-auto w-full max-w-6xl px-5 pt-16 pb-14 sm:px-8 md:pt-24 md:pb-20">
              <div className="max-w-3xl">
                <div className="inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-card/70 px-3.5 py-1.5 text-xs font-medium text-primary">
                  <span className="size-1.5 rounded-full bg-primary" aria-hidden />
                  Spring Boot 4 · React 19 · PostgreSQL 16 RLS · 区块 Schema
                </div>
                <h1 className="mt-6 font-display text-4xl font-semibold leading-[1.08] tracking-tight sm:text-5xl lg:text-6xl">
                  一套基座，<span className="text-gradient-brand">多家租户</span>，各自体面。
                </h1>
                <p className="mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">
                  比主题包更细的定制粒度：主题包、设计令牌、登录模板、组件变体、落地页区块 Schema 全部按租户配置；
                  后端用 PostgreSQL 行级安全（RLS）强制执行隔离，跨租户读写一律 404。
                </p>
                <div className="mt-9 flex flex-wrap items-center gap-3">
                  <Button asChild size="lg">
                    <a href="#tenants">
                      查看三家演示租户
                      <ArrowRight aria-hidden />
                    </a>
                  </Button>
                  <Button asChild variant="outline" size="lg">
                    <a href="#catalog">区块目录</a>
                  </Button>
                  <a href={`${apiBase}/api/catalog`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 px-2 text-sm text-muted-foreground hover:text-foreground">
                    GET /api/catalog
                    <ExternalLink className="size-3.5" aria-hidden />
                  </a>
                </div>
              </div>

              <dl className="mt-14 grid grid-cols-2 gap-4 sm:grid-cols-4">
                {[
                  { value: '3 家', label: '演示租户，同一份代码' },
                  { value: '2 套', label: '主题包 · default / ink' },
                  { value: '8 种', label: '区块类型 · 17 个变体' },
                  { value: 'RLS', label: 'ENABLE + FORCE，应用账号无 BYPASSRLS' },
                ].map((s) => (
                  <div key={s.label} className="rounded-[var(--card-radius)] border border-[var(--border)] bg-card/80 p-5 shadow-elevated">
                    <dt className="font-display text-3xl font-semibold tracking-tight text-primary">{s.value}</dt>
                    <dd className="mt-1.5 text-sm leading-snug text-muted-foreground">{s.label}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>

          {/* 租户入口 */}
          <section id="tenants" className="scroll-mt-20 border-t border-[var(--border)] py-16 md:py-20">
            <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
              <SectionHeading
                kicker="Tenants"
                title="三家租户，同一份代码"
                subtitle="每张卡片的数据来自 /api/platform/demo-info（只读的平台导览元信息，不碰受 RLS 保护的业务表）。子域名入口与路径入口解析到同一个租户、同一份数据。"
              />

              {demoQuery.isPending ? (
                <div className="mt-10 grid gap-6 lg:grid-cols-3">
                  {[0, 1, 2].map((i) => (
                    <Skeleton key={i} className="h-[34rem] rounded-[var(--card-radius)]" />
                  ))}
                </div>
              ) : demoQuery.isError ? (
                <ErrorPanel message={errorMessage(demoQuery.error)} onRetry={() => demoQuery.refetch()} />
              ) : (
                <div className="mt-10 grid items-stretch gap-6 lg:grid-cols-3">
                  {demoQuery.data.tenants.map((t) => (
                    <TenantCard key={t.slug} tenant={t} smsCode={demoQuery.data.smsCode} />
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* 定制层级 */}
          <section id="layers" className="scroll-mt-20 border-t border-[var(--border)] py-16 md:py-20">
            <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
              <SectionHeading
                kicker="Layers"
                title="定制粒度：从主题包到单个区块"
                subtitle="每一层都是注册表里的受控 ID 或带 schema 的数据，租户配置里永远不能写任意 JS、HTML、CSS 或 className。"
              />
              <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
                {LAYERS.map(({ icon: Icon, index, title, ids, body, example }) => (
                  <article
                    key={index}
                    className="flex flex-col rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-6 shadow-elevated"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex size-11 items-center justify-center rounded-[var(--button-radius)] bg-primary/10 text-primary">
                        <Icon className="size-5" aria-hidden />
                      </div>
                      <span className="font-mono text-xs text-muted-foreground">{index}</span>
                    </div>
                    <h3 className="mt-5 font-display text-lg font-semibold text-foreground">{title}</h3>
                    <div className="mt-1.5 font-mono text-xs text-primary">{ids}</div>
                    <p className="mt-3 flex-1 text-sm leading-relaxed text-muted-foreground">{body}</p>
                    <p className="mt-4 border-t border-[var(--border)] pt-3 text-xs leading-relaxed text-muted-foreground">
                      <span className="font-medium text-foreground">演示里：</span>
                      {example}
                    </p>
                  </article>
                ))}

                <article className="flex flex-col justify-between rounded-[var(--card-radius)] border border-dashed border-[var(--border)] bg-muted/40 p-6">
                  <div>
                    <div className="flex size-11 items-center justify-center rounded-[var(--button-radius)] bg-primary text-primary-foreground">
                      <Server className="size-5" aria-hidden />
                    </div>
                    <h3 className="mt-5 font-display text-lg font-semibold text-foreground">为什么不是"给每个租户写一套页面"</h3>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
                      定制被拆成受控的注册表 + 数据；新增租户 = 插一行 tenants 配置 + 一份页面 Schema，
                      不需要新分支、新组件、新部署。所有约束在服务端再校验一遍：前端隐藏的按钮不算数。
                    </p>
                  </div>
                  <a href="#catalog" className="mt-5 inline-flex items-center gap-1 text-sm font-medium text-primary hover:underline">
                    看区块契约
                    <ArrowRight className="size-4" aria-hidden />
                  </a>
                </article>
              </div>
            </div>
          </section>

          {/* 区块目录 */}
          <section id="catalog" className="scroll-mt-20 border-t border-[var(--border)] py-16 md:py-20">
            <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
              <SectionHeading
                kicker="Catalog"
                title="区块目录与注册表契约"
                subtitle="来自 GET /api/catalog。每个区块只接受 schema 里列出的 props；variant 决定版式；单页最多 20 个区块且 id 必须唯一。"
              />
              {catalogQuery.isPending ? (
                <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
                  {Array.from({ length: 8 }).map((_, i) => (
                    <Skeleton key={i} className="h-64 rounded-[var(--card-radius)]" />
                  ))}
                </div>
              ) : catalogQuery.isError ? (
                <ErrorPanel message={errorMessage(catalogQuery.error)} onRetry={() => catalogQuery.refetch()} />
              ) : (
                <CatalogView catalog={catalogQuery.data} />
              )}
            </div>
          </section>

          {/* 隔离机制 */}
          <section id="isolation" className="scroll-mt-20 border-t border-[var(--border)] py-16 md:py-20">
            <div className="mx-auto w-full max-w-6xl px-5 sm:px-8">
              <SectionHeading
                kicker="Isolation"
                title="后端隔离：前端可以定制，但越不了界"
                subtitle="Pool 模式（共享库共享表）+ PostgreSQL RLS 起步，路由层预留 Silo。tenant_id 只来自入口解析，绝不信任请求体或查询参数。"
              />
              <div className="mt-10 grid gap-5 md:grid-cols-2">
                {[
                  {
                    icon: Globe,
                    title: '入口解析 · TenantEntryFilter',
                    body: '入口 = 路径前缀 /t/{slug}/…（优先）或 Host 子域名 {slug}.localhost。解析成功后剥掉路径前缀，控制器只面对 /api/…；裸 localhost 是平台导览页；未知租户在 /api/** 返回 404。',
                  },
                  {
                    icon: Database,
                    title: '数据库强制 · PostgreSQL RLS',
                    body: '业务表全部 ENABLE + FORCE ROW LEVEL SECURITY。表属主是 saas_owner（仅 Flyway 使用），应用账号 saas_app 无 BYPASSRLS 且不是表属主。事务内 set_config(\'app.tenant_id\', …, true)；没有上下文时一行都看不到、也写不进。',
                  },
                  {
                    icon: KeyRound,
                    title: 'Token 绑定 · JwtAuthFilter',
                    body: 'JWT（HS256）里带 tid 声明。入口租户与 tid 不一致时直接视为未认证 → 401。邮箱只在租户内唯一：同一邮箱可以在 A、B 两店各有一个账号，密码互不相通。',
                  },
                  {
                    icon: ShieldCheck,
                    title: '套餐与登录方式 · 服务端强制',
                    body: '登录方式开关（例如 B 店未开启验证码登录）、成员上限、预约上限都写进租户配置并由服务端校验；超出时返回 403。跨租户资源统一返回 404，不区分"不存在"和"属于别家"。',
                  },
                ].map(({ icon: Icon, title, body }) => (
                  <article key={title} className="rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-6 shadow-elevated">
                    <div className="flex items-center gap-3">
                      <div className="flex size-10 items-center justify-center rounded-[var(--button-radius)] bg-primary/10 text-primary">
                        <Icon className="size-5" aria-hidden />
                      </div>
                      <h3 className="font-display text-lg font-semibold text-foreground">{title}</h3>
                    </div>
                    <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{body}</p>
                  </article>
                ))}
              </div>

              <div className="mt-6 overflow-hidden rounded-[var(--card-radius)] border border-[var(--border)] shadow-elevated">
                <div className="flex items-center gap-2 border-b border-[var(--border)] bg-muted px-4 py-2.5 text-xs text-muted-foreground">
                  <Terminal className="size-3.5 text-primary" aria-hidden />
                  亲手验证（先登录任一租户，在工作台「复制 Token」）
                </div>
                <div className="terminal-box thin-scroll overflow-x-auto rounded-none border-0 p-4 sm:p-5">
                  <pre className="font-mono">{`# 1) A 店的 Token 去读外店预约 #3（B 店的种子预约）
curl -H "Authorization: Bearer $A_TOKEN" ${originOf(hostEntryUrl('shop-a'))}/api/bookings/3
→ 404 {"error":"预约不存在"}

# 2) 同一个 A 店 Token 拿到 B 店入口使用：tid 与入口不一致
curl -H "Authorization: Bearer $A_TOKEN" ${originOf(hostEntryUrl('shop-b'))}/api/me
→ 401 {"error":"未登录或凭证无效"}

# 3) B 店免费版未开启验证码登录：绕过界面直接调接口也没用
curl -X POST ${originOf(hostEntryUrl('shop-b'))}/api/auth/login \\
  -H "Content-Type: application/json" \\
  -d '{"loginType":"phone_code","phone":"13800000001","code":"123456"}'
→ 403 {"error":"本店未开启该登录方式"}

# 4) B 店免费版成员上限 3 人：注册第 4 个账号
curl -X POST ${originOf(hostEntryUrl('shop-b'))}/api/auth/register \\
  -H "Content-Type: application/json" \\
  -d '{"name":"第四人","email":"fourth@demo.local","password":"gym5678"}'
→ 403 {"error":"本店成员名额已满（免费版上限 3 人）"}`}</pre>
                </div>
              </div>
            </div>
          </section>
        </main>

        <footer className="border-t border-[var(--border)] py-10">
          <div className="mx-auto flex w-full max-w-6xl flex-col gap-4 px-5 text-sm text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
            <p>
              <span className="font-display font-semibold text-foreground">saas-base</span> · 多租户 SaaS 基座 · Spring Boot 4 + React 19 + PostgreSQL 16 RLS
            </p>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <a href={`${apiBase}/api/health`} target="_blank" rel="noreferrer" className="hover:text-foreground">
                /api/health
              </a>
              <a href={`${apiBase}/api/catalog`} target="_blank" rel="noreferrer" className="hover:text-foreground">
                /api/catalog
              </a>
              <a href={`${apiBase}/api/platform/demo-info`} target="_blank" rel="noreferrer" className="hover:text-foreground">
                /api/platform/demo-info
              </a>
            </div>
          </div>
        </footer>
      </div>
    </div>
  )
}

function originOf(url: string): string {
  try {
    return new URL(url, window.location.origin).origin
  } catch {
    return url
  }
}

function SectionHeading({ kicker, title, subtitle }: { kicker: string; title: string; subtitle: string }) {
  return (
    <div className="max-w-2xl">
      <div className="text-[11px] font-medium uppercase tracking-[0.28em] text-primary">{kicker}</div>
      <h2 className="mt-3 font-display text-3xl font-semibold tracking-tight sm:text-4xl">{title}</h2>
      <p className="mt-4 text-base leading-relaxed text-muted-foreground">{subtitle}</p>
    </div>
  )
}

function ErrorPanel({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className="mt-10 rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-8 text-center shadow-elevated">
      <div className="font-display text-lg font-semibold">数据加载失败</div>
      <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      <Button className="mt-5" variant="outline" onClick={onRetry}>
        <RefreshCw aria-hidden />
        重试
      </Button>
    </div>
  )
}

function ConfigLine({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono font-medium text-foreground">{value}</span>
    </div>
  )
}

function TenantCard({ tenant, smsCode }: { tenant: DemoTenant; smsCode: string }) {
  const { brand, slug } = tenant
  const tokens = brand.tokens
  const swatches: Array<[string, string | null | undefined]> = [
    ['primary', tokens.primary],
    ['primaryDark', tokens.primaryDark],
    ['accent', tokens.accent],
    ['background', tokens.background],
    ['foreground', tokens.foreground],
    ['onPrimary', tokens.onPrimary],
  ]
  const hostUrl = hostEntryUrl(slug)
  const pathUrl = pathEntryUrl(slug)

  return (
    <article className="flex flex-col overflow-hidden rounded-[var(--card-radius)] border border-[var(--border)] bg-card shadow-elevated">
      <div
        className="h-1.5 w-full"
        style={{ background: `linear-gradient(90deg, ${tokens.primary}, ${tokens.primaryDark ?? tokens.primary})` }}
        aria-hidden
      />
      <div className="flex flex-1 flex-col gap-5 p-6">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3">
            <span
              className="flex size-12 shrink-0 items-center justify-center font-display text-xl font-bold"
              style={{
                backgroundColor: tokens.primary,
                color: tokens.onPrimary ?? '#ffffff',
                borderRadius: brand.buttonShape === 'pill' ? '9999px' : '0.75rem',
              }}
            >
              {brand.logoText}
            </span>
            <div>
              <h3 className="font-display text-xl font-semibold tracking-tight">{tenant.name}</h3>
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                <code className="rounded bg-muted px-1.5 py-0.5 font-mono">{slug}.localhost</code>
                <span>· {tenant.plan}</span>
              </div>
            </div>
          </div>
          <Badge variant="outline" className="shrink-0 font-mono">
            #{slug}
          </Badge>
        </div>

        <div>
          <p className="font-medium leading-snug text-foreground">{brand.welcomeText}</p>
          {brand.subText && <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{brand.subText}</p>}
        </div>

        <div className="space-y-2 rounded-[var(--input-radius)] border border-[var(--border)] bg-muted/50 p-3.5 text-xs">
          <ConfigLine label="主题包 themePack" value={brand.themePack} />
          <ConfigLine label="登录模板 loginTemplate" value={brand.loginTemplate} />
          <ConfigLine label="按钮形状 buttonShape" value={brand.buttonShape} />
          <ConfigLine label="登录方式 loginMethods" value={methodLabels(brand.loginMethods)} />
          <ConfigLine label="套餐上限" value={`${tenant.limits.maxMembers} 人 / ${tenant.limits.maxBookings} 条预约`} />
          <div className="flex items-center justify-between gap-3 border-t border-dashed border-[var(--border)] pt-2.5">
            <span className="text-muted-foreground">设计令牌</span>
            <span className="flex items-center gap-1.5">
              {swatches
                .filter(([, value]) => Boolean(value))
                .map(([name, value]) => (
                  <span
                    key={name}
                    title={`${name}: ${value}`}
                    className="size-4 rounded-full border border-black/10 shadow-sm"
                    style={{ backgroundColor: value as string }}
                  />
                ))}
              <span className="ml-1 font-mono text-[11px] text-muted-foreground">{tokens.primary}</span>
            </span>
          </div>
        </div>

        <div>
          <div className="mb-2 text-[11px] font-medium uppercase tracking-[0.18em] text-muted-foreground">
            演示账号 · 密码登录
          </div>
          <ul className="space-y-2">
            {tenant.users.map((u) => (
              <li key={u.email} className="rounded-[var(--input-radius)] border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-2">
                    <span className="font-medium text-foreground">{u.name}</span>
                    <Badge variant={u.role === 'owner' ? 'default' : 'muted'} className="px-1.5 py-0 text-[10px] leading-4">
                      {u.role === 'owner' ? '店主' : '成员'}
                    </Badge>
                  </span>
                  <span className="font-mono text-[11px] text-muted-foreground">{u.phone}</span>
                </div>
                <div className="mt-1 font-mono text-[11px] text-muted-foreground">
                  {u.email} · <span className="text-foreground">{u.password}</span>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="flex flex-wrap gap-1.5 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1">
            <CalendarDays className="size-3" aria-hidden />
            种子预约 {tenant.seedBookingIds.map((id) => `#${id}`).join('、')}
          </span>
          <span className="rounded-full bg-muted px-2.5 py-1">越权测试目标 #{tenant.foreignBookingId}</span>
          <span className="rounded-full bg-muted px-2.5 py-1">验证码 {smsCode}</span>
        </div>

        <div className="mt-auto grid gap-2 pt-1 sm:grid-cols-2">
          <Button asChild className="w-full">
            <a href={hostUrl}>
              子域名入口
              <ExternalLink aria-hidden />
            </a>
          </Button>
          <Button asChild variant="outline" className="w-full">
            <a href={pathUrl}>路径入口 /t/{slug}/</a>
          </Button>
          <a
            href={`${hostUrl}login`}
            className="sm:col-span-2 mt-0.5 inline-flex items-center justify-center gap-1 text-xs font-medium text-primary hover:underline"
          >
            直接去登录页
            <ArrowRight className="size-3.5" aria-hidden />
          </a>
        </div>
      </div>
    </article>
  )
}

function CatalogView({ catalog }: { catalog: CatalogResponse }) {
  const { registry, blocks } = catalog
  return (
    <div className="mt-10 space-y-8">
      <div className="flex flex-wrap gap-x-6 gap-y-3 rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-5 text-xs shadow-elevated">
        {(
          [
            ['themePacks', registry.themePacks],
            ['loginTemplates', registry.loginTemplates],
            ['buttonShapes', registry.buttonShapes],
            ['loginMethods', registry.loginMethods],
          ] as Array<[string, string[]]>
        ).map(([name, values]) => (
          <div key={name} className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-muted-foreground">{name}</span>
            {values.map((v) => (
              <span key={v} className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-1 font-mono font-medium text-primary">
                <Check className="size-3" aria-hidden />
                {v}
              </span>
            ))}
          </div>
        ))}
      </div>

      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-4">
        {blocks.map((b) => (
          <article key={b.type} className="flex flex-col rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-5 shadow-elevated">
            <div className="flex items-center justify-between gap-2">
              <code className="rounded bg-muted px-2 py-0.5 font-mono text-xs font-semibold text-primary">{b.type}</code>
              <span className="text-xs text-muted-foreground">{b.variants.length} 变体</span>
            </div>
            <h3 className="mt-3 font-display text-base font-semibold text-foreground">{b.title}</h3>
            <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">{b.description}</p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {b.variants.map((v) => (
                <span
                  key={v}
                  className={
                    v === b.defaultVariant
                      ? 'rounded-full bg-primary px-2 py-0.5 font-mono text-[11px] text-primary-foreground'
                      : 'rounded-full border border-[var(--border)] px-2 py-0.5 font-mono text-[11px] text-muted-foreground'
                  }
                >
                  {v}
                  {v === b.defaultVariant ? ' ·默认' : ''}
                </span>
              ))}
            </div>
            <ul className="mt-4 space-y-1.5 border-t border-[var(--border)] pt-3 text-[11px]">
              {b.props.map((p) => (
                <li key={p.name} className="flex items-start justify-between gap-2">
                  <span className="font-mono text-foreground">
                    {p.name}
                    {p.required ? <span className="text-[var(--danger)]">*</span> : null}
                  </span>
                  <span className="text-right font-mono text-muted-foreground">{p.type}</span>
                </li>
              ))}
            </ul>
          </article>
        ))}
      </div>

      <p className="text-xs leading-relaxed text-muted-foreground">
        带 <span className="font-mono text-[var(--danger)]">*</span> 为必填 prop。新增区块需要四处同步：后端{' '}
        <code className="font-mono">BlockCatalog + PageSchemaValidator</code>、前端{' '}
        <code className="font-mono">src/lib/schemas.ts + src/registry/blocks.tsx</code>、文档{' '}
        <code className="font-mono">docs/catalog.md</code>。
      </p>
    </div>
  )
}
