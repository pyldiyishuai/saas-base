import { useEffect, useState } from 'react'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarDays,
  Check,
  Copy,
  Database,
  Loader2,
  Lock,
  LogOut,
  Plus,
  RefreshCw,
  ShieldCheck,
  Terminal,
  Users,
} from 'lucide-react'

import { Badge, type BadgeProps } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Progress } from '@/components/ui/progress'
import { Skeleton } from '@/components/ui/skeleton'
import {
  ApiError,
  createBooking,
  errorMessage,
  fetchBooking,
  fetchBookings,
  fetchMe,
} from '@/lib/api'
import { clearToken, getToken } from '@/lib/auth'
import type { Booking } from '@/lib/types'
import { useTenantRuntime } from '@/runtime'

interface ProbeResult {
  id: number
  status: number
  ok: boolean
  body: string
}

const STATUS_META: Record<string, { label: string; variant: BadgeProps['variant'] }> = {
  pending: { label: '待确认', variant: 'secondary' },
  confirmed: { label: '已确认', variant: 'default' },
  done: { label: '已完成', variant: 'muted' },
  cancelled: { label: '已取消', variant: 'danger' },
}

function formatTime(iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso
  return d.toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
}

function ConfigChip({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-full border border-[var(--border)] bg-[var(--input-bg)] px-2.5 py-1 text-[11px]">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-mono font-medium text-foreground">{value}</span>
    </span>
  )
}

/**
 * 租户工作台（登录后）：
 *   - GET /api/me、GET/POST /api/bookings、GET /api/bookings/{id} 全部需要本店 Token；
 *   - 数据范围由服务端 TenantTx + PostgreSQL RLS 决定，前端不传也不信任何 tenantId；
 *   - 「隔离实验」按钮用当前 Token 请求外店种子预约：外店那行真实存在，但 RLS 查不到 → 统一 404。
 */
export default function DashboardPage() {
  const { entry, config } = useTenantRuntime()
  const brand = config.brand
  const slug = entry.slug
  const navigate = useNavigate()
  const queryClient = useQueryClient()

  const token = getToken(slug)

  const meQuery = useQuery({
    queryKey: ['me', slug, token],
    queryFn: ({ signal }) => fetchMe(entry.apiBase, token as string, signal),
    enabled: Boolean(token),
    retry: false,
  })

  const bookingsQuery = useQuery({
    queryKey: ['bookings', slug, token],
    queryFn: ({ signal }) => fetchBookings(entry.apiBase, token as string, signal),
    enabled: Boolean(token) && meQuery.isSuccess,
    retry: false,
  })

  // 401（token 过期 / 被篡改 / tid 与入口不一致）→ 清除本店 token 并回登录页
  useEffect(() => {
    const err = meQuery.error ?? bookingsQuery.error
    if (err instanceof ApiError && err.status === 401) {
      clearToken(slug)
      queryClient.removeQueries({ queryKey: ['me', slug] })
      queryClient.removeQueries({ queryKey: ['bookings', slug] })
      navigate('/login', { replace: true })
    }
  }, [meQuery.error, bookingsQuery.error, slug, navigate, queryClient])

  // 新建预约
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [createError, setCreateError] = useState<string | null>(null)
  const [createInfo, setCreateInfo] = useState<string | null>(null)

  const createMutation = useMutation({
    mutationFn: () =>
      createBooking(entry.apiBase, token as string, { title: title.trim(), note: note.trim() === '' ? undefined : note.trim() }),
    onSuccess: (created) => {
      setTitle('')
      setNote('')
      setCreateError(null)
      setCreateInfo(`已创建预约 #${created.id}：${created.title}`)
      queryClient.invalidateQueries({ queryKey: ['bookings', slug] })
      queryClient.invalidateQueries({ queryKey: ['me', slug] })
    },
    onError: (e) => {
      setCreateInfo(null)
      setCreateError(errorMessage(e))
    },
  })

  // 越权读取实验
  const [probe, setProbe] = useState<{ loading: boolean; result: ProbeResult | null }>({ loading: false, result: null })
  const runProbe = async (foreignId: number) => {
    setProbe({ loading: true, result: null })
    try {
      const booking = await fetchBooking(entry.apiBase, token as string, foreignId)
      setProbe({ loading: false, result: { id: foreignId, status: 200, ok: true, body: JSON.stringify(booking) } })
    } catch (e) {
      const status = e instanceof ApiError ? e.status : 0
      setProbe({ loading: false, result: { id: foreignId, status, ok: false, body: JSON.stringify({ error: errorMessage(e) }) } })
    }
  }

  // 复制 Token（方便手动 curl 验证 401 / 404）
  const [copied, setCopied] = useState(false)
  const copyToken = async () => {
    if (!token) return
    try {
      await navigator.clipboard.writeText(token)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 1600)
    } catch {
      setCopied(false)
    }
  }

  const logout = () => {
    clearToken(slug)
    queryClient.removeQueries({ queryKey: ['me', slug] })
    queryClient.removeQueries({ queryKey: ['bookings', slug] })
    navigate('/login', { replace: true })
  }

  if (!token) return <Navigate to="/login" replace />

  const me = meQuery.data
  const bookings = bookingsQuery.data ?? []

  return (
    <div className="page-canvas relative min-h-screen bg-background text-foreground">
      <div className="theme-noise pointer-events-none fixed inset-0 z-0" aria-hidden />

      <header className="site-header sticky top-0 z-40">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <Link to="/" className="flex min-w-0 items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-[var(--button-radius)] bg-primary font-display text-base font-bold text-primary-foreground">
                {brand.logoText}
              </span>
              <span className="truncate font-display text-base font-semibold tracking-tight">{brand.displayName}</span>
            </Link>
            <span className="hidden rounded-full border border-[var(--border)] px-2.5 py-0.5 text-[11px] text-muted-foreground sm:inline-flex">
              工作台
            </span>
          </div>
          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <Button asChild variant="ghost" size="sm">
              <Link to="/">
                <ArrowLeft aria-hidden />
                <span className="hidden sm:inline">返回落地页</span>
                <span className="sm:hidden">首页</span>
              </Link>
            </Button>
            <Button variant="outline" size="sm" onClick={logout}>
              <LogOut aria-hidden />
              退出登录
            </Button>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto w-full max-w-6xl px-5 py-8 sm:px-8">
        {meQuery.isPending ? (
          <DashboardSkeleton />
        ) : meQuery.isError || !me ? (
          <div className="mx-auto max-w-md rounded-[var(--card-radius)] border border-[var(--border)] bg-card p-7 text-center shadow-elevated">
            <div className="font-display text-lg font-semibold">工作台加载失败</div>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              {meQuery.error ? errorMessage(meQuery.error) : '未获取到账号信息'}
            </p>
            <Button className="mt-6" variant="outline" onClick={() => meQuery.refetch()}>
              <RefreshCw aria-hidden />
              重试
            </Button>
          </div>
        ) : (
          <div className="space-y-6">
            {/* 欢迎区 */}
            <section className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <div>
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-3xl font-semibold tracking-tight sm:text-4xl">你好，{me.user.name}</h1>
                  <Badge variant={me.user.role === 'owner' ? 'default' : 'secondary'}>
                    {me.user.role === 'owner' ? '店主 · owner' : '成员 · member'}
                  </Badge>
                </div>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {brand.welcomeText}
                  {brand.subText ? ` ${brand.subText}` : ''}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <ConfigChip label="themePack" value={brand.themePack} />
                <ConfigChip label="loginTemplate" value={brand.loginTemplate} />
                <ConfigChip label="buttonShape" value={brand.buttonShape} />
                <ConfigChip label="loginMethods" value={brand.loginMethods.join(' / ')} />
                <ConfigChip label="入口" value={entry.mode === 'path' ? `/t/${slug}/` : `${slug}.localhost`} />
              </div>
            </section>

            <div className="grid items-start gap-6 lg:grid-cols-[1.55fr_1fr]">
              {/* 左列：预约 */}
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <CalendarDays className="size-4 text-primary" aria-hidden />
                      本店预约
                    </CardTitle>
                    <CardDescription>
                      每次读写都在 TenantTx 内执行（<code className="font-mono text-[11px]">set_config('app.tenant_id', …, true)</code>
                      ），PostgreSQL RLS 策略只放出本租户的行。
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <form
                      className="space-y-3 rounded-[var(--card-radius)] border border-dashed border-[var(--border)] p-4"
                      onSubmit={(e) => {
                        e.preventDefault()
                        setCreateError(null)
                        setCreateInfo(null)
                        createMutation.mutate()
                      }}
                    >
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                          <Label htmlFor="booking-title">预约标题</Label>
                          <Input
                            id="booking-title"
                            name="title"
                            placeholder="例如：周六下午 剪发"
                            maxLength={60}
                            value={title}
                            onChange={(e) => setTitle(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1.5">
                          <Label htmlFor="booking-note">备注（选填）</Label>
                          <Input
                            id="booking-note"
                            name="note"
                            placeholder="例如：想约 3 号造型师"
                            maxLength={200}
                            value={note}
                            onChange={(e) => setNote(e.target.value)}
                          />
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-muted-foreground">
                          套餐：{me.tenant.plan} · 预约上限 {me.tenant.maxBookings} 条，当前 {me.usage.bookings} 条
                        </p>
                        <Button type="submit" size="sm" disabled={createMutation.isPending || title.trim() === ''}>
                          {createMutation.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />}
                          新建预约
                        </Button>
                      </div>
                      {createError && (
                        <div role="alert" className="alert alert-danger">
                          {createError}
                        </div>
                      )}
                      {createInfo && (
                        <div role="status" className="alert alert-success">
                          {createInfo}
                        </div>
                      )}
                    </form>

                    {bookingsQuery.isPending ? (
                      <div className="space-y-3">
                        <Skeleton className="h-16 rounded-[var(--input-radius)]" />
                        <Skeleton className="h-16 rounded-[var(--input-radius)]" />
                      </div>
                    ) : bookingsQuery.isError ? (
                      <div role="alert" className="alert alert-danger flex flex-wrap items-center justify-between gap-3">
                        <span>预约列表加载失败：{errorMessage(bookingsQuery.error)}</span>
                        <Button variant="outline" size="sm" onClick={() => bookingsQuery.refetch()}>
                          <RefreshCw aria-hidden />
                          重试
                        </Button>
                      </div>
                    ) : bookings.length === 0 ? (
                      <p className="rounded-[var(--input-radius)] border border-dashed border-[var(--border)] px-4 py-8 text-center text-sm text-muted-foreground">
                        还没有预约，用上面的表单创建第一条。
                      </p>
                    ) : (
                      <ul className="divide-y divide-[var(--border)] overflow-hidden rounded-[var(--input-radius)] border border-[var(--border)]">
                        {bookings.map((b: Booking) => {
                          const meta = STATUS_META[b.status] ?? { label: b.status, variant: 'outline' as const }
                          return (
                            <li key={b.id} className="flex flex-col gap-2 bg-[var(--input-bg)] px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                              <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-full bg-muted px-2 py-0.5 font-mono text-[11px] text-muted-foreground">#{b.id}</span>
                                  <span className="font-medium text-foreground">{b.title}</span>
                                  <Badge variant={meta.variant}>{meta.label}</Badge>
                                </div>
                                {b.note && <p className="mt-1 text-sm leading-relaxed text-muted-foreground">{b.note}</p>}
                              </div>
                              <div className="shrink-0 text-xs text-muted-foreground sm:text-right">
                                <div>{b.ownerName} · 用户 #{b.ownerUserId}</div>
                                <div className="mt-0.5 font-mono text-[11px]">{formatTime(b.createdAt)}</div>
                              </div>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </CardContent>
                </Card>

                {/* 越权读取实验 */}
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <ShieldCheck className="size-4 text-primary" aria-hidden />
                      隔离实验：跨租户读取一律 404
                    </CardTitle>
                    <CardDescription>
                      预约 <code className="font-mono text-[11px]">#{me.demo.foreignBookingId}</code>{' '}
                      属于别的租户（种子数据里真实存在）。用你当前手上的 {brand.displayName} Token 去读它：
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex flex-wrap items-center gap-3">
                      <Button variant="outline" onClick={() => runProbe(me.demo.foreignBookingId)} disabled={probe.loading}>
                        {probe.loading ? <Loader2 className="animate-spin" aria-hidden /> : <Terminal aria-hidden />}
                        请求 GET /api/bookings/{me.demo.foreignBookingId}
                      </Button>
                      <span className="text-xs text-muted-foreground">
                        预期：404 <code className="font-mono">{'{"error":"预约不存在"}'}</code>
                      </span>
                    </div>

                    {probe.result && (
                      <div className="terminal-box thin-scroll overflow-x-auto p-3.5">
                        <div>
                          <span className="text-emerald-400">$</span> curl -H &quot;Authorization: Bearer $TOKEN&quot; {entry.apiBase || ''}/api/bookings/{probe.result.id}
                        </div>
                        <div className={probe.result.ok ? 'text-amber-300' : 'text-rose-300'}>
                          → HTTP {probe.result.status} {probe.result.ok ? 'OK（不应该出现）' : probe.result.status === 404 ? 'Not Found' : ''}
                        </div>
                        <div className="mt-1 whitespace-pre-wrap break-all">{probe.result.body}</div>
                      </div>
                    )}

                    <ul className="space-y-1.5 text-xs leading-relaxed text-muted-foreground">
                      <li>· 表上启用了 <code className="font-mono">ENABLE</code> + <code className="font-mono">FORCE ROW LEVEL SECURITY</code>，应用账号 <code className="font-mono">saas_app</code> 没有 <code className="font-mono">BYPASSRLS</code>。</li>
                      <li>· 事务里只设置了本店 <code className="font-mono">app.tenant_id</code>，RLS 让外店那一行&quot;不存在&quot;；接口对&quot;不存在&quot;和&quot;属于别家&quot;统一返回 404，不泄露任何信息。</li>
                      <li>· 把本店 Token 复制到另一家租户的入口（如 <code className="font-mono">shop-b.localhost</code>）使用，会被 <code className="font-mono">JwtAuthFilter</code> 因 <code className="font-mono">tid</code> 不一致拒绝并返回 401。</li>
                    </ul>
                  </CardContent>
                </Card>
              </div>

              {/* 右列：用量 / 身份 / 凭证 */}
              <div className="space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Users className="size-4 text-primary" aria-hidden />
                      套餐与用量
                    </CardTitle>
                    <CardDescription>
                      当前套餐 <span className="font-medium text-foreground">{me.tenant.plan}</span>
                      ：成员上限 {me.tenant.maxMembers} 人，预约上限 {me.tenant.maxBookings} 条。超出时服务端返回 403。
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-5">
                    <div>
                      <div className="flex items-center justify-between text-sm">
                        <span>成员</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {me.usage.members} / {me.tenant.maxMembers}
                        </span>
                      </div>
                      <Progress className="mt-2" value={me.usage.members} max={me.tenant.maxMembers} />
                    </div>
                    <div>
                      <div className="flex items-center justify-between text-sm">
                        <span>预约</span>
                        <span className="font-mono text-xs text-muted-foreground">
                          {me.usage.bookings} / {me.tenant.maxBookings}
                        </span>
                      </div>
                      <Progress className="mt-2" value={me.usage.bookings} max={me.tenant.maxBookings} />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Database className="size-4 text-primary" aria-hidden />
                      账号与租户
                    </CardTitle>
                    <CardDescription>
                      邮箱在每家租户里独立：同一邮箱可以在 A 店和 B 店各有一个账号，密码互不相通。
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2.5 text-sm">
                    <InfoRow label="姓名" value={me.user.name} />
                    <InfoRow label="邮箱" value={me.user.email} />
                    <InfoRow label="手机号" value={me.user.phone || '—'} />
                    <InfoRow label="角色" value={me.user.role} />
                    <InfoRow label="租户" value={`${me.tenant.name}（${me.tenant.slug} · #${me.tenant.id}）`} />
                    <InfoRow label="用户 ID" value={`#${me.user.id}（tenant_id=${me.user.tenantId}）`} />
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2">
                      <Lock className="size-4 text-primary" aria-hidden />
                      身份凭证（JWT）
                    </CardTitle>
                    <CardDescription>
                      Token 里带有 <code className="font-mono text-[11px]">tid</code> 声明；它与入口租户不一致时，任何租户内接口都返回 401。
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-3">
                    <div className="terminal-box thin-scroll max-h-64 overflow-auto p-3.5">
                      <pre className="font-mono">{JSON.stringify(me.token, null, 2)}</pre>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[11px] text-muted-foreground">
                        tenant.id={me.tenant.id} · tid={String(me.token.tid)} · {String(me.token.tid) === String(me.tenant.id) ? '一致' : '不一致'}
                      </span>
                      <Button variant="outline" size="sm" onClick={copyToken}>
                        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
                        {copied ? '已复制' : '复制 Token'}
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-dashed border-[var(--border)] pb-2 last:border-b-0 last:pb-0">
      <span className="shrink-0 text-muted-foreground">{label}</span>
      <span className="break-all text-right font-medium text-foreground">{value}</span>
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div className="space-y-3">
        <Skeleton className="h-9 w-56" />
        <Skeleton className="h-5 w-full max-w-xl" />
      </div>
      <div className="grid gap-6 lg:grid-cols-[1.55fr_1fr]">
        <Skeleton className="h-[28rem] rounded-[var(--card-radius)]" />
        <div className="space-y-6">
          <Skeleton className="h-56 rounded-[var(--card-radius)]" />
          <Skeleton className="h-72 rounded-[var(--card-radius)]" />
        </div>
      </div>
    </div>
  )
}
