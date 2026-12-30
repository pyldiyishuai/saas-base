import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { BrowserRouter } from 'react-router-dom'

import App from '@/App'
import { resolveEntry } from '@/lib/tenant'
import './index.css'

/**
 * 入口解析在应用启动时做一次：
 *   - 路径入口 /t/<slug>/… → basename=/t/<slug>，所有 API 也带这个前缀；
 *   - Host 子域名 <slug>.localhost → basename=''（同源 /api）；
 *   - 裸 localhost → 平台导览页。
 */
const entry = resolveEntry()

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
      staleTime: 15_000,
    },
  },
})

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter basename={entry.basename || undefined}>
        <App entry={entry} />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
)
