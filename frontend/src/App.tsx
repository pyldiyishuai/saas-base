import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { Link, Route, Routes } from 'react-router-dom'
import { Loader2, RefreshCw, TriangleAlert } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { ApiError, errorMessage, fetchBrandConfig } from '@/lib/api'
import type { BrandConfig } from '@/lib/schemas'
import { applyTheme } from '@/lib/theme'
import type { TenantEntry } from '@/lib/tenant'
import DashboardPage from '@/pages/DashboardPage'
import LauncherPage from '@/pages/LauncherPage'
import LoginPage from '@/pages/LoginPage'
import TenantLandingPage from '@/pages/TenantLandingPage'
import { TenantRuntimeContext } from '@/runtime'

/**
 * 入口分派：
 *   - 平台模式（裸 localhost / 127.0.0.1）→ 导览页；
 *   - 租户模式（Host 子域名或 /t/{slug} 路径）→ 先取品牌配置并应用主题，再进入租户路由。
 */
export default function App({ entry }: { entry: TenantEntry }) {
  if (entry.mode === 'platform' || !entry.slug) {
    return (
      <Routes>
        <Route path="/" element={<LauncherPage entry={entry} />} />
        <Route path="*" element={<PlatformNotFound />} />
      </Routes>
    )
  }
  return <TenantApp entry={{ ...entry, slug: entry.slug }} />
}

function TenantApp({ entry }: { entry: TenantEntry & { slug: string } }) {
  const brandQuery = useQuery({
    queryKey: ['brand-config', entry.slug, entry.mode],
    queryFn: ({ signal }) => fetchBrandConfig(entry.apiBase, signal),
    retry: false,
  })

  // 品牌配置到达后写入 DOM：data-theme / data-button / --brand-* 变量 / document.title
  useEffect(() => {
    if (brandQuery.data) applyTheme(brandQuery.data.brand)
  }, [brandQuery.data])

  if (brandQuery.isPending) {
    return <BootScreen label={`正在加载 ${entry.slug} 的品牌配置…`} />
  }

  if (brandQuery.isError || !brandQuery.data) {
    return (
      <EntryErrorScreen
        slug={entry.slug}
        error={brandQuery.error}
        retrying={brandQuery.isFetching}
        onRetry={() => brandQuery.refetch()}
      />
    )
  }

  return (
    <TenantRuntimeContext.Provider value={{ entry, config: brandQuery.data }}>
      <Routes>
        <Route path="/" element={<TenantLandingPage />} />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/app" element={<DashboardPage />} />
        <Route path="*" element={<TenantNotFound brand={brandQuery.data.brand} />} />
      </Routes>
    </TenantRuntimeContext.Provider>
  )
}

function BootScreen({ label }: { label: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-5 text-center">
      <Loader2 className="size-6 animate-spin text-primary" aria-hidden />
      <p className="text-sm text-muted-foreground">{label}</p>
    </div>
  )
}

function platformHomeUrl(): string {
  const { protocol, port } = window.location
  const portPart = port ? `:${port}` : ''
  return `${protocol}//localhost${portPart}/`
}

/** 租户入口加载失败：未知租户（404）或后端不可达。 */
function EntryErrorScreen({
  slug,
  error,
  retrying,
  onRetry,
}: {
  slug: string
  error: unknown
  retrying: boolean
  onRetry: () => void
}) {
  const notFound = error instanceof ApiError && error.status === 404
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-5 py-12">
      <div className="w-full max-w-md rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-8 text-center shadow-elevated">
        <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
          <TriangleAlert className="size-5" aria-hidden />
        </div>
        <h1 className="mt-5 font-display text-2xl font-semibold tracking-tight">
          {notFound ? '未找到租户入口' : '暂时无法加载品牌配置'}
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          {notFound
            ? `没有名为「${slug}」的租户。请从平台导览页选择已存在的入口，或检查子域名 / 路径是否拼写正确。`
            : errorMessage(error)}
        </p>
        {!notFound && (
          <p className="mt-2 font-mono text-xs text-muted-foreground">{errorMessage(error)}</p>
        )}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          {!notFound && (
            <Button variant="outline" onClick={onRetry} disabled={retrying}>
              <RefreshCw aria-hidden />
              重试
            </Button>
          )}
          <Button asChild>
            <a href={platformHomeUrl()}>返回平台导览</a>
          </Button>
        </div>
      </div>
    </div>
  )
}

function TenantNotFound({ brand }: { brand: BrandConfig }) {
  return (
    <div className="page-canvas flex min-h-screen items-center justify-center px-5 py-12">
      <div className="w-full max-w-md rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-8 text-center shadow-elevated">
        <div className="mx-auto flex size-12 items-center justify-center rounded-[var(--button-radius)] bg-primary font-display text-xl font-bold text-primary-foreground">
          {brand.logoText}
        </div>
        <h1 className="mt-5 font-display text-2xl font-semibold tracking-tight">页面不存在</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          这个地址在 {brand.displayName} 里没有对应的页面。回到落地页，或直接去登录。
        </p>
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button asChild>
            <Link to="/">返回落地页</Link>
          </Button>
          <Button asChild variant="outline">
            <Link to="/login">去登录</Link>
          </Button>
        </div>
      </div>
    </div>
  )
}

function PlatformNotFound() {
  return (
    <div className="page-canvas flex min-h-screen items-center justify-center px-5 py-12">
      <div className="w-full max-w-md rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-8 text-center shadow-elevated">
        <h1 className="font-display text-2xl font-semibold tracking-tight">页面不存在</h1>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          平台导览页只挂在裸 localhost 根路径。租户页面请通过 &lt;slug&gt;.localhost 或 /t/&lt;slug&gt;/ 访问。
        </p>
        <Button asChild className="mt-6">
          <Link to="/">返回平台导览</Link>
        </Button>
      </div>
    </div>
  )
}
