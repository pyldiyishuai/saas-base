import { createContext, useContext } from 'react'

import type { BrandConfigResponse } from '@/lib/types'
import type { TenantEntry } from '@/lib/tenant'

/**
 * 租户运行时上下文：当前入口（Host / 路径）与经过 zod 校验的品牌配置。
 * 只在租户模式下存在（平台导览页不使用）。
 */
export interface TenantRuntime {
  entry: TenantEntry & { slug: string }
  config: BrandConfigResponse
}

export const TenantRuntimeContext = createContext<TenantRuntime | null>(null)

export function useTenantRuntime(): TenantRuntime {
  const ctx = useContext(TenantRuntimeContext)
  if (!ctx) throw new Error('useTenantRuntime 只能在租户模式页面内使用')
  return ctx
}
