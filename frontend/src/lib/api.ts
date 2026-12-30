import { brandConfigSchema, pageSchemaSchema, type BrandConfig, type PageSchema } from './schemas'
import type { AuthResponse, Booking, BrandConfigResponse, CatalogResponse, DemoInfo, MeResponse, SendCodeResponse } from './types'

/** 统一的 API 错误：status 为 HTTP 状态码（0 表示网络不可达），message 为后端 {"error": "..."} 文案。 */
export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.name = 'ApiError'
    this.status = status
  }
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  token?: string | null
  signal?: AbortSignal
}

/**
 * 所有 API 请求都走这里：base 由租户入口决定（Host 入口是 ''，路径入口是 '/t/<slug>'）。
 * 不做任何隐式租户拼接：tenant_id 永远由服务端根据入口解析，前端只负责把请求发到对应入口。
 */
export async function request<T>(base: string, path: string, options: RequestOptions = {}): Promise<T> {
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (options.token) headers.Authorization = `Bearer ${options.token}`

  let response: Response
  try {
    response = await fetch(`${base}${path}`, {
      method: options.method ?? 'GET',
      headers,
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    })
  } catch (error) {
    if ((error as Error).name === 'AbortError') throw error
    throw new ApiError(0, '无法连接服务：请确认后端已在 http://localhost:8080 启动')
  }

  const text = await response.text()
  let payload: unknown = null
  if (text) {
    try {
      payload = JSON.parse(text)
    } catch {
      payload = text
    }
  }

  if (!response.ok) {
    const message =
      payload && typeof payload === 'object' && 'error' in payload
        ? String((payload as { error: unknown }).error)
        : `请求失败（HTTP ${response.status}）`
    throw new ApiError(response.status, message)
  }
  return payload as T
}

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message
  if (error instanceof Error) return error.message
  return '发生未知错误'
}

// ---------------------------------------------------------------------------
// 公开接口
// ---------------------------------------------------------------------------

export function fetchDemoInfo(base: string, signal?: AbortSignal): Promise<DemoInfo> {
  return request<DemoInfo>(base, '/api/platform/demo-info', { signal })
}

export function fetchCatalog(base: string, signal?: AbortSignal): Promise<CatalogResponse> {
  return request<CatalogResponse>(base, '/api/catalog', { signal })
}

export async function fetchBrandConfig(base: string, signal?: AbortSignal): Promise<BrandConfigResponse> {
  const raw = await request<BrandConfigResponse>(base, '/api/brand-config', { signal })
  const brand: BrandConfig = brandConfigSchema.parse(raw.brand)
  return { ...raw, brand }
}

export async function fetchPage(base: string, pageKey: string, signal?: AbortSignal): Promise<PageSchema> {
  const raw = await request<unknown>(base, `/api/pages/${pageKey}`, { signal })
  const parsed = pageSchemaSchema.safeParse(raw)
  if (!parsed.success) {
    const issue = parsed.error.issues[0]
    const where = issue && issue.path.length > 0 ? issue.path.join('.') : 'schema'
    throw new Error(`页面 Schema 未通过前端校验（${where}）：${issue?.message ?? '格式不正确'}`)
  }
  return parsed.data
}

// ---------------------------------------------------------------------------
// 认证接口
// ---------------------------------------------------------------------------

export interface PasswordLoginBody {
  loginType: 'password'
  account: string
  password: string
}

export interface PhoneCodeLoginBody {
  loginType: 'phone_code'
  phone: string
  code: string
}

export type LoginBody = PasswordLoginBody | PhoneCodeLoginBody

export interface RegisterBody {
  name: string
  email: string
  phone?: string
  password: string
}

export function login(base: string, body: LoginBody): Promise<AuthResponse> {
  return request<AuthResponse>(base, '/api/auth/login', { method: 'POST', body })
}

export function register(base: string, body: RegisterBody): Promise<AuthResponse> {
  return request<AuthResponse>(base, '/api/auth/register', { method: 'POST', body })
}

export function sendCode(base: string, phone: string): Promise<SendCodeResponse> {
  return request<SendCodeResponse>(base, '/api/auth/send-code', { method: 'POST', body: { phone } })
}

// ---------------------------------------------------------------------------
// 租户内接口（需要 token；token 的 tid 必须与入口租户一致，否则 401）
// ---------------------------------------------------------------------------

export function fetchMe(base: string, token: string, signal?: AbortSignal): Promise<MeResponse> {
  return request<MeResponse>(base, '/api/me', { token, signal })
}

export function fetchBookings(base: string, token: string, signal?: AbortSignal): Promise<Booking[]> {
  return request<Booking[]>(base, '/api/bookings', { token, signal })
}

export function createBooking(base: string, token: string, body: { title: string; note?: string }): Promise<Booking> {
  return request<Booking>(base, '/api/bookings', { method: 'POST', token, body })
}

export function fetchBooking(base: string, token: string, id: number): Promise<Booking> {
  return request<Booking>(base, `/api/bookings/${id}`, { token })
}
