import type { BrandConfig } from './schemas'

export const KNOWN_THEME_PACKS = ['default', 'ink'] as const

/**
 * 把租户的品牌配置落到 DOM：
 *   - <html data-theme="default|ink">    选主题包（主题专属样式与默认视觉风格）
 *   - <html data-button="rounded|pill">  选组件变体（按钮 / 输入框 / 选项卡的形状）
 *   - --brand-* CSS 变量                  注入设计令牌（只接受 #RRGGBB，已在前后端双重校验）
 * CSS 变量再由 index.css 的 @theme inline 映射到 Tailwind / shadcn 的语义色。
 */
export function applyTheme(brand: BrandConfig): void {
  const root = document.documentElement
  root.dataset.theme = (KNOWN_THEME_PACKS as readonly string[]).includes(brand.themePack) ? brand.themePack : 'default'
  root.dataset.button = brand.buttonShape

  const t = brand.tokens
  root.style.setProperty('--brand-primary', t.primary)
  root.style.setProperty('--brand-primary-dark', t.primaryDark ?? t.primary)
  root.style.setProperty('--brand-accent', t.accent ?? t.primary)
  root.style.setProperty('--brand-background', t.background)
  root.style.setProperty('--brand-foreground', t.foreground)
  root.style.setProperty('--brand-on-primary', t.onPrimary ?? '#FFFFFF')

  document.title = brand.displayName
}
