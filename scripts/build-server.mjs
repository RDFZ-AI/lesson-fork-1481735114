import { mkdir, copyFile } from 'node:fs/promises'

await mkdir('dist-server/rdfz-runtime', { recursive: true })
await copyFile('server/index.mjs', 'dist-server/index.mjs')
await copyFile('rdfz-runtime/server.cjs', 'dist-server/rdfz-runtime/server.cjs')
