import { Navigate } from 'react-router-dom'

import { getToken } from '@/lib/auth'
import { resolveLoginTemplate } from '@/registry/loginTemplates'
import { useTenantRuntime } from '@/runtime'

/**
 * 登录页：按租户的 brand.loginTemplate 从注册表里选模板（split / editorial）。
 * 已有本店 token 时直接进工作台（token 失效会在工作台收到 401 后自动清除并回到这里）。
 */
export default function LoginPage() {
  const { entry, config } = useTenantRuntime()
  const token = getToken(entry.slug)

  if (token) return <Navigate to="/app" replace />

  const Template = resolveLoginTemplate(config.brand.loginTemplate)
  return <Template brand={config.brand} />
}
