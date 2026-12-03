import path from 'node:path'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
      '@yuto-aikatsu/shared': path.resolve(__dirname, '../shared/src/index.ts'),
    },
  },
  server: {
    host: '127.0.0.1',
    port: 5173,
    proxy: {
      '/api/analytics/catalog-filters': {
        target: 'http://127.0.0.1:8788',
        changeOrigin: true,
      },
      // 本機開發：前端 /api → Workers wrangler dev（預設 8787）
      '/api': {
        target: 'http://127.0.0.1:8787',
        changeOrigin: true,
      },
    },
  },
})
