/**
 * 租户入口解析（与后端 TenantEntryFilter 的规则一一对应）：
 *   1. 路径入口 /t/<slug>/...（优先级最高）→ basename=/t/<slug>，apiBase=/t/<slug>
 *   2. Host 子域名 <slug>.localhost      → basename=''，apiBase=''
 *   3. 其余（裸 localhost / 127.0.0.1） → 平台导览页
 */
export type EntryMode = 'host' | 'path' | 'platform'

export interface TenantEntry {
  mode: EntryMode
  slug: string | null
  basename: string
  apiBase: string
  hostname: string
}

const SLUG = /^[a-z0-9][a-z0-9_-]{0,39}$/
const PATH_ENTRY = /^\/t\/([A-Za-z0-9_-]+)(?=\/|$)/
const BASE_DOMAIN = 'localhost'

export function resolveEntry(location: Pick<Location, 'pathname' | 'hostname'> = window.location): TenantEntry {
  const hostname = location.hostname.toLowerCase()

  const pathMatch = PATH_ENTRY.exec(location.pathname)
  if (pathMatch) {
    const slug = pathMatch[1].toLowerCase()
    if (SLUG.test(slug)) {
      return { mode: 'path', slug, basename: `/t/${slug}`, apiBase: `/t/${slug}`, hostname }
    }
  }

  const suffix = `.${BASE_DOMAIN}`
  if (hostname.endsWith(suffix)) {
    const sub = hostname.slice(0, -suffix.length)
    if (sub && !sub.includes('.') && SLUG.test(sub)) {
      return { mode: 'host', slug: sub, basename: '', apiBase: '', hostname }
    }
  }

  return { mode: 'platform', slug: null, basename: '', apiBase: '', hostname }
}

/** 当前端口拼出 Host 入口地址：http://shop-a.localhost:8080/ */
export function hostEntryUrl(slug: string): string {
  const { protocol, port } = window.location
  const portPart = port && port !== '80' && port !== '443' ? `:${port}` : ''
  return `${protocol}//${slug}.${BASE_DOMAIN}${portPart}/`
}

/** 路径入口地址：http://localhost:8080/t/shop-a/ */
export function pathEntryUrl(slug: string): string {
  return `/t/${slug}/`
}
