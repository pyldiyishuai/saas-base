import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, Check, Clock, Heart, Quote, ShieldCheck, Sparkles, Users } from 'lucide-react'

import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import type {
  Block,
  BrandConfig,
  Cta,
  CtaBlock,
  FeaturesBlock,
  FooterBlock,
  HeroBlock,
  MenuBlock,
  PricingBlock,
  StatsBlock,
  TestimonialsBlock,
} from '@/lib/schemas'

/**
 * 区块渲染注册表：区块 Schema 里的 type 在这里映射到渲染函数，variant 决定版式。
 *
 * 约束（详见 docs/catalog.md）：
 *   - 每个区块只能渲染 Schema 里受控的 props，文本全部走 React 文本节点（自动转义），绝不 dangerouslySetInnerHTML；
 *   - 链接只允许 https://、/ 站内路径、# 锚点（后端 + 前端 zod 双重校验，这里再做一次防御性判断）；
 *   - 渲染函数不接收 className / style / children 之类的 props，租户配置无法注入任意样式。
 * 新增区块时：1) 后端 BlockCatalog + PageSchemaValidator 登记；2) 前端 schemas.ts 加 zod schema；
 *              3) 这里加渲染函数；4) 更新 docs/catalog.md。
 */

export interface BlockRenderContext {
  brand: BrandConfig
}

type CtaVariant = 'default' | 'secondary' | 'outline' | 'ghost'
type CtaSize = 'sm' | 'default' | 'lg'

function isSafeHref(href: string): boolean {
  return !/\s/.test(href) && (href.startsWith('https://') || href.startsWith('#') || (href.startsWith('/') && !href.startsWith('//')))
}

/** 受控链接：站内路径走 React Router（自动带上路径入口的 basename），锚点原样，https 外链新窗口打开。 */
export function SmartLink({ href, className, children }: { href: string; className?: string; children: ReactNode }) {
  if (!isSafeHref(href)) {
    return <span className={className}>{children}</span>
  }
  if (href.startsWith('https://')) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
      </a>
    )
  }
  if (href.startsWith('#')) {
    return (
      <a href={href} className={className}>
        {children}
      </a>
    )
  }
  return (
    <Link to={href} className={className}>
      {children}
    </Link>
  )
}

function CtaLink({
  cta,
  variant = 'default',
  size = 'default',
  withArrow = true,
  className,
}: {
  cta: Cta
  variant?: CtaVariant
  size?: CtaSize
  withArrow?: boolean
  className?: string
}) {
  const content = (
    <>
      <span>{cta.label}</span>
      {withArrow && <ArrowRight aria-hidden />}
    </>
  )
  const href = isSafeHref(cta.href) ? cta.href : '#'
  if (href.startsWith('https://')) {
    return (
      <Button asChild variant={variant} size={size} className={className}>
        <a href={href} target="_blank" rel="noopener noreferrer">
          {content}
        </a>
      </Button>
    )
  }
  if (href.startsWith('#')) {
    return (
      <Button asChild variant={variant} size={size} className={className}>
        <a href={href}>{content}</a>
      </Button>
    )
  }
  return (
    <Button asChild variant={variant} size={size} className={className}>
      <Link to={href}>{content}</Link>
    </Button>
  )
}

function Container({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('mx-auto w-full max-w-6xl px-5 sm:px-8', className)}>{children}</div>
}

function SectionIntro({
  title,
  subtitle,
  align = 'left',
  className,
}: {
  title?: string | null
  subtitle?: string | null
  align?: 'left' | 'center'
  className?: string
}) {
  if (!title && !subtitle) return null
  return (
    <div className={cn('mb-10 max-w-2xl md:mb-12', align === 'center' && 'mx-auto text-center', className)}>
      {title && <h2 className="font-display text-3xl font-semibold tracking-tight text-foreground md:text-4xl">{title}</h2>}
      {subtitle && <p className="mt-3 text-base leading-relaxed text-muted-foreground">{subtitle}</p>}
    </div>
  )
}

// ---------------------------------------------------------------------------
// hero
// ---------------------------------------------------------------------------

function HeroShowcase({ brand }: { brand: BrandConfig }) {
  return (
    <div className="hero-showcase relative flex min-h-[21rem] flex-col justify-between overflow-hidden rounded-[calc(var(--card-radius)+0.3rem)] p-7 text-primary-foreground sm:p-9">
      <div className="pointer-events-none absolute -right-20 -top-24 size-72 rounded-full border border-white/15" aria-hidden />
      <div className="pointer-events-none absolute -right-8 -top-12 size-44 rounded-full border border-white/20" aria-hidden />
      <div className="relative flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex size-11 items-center justify-center rounded-[calc(var(--button-radius)+0.1rem)] bg-white/15 font-display text-xl font-bold backdrop-blur">
            {brand.logoText}
          </div>
          <div>
            <div className="text-sm font-semibold leading-tight">{brand.displayName}</div>
            <div className="text-xs uppercase tracking-[0.2em] opacity-70">Member Portal</div>
          </div>
        </div>
        <span className="rounded-full border border-white/25 px-3 py-1 text-[11px] tracking-wide opacity-90">在线预约</span>
      </div>
      <div className="relative py-8">
        <p className="font-display text-2xl font-semibold leading-snug sm:text-[1.75rem]">{brand.welcomeText}</p>
        {brand.subText && <p className="mt-3 max-w-sm text-sm leading-relaxed opacity-80">{brand.subText}</p>}
      </div>
      <div className="relative grid grid-cols-3 gap-2 text-center text-xs">
        {['选时间预约', '会员档案', '价格透明'].map((label) => (
          <div key={label} className="rounded-[var(--button-radius)] bg-white/12 px-2 py-2.5 font-medium backdrop-blur-sm">
            {label}
          </div>
        ))}
      </div>
    </div>
  )
}

function HeroBlockView({ block, brand }: { block: HeroBlock; brand: BrandConfig }) {
  const p = block.props

  if (block.variant === 'editorial') {
    return (
      <div className="pt-10 pb-16 md:pt-16 md:pb-24">
        <Container>
          <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-4 text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
            <span className="text-primary">{p.kicker || 'Editorial'}</span>
            <span className="hidden sm:inline">
              ISSUE · {brand.logoText} — {brand.displayName}
            </span>
            <span>Est. 2026</span>
          </div>
          <div className="grid gap-10 pt-12 md:grid-cols-[1fr_14rem] md:gap-14 md:pt-16">
            <div>
              <h1 className="ink-display font-display text-[2.6rem] leading-[1.08] text-foreground sm:text-6xl lg:text-[4.6rem]">
                {p.title}
              </h1>
              {p.subtitle && <p className="mt-7 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">{p.subtitle}</p>}
              {(p.primaryCta || p.secondaryCta) && (
                <div className="mt-10 flex flex-wrap items-center gap-3">
                  {p.primaryCta && <CtaLink cta={p.primaryCta} size="lg" />}
                  {p.secondaryCta && <CtaLink cta={p.secondaryCta} variant="outline" size="lg" />}
                </div>
              )}
            </div>
            <aside className="hidden flex-col justify-between border-l border-[var(--border)] pl-8 md:flex">
              <div>
                <div className="font-display text-6xl leading-none text-primary">{brand.logoText}</div>
                <p className="mt-5 text-sm leading-relaxed text-muted-foreground">{brand.welcomeText}</p>
              </div>
              {p.footnote && <p className="mt-10 text-xs leading-relaxed text-muted-foreground">{p.footnote}</p>}
            </aside>
          </div>
          {p.footnote && <p className="mt-8 text-xs leading-relaxed text-muted-foreground md:hidden">{p.footnote}</p>}
          <div className="editorial-rule mt-12 pt-5 text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
            Keep scrolling — menu, story &amp; reservations below
          </div>
        </Container>
      </div>
    )
  }

  if (block.variant === 'centered') {
    return (
      <div className="pt-14 pb-16 md:pt-24 md:pb-24">
        <Container className="text-center">
          {p.kicker && (
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-card/70 px-3.5 py-1.5 text-xs font-medium tracking-wide text-primary">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden />
              {p.kicker}
            </div>
          )}
          <h1 className="mx-auto max-w-4xl font-display text-4xl font-semibold leading-[1.1] tracking-tight text-foreground sm:text-5xl lg:text-6xl">
            {p.title}
          </h1>
          {p.subtitle && <p className="mx-auto mt-6 max-w-2xl text-base leading-relaxed text-muted-foreground sm:text-lg">{p.subtitle}</p>}
          {(p.primaryCta || p.secondaryCta) && (
            <div className="mt-9 flex flex-wrap items-center justify-center gap-3">
              {p.primaryCta && <CtaLink cta={p.primaryCta} size="lg" />}
              {p.secondaryCta && <CtaLink cta={p.secondaryCta} variant="outline" size="lg" />}
            </div>
          )}
          {p.footnote && (
            <p className="mx-auto mt-8 flex max-w-xl items-start justify-center gap-2 text-left text-xs leading-relaxed text-muted-foreground">
              <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
              <span>{p.footnote}</span>
            </p>
          )}
          <div className="mx-auto mt-14 max-w-3xl overflow-hidden rounded-[calc(var(--card-radius)+0.15rem)] border border-[var(--border)] bg-card shadow-elevated">
            <div className="flex items-center gap-1.5 border-b border-[var(--border)] px-4 py-3">
              <span className="size-2.5 rounded-full bg-primary/70" aria-hidden />
              <span className="size-2.5 rounded-full bg-primary/35" aria-hidden />
              <span className="size-2.5 rounded-full bg-primary/15" aria-hidden />
              <span className="ml-3 truncate font-mono text-[11px] text-muted-foreground">{brand.displayName.toLowerCase().replace(/\s+/g, '-')}.saas-base</span>
            </div>
            <div className="flex flex-col items-start gap-4 p-6 text-left sm:flex-row sm:items-center">
              <div className="flex size-14 shrink-0 items-center justify-center rounded-[var(--button-radius)] bg-primary font-display text-2xl font-bold text-primary-foreground">
                {brand.logoText}
              </div>
              <div>
                <div className="font-display text-lg font-semibold text-foreground">{brand.welcomeText}</div>
                {brand.subText && <div className="mt-1 text-sm leading-relaxed text-muted-foreground">{brand.subText}</div>}
              </div>
            </div>
          </div>
        </Container>
      </div>
    )
  }

  // split（默认）
  return (
    <div className="pt-12 pb-16 md:pt-20 md:pb-24">
      <Container>
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
          <div>
            {p.kicker && (
              <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-[var(--border)] bg-card/70 px-3.5 py-1.5 text-xs font-medium tracking-wide text-primary">
                <span className="size-1.5 rounded-full bg-primary" aria-hidden />
                {p.kicker}
              </div>
            )}
            <h1 className="font-display text-4xl font-semibold leading-[1.12] tracking-tight text-foreground sm:text-5xl lg:text-[3.35rem]">
              {p.title}
            </h1>
            {p.subtitle && <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">{p.subtitle}</p>}
            {(p.primaryCta || p.secondaryCta) && (
              <div className="mt-9 flex flex-wrap items-center gap-3">
                {p.primaryCta && <CtaLink cta={p.primaryCta} size="lg" />}
                {p.secondaryCta && <CtaLink cta={p.secondaryCta} variant="outline" size="lg" />}
              </div>
            )}
            {p.footnote && (
              <p className="mt-8 flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                <span>{p.footnote}</span>
              </p>
            )}
          </div>
          <HeroShowcase brand={brand} />
        </div>
      </Container>
    </div>
  )
}

// ---------------------------------------------------------------------------
// stats
// ---------------------------------------------------------------------------

function StatsBlockView({ block }: { block: StatsBlock }) {
  const p = block.props

  if (block.variant === 'cards') {
    return (
      <div className="py-12 md:py-16">
        <Container>
          <SectionIntro title={p.title} />
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {p.items.map((item, i) => (
              <div key={`${item.label}-${i}`} className="rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-6 shadow-elevated">
                <div className="flex items-start justify-between gap-3">
                  <div className="font-display text-3xl font-semibold tracking-tight text-primary md:text-4xl">{item.value}</div>
                  <span className="font-mono text-xs text-muted-foreground">0{i + 1}</span>
                </div>
                <div className="mt-2 text-sm text-muted-foreground">{item.label}</div>
              </div>
            ))}
          </div>
        </Container>
      </div>
    )
  }

  return (
    <div className="py-12 md:py-16">
      <Container>
        <SectionIntro title={p.title} />
        <div className="grid grid-cols-2 gap-y-8 rounded-[var(--card-radius)] border border-[var(--border)] bg-card px-6 py-8 shadow-elevated sm:grid-cols-4 sm:px-2">
          {p.items.map((item, i) => (
            <div
              key={`${item.label}-${i}`}
              className={cn('px-2 text-center sm:px-6', i > 0 && 'sm:border-l sm:border-[var(--border)]', i === 2 && 'sm:border-l-0 lg:border-l')}
            >
              <div className="font-display text-3xl font-semibold tracking-tight text-primary md:text-4xl">{item.value}</div>
              <div className="mt-1.5 text-sm text-muted-foreground">{item.label}</div>
            </div>
          ))}
        </div>
      </Container>
    </div>
  )
}

// ---------------------------------------------------------------------------
// features
// ---------------------------------------------------------------------------

const FEATURE_ICONS = [Sparkles, ShieldCheck, Clock, Heart, Users] as const

function FeaturesBlockView({ block }: { block: FeaturesBlock }) {
  const p = block.props

  if (block.variant === 'list') {
    return (
      <div className="py-14 md:py-20">
        <Container>
          <SectionIntro title={p.title} subtitle={p.subtitle} />
          <div className="border-t border-[var(--border)]">
            {p.items.map((item, i) => (
              <div
                key={`${item.title}-${i}`}
                className="grid gap-3 border-b border-[var(--border)] py-6 md:grid-cols-[3.5rem_1fr_1.25fr] md:items-baseline md:gap-6"
              >
                <div className="font-display text-sm font-semibold tracking-widest text-primary">{String(i + 1).padStart(2, '0')}</div>
                <h3 className="font-display text-xl font-semibold text-foreground md:text-2xl">{item.title}</h3>
                {item.description && <p className="text-sm leading-relaxed text-muted-foreground md:text-base">{item.description}</p>}
              </div>
            ))}
          </div>
        </Container>
      </div>
    )
  }

  return (
    <div className="py-14 md:py-20">
      <Container>
        <SectionIntro title={p.title} subtitle={p.subtitle} align="center" />
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {p.items.map((item, i) => {
            const Icon = FEATURE_ICONS[i % FEATURE_ICONS.length]
            return (
              <div
                key={`${item.title}-${i}`}
                className="group rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-6 shadow-elevated transition-transform duration-300 hover:-translate-y-1"
              >
                <div className="mb-5 flex size-11 items-center justify-center rounded-[var(--button-radius)] bg-primary/10 text-primary">
                  <Icon className="size-5" aria-hidden />
                </div>
                <h3 className="font-display text-lg font-semibold text-foreground">{item.title}</h3>
                {item.description && <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{item.description}</p>}
              </div>
            )
          })}
        </div>
      </Container>
    </div>
  )
}

// ---------------------------------------------------------------------------
// menu（咖啡菜单 / 课程表通用）
// ---------------------------------------------------------------------------

function MenuBlockView({ block }: { block: MenuBlock }) {
  const p = block.props

  if (block.variant === 'cards') {
    return (
      <div className="py-14 md:py-20">
        <Container>
          <SectionIntro title={p.title} subtitle={p.subtitle} />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {p.items.map((item, i) => (
              <div
                key={`${item.name}-${i}`}
                className="flex flex-col rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-6 shadow-elevated"
              >
                <div className="flex items-start justify-between gap-3">
                  <h3 className="font-display text-lg font-semibold leading-snug text-foreground">{item.name}</h3>
                  {item.tag && <Badge variant="secondary">{item.tag}</Badge>}
                </div>
                {item.description && <p className="mt-2 flex-1 text-sm leading-relaxed text-muted-foreground">{item.description}</p>}
                <div className="mt-5 border-t border-[var(--border)] pt-4 font-display text-xl font-semibold text-primary">{item.price}</div>
              </div>
            ))}
          </div>
        </Container>
      </div>
    )
  }

  return (
    <div className="py-14 md:py-20">
      <Container>
        <SectionIntro title={p.title} subtitle={p.subtitle} />
        <div className="max-w-3xl">
          {p.items.map((item, i) => (
            <div key={`${item.name}-${i}`} className="flex items-start justify-between gap-6 border-b border-dashed border-[var(--border)] py-5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-display text-lg font-semibold text-foreground">{item.name}</h3>
                  {item.tag && (
                    <span className="rounded-full border border-primary/40 px-2 py-0.5 text-[11px] font-medium text-primary">{item.tag}</span>
                  )}
                </div>
                {item.description && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{item.description}</p>}
              </div>
              <div className="shrink-0 font-display text-lg font-semibold tabular-nums text-primary">{item.price}</div>
            </div>
          ))}
        </div>
      </Container>
    </div>
  )
}

// ---------------------------------------------------------------------------
// pricing
// ---------------------------------------------------------------------------

function PricingBlockView({ block }: { block: PricingBlock }) {
  const p = block.props

  if (block.variant === 'compact') {
    return (
      <div className="py-14 md:py-20">
        <Container>
          <SectionIntro title={p.title} subtitle={p.subtitle} />
          <div className="overflow-hidden rounded-[var(--card-radius)] border border-[var(--border)] bg-card shadow-elevated">
            {p.tiers.map((tier, i) => (
              <div
                key={`${tier.name}-${i}`}
                className={cn('flex flex-col gap-4 p-6 md:flex-row md:items-center md:justify-between', i > 0 && 'border-t border-[var(--border)]')}
              >
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-lg font-semibold text-foreground">{tier.name}</h3>
                    {tier.highlighted && <Badge>推荐</Badge>}
                  </div>
                  {tier.description && <p className="mt-1 text-sm text-muted-foreground">{tier.description}</p>}
                </div>
                <div className="flex items-center gap-6">
                  <div className="font-display text-2xl font-semibold text-primary">
                    {tier.price}
                    {tier.period && <span className="ml-1 text-xs font-normal text-muted-foreground">{tier.period}</span>}
                  </div>
                  {tier.cta && <CtaLink cta={tier.cta} variant={tier.highlighted ? 'default' : 'outline'} size="sm" withArrow={false} />}
                </div>
              </div>
            ))}
          </div>
        </Container>
      </div>
    )
  }

  return (
    <div className="py-14 md:py-20">
      <Container>
        <SectionIntro title={p.title} subtitle={p.subtitle} align="center" />
        <div className="grid items-stretch gap-5 md:grid-cols-2 lg:grid-cols-3">
          {p.tiers.map((tier, i) => (
            <div
              key={`${tier.name}-${i}`}
              className={cn(
                'relative flex flex-col rounded-[var(--card-radius)] border bg-card p-7 shadow-elevated',
                tier.highlighted ? 'border-primary ring-1 ring-primary md:-translate-y-2' : 'border-[var(--border)]',
              )}
            >
              {tier.highlighted && (
                <div className="absolute -top-3 left-7">
                  <Badge>推荐</Badge>
                </div>
              )}
              <h3 className="font-display text-lg font-semibold text-foreground">{tier.name}</h3>
              <div className="mt-3 flex items-baseline gap-1.5">
                <span className="font-display text-4xl font-semibold tracking-tight text-primary">{tier.price}</span>
                {tier.period && <span className="text-sm text-muted-foreground">{tier.period}</span>}
              </div>
              {tier.description && <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{tier.description}</p>}
              <ul className="mt-6 flex-1 space-y-3">
                {tier.features.map((feature, fi) => (
                  <li key={`${feature}-${fi}`} className="flex items-start gap-2.5 text-sm text-foreground">
                    <Check className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
                    <span>{feature}</span>
                  </li>
                ))}
              </ul>
              {tier.cta && (
                <div className="mt-8">
                  <CtaLink
                    cta={tier.cta}
                    variant={tier.highlighted ? 'default' : 'outline'}
                    size="default"
                    withArrow={false}
                    className="w-full"
                  />
                </div>
              )}
            </div>
          ))}
        </div>
      </Container>
    </div>
  )
}

// ---------------------------------------------------------------------------
// testimonials
// ---------------------------------------------------------------------------

function TestimonialsBlockView({ block }: { block: TestimonialsBlock }) {
  const p = block.props

  if (block.variant === 'quotes') {
    return (
      <div className="py-14 md:py-20">
        <Container>
          <SectionIntro title={p.title} align="center" />
          <div className="mx-auto max-w-3xl space-y-12">
            {p.items.map((item, i) => (
              <figure key={`${item.author}-${i}`} className="text-center">
                <Quote className="mx-auto mb-5 size-6 text-primary/70" aria-hidden />
                <blockquote className="font-display text-2xl font-medium leading-snug text-foreground md:text-[1.75rem]">
                  “{item.quote}”
                </blockquote>
                <figcaption className="mt-5 text-sm text-muted-foreground">
                  <span className="font-medium text-foreground">{item.author}</span>
                  {item.role && <span> · {item.role}</span>}
                </figcaption>
              </figure>
            ))}
          </div>
        </Container>
      </div>
    )
  }

  return (
    <div className="py-14 md:py-20">
      <Container>
        <SectionIntro title={p.title} />
        <div className="grid gap-5 md:grid-cols-2">
          {p.items.map((item, i) => (
            <figure key={`${item.author}-${i}`} className="flex flex-col rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-7 shadow-elevated">
              <Quote className="mb-4 size-5 text-primary/70" aria-hidden />
              <blockquote className="flex-1 text-base leading-relaxed text-foreground">“{item.quote}”</blockquote>
              <figcaption className="mt-6 text-sm text-muted-foreground">
                <span className="font-medium text-foreground">{item.author}</span>
                {item.role && <span> · {item.role}</span>}
              </figcaption>
            </figure>
          ))}
        </div>
      </Container>
    </div>
  )
}

// ---------------------------------------------------------------------------
// cta
// ---------------------------------------------------------------------------

function CtaBlockView({ block }: { block: CtaBlock }) {
  const p = block.props

  if (block.variant === 'boxed') {
    return (
      <div className="py-14 md:py-20">
        <Container>
          <div className="grid items-center gap-8 rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-8 shadow-elevated md:grid-cols-[1fr_auto] md:p-12">
            <div>
              <h2 className="font-display text-2xl font-semibold tracking-tight text-foreground md:text-3xl">{p.title}</h2>
              {p.subtitle && <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground md:text-base">{p.subtitle}</p>}
            </div>
            <CtaLink cta={p.button} size="lg" />
          </div>
        </Container>
      </div>
    )
  }

  return (
    <div className="py-14 md:py-20">
      <Container>
        <div className="relative overflow-hidden rounded-[var(--card-radius)] bg-primary px-6 py-14 text-center text-primary-foreground md:px-16 md:py-16">
          <div className="pointer-events-none absolute -left-16 -top-24 size-64 rounded-full bg-white/10 blur-2xl" aria-hidden />
          <div className="pointer-events-none absolute -bottom-28 -right-10 size-72 rounded-full bg-black/10 blur-2xl" aria-hidden />
          <div className="relative mx-auto max-w-2xl">
            <h2 className="font-display text-3xl font-semibold tracking-tight md:text-4xl">{p.title}</h2>
            {p.subtitle && <p className="mx-auto mt-4 max-w-xl text-sm leading-relaxed text-primary-foreground/85 md:text-base">{p.subtitle}</p>}
            <div className="mt-8 flex justify-center">
              <CtaLink cta={p.button} size="lg" className="bg-background text-foreground hover:bg-background/90" />
            </div>
          </div>
        </div>
      </Container>
    </div>
  )
}

// ---------------------------------------------------------------------------
// footer
// ---------------------------------------------------------------------------

function FooterBlockView({ block, brand }: { block: FooterBlock; brand: BrandConfig }) {
  const p = block.props
  const links = p.links ?? []

  if (block.variant === 'columns') {
    return (
      <footer className="mt-auto border-t border-[var(--border)]">
        <Container className="grid gap-10 py-12 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex size-9 items-center justify-center rounded-[var(--button-radius)] bg-primary font-display text-base font-bold text-primary-foreground">
                {brand.logoText}
              </div>
              <span className="font-display text-base font-semibold text-foreground">{brand.displayName}</span>
            </div>
            <p className="mt-4 max-w-sm text-sm leading-relaxed text-muted-foreground">{p.note}</p>
          </div>
          <div>
            <div className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">导航</div>
            <ul className="mt-4 space-y-2.5">
              {links.map((link, i) => (
                <li key={`${link.label}-${i}`}>
                  <SmartLink href={link.href} className="text-sm text-foreground transition-colors hover:text-primary">
                    {link.label}
                  </SmartLink>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <div className="text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">关于</div>
            <p className="mt-4 text-sm leading-relaxed text-muted-foreground">{p.copyright || brand.footerNote || brand.displayName}</p>
          </div>
        </Container>
      </footer>
    )
  }

  return (
    <footer className="mt-auto border-t border-[var(--border)]">
      <Container className="py-10">
        <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
          <p className="text-sm text-muted-foreground">{p.note}</p>
          {links.length > 0 && (
            <ul className="flex flex-wrap items-center gap-x-6 gap-y-2">
              {links.map((link, i) => (
                <li key={`${link.label}-${i}`}>
                  <SmartLink href={link.href} className="text-sm text-foreground transition-colors hover:text-primary">
                    {link.label}
                  </SmartLink>
                </li>
              ))}
            </ul>
          )}
        </div>
        {p.copyright && <p className="mt-6 text-xs text-muted-foreground">{p.copyright}</p>}
      </Container>
    </footer>
  )
}

// ---------------------------------------------------------------------------
// 注册表
// ---------------------------------------------------------------------------

type BlockOf<T extends Block['type']> = Extract<Block, { type: T }>

export const BLOCK_RENDERERS: { [K in Block['type']]: (block: BlockOf<K>, ctx: BlockRenderContext) => ReactNode } = {
  hero: (block, ctx) => <HeroBlockView block={block} brand={ctx.brand} />,
  stats: (block) => <StatsBlockView block={block} />,
  features: (block) => <FeaturesBlockView block={block} />,
  menu: (block) => <MenuBlockView block={block} />,
  pricing: (block) => <PricingBlockView block={block} />,
  testimonials: (block) => <TestimonialsBlockView block={block} />,
  cta: (block) => <CtaBlockView block={block} />,
  footer: (block, ctx) => <FooterBlockView block={block} brand={ctx.brand} />,
}

export const BLOCK_REGISTRY_META: { type: Block['type']; title: string; variants: string[] }[] = [
  { type: 'hero', title: '首屏 Hero', variants: ['split', 'centered', 'editorial'] },
  { type: 'stats', title: '数据指标', variants: ['row', 'cards'] },
  { type: 'features', title: '服务特色', variants: ['grid', 'list'] },
  { type: 'menu', title: '价目 / 课程表', variants: ['list', 'cards'] },
  { type: 'pricing', title: '会员套餐', variants: ['cards', 'compact'] },
  { type: 'testimonials', title: '用户评价', variants: ['cards', 'quotes'] },
  { type: 'cta', title: '行动号召', variants: ['banner', 'boxed'] },
  { type: 'footer', title: '页脚', variants: ['simple', 'columns'] },
]
