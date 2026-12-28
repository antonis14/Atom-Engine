// Runs in a dedicated worker. The virtual filesystem contains compiler inputs only.
import { createToolchain } from '@live-codes/clang-wasm/toolchain'
import { unzipSync } from 'fflate'
let compiler,
  serial = 0
async function boot(bytes) {
  const files = unzipSync(new Uint8Array(bytes))
  // Resolve exclusively against the supplied local archive. No HTTP is issued by this worker.
  const baseUrl = 'http://127.0.0.1/atom-clang/'
  self.fetch = async (source) => {
    const url = typeof source === 'string' ? source : source.url || String(source)
    const key = url.startsWith(baseUrl) ? url.slice(baseUrl.length).split('?')[0] : ''
    const data = files[key]
    if (!(data instanceof Uint8Array)) throw Error('Arquivo ausente no compilador local: ' + key)
    return new Response(data, {
      status: 200,
      headers: {
        'Content-Length': data.byteLength,
        'Content-Type': key.endsWith('json') ? 'application/json' : 'application/octet-stream',
      },
    })
  }
  compiler = await createToolchain({ baseUrl })
}
async function compile(source) {
  const c = compiler,
    r = c.runtime,
    base = 'atom' + ++serial
  c.addFile(base + '.cpp', new TextEncoder().encode(source))
  const { raw, error } = await c.lock(() =>
    c.captureCompilerOutput(async () => {
      const clang = await r.getModule(r.assetUrls.clang)
      await r.run(
        clang,
        true,
        'clang',
        '-cc1',
        '-triple',
        'wasm32-wasi',
        '-emit-obj',
        '-disable-free',
        '-isysroot',
        '/',
        '-resource-dir',
        '/lib/clang/22',
        '-internal-isystem',
        '/include/wasm32-wasi/c++/v1',
        '-internal-isystem',
        '/include/c++/v1',
        '-internal-isystem',
        '/lib/clang/22/include',
        '-internal-isystem',
        '/include/wasm32-wasi',
        '-internal-isystem',
        '/include',
        '-fgnuc-version=4.2.1',
        '-ferror-limit',
        '8',
        '-O2',
        '-std=c++20',
        '-x',
        'c++',
        '-o',
        base + '.o',
        base + '.cpp',
      )
      const lld = await r.getModule(r.assetUrls.lld)
      await r.run(
        lld,
        true,
        'wasm-ld',
        '--no-entry',
        '--export=atom_frame',
        '--export=atom_event',
        '--export-if-defined=__wasm_call_ctors',
        '--export-memory',
        '--strip-all',
        '--max-memory=8388608',
        '--gc-sections',
        '-z',
        'stack-size=262144',
        base + '.o',
        '-Llib/wasm32-wasi/noeh',
        '-Llib/wasm32-wasi',
        '-Llib/clang/22/lib/wasi',
        '-lc',
        '-lc++',
        '-lc++abi',
        '-lm',
        '-lclang_rt.builtins-wasm32',
        '-o',
        base + '.wasm',
      )
    }),
  )
  if (error) {
    const clean = (raw || '').replace(/\x1b\[[\d;]*m/g, '').trim()
    let at = clean.search(/(?:Cena\.cpp:\d+:\d+: (?:fatal )?error|wasm-ld: (?:error|fatal))/i)
    throw Error((at >= 0 ? clean.slice(at) : clean || error.message).slice(0, 2600))
  }
  const bin = Uint8Array.from(r.memfs.getFileContents(base + '.wasm'))
  const mod = await WebAssembly.compile(bin)
  for (let dep of WebAssembly.Module.imports(mod))
    if (dep.module !== 'atom' || dep.kind !== 'function')
      throw Error('Recurso externo não suportado no jogo: ' + dep.name)
  if (bin.length > 2097152) throw Error('Reduza o código. O limite do módulo é de 2 MB.')
  return bin
}
self.onmessage = async (e) => {
  try {
    if (!compiler) await boot(e.data.archive)
    const code = await compile(e.data.source)
    self.postMessage({ code }, [code.buffer])
  } catch (e) {
    self.postMessage({ error: e?.message || String(e) })
  }
}
