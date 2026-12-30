/**
 * JWT 存储：按租户 slug 分开存（saas-base.token.<slug>）。
 * 同一个浏览器同时打开 shop-a / shop-b 两家的页面也不会互相覆盖 token；
 * 就算把 A 店的 token 拷到 B 店入口，后端也会因 tid 与入口不一致返回 401。
 */
const KEY_PREFIX = 'saas-base.token.'

function key(slug: string): string {
  return `${KEY_PREFIX}${slug}`
}

export function getToken(slug: string): string | null {
  try {
    return window.localStorage.getItem(key(slug))
  } catch {
    return null
  }
}

export function setToken(slug: string, token: string): void {
  try {
    window.localStorage.setItem(key(slug), token)
  } catch {
    // 隐私模式等场景下 localStorage 不可用：忽略，用户重新登录即可
  }
}

export function clearToken(slug: string): void {
  try {
    window.localStorage.removeItem(key(slug))
  } catch {
    // ignore
  }
}
