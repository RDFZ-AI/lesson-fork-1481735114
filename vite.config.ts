import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

const base = '/' + (process.env.NEXT_PUBLIC_BASE_PATH || '').split('/').filter(Boolean).join('/')

export default defineConfig({
  base: base === '/' ? '/' : base + '/',
  plugins: [react(), tailwindcss()],
  build: { outDir: 'dist/public' },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
