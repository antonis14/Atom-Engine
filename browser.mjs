import { startServer } from './server.mjs'
import { once } from 'node:events'
import { chromium } from 'playwright-core'
import { pathToFileURL } from 'node:url'
import { resolve } from 'node:path'
import fs from 'node:fs'
export const localFile = (filename) => pathToFileURL(resolve(filename)).href
export async function launch() {
  const exe =
    process.env.ATOM_CHROME ||
    [
      'C:/Program Files/Google/Chrome/Application/chrome.exe',
      'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/usr/bin/chromium',
      '/usr/bin/google-chrome',
    ].find((s) => fs.existsSync(s))
  if (!exe || !fs.existsSync(exe))
    throw Error('Navegador indisponível. Defina ATOM_CHROME com o caminho do Chrome ou Chromium.')
  return chromium.launch({
    executablePath: exe,
    headless: true,
    args: [
      ...(process.env.ATOM_SWIFTSHADER === '1' ? ['--enable-unsafe-swiftshader'] : []),
      '--no-first-run',
      '--disable-background-networking',
      '--disable-extensions',
      '--disable-component-update',
    ],
  })
}
export async function open(b, name = 'index.html', width = 1360, height = 830) {
  if (name === 'index.html') {
    const server = startServer()
    await once(server, 'listening')
    server.unref()
    b.once('disconnected', () => server.close())
    name = 'http://127.0.0.1:' + server.address().port + '/'
  }
  const p = await b.newPage({ viewport: { width, height } })
  p.errors = []
  p.setDefaultTimeout(18000)
  p.on('pageerror', (e) => {
    p.errors.push(e.message)
    console.error('ERROR', e.stack?.slice(0, 850))
  })
  p.on('console', (m) => {
    if (m.type() !== 'warning' || !m.text().includes('ReadPixels'))
      console.error(m.type(), m.text().slice(0, 900))
  })
  await p.goto(name.startsWith('http') ? name : localFile(name), { timeout: 60000 })
  return p
}
