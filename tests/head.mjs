import fs from 'node:fs'
fs.mkdirSync('test-results', { recursive: true })
export * from '../browser.mjs'
