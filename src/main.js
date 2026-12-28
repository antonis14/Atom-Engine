import { mount } from './layout.js'
import { Studio } from './ui.js'
import { Session, restoreProject } from './state.js'
import { View } from './view.js'
import { Simulation } from './play.js'
import { expose } from './api.js'
import { prepare } from './assets.js'
import { buildScene } from './gallery.js'
import { migrate } from './project.js'
import { $, esc } from './util.js'

async function boot() {
  const seed = $('#seed').textContent.trim(),
    game = !!seed
  let { p, notice } = game ? { p: migrate(JSON.parse(seed)) } : await restoreProject()
  if (game) await prepare(p)
  if (!p) p = buildScene('island')
  mount(game)
  const a = new Session(p, game)
  const view = new View(a, $('#cv')),
    sim = new Simulation(a),
    ui = new Studio(a)
  view.sync()
  view.measure()
  view.frame(false, true)
  view.draw(0)
  if (game) {
    document.title = p.title
    await sim.start()
  } else {
    expose(a)
    a.requestSave()
    a.say(notice || 'Pronto. Arraste as peças no visor ou escolha Play para jogar.')
  }
  let prev = performance.now(),
    editorTime = 0
  function loop(now) {
    let dt = Math.min(0.12, (now - prev) * 0.001)
    if (!a.running && !view.dirty && !a.playingTimeline && dt < 1 / 32) {
      requestAnimationFrame(loop)
      return
    }
    prev = now
    editorTime += dt
    try {
      view.tick(dt, editorTime)
    } catch (err) {
      a.error(err)
      console.error(err)
      if (a.running) {
        a.paused = true
        ui.playControls()
      }
      view.hasMotion = false
      view.dirty = false
      a.playingTimeline = false
    }
    requestAnimationFrame(loop)
  }
  requestAnimationFrame(loop)
  $('#cv').addEventListener('webglcontextlost', (e) => {
    e.preventDefault()
    a.say('A placa de vídeo parou de responder. Aguardando o navegador restaurar o visor.', 'error')
  })
  $('#cv').addEventListener('webglcontextrestored', () => {
    view.sync(true)
    a.say('Visor restaurado.')
  })
  window.dispatchEvent(new CustomEvent('atom:ready'))
}
boot().catch((e) => {
  console.error(e)
  let d = document.createElement('div')
  d.style.cssText = 'position:fixed;inset:0;background:#24252a;color:white;padding:10vw;z-index:999'
  d.innerHTML =
    '<h2>O Atom não conseguiu iniciar</h2><p>' +
    esc(e.message) +
    '</p><p>Use um navegador com WebGL 2 e WebAssembly habilitados. Seu projeto local permanece salvo.</p>'
  document.body.append(d)
})
