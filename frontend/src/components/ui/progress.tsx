import { cn } from '@/lib/utils'

interface ProgressProps {
  value: number
  max: number
  className?: string
  barClassName?: string
}

/** 轻量进度条（用量 / 套餐上限）：不引入额外依赖，宽度按 value/max 计算并钳制在 0~100%。 */
export function Progress({ value, max, className, barClassName }: ProgressProps) {
  const pct = max > 0 ? Math.min(100, Math.max(0, Math.round((value / max) * 100))) : 0
  return (
    <div className={cn('h-2 w-full overflow-hidden rounded-full bg-muted', className)} role="progressbar" aria-valuemin={0} aria-valuemax={max} aria-valuenow={value}>
      <div className={cn('h-full rounded-full bg-primary transition-[width] duration-500', barClassName)} style={{ width: `${pct}%` }} />
    </div>
  )
}
