import { cp, mkdir } from 'node:fs/promises'
await mkdir('dist/server', { recursive: true })
await mkdir('dist/rdfz-runtime', { recursive: true })
await cp('server/index.mjs', 'dist/server/index.mjs')
await cp('rdfz-runtime/server.cjs', 'dist/rdfz-runtime/server.cjs')
