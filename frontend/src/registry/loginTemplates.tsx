import type { ComponentType } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, CalendarCheck, IdCard, ShieldCheck } from 'lucide-react'

import { LoginForm } from '@/components/auth/LoginForm'
import type { BrandConfig } from '@/lib/schemas'

/**
 * 登录模板注册表：登录页版式是独立于主题包的一层，可以自由混搭。
 *   - split     ：左品牌面板 + 右表单（default 主题的推荐搭配）
 *   - editorial ：杂志刊头 + 衬线大标题 + 单栏表单卡片（ink 主题的推荐搭配）
 * 模板只决定版式与文案位置；表单逻辑（登录方式开关、注册、验证码、演示账号）由 LoginForm 共用。
 */
export interface LoginTemplateProps {
  brand: BrandConfig
}

function BrandMark({ brand, className }: { brand: BrandConfig; className?: string }) {
  return (
    <span
      className={`flex size-10 shrink-0 items-center justify-center rounded-[var(--button-radius)] bg-primary font-display text-lg font-bold text-primary-foreground ${className ?? ''}`}
    >
      {brand.logoText}
    </span>
  )
}

// ---------------------------------------------------------------------------
// split
// ---------------------------------------------------------------------------

function SplitLoginTemplate({ brand }: LoginTemplateProps) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.02fr_1fr]">
      <aside className="login-brand-panel relative hidden flex-col justify-between overflow-hidden p-10 lg:flex xl:p-14">
        <div className="pointer-events-none absolute -right-24 -top-28 size-96 rounded-full border border-white/15" aria-hidden />
        <div className="pointer-events-none absolute -right-10 -top-14 size-60 rounded-full border border-white/20" aria-hidden />
        <div className="pointer-events-none absolute -bottom-32 -left-24 size-96 rounded-full bg-white/10 blur-2xl" aria-hidden />

        <Link to="/" className="relative inline-flex w-fit items-center gap-3">
          <span className="flex size-10 items-center justify-center rounded-[var(--button-radius)] bg-white/15 font-display text-lg font-bold backdrop-blur">
            {brand.logoText}
          </span>
          <span className="font-display text-base font-semibold">{brand.displayName}</span>
        </Link>

        <div className="relative max-w-lg">
          <div className="text-[11px] font-medium uppercase tracking-[0.3em] opacity-75">Member Portal</div>
          <h1 className="mt-5 font-display text-4xl font-semibold leading-[1.15] tracking-tight xl:text-5xl">{brand.welcomeText}</h1>
          {brand.subText && <p className="mt-5 text-base leading-relaxed opacity-85">{brand.subText}</p>}
          <ul className="mt-10 grid grid-cols-3 gap-3 text-xs">
            {[
              { icon: CalendarCheck, label: '在线预约' },
              { icon: IdCard, label: '会员档案' },
              { icon: ShieldCheck, label: '数据隔离' },
            ].map(({ icon: Icon, label }) => (
              <li key={label} className="flex flex-col items-center gap-2 rounded-[var(--button-radius)] bg-white/12 px-2 py-3.5 font-medium backdrop-blur-sm">
                <Icon className="size-4" aria-hidden />
                {label}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative text-xs opacity-75">{brand.footerNote || brand.displayName}</p>
      </aside>

      <main className="login-form-panel flex min-h-screen flex-col px-5 py-8 sm:px-10 lg:px-14">
        <div className="flex items-center justify-between">
          <Link to="/" className="flex items-center gap-2.5 lg:hidden">
            <BrandMark brand={brand} className="size-9 text-base" />
            <span className="font-display text-sm font-semibold">{brand.displayName}</span>
          </Link>
          <Link
            to="/"
            className="ml-auto inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            返回首页
          </Link>
        </div>

        <div className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center py-8">
          <div className="hidden items-center gap-3 lg:flex">
            <BrandMark brand={brand} />
            <div>
              <div className="font-display text-base font-semibold leading-tight">{brand.displayName}</div>
              <div className="text-xs text-muted-foreground">会员登录与注册</div>
            </div>
          </div>
          <h2 className="mt-6 font-display text-3xl font-semibold tracking-tight lg:mt-8">欢迎回来</h2>
          <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
            登录 {brand.displayName} 会员中心，管理你的预约；还没有账号可以直接注册。
          </p>
          <div className="mt-7">
            <LoginForm brand={brand} />
          </div>
        </div>

        <div className="flex flex-col items-center gap-1 text-center text-[11px] text-muted-foreground sm:flex-row sm:justify-between">
          <span>{brand.footerNote || `© 2026 ${brand.displayName}`}</span>
          <span className="font-mono">
            themePack={brand.themePack} · loginTemplate={brand.loginTemplate}
          </span>
        </div>
      </main>
    </div>
  )
}

// ---------------------------------------------------------------------------
// editorial
// ---------------------------------------------------------------------------

function EditorialLoginTemplate({ brand }: LoginTemplateProps) {
  return (
    <div className="login-editorial-panel page-canvas relative flex min-h-screen flex-col">
      <div className="theme-noise pointer-events-none fixed inset-0 z-0" aria-hidden />

      <header className="relative z-10 border-b border-[var(--border)]">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-5 sm:px-8">
          <Link to="/" className="flex items-center gap-3">
            <BrandMark brand={brand} className="size-9 text-base" />
            <span className="font-display text-base font-semibold tracking-tight">{brand.displayName}</span>
            <span className="hidden text-[10px] uppercase tracking-[0.28em] text-muted-foreground sm:inline">Member Issue</span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.2em] text-muted-foreground transition-colors hover:text-foreground"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            返回落地页
          </Link>
        </div>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-6xl flex-1 flex-col px-5 py-10 sm:px-8 md:py-14">
        <div className="flex items-center justify-between gap-4 border-b border-[var(--border)] pb-4 text-[11px] font-medium uppercase tracking-[0.28em] text-muted-foreground">
          <span className="text-primary">Member Access</span>
          <span className="hidden sm:inline">Issue · {brand.displayName}</span>
          <span>Est. 2026</span>
        </div>

        <div className="grid flex-1 items-start gap-12 pt-10 md:grid-cols-[1fr_26rem] md:gap-14 md:pt-14 lg:grid-cols-[1fr_28rem] lg:gap-20">
          <div>
            <div className="editorial-rule pt-6 text-[11px] font-medium uppercase tracking-[0.3em] text-muted-foreground">
              Welcome back · 会员入口
            </div>
            <h1 className="ink-display mt-7 font-display text-[2.5rem] leading-[1.1] text-foreground sm:text-6xl">{brand.welcomeText}</h1>
            {brand.subText && (
              <p className="mt-7 max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">{brand.subText}</p>
            )}
            <div className="mt-10 hidden max-w-md space-y-4 border-l border-[var(--border)] pl-5 md:block">
              <p className="text-sm leading-relaxed text-muted-foreground">
                登录后可以预订到店体验、查看你的会员档案与历史记录。
              </p>
              <p className="text-xs leading-relaxed text-muted-foreground">{brand.footerNote || brand.displayName}</p>
            </div>
          </div>

          <div className="rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-6 shadow-elevated sm:p-8">
            <LoginForm brand={brand} />
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-[var(--border)]">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-1.5 px-5 py-6 text-[11px] text-muted-foreground sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <span>{brand.footerNote || `© 2026 ${brand.displayName}`}</span>
          <span className="font-mono">
            themePack={brand.themePack} · loginTemplate={brand.loginTemplate}
          </span>
        </div>
      </footer>
    </div>
  )
}

export const LOGIN_TEMPLATES: Record<string, ComponentType<LoginTemplateProps>> = {
  split: SplitLoginTemplate,
  editorial: EditorialLoginTemplate,
}

export function resolveLoginTemplate(id: string): ComponentType<LoginTemplateProps> {
  return LOGIN_TEMPLATES[id] ?? SplitLoginTemplate
}
