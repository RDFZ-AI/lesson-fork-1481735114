import { mkdir, copyFile } from 'node:fs/promises'
await mkdir('dist-server', { recursive: true })
await copyFile('server/index.mjs', 'dist-server/index.mjs')
