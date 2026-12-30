import { z } from 'zod'

/**
 * 运行时契约（与后端 com.saasbase.brand.BrandConfigValidator + PageSchemaValidator 一一对应）。
 * 后端在写库/启动时校验一次，前端拿到数据后再用 zod 校验一次：
 *   - 品牌配置：主题包 / 登录模板 / 按钮形状 / 登录方式 / #RRGGBB 令牌
 *   - 页面 Schema：8 种区块 × 各自的 variant × 严格 props，未知字段一律拒绝
 * 任何一侧校验失败都不会把脏数据渲染进页面。
 */

const HEX = /^#[0-9A-Fa-f]{6}$/

export const tokensSchema = z.strictObject({
  primary: z.string().regex(HEX, 'tokens.primary 必须是 #RRGGBB'),
  primaryDark: z.string().regex(HEX, 'tokens.primaryDark 必须是 #RRGGBB').nullish(),
  accent: z.string().regex(HEX, 'tokens.accent 必须是 #RRGGBB').nullish(),
  background: z.string().regex(HEX, 'tokens.background 必须是 #RRGGBB'),
  foreground: z.string().regex(HEX, 'tokens.foreground 必须是 #RRGGBB'),
  onPrimary: z.string().regex(HEX, 'tokens.onPrimary 必须是 #RRGGBB').nullish(),
})

export const brandConfigSchema = z.strictObject({
  displayName: z.string().min(1).max(40),
  logoText: z.string().min(1).max(3),
  welcomeText: z.string().min(1).max(80),
  subText: z.string().max(200).nullish(),
  footerNote: z.string().max(120).nullish(),
  themePack: z.string().min(1),
  loginTemplate: z.string().min(1),
  buttonShape: z.enum(['rounded', 'pill']),
  loginMethods: z.array(z.enum(['password', 'phone_code'])).min(1),
  tokens: tokensSchema,
})

export type Tokens = z.infer<typeof tokensSchema>
export type BrandConfig = z.infer<typeof brandConfigSchema>

// ---------------------------------------------------------------------------
// 页面 Schema
// ---------------------------------------------------------------------------

const hrefSchema = z
  .string()
  .min(1)
  .max(200)
  .refine(
    (v) => !/\s/.test(v) && (v.startsWith('https://') || v.startsWith('#') || (v.startsWith('/') && !v.startsWith('//'))),
    'href 只允许 https://、/ 站内路径或 # 锚点',
  )

const ctaSchema = z.strictObject({
  label: z.string().min(1).max(40),
  href: hrefSchema,
})
export type Cta = z.infer<typeof ctaSchema>

const idSchema = z.string().regex(/^[a-z0-9][a-z0-9_-]{0,39}$/, '区块 id 只能包含小写字母、数字、-、_')
const optText = (max: number) => z.string().max(max).nullish()
const reqText = (max: number) => z.string().min(1).max(max)

const heroBlockSchema = z.strictObject({
  id: idSchema,
  type: z.literal('hero'),
  variant: z.enum(['split', 'centered', 'editorial']),
  props: z.strictObject({
    kicker: optText(40),
    title: reqText(80),
    subtitle: optText(200),
    primaryCta: ctaSchema.nullish(),
    secondaryCta: ctaSchema.nullish(),
    footnote: optText(160),
  }),
})

const statsBlockSchema = z.strictObject({
  id: idSchema,
  type: z.literal('stats'),
  variant: z.enum(['row', 'cards']),
  props: z.strictObject({
    title: optText(60),
    items: z
      .array(z.strictObject({ value: reqText(16), label: reqText(40) }))
      .min(1)
      .max(4),
  }),
})

const featuresBlockSchema = z.strictObject({
  id: idSchema,
  type: z.literal('features'),
  variant: z.enum(['grid', 'list']),
  props: z.strictObject({
    title: optText(60),
    subtitle: optText(160),
    items: z
      .array(z.strictObject({ title: reqText(40), description: optText(120) }))
      .min(1)
      .max(6),
  }),
})

const menuBlockSchema = z.strictObject({
  id: idSchema,
  type: z.literal('menu'),
  variant: z.enum(['list', 'cards']),
  props: z.strictObject({
    title: optText(60),
    subtitle: optText(160),
    items: z
      .array(
        z.strictObject({
          name: reqText(40),
          description: optText(120),
          price: reqText(16),
          tag: optText(12),
        }),
      )
      .min(1)
      .max(8),
  }),
})

const pricingBlockSchema = z.strictObject({
  id: idSchema,
  type: z.literal('pricing'),
  variant: z.enum(['cards', 'compact']),
  props: z.strictObject({
    title: optText(60),
    subtitle: optText(160),
    tiers: z
      .array(
        z.strictObject({
          name: reqText(30),
          price: reqText(16),
          period: optText(20),
          description: optText(120),
          features: z.array(reqText(40)).min(1).max(6),
          highlighted: z.boolean().nullish(),
          cta: ctaSchema.nullish(),
        }),
      )
      .min(1)
      .max(4),
  }),
})

const testimonialsBlockSchema = z.strictObject({
  id: idSchema,
  type: z.literal('testimonials'),
  variant: z.enum(['cards', 'quotes']),
  props: z.strictObject({
    title: optText(60),
    items: z
      .array(z.strictObject({ quote: reqText(200), author: reqText(30), role: optText(40) }))
      .min(1)
      .max(4),
  }),
})

const ctaBlockSchema = z.strictObject({
  id: idSchema,
  type: z.literal('cta'),
  variant: z.enum(['banner', 'boxed']),
  props: z.strictObject({
    title: reqText(80),
    subtitle: optText(200),
    button: ctaSchema,
  }),
})

const footerBlockSchema = z.strictObject({
  id: idSchema,
  type: z.literal('footer'),
  variant: z.enum(['simple', 'columns']),
  props: z.strictObject({
    note: reqText(120),
    copyright: optText(120),
    links: z
      .array(z.strictObject({ label: reqText(30), href: hrefSchema }))
      .max(4)
      .nullish(),
  }),
})

export const blockSchema = z.discriminatedUnion('type', [
  heroBlockSchema,
  statsBlockSchema,
  featuresBlockSchema,
  menuBlockSchema,
  pricingBlockSchema,
  testimonialsBlockSchema,
  ctaBlockSchema,
  footerBlockSchema,
])

export const MAX_BLOCKS = 20

export const pageSchemaSchema = z
  .strictObject({
    version: z.literal(1),
    blocks: z.array(blockSchema).min(1).max(MAX_BLOCKS),
  })
  .refine((page) => new Set(page.blocks.map((b) => b.id)).size === page.blocks.length, '区块 id 重复')

export type PageSchema = z.infer<typeof pageSchemaSchema>
export type Block = PageSchema['blocks'][number]
export type BlockType = Block['type']
export type HeroBlock = Extract<Block, { type: 'hero' }>
export type StatsBlock = Extract<Block, { type: 'stats' }>
export type FeaturesBlock = Extract<Block, { type: 'features' }>
export type MenuBlock = Extract<Block, { type: 'menu' }>
export type PricingBlock = Extract<Block, { type: 'pricing' }>
export type TestimonialsBlock = Extract<Block, { type: 'testimonials' }>
export type CtaBlock = Extract<Block, { type: 'cta' }>
export type FooterBlock = Extract<Block, { type: 'footer' }>
