import { useEffect, useRef, useState, type ReactNode } from 'react'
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

type CtaVariant = 'default' | 'secondary' | 'outline' | 'ghost' | 'link'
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

const HERO_CHIPS = ['选时间预约', '会员档案', '价格透明'] as const
const BOOKING_DAYS = ['一', '二', '三', '四', '五', '六', '日'] as const
const BOOKING_SLOTS = ['10:00', '11:30', '14:00', '16:30', '18:00'] as const

/**
 * hero@split：按 21st.dev「Split Hero With Image Cards」(@felipemenezes098 / hero-08, MIT) 改写。
 * 上排左标题、右文案 + CTA，下排两张 16:10 的“图卡”：左卡沿用 .hero-showcase 品牌渐变（反白叠字），
 * 右卡用语义令牌拼出预约面板插画。不引用外链图片、不新增依赖（去掉 react-wrap-balancer / radix avatar）。
 */
function HeroSplitCards({ p, brand }: { p: HeroBlock['props']; brand: BrandConfig }) {
  return (
    <div className="pt-12 pb-16 md:pt-16 md:pb-24">
      <Container>
        <div className="grid items-end gap-8 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16">
          <div>
            {p.kicker && <p className="mb-4 text-xs font-semibold uppercase tracking-[0.22em] text-primary">{p.kicker}</p>}
            <h1 className="text-balance font-display text-4xl font-semibold leading-[1.07] tracking-tight text-foreground sm:text-5xl lg:text-[3.6rem]">
              {p.title}
            </h1>
          </div>
          <div className="flex flex-col items-start gap-5">
            {p.subtitle && <p className="max-w-md text-base leading-relaxed text-muted-foreground sm:text-lg">{p.subtitle}</p>}
            {(p.primaryCta || p.secondaryCta) && (
              <div className="flex flex-wrap items-center gap-3">
                {p.primaryCta && <CtaLink cta={p.primaryCta} size="lg" />}
                {p.secondaryCta && <CtaLink cta={p.secondaryCta} variant="outline" size="lg" />}
              </div>
            )}
            {p.footnote && (
              <p className="flex items-start gap-2 text-xs leading-relaxed text-muted-foreground">
                <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
                <span>{p.footnote}</span>
              </p>
            )}
          </div>
        </div>

        <div className="mt-12 grid gap-5 sm:mt-14 md:grid-cols-2 md:gap-6">
          <article className="hero-showcase relative isolate flex aspect-[16/10] flex-col justify-between overflow-hidden rounded-[calc(var(--card-radius)+0.15rem)] bg-primary p-6 text-primary-foreground sm:p-8">
            <div className="pointer-events-none absolute -right-16 -top-20 size-64 rounded-full border border-primary-foreground/15" aria-hidden />
            <div className="pointer-events-none absolute -right-6 -top-10 size-40 rounded-full border border-primary-foreground/20" aria-hidden />
            <div className="relative flex items-center justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex size-10 shrink-0 items-center justify-center rounded-[calc(var(--button-radius)+0.1rem)] bg-primary-foreground/15 font-display text-lg font-bold backdrop-blur">
                  {brand.logoText}
                </div>
                <div className="min-w-0">
                  <div className="truncate text-sm font-semibold leading-tight">{brand.displayName}</div>
                  <div className="text-[10px] uppercase tracking-[0.2em] opacity-70">Member Portal</div>
                </div>
              </div>
              <span className="shrink-0 rounded-full border border-primary-foreground/25 px-3 py-1 text-[11px] tracking-wide opacity-90">
                在线预约
              </span>
            </div>
            <div className="relative py-2">
              <p className="font-display text-2xl font-semibold leading-snug sm:text-[1.65rem]">{brand.welcomeText}</p>
              {brand.subText && <p className="mt-2 max-w-sm text-sm leading-relaxed opacity-80">{brand.subText}</p>}
            </div>
            <div className="relative grid grid-cols-3 gap-2 text-center text-[11px] sm:text-xs">
              {HERO_CHIPS.map((label) => (
                <div key={label} className="rounded-[var(--button-radius)] bg-primary-foreground/10 px-2 py-2 font-medium backdrop-blur-sm">
                  {label}
                </div>
              ))}
            </div>
          </article>

          <article className="relative isolate flex aspect-[16/10] flex-col justify-between overflow-hidden rounded-[calc(var(--card-radius)+0.15rem)] border border-[var(--border)] bg-card p-6 text-foreground shadow-elevated sm:p-8">
            <div className="pointer-events-none absolute -right-14 -top-14 size-44 rounded-full bg-accent" aria-hidden />
            <div className="pointer-events-none absolute -right-4 -top-4 size-24 rounded-full border border-primary/25" aria-hidden />
            <div className="relative">
              <h3 className="font-display text-xl font-semibold tracking-tight sm:text-2xl">本周可约</h3>
              <p className="mt-1 text-sm text-muted-foreground">选好时间，到店直接开始</p>
            </div>
            <div className="relative space-y-3">
              <div className="grid grid-cols-7 gap-1.5">
                {BOOKING_DAYS.map((day, i) => (
                  <div
                    key={day}
                    className={cn(
                      'flex flex-col items-center gap-1 rounded-[var(--button-radius)] py-2 text-xs font-medium',
                      i === 3 ? 'bg-primary text-primary-foreground' : 'bg-muted text-muted-foreground',
                    )}
                  >
                    <span className="text-[10px] opacity-70">{day}</span>
                    <span className={cn('size-1.5 rounded-full', i === 3 ? 'bg-primary-foreground' : 'bg-primary/30')} aria-hidden />
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                {BOOKING_SLOTS.map((slot, i) => (
                  <span
                    key={slot}
                    className={cn(
                      'rounded-full border px-3 py-1 text-xs font-medium tabular-nums',
                      i === 1 ? 'border-primary bg-primary text-primary-foreground' : 'border-[var(--border)] text-muted-foreground',
                    )}
                  >
                    {slot}
                  </span>
                ))}
              </div>
            </div>
            <p className="relative flex items-center gap-2 text-xs text-muted-foreground">
              <span className="size-1.5 rounded-full bg-primary" aria-hidden />
              还有 3 个时段可约 —— 预约成功会同步到会员档案
            </p>
          </article>
        </div>
      </Container>
    </div>
  )
}

const BARBELL_PLATES = [25, 20, 15, 10, 5] as const
const BAR_WEIGHT_KG = 20
const BARBELL_HOLD_MS = 1100

/**
 * hero@centered：按 21st.dev「3D Barbell Loader Hero」(@emiralbayrak038 / barbell-loader, MIT) 的版式与交互概念改写：
 * 大字标题 + 杠铃片 + 重量片选择 + 长按举起。原组件用 Three.js；这里不引新依赖，用语义令牌 + CSS 重画 2D 版。
 */
function BarbellHero({ p, brand }: { p: HeroBlock['props']; brand: BrandConfig }) {
  const [plates, setPlates] = useState<number[]>([25, 20])
  const [hold, setHold] = useState<'idle' | 'holding' | 'lifted'>('idle')
  const timers = useRef<number[]>([])

  const clearTimers = () => {
    timers.current.forEach((id) => window.clearTimeout(id))
    timers.current = []
  }
  useEffect(() => clearTimers, [])

  const totalKg = BAR_WEIGHT_KG + plates.reduce((sum, w) => sum + w * 2, 0)
  const totalLb = Math.round(totalKg * 2.20462)
  const maxPlate = plates.length > 0 ? Math.max(...plates) : 0

  const togglePlate = (w: number) => {
    setPlates((cur) => (cur.includes(w) ? cur.filter((x) => x !== w) : [...cur, w]))
  }

  const startHold = () => {
    if (hold !== 'idle') return
    clearTimers()
    setHold('holding')
    timers.current.push(
      window.setTimeout(() => {
        setHold('lifted')
        timers.current.push(window.setTimeout(() => setHold('idle'), 1200))
      }, BARBELL_HOLD_MS),
    )
  }

  const cancelHold = () => {
    if (hold === 'holding') {
      clearTimers()
      setHold('idle')
    }
  }

  const holdLabel = hold === 'holding' ? '稳住…' : hold === 'lifted' ? '漂亮！' : '长按举起'

  return (
    <div className="pt-8 pb-16 md:pt-12 md:pb-24">
      <Container>
        <div className="relative overflow-hidden rounded-[calc(var(--card-radius)+0.3rem)] bg-primary text-primary-foreground shadow-elevated">
          <div className="pointer-events-none absolute -left-24 top-1/3 size-72 rounded-full border border-primary-foreground/10" aria-hidden />
          <div className="pointer-events-none absolute -right-28 -top-28 size-80 rounded-full border border-primary-foreground/10" aria-hidden />
          <div className="relative grid gap-6 px-6 pt-8 sm:px-10 sm:pt-10 lg:grid-cols-[1.05fr_0.95fr] lg:gap-2">
            <div className="flex min-w-0 flex-col justify-between gap-8">
              <div>
                {p.kicker && (
                  <p className="inline-flex items-center gap-2 rounded-full border border-primary-foreground/25 px-3 py-1 text-[11px] font-medium tracking-wide text-primary-foreground/85">
                    <span className="size-1.5 rounded-full bg-primary-foreground" aria-hidden />
                    {p.kicker}
                  </p>
                )}
                <h1 className="barbell-display mt-5 text-pretty font-display text-[2.9rem] text-primary-foreground sm:text-5xl md:text-6xl lg:text-7xl xl:text-[5.1rem]">
                  {p.title}
                </h1>
              </div>
              <div className="max-w-md">
                {p.subtitle && <p className="text-sm leading-relaxed text-primary-foreground/85 sm:text-base">{p.subtitle}</p>}
                {(p.primaryCta || p.secondaryCta) && (
                  <div className="mt-6 flex flex-wrap items-center gap-3">
                    {p.primaryCta && (
                      <CtaLink cta={p.primaryCta} size="lg" className="bg-primary-foreground text-primary hover:bg-primary-foreground/90" />
                    )}
                    {p.secondaryCta && (
                      <CtaLink
                        cta={p.secondaryCta}
                        variant="outline"
                        size="lg"
                        className="border-primary-foreground/40 text-primary-foreground hover:bg-primary-foreground/10 hover:text-primary-foreground"
                      />
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="relative flex min-h-[15rem] min-w-0 items-center justify-center sm:min-h-[19rem]" aria-hidden="true">
              <div
                className={cn(
                  // 移动端宽度必须小于卡片内宽（72vw ≤ 310px@390），否则单列 grid 会被 24rem 撑宽把左侧文字裁掉
                  'relative w-[72vw] max-w-[17rem] shrink-0 rotate-[-12deg] transition-transform duration-500 ease-out sm:w-[29rem] sm:max-w-none lg:w-full lg:max-w-[29rem]',
                  hold === 'lifted' && '-translate-y-4',
                )}
              >
                <div className="barbell-bar absolute inset-x-0 top-1/2 h-3 -translate-y-1/2 rounded-full" />
                <div className="relative mx-auto size-44 sm:size-60">
                  <div className="barbell-rim absolute inset-0 rounded-full" />
                  <div className="barbell-plate absolute inset-[9%] rounded-full">
                    <svg viewBox="0 0 200 200" className="absolute inset-0 size-full">
                      <defs>
                        <path id="barbell-arc-top" d="M 44 100 A 56 56 0 0 1 156 100" />
                        <path id="barbell-arc-bottom" d="M 44 100 A 56 56 0 0 0 156 100" />
                      </defs>
                      <text className="fill-primary-foreground" style={{ fontSize: 21, fontWeight: 800, letterSpacing: '0.16em' }}>
                        <textPath href="#barbell-arc-top" startOffset="50%" textAnchor="middle">
                          {brand.logoText}
                        </textPath>
                      </text>
                      <text className="fill-primary-foreground" style={{ fontSize: 17, fontWeight: 700, letterSpacing: '0.08em' }}>
                        <textPath href="#barbell-arc-bottom" startOffset="50%" textAnchor="middle">
                          {maxPlate > 0 ? `${maxPlate} KG` : '0 KG'}
                        </textPath>
                      </text>
                    </svg>
                    <div className="barbell-hub absolute left-1/2 top-1/2 size-12 -translate-x-1/2 -translate-y-1/2 rounded-full sm:size-14" />
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="relative mt-6 flex flex-wrap items-center justify-between gap-4 border-t border-primary-foreground/15 px-6 py-5 sm:px-10">
            <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
              <div className="min-w-[6.5rem]">
                <div className="barbell-display font-display text-3xl leading-none text-primary-foreground sm:text-4xl">
                  {totalKg} <span className="text-base font-bold sm:text-lg">kg</span>
                </div>
                <div className="mt-1 text-[11px] text-primary-foreground/70">{totalLb} lb · 每侧可选杠铃片</div>
              </div>
              <div className="flex items-center gap-1.5" role="group" aria-label="杠铃片重量（每侧）">
                {BARBELL_PLATES.map((w) => {
                  const on = plates.includes(w)
                  return (
                    <button
                      key={w}
                      type="button"
                      aria-pressed={on}
                      onClick={() => togglePlate(w)}
                      className={cn(
                        'flex size-9 items-center justify-center rounded-full border text-xs font-bold tabular-nums transition-colors sm:size-10',
                        on
                          ? 'border-primary-foreground bg-primary-foreground text-primary'
                          : 'border-primary-foreground/40 text-primary-foreground/80 hover:border-primary-foreground hover:text-primary-foreground',
                      )}
                    >
                      {w}
                    </button>
                  )
                })}
              </div>
            </div>
            <button
              type="button"
              onPointerDown={(e) => {
                e.preventDefault()
                startHold()
              }}
              onPointerUp={cancelHold}
              onPointerLeave={cancelHold}
              onPointerCancel={cancelHold}
              onKeyDown={(e) => {
                if ((e.key === ' ' || e.key === 'Enter') && !e.repeat) {
                  e.preventDefault()
                  startHold()
                }
              }}
              onKeyUp={(e) => {
                if (e.key === ' ' || e.key === 'Enter') cancelHold()
              }}
              onContextMenu={(e) => e.preventDefault()}
              className="relative h-11 min-w-[8.5rem] touch-none overflow-hidden rounded-full bg-foreground px-6 text-sm font-semibold text-background shadow-elevated select-none"
            >
              <span
                aria-hidden
                className="absolute inset-y-0 left-0 bg-primary-foreground/25 transition-[width] ease-linear"
                style={{
                  width: hold === 'idle' ? '0%' : '100%',
                  transitionDuration: hold === 'holding' ? `${BARBELL_HOLD_MS}ms` : '200ms',
                }}
              />
              <span className="relative">{holdLabel}</span>
            </button>
          </div>
        </div>

        {p.footnote && (
          <p className="mx-auto mt-6 flex max-w-xl items-start justify-center gap-2 text-left text-xs leading-relaxed text-muted-foreground">
            <Sparkles className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
            <span>{p.footnote}</span>
          </p>
        )}
      </Container>
    </div>
  )
}

/**
 * hero@editorial：按 21st.dev「Editorial Image Hero」(@felipemenezes098 / hero-07, MIT) 改写。
 * 顶部整幅横向“刊头图带”——不用外链照片，改用令牌渐变 + 内联 SVG（日出 / 蒸汽 / 山丘）绘制；
 * 图带下沿渐隐进背景，下方 12 栏：左栏 tagline，右栏衬线大标题 + 描述 + CTA。
 */
function HeroEditorialBand() {
  return (
    <div className="editorial-band-fade relative h-[clamp(13rem,33vw,27rem)] w-full overflow-hidden" aria-hidden="true">
      <div className="editorial-band-art absolute inset-0">
        <svg className="absolute inset-0 size-full" viewBox="0 0 1200 420" preserveAspectRatio="xMidYMid slice" fill="none">
          <defs>
            <radialGradient id="eb-glow" cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor="var(--primary)" stopOpacity="0.55" />
              <stop offset="100%" stopColor="var(--primary)" stopOpacity="0" />
            </radialGradient>
          </defs>
          <circle cx="790" cy="300" r="330" fill="url(#eb-glow)" />
          <circle cx="790" cy="296" r="128" fill="var(--primary)" />
          <g stroke="var(--foreground)" strokeOpacity="0.42" strokeWidth="2.5" strokeLinecap="round">
            <path d="M 640 300 C 600 254 676 226 636 176 C 608 140 650 108 630 70" />
            <path d="M 790 250 C 752 210 822 186 788 140 C 766 110 796 88 784 58" />
            <path d="M 940 300 C 900 254 976 226 936 176 C 908 140 950 108 930 70" strokeOpacity="0.28" />
          </g>
          <path
            d="M 0 322 C 170 286 300 306 452 286 C 606 266 720 318 880 300 C 1010 286 1118 302 1200 288 L 1200 420 L 0 420 Z"
            fill="var(--card)"
            fillOpacity="0.55"
          />
          <path
            d="M 0 352 C 150 322 330 344 500 332 C 690 318 830 356 1010 338 C 1100 330 1160 338 1200 334 L 1200 420 L 0 420 Z"
            fill="var(--card)"
            fillOpacity="0.85"
          />
          <path
            d="M 0 386 C 210 362 420 380 640 372 C 850 364 1010 386 1200 370 L 1200 420 L 0 420 Z"
            fill="var(--background)"
          />
        </svg>
      </div>
    </div>
  )
}

function HeroBlockView({ block, brand }: { block: HeroBlock; brand: BrandConfig }) {
  const p = block.props

  if (block.variant === 'editorial') {
    return (
      <div className="pt-8 pb-16 md:pb-24">
        <Container>
          <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-4 text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
            <span className="text-primary">{p.kicker || 'Editorial'}</span>
            <span className="hidden sm:inline">
              ISSUE · {brand.logoText} — {brand.displayName}
            </span>
            <span>Est. 2026</span>
          </div>
        </Container>

        <div className="mt-6">
          <HeroEditorialBand />
        </div>

        <Container>
          <div className="grid gap-8 pt-8 md:pt-10 lg:grid-cols-12 lg:gap-10">
            <div className="lg:col-span-4">
              {brand.footerNote && <p className="max-w-xs text-sm leading-relaxed text-muted-foreground">{brand.footerNote}</p>}
              {p.footnote && <p className="mt-4 max-w-xs text-xs leading-relaxed text-muted-foreground/80">{p.footnote}</p>}
            </div>
            <div className="lg:col-span-7 lg:col-start-6">
              <h1 className="ink-display text-balance font-display text-[2.6rem] leading-[1.06] tracking-tight text-foreground sm:text-6xl lg:text-[4.3rem]">
                {p.title}
              </h1>
              {p.subtitle && <p className="mt-6 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">{p.subtitle}</p>}
              {(p.primaryCta || p.secondaryCta) && (
                <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3">
                  {p.primaryCta && <CtaLink cta={p.primaryCta} size="lg" />}
                  {p.secondaryCta && (
                    <CtaLink
                      cta={p.secondaryCta}
                      variant="link"
                      size="lg"
                      className="h-auto px-0 text-primary underline decoration-primary/40 underline-offset-4 hover:decoration-primary"
                    />
                  )}
                </div>
              )}
            </div>
          </div>
          <div className="editorial-rule mt-12 pt-5 text-[11px] uppercase tracking-[0.3em] text-muted-foreground">
            Keep scrolling — menu, story &amp; reservations below
          </div>
        </Container>
      </div>
    )
  }

  if (block.variant === 'centered') {
    return <BarbellHero p={p} brand={brand} />
  }

  // split（默认）
  return <HeroSplitCards p={p} brand={brand} />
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
