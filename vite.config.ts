import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

const base = '/' + (process.env.NEXT_PUBLIC_BASE_PATH || process.env.BASE_PATH || '').split('/').filter(Boolean).join('/')

export default defineConfig({
  base: base === '/' ? '/' : base + '/',
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist/public' },
  server: { proxy: { [`${base === '/' ? '' : base}/api`]: 'http://127.0.0.1:3000' } },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
