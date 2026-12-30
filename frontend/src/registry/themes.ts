/**
 * 主题包注册表（前端实现侧的登记；与 /api/catalog 的 registry.themePacks 对应）。
 * 一个主题包 = 令牌预设（themes/<id>.css 中的 --card / --border / --display-font ...）
 *            + 默认视觉风格（背景装饰、圆角、排版）
 *            + 推荐搭配的登录模板与按钮形状（只是推荐，租户可以自由混搭）。
 * 新增主题包：1) 写 src/themes/<id>.css  2) 在 index.css @import  3) 在这里登记  4) 在 vite 构建后更新后端 catalog 与 docs。
 */
export interface ThemePackDefinition {
  id: string
  name: string
  tagline: string
  swatch: string[]
  recommendedLoginTemplate: string
  recommendedButtonShape: 'rounded' | 'pill'
}

export const THEME_PACKS: Record<string, ThemePackDefinition> = {
  default: {
    id: 'default',
    name: 'Default',
    tagline: '明亮的通用商业主题包：纯白卡片、大圆角、柔和的品牌色渐变背景。',
    swatch: ['#7C3AED', '#EDE9FE', '#FFFFFF', '#17112B'],
    recommendedLoginTemplate: 'split',
    recommendedButtonShape: 'rounded',
  },
  ink: {
    id: 'ink',
    name: 'Ink',
    tagline: '墨色杂志风主题包：衬线大标题、细线分隔、近直角卡片与熔岩橙点缀。',
    swatch: ['#FF7A2F', '#0C0A09', '#F5F1EA', '#FFB347'],
    recommendedLoginTemplate: 'editorial',
    recommendedButtonShape: 'pill',
  },
}

export function resolveThemePack(id: string): ThemePackDefinition {
  return THEME_PACKS[id] ?? THEME_PACKS.default
}
