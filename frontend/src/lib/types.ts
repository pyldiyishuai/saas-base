import type { BrandConfig } from './schemas'

export interface Limits {
  maxMembers: number
  maxBookings: number
}

export interface BrandConfigResponse {
  slug: string
  name: string
  plan: string
  limits: Limits
  brand: BrandConfig
}

export interface UserView {
  id: number
  tenantId: number
  name: string
  email: string
  phone: string | null
  role: 'owner' | 'member' | string
}

export interface AuthResponse {
  token: string
  user: UserView
}

export interface Usage {
  members: number
  bookings: number
}

export interface TenantView {
  id: number
  slug: string
  name: string
  plan: string
  maxMembers: number
  maxBookings: number
}

export interface MeResponse {
  user: UserView
  tenant: TenantView
  usage: Usage
  token: Record<string, unknown>
  demo: { foreignBookingId: number }
}

export interface Booking {
  id: number
  tenantId: number
  title: string
  note: string | null
  ownerUserId: number
  status: 'pending' | 'confirmed' | 'done' | 'cancelled' | string
  ownerName: string
  createdAt: string
}

export interface DemoUser {
  name: string
  email: string
  phone: string
  password: string
  role: string
}

export interface DemoTenant {
  slug: string
  name: string
  plan: string
  limits: Limits
  brand: BrandConfig
  users: DemoUser[]
  seedBookingIds: number[]
  foreignBookingId: number
}

export interface DemoInfo {
  smsCode: string
  tenants: DemoTenant[]
}

export interface CatalogPropSpec {
  name: string
  type: string
  required: boolean
  description: string
}

export interface CatalogBlock {
  type: string
  title: string
  description: string
  variants: string[]
  defaultVariant: string
  props: CatalogPropSpec[]
}

export interface CatalogResponse {
  registry: {
    themePacks: string[]
    loginTemplates: string[]
    buttonShapes: string[]
    loginMethods: string[]
  }
  blocks: CatalogBlock[]
}

export interface SendCodeResponse {
  sent: boolean
  demoCode: string
  message: string
}
