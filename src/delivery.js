import { rojo } from './roblox.js'
import { exportModel } from './assets.js'
import { download, esc, safeName, clone, fail } from './util.js'
import { validate } from './project.js'
import { testScript } from './scripts.js'
import player from '../native/player.exe'
import { zipSync, strToU8 } from 'fflate'
async function source(path) {
  const response = await fetch(path, { redirect: 'error' })
  if (!response.ok) fail('Falha ao carregar ' + path)
  return response.text()
}
export async function htmlGame(p) {
  const [css, ...parts] = await Promise.all(
    ['studio.css', 'physics.js', 'sandbox.js', 'editor.js'].map(source),
  )
  const js = parts.join('\n;\n').replace(/<\/script/gi, '<\\/script')
  if (!js) fail('O pacote do motor não está disponível.')
  const seed = JSON.stringify(p).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026')
  return (
    '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,user-scalable=no"><meta name="theme-color" content="#222325"><title>' +
    esc(p.title) +
    '</title><style>body{margin:0;background:#202124;color:white;font:14px system-ui}' +
    css +
    '</style></head><body><div id="boot">Carregando jogo…</div><script type="application/json" id="seed">' +
    seed +
    '</script><script id="atom-runtime">' +
    js +
    '</script></body></html>'
  )
}
export function winPlayer(bytes) {
  if (bytes.length > 63000000) fail('O lançador aceita até 63 MB. Use HTML para projetos maiores.')
  const merged = new Uint8Array(bytes.length + player.length + 12)
  merged.set(player)
  merged.set(bytes, player.length)
  merged.set(strToU8('ATOMHTML'), merged.length - 12)
  new DataView(merged.buffer).setUint32(merged.length - 4, bytes.length, true)
  return merged
}
export async function bundleGame(p, format) {
  validate(p)
  for (let s of [p, ...p.scenes])
    for (let t of [s, ...s.items]) if (t.script?.trim()) await testScript(t.script)
  const data = strToU8(await htmlGame(p))
  if (format === 'exe') return winPlayer(data)
  if (format === 'zip') return zipSync({ 'index.html': data }, { level: 5 })
  return data
}
export async function getOutput(a, type = 'json', selection = false, options) {
  if (a.running) fail('Pare a partida antes de exportar.')
  if (type === 'rojo') return new Blob([rojo(a, selection, options)], { type: 'application/zip' })
  if (type === 'json') return new Blob([JSON.stringify(a.p, null, 2)], { type: 'application/json' })
  if (type === 'html' || type === 'exe' || type === 'zip')
    return new Blob([await bundleGame(a.p, type)], {
      type: type === 'html' ? 'text/html' : 'application/octet-stream',
    })
  if (type === 'png') return a.view.snapshot()
  if (!['glb', 'obj', 'stl'].includes(type)) fail('Formato não suportado.')
  return new Blob([await exportModel(a, type, selection)], {
    type: type === 'glb' ? 'model/gltf-binary' : 'application/octet-stream',
  })
}
export async function deliver(a, type, selected = false, options) {
  if (!(await a.ui.applyDraftAsync())) fail('Revise o código antes de exportar.')
  const name = safeName(selected && a.item ? a.item.nome : a.p.title)
  const blob = await getOutput(a, type, selected, options)
  download(name + (type === 'json' ? '.atom' : '') + '.' + (type === 'rojo' ? 'rojo.zip' : type), blob)
  a.say('Exportação preparada • ' + name + ' · ' + type.toUpperCase())
  return blob
}
