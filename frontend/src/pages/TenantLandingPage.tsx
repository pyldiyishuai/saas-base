import { useQuery } from '@tanstack/react-query'
import { Link } from 'react-router-dom'
import { ArrowRight, RefreshCw } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { errorMessage, fetchPage } from '@/lib/api'
import { getToken } from '@/lib/auth'
import { BlockRenderer } from '@/registry/BlockRenderer'
import { useTenantRuntime } from '@/runtime'

/**
 * 租户对外落地页（首页）：
 *   1. 从 /api/pages/home 取回区块 Schema（JSON 区块树），先用 zod 校验再渲染；
 *   2. 按 type 在区块注册表里找到渲染函数，由 variant 决定版式；
 *   3. 顶栏是壳（品牌 + 登录 / 工作台入口），区块是内容，两者都跟随主题包与令牌。
 * 换主题包 / 换区块 Schema 就能得到完全不同的落地页，不需要写新页面组件。
 */
export default function TenantLandingPage() {
  const { entry, config } = useTenantRuntime()
  const brand = config.brand

  const pageQuery = useQuery({
    queryKey: ['page', entry.slug, entry.mode, 'home'],
    queryFn: ({ signal }) => fetchPage(entry.apiBase, 'home', signal),
  })

  const token = getToken(entry.slug)
  const blocks = pageQuery.data?.blocks ?? []
  const mainBlocks = blocks.filter((b) => b.type !== 'footer')
  const footerBlocks = blocks.filter((b) => b.type === 'footer')

  return (
    <div className="page-canvas relative flex min-h-screen flex-col bg-background text-foreground">
      <div className="theme-noise pointer-events-none fixed inset-0 z-0" aria-hidden />

      <header className="site-header sticky top-0 z-40">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <Link to="/" className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--button-radius)] bg-primary font-display text-base font-bold text-primary-foreground">
              {brand.logoText}
            </span>
            <span className="truncate font-display text-base font-semibold tracking-tight">{brand.displayName}</span>
          </Link>
          <nav className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            {token ? (
              <>
                <Button asChild variant="ghost" size="sm" className="hidden sm:inline-flex">
                  <Link to="/login">切换账号</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/app">
                    进入工作台
                    <ArrowRight aria-hidden />
                  </Link>
                </Button>
              </>
            ) : (
              <>
                <Button asChild variant="ghost" size="sm">
                  <Link to="/login">会员登录</Link>
                </Button>
                <Button asChild size="sm">
                  <Link to="/login">
                    登录 / 注册
                    <ArrowRight aria-hidden />
                  </Link>
                </Button>
              </>
            )}
          </nav>
        </div>
      </header>

      {pageQuery.isPending ? (
        <LandingSkeleton />
      ) : pageQuery.isError ? (
        <div className="relative z-10 flex flex-1 items-center justify-center px-5 py-24">
          <div className="w-full max-w-md rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-7 text-center shadow-elevated">
            <div className="font-display text-lg font-semibold">落地页加载失败</div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{errorMessage(pageQuery.error)}</p>
            <Button className="mt-6" variant="outline" onClick={() => pageQuery.refetch()}>
              <RefreshCw aria-hidden />
              重试
            </Button>
          </div>
        </div>
      ) : (
        <>
          <main className="relative z-10 flex-1">
            {mainBlocks.map((block, index) => (
              <BlockRenderer key={block.id} block={block} brand={brand} index={index} />
            ))}
          </main>
          <div className="relative z-10">
            {footerBlocks.map((block, index) => (
              <BlockRenderer key={block.id} block={block} brand={brand} index={mainBlocks.length + index} />
            ))}
          </div>
        </>
      )}
    </div>
  )
}

function LandingSkeleton() {
  return (
    <div className="relative z-10 flex-1">
      <div className="mx-auto w-full max-w-6xl px-5 pt-16 pb-12 sm:px-8 md:pt-24">
        <div className="grid items-center gap-12 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="space-y-5">
            <Skeleton className="h-7 w-40 rounded-full" />
            <Skeleton className="h-12 w-full max-w-lg" />
            <Skeleton className="h-12 w-4/5 max-w-md" />
            <Skeleton className="h-5 w-full max-w-xl" />
            <Skeleton className="h-5 w-2/3 max-w-md" />
            <div className="flex gap-3 pt-3">
              <Skeleton className="h-12 w-40 rounded-[var(--button-radius)]" />
              <Skeleton className="h-12 w-36 rounded-[var(--button-radius)]" />
            </div>
          </div>
          <Skeleton className="hidden min-h-[21rem] rounded-[var(--card-radius)] lg:block" />
        </div>
      </div>
      <div className="mx-auto grid w-full max-w-6xl gap-5 px-5 py-12 sm:grid-cols-3 sm:px-8">
        <Skeleton className="h-36 rounded-[var(--card-radius)]" />
        <Skeleton className="h-36 rounded-[var(--card-radius)]" />
        <Skeleton className="h-36 rounded-[var(--card-radius)]" />
      </div>
    </div>
  )
}
