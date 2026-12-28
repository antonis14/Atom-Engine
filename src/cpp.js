import workerCode from './compiler-worker.js?worker'
import header from '../native/scene.hpp'
import { from64, fail } from './util.js'

let archive,
  worker,
  idle,
  previous,
  serial = Promise.resolve()
const label = 'clang-wasm-0.3.0.zip'
export function installCompiler(file) {
  if (
    !(file instanceof ArrayBuffer) ||
    file.byteLength < 18000000 ||
    file.byteLength > 45000000 ||
    new Uint8Array(file, 0, 1)[0] !== 80
  )
    fail('Escolha o arquivo clang-wasm-0.3.0.zip da mesma versão do Atom.')
  closeCompiler()
  archive = file
}
function closeCompiler() {
  clearTimeout(idle)
  worker?.terminate()
  worker = null
}
function getWorker(source) {
  const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }))
  try {
    return new Worker(url)
  } finally {
    URL.revokeObjectURL(url)
  }
}
const end =
  '\n#line 1 "Atom.hpp"\nextern "C" void atom_frame(float elapsed,float step,int points,int n,int hero,int first){atom::time=elapsed;atom::dt=step;atom::score=points;atom::count=n;atom::player=hero;if(first)start();update(step);}\nextern "C" void atom_event(int type,int first,int other){if(type==1)onCollision(first,other);if(type==2)onTrigger(first,other);if(type==3)onCollect();if(type==4)onExit(first,other);}\n'
function sourceText(text) {
  const names = {
    start: '',
    update: 'float',
    onCollision: 'atom::Id,atom::Id',
    onTrigger: 'atom::Id,atom::Id',
    onCollect: '',
    onExit: 'atom::Id,atom::Id',
  }
  const stubs = Object.entries(names)
    .filter(
      ([name]) =>
        !new RegExp('\\bvoid\\s+' + name + '\\s*\\(').test(text.replace(/\/\*[\s\S]*?\*\/|\/\/[^\n]*/g, '')),
    )
    .map(([name, args]) => 'void ' + name + '(' + args + '){}')
    .join('\n')
  return (
    '#line 1 "Atom.hpp"\n' +
    header.replace(
      '#pragma once',
      /^\s*#define\s+ATOM_EXPLICIT_NAMESPACE\b/m.test(text) ? '#define ATOM_EXPLICIT_NAMESPACE' : '',
    ) +
    '\n' +
    stubs +
    '\n#line 1 "Cena.cpp"\n' +
    text +
    end
  )
}
async function compile(src) {
  if (!src.trim()) return null
  if (src.length > 150000) fail('O script C++ excede o tamanho permitido.')
  if (previous?.source === src) return { ...previous }
  if (!worker && !archive) {
    if (!['127.0.0.1', 'localhost'].includes(location.hostname))
      fail('Abra “Start.cmd” ou use “Carregar compilador” e escolha clang-wasm-0.3.0.zip na pasta do editor.')
    const r = await fetch('./' + label, { redirect: 'error' })
    if (!r.ok)
      fail('O compilador não foi localizado. Carregue clang-wasm-0.3.0.zip pelo botão do painel de código.')
    installCompiler(await r.arrayBuffer())
  }
  clearTimeout(idle)
  let data = { source: sourceText(src) }
  if (!worker) {
    worker = getWorker(workerCode)
    data.archive = archive
  }
  try {
    return await new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        closeCompiler()
        reject(Error('A compilação demorou mais de 90 segundos.'))
      }, 90000)
      worker.onerror = (e) => {
        clearTimeout(timer)
        closeCompiler()
        reject(Error('Falha do compilador local. ' + e.message))
      }
      worker.onmessage = (e) => {
        clearTimeout(timer)
        if (e.data.error) {
          reject(Error(e.data.error))
          return
        }
        const code = e.data.code
        let raw = ''
        for (let i = 0; i < code.length; i += 16384)
          raw += String.fromCharCode(...code.subarray(i, i + 16384))
        previous = { source: src, wasm: btoa(raw) }
        resolve({ ...previous })
      }
      worker.postMessage(data)
    })
  } finally {
    idle = setTimeout(closeCompiler, 55000)
  }
}
export function compileCpp(text) {
  const request = serial.then(() => compile(text))
  serial = request.catch(() => {})
  return request
}
export const cppSnippets = {
  'Impulso extra':
    '// Ative com F em uma cena com jogador.\nvoid start() {\n  hud("Pressione F para saltar", 3);\n}\n\nvoid update(float dt) {\n  if (hit("F") && player != none) {\n    impulse(player, 0, 6, 0);\n    playSound("jump");\n    addScore(1);\n  }\n}\n',
  Rotação:
    '// Crie um cubo com o nome Cubo.\nvoid update(float dt) {\n  Id alvo = object("Cubo");\n  if (alvo != none) rotate(alvo, 0, 75 * dt, 0);\n}\n',
  Coleção:
    'void onCollect() {\n  playSound("coin");\n  if (score >= 3) win("Você coletou 3 tesouros!");\n}\n',
  'Criar esferas': 'void update(float dt) {\n  if (hit("B")) spawn("esfera", 0, 5, 0, "#fead34");\n}\n',
}

import runtimeCode from './native-player.js?worker'
export class CppRuntime {
  async setup(block) {
    this.worker = getWorker(runtimeCode)
    await this.call({ module: from64(block.wasm) }, 5000)
  }
  call(data, timeout = 850) {
    if (!this.worker) fail('C++ interrompido. Pare e inicie Play de novo.')
    return new Promise((resolve, reject) => {
      const timer = setTimeout(
        () => this.dispose('Tempo de execução esgotado. Confira laços sem fim em C++.'),
        timeout,
      )
      this.finish = (err, output) => {
        clearTimeout(timer)
        this.finish = null
        if (err) reject(Error('Cena.cpp • ' + err))
        else resolve(output)
      }
      this.worker.onerror = (e) => this.dispose(e.message || 'Falha de execução.')
      this.worker.onmessage = (e) => {
        if (e.data.error) this.dispose(e.data.error)
        else this.finish?.(null, e.data.commands || [])
      }
      this.worker.postMessage(data)
    })
  }
  dispose(reason) {
    this.worker?.terminate()
    this.worker = null
    this.finish?.(reason, [])
  }
}
