import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import { fileURLToPath, URL } from 'node:url'

const configuredBase = process.env.NEXT_PUBLIC_BASE_PATH || process.env.VITE_BASE_PATH || '/'
const base = configuredBase.endsWith('/') ? configuredBase : `${configuredBase}/`

export default defineConfig({
  base,
  server: { proxy: { [`${base.replace(/\/$/, '')}/api`]: 'http://127.0.0.1:3000' } },
  plugins: [react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
})
