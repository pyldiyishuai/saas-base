import { useState } from 'react'
import { useMutation, useQuery } from '@tanstack/react-query'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, KeyRound, Loader2, Smartphone } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { errorMessage, fetchDemoInfo, login, register, sendCode, type LoginBody } from '@/lib/api'
import { setToken } from '@/lib/auth'
import { useTenantRuntime } from '@/runtime'

type AuthMode = 'login' | 'register'
type LoginMethod = 'password' | 'phone_code'

/**
 * 登录 / 注册表单（被 split 与 editorial 两个登录模板共用——模板只负责版式）。
 *
 * 规则：
 *   - 可用的登录方式完全由租户配置 brand.loginMethods 决定（前端只渲染开启的方式）；
 *   - 但真正的强制校验在服务端：用未开启的方式直接调 /api/auth/login 会得到 403；
 *   - 成功后 JWT 按租户 slug 存进 localStorage，再跳转 /app（工作台）。
 */
export function LoginForm({ brand }: { brand: { loginMethods: string[]; displayName: string } }) {
  const { entry, config } = useTenantRuntime()
  const navigate = useNavigate()

  const methods = brand.loginMethods.filter((m): m is LoginMethod => m === 'password' || m === 'phone_code')
  const allowPassword = methods.includes('password')
  const allowPhoneCode = methods.includes('phone_code')

  const [mode, setMode] = useState<AuthMode>('login')
  const [method, setMethod] = useState<LoginMethod>(allowPassword ? 'password' : 'phone_code')
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  // 登录字段
  const [account, setAccount] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [phone, setPhone] = useState('')
  const [code, setCode] = useState('')

  // 注册字段
  const [regName, setRegName] = useState('')
  const [regEmail, setRegEmail] = useState('')
  const [regPhone, setRegPhone] = useState('')
  const [regPassword, setRegPassword] = useState('')

  // 演示账号提示：只读取平台公开的演示元信息（不含任何业务数据）
  const demoQuery = useQuery({
    queryKey: ['demo-info'],
    queryFn: ({ signal }) => fetchDemoInfo(entry.apiBase, signal),
    staleTime: 60_000,
  })
  const demoTenant = demoQuery.data?.tenants.find((t) => t.slug === entry.slug)
  const demoUsers = demoTenant?.users ?? []
  const demoCode = demoQuery.data?.smsCode ?? '123456'

  const finish = (token: string) => {
    setToken(entry.slug, token)
    navigate('/app', { replace: true })
  }

  const loginMutation = useMutation({
    mutationFn: (body: LoginBody) => login(entry.apiBase, body),
    onSuccess: (res) => finish(res.token),
    onError: (e) => {
      setInfo(null)
      setError(errorMessage(e))
    },
  })

  const registerMutation = useMutation({
    mutationFn: () =>
      register(entry.apiBase, {
        name: regName,
        email: regEmail,
        phone: regPhone.trim() === '' ? undefined : regPhone,
        password: regPassword,
      }),
    onSuccess: (res) => finish(res.token),
    onError: (e) => {
      setInfo(null)
      setError(errorMessage(e))
    },
  })

  const sendCodeMutation = useMutation({
    mutationFn: () => sendCode(entry.apiBase, phone),
    onSuccess: (res) => {
      setError(null)
      setCode(res.demoCode)
      setInfo(res.message)
    },
    onError: (e) => {
      setInfo(null)
      setError(errorMessage(e))
    },
  })

  const switchMode = (next: string) => {
    setMode(next as AuthMode)
    setError(null)
    setInfo(null)
  }

  const submitLogin = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    if (method === 'password') {
      loginMutation.mutate({ loginType: 'password', account, password })
    } else {
      loginMutation.mutate({ loginType: 'phone_code', phone, code })
    }
  }

  const submitRegister = (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    setInfo(null)
    registerMutation.mutate()
  }

  const fillDemoUser = (u: { email: string; phone: string; password: string }) => {
    setMode('login')
    setError(null)
    setInfo(null)
    if (allowPassword) {
      setMethod('password')
      setAccount(u.email)
      setPassword(u.password)
    } else if (allowPhoneCode) {
      setMethod('phone_code')
      setPhone(u.phone)
      setCode(demoCode)
    }
  }

  const pending = loginMutation.isPending || registerMutation.isPending

  return (
    <div className="w-full">
      <Tabs value={mode} onValueChange={switchMode}>
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="login">登录</TabsTrigger>
          <TabsTrigger value="register">注册新账号</TabsTrigger>
        </TabsList>
      </Tabs>

      {mode === 'login' ? (
        <form className="mt-6 space-y-5" onSubmit={submitLogin} noValidate>
          {allowPassword && allowPhoneCode && (
            <div className="grid grid-cols-2 gap-2" role="tablist" aria-label="登录方式">
              <button
                type="button"
                role="tab"
                aria-selected={method === 'password'}
                onClick={() => {
                  setMethod('password')
                  setError(null)
                  setInfo(null)
                }}
                className={`flex h-10 items-center justify-center gap-2 rounded-[var(--button-radius)] border text-sm font-medium transition-colors ${
                  method === 'password'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-[var(--border)] text-muted-foreground hover:bg-muted'
                }`}
              >
                <KeyRound className="size-4" aria-hidden />
                密码登录
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={method === 'phone_code'}
                onClick={() => {
                  setMethod('phone_code')
                  setError(null)
                  setInfo(null)
                }}
                className={`flex h-10 items-center justify-center gap-2 rounded-[var(--button-radius)] border text-sm font-medium transition-colors ${
                  method === 'phone_code'
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-[var(--border)] text-muted-foreground hover:bg-muted'
                }`}
              >
                <Smartphone className="size-4" aria-hidden />
                验证码登录
              </button>
            </div>
          )}

          {!allowPassword && allowPhoneCode && (
            <p className="text-xs text-muted-foreground">
              {brand.displayName} 当前仅开启了手机号验证码登录。
            </p>
          )}
          {allowPassword && !allowPhoneCode && (
            <p className="text-xs text-muted-foreground">
              {brand.displayName} 当前仅开启了邮箱 / 手机号 + 密码登录（未开启验证码登录）。
            </p>
          )}

          {method === 'password' ? (
            <>
              <div className="space-y-2">
                <Label htmlFor="login-account">邮箱或手机号</Label>
                <Input
                  id="login-account"
                  name="account"
                  autoComplete="username"
                  placeholder="例如 zhang@demo.local"
                  value={account}
                  onChange={(e) => setAccount(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="login-password">密码</Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="请输入密码"
                    className="pr-10"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                  />
                  <button
                    type="button"
                    aria-label={showPassword ? '隐藏密码' : '显示密码'}
                    onClick={() => setShowPassword((v) => !v)}
                    className="absolute inset-y-0 right-0 flex w-10 items-center justify-center text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
                  </button>
                </div>
              </div>
            </>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="login-phone">手机号</Label>
                <Input
                  id="login-phone"
                  name="phone"
                  inputMode="numeric"
                  autoComplete="tel"
                  placeholder="11 位手机号，例如 13800000001"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="login-code">验证码</Label>
                <div className="flex gap-2">
                  <Input
                    id="login-code"
                    name="code"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    placeholder="6 位验证码"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                  />
                  <Button
                    type="button"
                    variant="outline"
                    className="shrink-0"
                    disabled={sendCodeMutation.isPending || phone.trim() === ''}
                    onClick={() => sendCodeMutation.mutate()}
                  >
                    {sendCodeMutation.isPending && <Loader2 className="animate-spin" aria-hidden />}
                    获取验证码
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">演示环境固定验证码：{demoCode}</p>
              </div>
            </>
          )}

          {error && (
            <div role="alert" className="alert alert-danger">
              {error}
            </div>
          )}
          {info && (
            <div role="status" className="alert alert-info">
              {info}
            </div>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {loginMutation.isPending && <Loader2 className="animate-spin" aria-hidden />}
            登录 {brand.displayName}
            <ArrowRight aria-hidden />
          </Button>
        </form>
      ) : (
        <form className="mt-6 space-y-4" onSubmit={submitRegister} noValidate>
          <div className="space-y-2">
            <Label htmlFor="reg-name">姓名</Label>
            <Input
              id="reg-name"
              name="name"
              autoComplete="name"
              placeholder="怎么称呼你"
              value={regName}
              onChange={(e) => setRegName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="reg-email">邮箱</Label>
            <Input
              id="reg-email"
              name="email"
              type="email"
              autoComplete="email"
              placeholder="you@example.com"
              value={regEmail}
              onChange={(e) => setRegEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="reg-phone">手机号（选填）</Label>
            <Input
              id="reg-phone"
              name="phone"
              inputMode="numeric"
              autoComplete="tel"
              placeholder="用于验证码登录，可留空"
              value={regPhone}
              onChange={(e) => setRegPhone(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="reg-password">密码</Label>
            <Input
              id="reg-password"
              name="password"
              type="password"
              autoComplete="new-password"
              placeholder="至少 6 位"
              value={regPassword}
              onChange={(e) => setRegPassword(e.target.value)}
            />
          </div>

          {error && (
            <div role="alert" className="alert alert-danger">
              {error}
            </div>
          )}

          <Button type="submit" size="lg" className="w-full" disabled={pending}>
            {registerMutation.isPending && <Loader2 className="animate-spin" aria-hidden />}
            注册并进入工作台
            <ArrowRight aria-hidden />
          </Button>
          <p className="text-xs leading-relaxed text-muted-foreground">
            注册的新账号角色为 member。若本店成员名额已满（例如 B 健身房免费版上限 3 人）或该邮箱已在本店注册，服务端会返回 403 / 409。
          </p>
        </form>
      )}

      {demoUsers.length > 0 && (
        <div className="mt-8 border-t border-[var(--border)] pt-5">
          <div className="flex items-center justify-between gap-2">
            <div className="text-xs font-medium uppercase tracking-[0.18em] text-muted-foreground">演示账号 · 点击填入</div>
            <span className="font-mono text-[11px] text-muted-foreground">上限 {config.limits.maxMembers} 人 / {config.limits.maxBookings} 条预约</span>
          </div>
          <div className="mt-3 space-y-2">
            {demoUsers.map((u) => (
              <button
                key={u.email}
                type="button"
                onClick={() => fillDemoUser(u)}
                className="flex w-full items-center justify-between gap-3 rounded-[var(--input-radius)] border border-[var(--border)] bg-[var(--input-bg)] px-3 py-2 text-left text-xs transition-colors hover:border-primary/50 hover:bg-muted"
              >
                <span className="flex items-center gap-2 whitespace-nowrap">
                  <span className="font-medium text-foreground">{u.name}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">
                    {u.role === 'owner' ? '店主' : '成员'}
                  </span>
                </span>
                <span className="truncate font-mono text-[11px] text-muted-foreground">
                  {u.email} · {u.password}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}
