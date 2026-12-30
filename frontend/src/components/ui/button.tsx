import * as React from 'react'
import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'

import { cn } from '@/lib/utils'

/**
 * shadcn/ui 风格的 Button（手写，21st.dev / shadcn 组件都按同一套约定）：
 *   - 颜色来自语义令牌 bg-primary / text-primary-foreground
 *   - 圆角来自组件变体令牌 rounded-[var(--button-radius)]（由 <html data-button="rounded|pill"> 控制）
 */
const buttonVariants = cva(
  'inline-flex cursor-pointer items-center justify-center gap-2 whitespace-nowrap text-sm font-medium transition-all outline-none select-none focus-visible:ring-2 focus-visible:ring-[var(--ring)] focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--background)] disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        default: 'bg-primary text-primary-foreground shadow-sm hover:opacity-90 active:scale-[0.98]',
        secondary: 'bg-accent text-[#1c1917] shadow-sm hover:brightness-95 active:scale-[0.98]',
        outline: 'border border-[var(--border)] bg-transparent text-foreground hover:bg-muted active:scale-[0.98]',
        ghost: 'text-foreground hover:bg-muted',
        link: 'h-auto px-0 text-primary underline-offset-4 hover:underline',
        danger: 'bg-[var(--danger)] text-white shadow-sm hover:opacity-90',
      },
      size: {
        sm: 'h-8 gap-1.5 px-3 text-xs',
        default: 'h-10 px-4',
        lg: 'h-12 px-6 text-base',
        icon: 'size-10',
      },
      shape: {
        button: 'rounded-[var(--button-radius)]',
        circle: 'rounded-full',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
      shape: 'button',
    },
  },
)

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

function Button({ className, variant, size, shape, asChild = false, ...props }: ButtonProps) {
  const Comp = asChild ? Slot : 'button'
  return <Comp className={cn(buttonVariants({ variant, size, shape }), className)} {...props} />
}

export { Button, buttonVariants }
