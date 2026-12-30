import { Component, type ReactNode } from 'react'
import { motion } from 'motion/react'

import type { Block, BrandConfig } from '@/lib/schemas'
import { BLOCK_RENDERERS } from './blocks'

/**
 * 单区块错误边界：某个区块渲染异常只影响它自己，其余区块照常显示。
 */
class BlockErrorBoundary extends Component<{ blockId: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  render() {
    if (this.state.failed) {
      return (
        <div className="mx-auto my-6 w-full max-w-6xl px-5 sm:px-8">
          <div className="rounded-[var(--card-radius)] border border-dashed border-[var(--border)] bg-card p-6 text-sm text-muted-foreground">
            区块 <code className="font-mono text-primary">{this.props.blockId}</code> 渲染失败，已跳过（其它区块不受影响）。
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

export function BlockRenderer({ block, brand, index }: { block: Block; brand: BrandConfig; index: number }) {
  const render = BLOCK_RENDERERS[block.type] as ((b: Block, ctx: { brand: BrandConfig }) => ReactNode) | undefined
  if (!render) return null

  return (
    <BlockErrorBoundary blockId={block.id}>
      <motion.section
        id={block.id}
        className="scroll-mt-24"
        initial={{ opacity: 0, y: 18 }}
        whileInView={{ opacity: 1, y: 0 }}
        viewport={{ once: true, amount: 0.1 }}
        transition={{ duration: 0.5, delay: Math.min(index, 4) * 0.05, ease: [0.22, 1, 0.36, 1] }}
      >
        {render(block, { brand })}
      </motion.section>
    </BlockErrorBoundary>
  )
}
