import path from 'node:path'
import { realpathSync } from 'node:fs'
import http from 'node:http'
import { readFile, stat } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'
export function startServer(port = 0, cli = false) {
  const host = '127.0.0.1',
    base = 'http://' + host + ':' + port + '/'
  const files = new Map([
    ['/', 'index.html'],
    ['/index.html', 'index.html'],
    ['/clang-wasm-0.3.0.zip', 'clang-wasm-0.3.0.zip'],
    ...['editor.js', 'physics.js', 'sandbox.js', 'studio.css'].map((n) => ['/' + n, 'dist/' + n]),
  ])
  function show(url) {
    if (!process.argv.includes('--open')) return
    const win = process.platform === 'win32'
    spawn(
      win ? 'rundll32.exe' : process.platform === 'darwin' ? 'open' : 'xdg-open',
      win ? ['url.dll,FileProtocolHandler', url] : [url],
      {
        detached: true,
        windowsHide: true,
        stdio: 'ignore',
      },
    )
      .on('error', () => console.error('Abra ' + url))
      .unref()
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'; script-src 'self' 'wasm-unsafe-eval' blob:; style-src 'self' 'unsafe-inline'; worker-src 'self' blob:; connect-src 'self' blob: data:; img-src 'self' blob: data:; media-src 'self' blob: data:; font-src 'self' data:",
    )
    res.setHeader('X-Frame-Options', 'DENY')
    const route = req.url.split('?')[0]
    if (
      ![host + ':' + server.address().port, 'localhost:' + server.address().port].includes(
        req.headers.host,
      ) ||
      !['GET', 'HEAD'].includes(req.method)
    )
      return res.writeHead(403).end()
    if (route === '/favicon.ico') return res.writeHead(204).end()
    if (route === '/status') return res.writeHead(200, { 'content-type': 'text/plain' }).end('Atom Studio')
    if (!files.has(route)) return res.writeHead(404).end()
    try {
      const file = new URL(files.get(route), import.meta.url)
      const info = await stat(file)
      const tag = 'W/"' + info.size + '-' + info.mtimeMs + '"'
      res.setHeader('etag', tag)
      if (req.headers['if-none-match'] === tag) return res.writeHead(304).end()
      const data = req.method === 'HEAD' ? null : await readFile(file)
      res.writeHead(200, {
        'content-type':
          { '.wasm': 'application/wasm', '.png': 'image/png', '.json': 'application/json' }[
            path.extname(route)
          ] ??
          (route.endsWith('.zip')
            ? 'application/zip'
            : route.endsWith('.js')
              ? 'text/javascript; charset=utf-8'
              : route.endsWith('.css')
                ? 'text/css; charset=utf-8'
                : 'text/html; charset=utf-8'),
        'content-length': info.size,
        'cache-control': 'no-cache',
        'x-content-type-options': 'nosniff',
        'cross-origin-resource-policy': 'same-origin',
        'referrer-policy': 'no-referrer',
      })
      res.end(req.method === 'HEAD' ? null : data)
    } catch {
      res.writeHead(404).end()
    }
  })
  server.on('error', async (err) => {
    if (!cli || err.code !== 'EADDRINUSE') throw err
    const existing = await fetch(base + 'status', { signal: AbortSignal.timeout(1300), redirect: 'error' })
      .then((r) => r.text())
      .catch(() => '')
    if (existing === 'Atom Studio') {
      show(base)
      return
    }
    console.error('A porta ' + port + ' já está ocupada. Use outra porta com ATOM_PORT.')

    process.exitCode = 1
  })
  server.listen(port, host, () => {
    if (!cli) return
    console.error('Atom em ' + base)
    show(base)
  })

  return server
}
if (
  process.argv[1] &&
  realpathSync.native(path.resolve(process.argv[1])) === realpathSync.native(fileURLToPath(import.meta.url))
)
  startServer(Number(process.env.ATOM_PORT ?? 8731), true)
