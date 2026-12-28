import fs from 'node:fs'
import { build } from 'esbuild'
import { zipSync } from 'fflate'

import path from 'node:path'
import { fileURLToPath } from 'node:url'
process.chdir(path.dirname(fileURLToPath(import.meta.url)))
const assets = 'node_modules/@live-codes/clang-wasm/assets/'
if (process.argv.includes('--toolchain')) {
  const names = [
    'runtime-manifest.v1.json',
    'bin/memfs.wasm.gz',
    'bin/clang.wasm.gz',
    'bin/lld.wasm.gz',
    'bin/sysroot.tar.gz',
  ]
  fs.writeFileSync(
    'clang-wasm-0.3.0.zip',
    zipSync(Object.fromEntries(names.map((k) => [k, fs.readFileSync(assets + k)])), {
      level: 0,
      mtime: new Date(2020, 0, 1),
    }),
  )
}
const worker = {
  name: 'atom-worker',
  setup(ctx) {
    ctx.onResolve({ filter: /\?worker$/ }, (args) => ({
      path: path.resolve(args.resolveDir, args.path.slice(0, -7)),
      namespace: 'atom-worker',
    }))
    ctx.onLoad({ filter: /.*/, namespace: 'atom-worker' }, async (args) => {
      const result = await build({
        entryPoints: [args.path],
        format: 'iife',
        bundle: true,
        platform: 'browser',
        minify: true,
        legalComments: 'inline',
        target: 'es2022',
        write: false,
      })
      return { contents: result.outputFiles[0].text, loader: 'text' }
    })
  },
}
const opts = {
  absWorkingDir: process.cwd(),
  plugins: [worker],
  entryPoints: ['src/main.js'],
  bundle: true,
  platform: 'browser',
  format: 'iife',
  target: 'es2022',
  legalComments: 'inline',
  loader: { '.hpp': 'text', '.wasm': 'binary', '.exe': 'binary', '.css': 'text', '.bin': 'binary' },
  minify: true,
  write: false,
  charset: 'utf8',
  define: { 'process.env.NODE_ENV': '"production"' },
}

if (process.argv.includes('--probe')) {
  const main =
    "import {subdivide} from './mesh.js';import {gridIndex} from './navigation.js';window.testOps={subdivide,gridIndex};" +
    fs.readFileSync('src/main.js', 'utf8').replace('expose(a)', 'expose(a);window.__test=a')
  await build({
    ...opts,
    entryPoints: undefined,
    stdin: { contents: main, resolveDir: path.resolve('src') },
    write: true,
    outfile: 'test-results/probe.js',
  })
}
fs.mkdirSync('dist', { recursive: true })
await build({ ...opts, write: true, outfile: 'dist/editor.js' })
for (const [name, pkg] of Object.entries({
  physics: '@dimforge/rapier3d-compat',
  sandbox: '@jitl/quickjs-singlefile-browser-release-sync',
})) {
  await build({
    ...opts,
    entryPoints: undefined,
    stdin: { contents: 'export {default} from ' + JSON.stringify(pkg), resolveDir: process.cwd() },
    globalName: 'atom_' + name,
    write: true,
    outfile: 'dist/' + name + '.js',
  })
}
fs.writeFileSync(
  'dist/studio.css',
  ['studio', 'docks'].map((n) => fs.readFileSync('src/' + n + '.css', 'utf8')).join('\n'),
)

{
  const files = JSON.parse(fs.readFileSync('package-lock.json', 'utf8')).packages
  let notices = [fs.readFileSync('Rapier-LICENSE.txt', 'utf8')]
  for (let [k, v] of Object.entries(files)) {
    if (!k || !fs.existsSync(k) || v.dev || v.optional) continue
    let lic = fs.readdirSync(k).find((s) => /^(?:license|licence|copying)(?:\.\w+)?$/i.test(s))
    if (lic)
      notices.push(
        k.replace('node_modules/', '') + ' ' + v.version + '\n' + fs.readFileSync(path.join(k, lic), 'utf8'),
      )
  }
  notices.push(fs.readFileSync('node_modules/@live-codes/clang-wasm/THIRD-PARTY-NOTICES.md', 'utf8'))
  fs.writeFileSync('LICENSES.txt', notices.join('\n\n--------\n\n'))
}
