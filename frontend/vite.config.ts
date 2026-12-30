import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// 构建产物直接写进 Spring Boot 的静态资源目录：一个 jar 同时提供 SPA 与 API。
// 开发时 Vite 监听 5173，/api 代理到 8080；changeOrigin:false 保留 Host 头，
// 这样在浏览器里用 shop-a.localhost:5173 访问时，租户入口（子域名）依然能正确解析。
export default defineConfig({
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: false,
      },
      // 路径入口 /t/<slug>/api/... 也代理到后端（去掉前缀与租户解析都由后端完成）；
      // /t/<slug>/ 页面本身仍由 Vite 提供，保证开发时总是最新的前端代码。
      '^/t/[A-Za-z0-9_-]+/api': {
        target: 'http://localhost:8080',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: '../backend/src/main/resources/static',
    emptyOutDir: true,
  },
})
