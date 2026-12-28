import { AudioBus } from './audio.js'
import * as T from 'three'
import { Runtime } from './scripts.js'
import { CppRuntime } from './cpp.js'
import { Dynamics, initPhysics, worldTransform } from './dynamics.js'
import { piece, add, kind, events, animations, effects, bodies, switchScene, lightTypes } from './project.js'
import { particles } from './effects.js'
import { transform } from './animate.js'
import { buildModel } from './view.js'
import { clamp, clone, colorTest, fail, normalize, round } from './util.js'

export class Simulation {
  constructor(a) {
    this.a = a
    a.sim = this
    this.pauseEpoch = 0
    this.keys = new Set()
    this.press = new Set()
    this.time = 0
    this.queue = []
    this.bus = new AudioBus()
    window.addEventListener('blur', () => {
      this.keys.clear()
      this.press.clear()
    })
  }
  async start() {
    const a = this.a
    if (a.running || this.loading) return
    this.loading = true
    a.stopTimeline()
    try {
      if (!a.preview && a.ui?.applyDraftAsync && !(await a.ui.applyDraftAsync())) {
        this.loading = false
        return
      }
    } catch (e) {
      this.loading = false
      throw e
    }
    this.base = a.p
    this.previous = a.workspace === 'jogo' ? 'cena' : a.workspace
    this.selection = a.selected.slice()
    a.p = clone(a.p)
    a.preview = false
    a.running = true
    a.paused = false
    a.view.interact.cancel()
    a.view.clearComponent()
    a.workspace = 'jogo'
    a.ui?.running(true)
    try {
      this.enableSound()
    } catch {}
    try {
      await this.enter()
    } catch (e) {
      this.loading = false
      this.stop()
      throw e
    }
    this.loading = false
  }
  enableSound() {
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) {
      if (!this.audioWaiting) {
        this.audioWaiting = true
        const unblock = () => {
          this.audioWaiting = false
          window.removeEventListener('pointerdown', unblock)
          window.removeEventListener('keydown', unblock)
          if (this.a.running) this.enableSound()
        }
        window.addEventListener('pointerdown', unblock)
        window.addEventListener('keydown', unblock)
      }
      return
    }
    if (!this.a.paused && this.a.p.assets.some((x) => x.type === 'audio')) this.bus.ensure(this.a)
    if (!this.a.paused && this.music?.paused) this.music.play().catch(() => {})
  }
  async enter() {
    const a = this.a
    this.bus.stop()
    this.phase = {}
    this.pendingGoal = false
    this.cpp?.dispose()
    this.cpp = null
    this.accumulator = 0
    this.score = 0
    this.time = 0
    this.keys.clear()
    this.press.clear()
    this.queue = []
    this.text = ''
    this.finished = false
    this.next = ''
    this.spawned = 0
    this.vm?.dispose()
    this.vm = null
    this.phys?.dispose()
    this.phys = null
    this.music?.pause()
    this.music = null
    await initPhysics()
    a.view.sync(true)
    const scripts = [
      { src: a.p.script, label: 'Cena', key: null },
      ...a.p.items
        .filter((o) => o.script && a.view.entries.get(o.id)?.active)
        .map((o) => ({ src: o.script, key: o.id, label: o.nome })),
    ]
    if (scripts.some((s) => s.src.trim())) {
      this.vm = new Runtime()
      await this.vm.setup(scripts)
    }
    if (a.p.cpp) {
      this.cpp = new CppRuntime()
      await this.cpp.setup(a.p.cpp)
    }
    this.phys = new Dynamics(this)
    const track = a.p.assets.find((k) => k.id === a.settings.music && k.type === 'audio')
    if (track && this.bus.ensure(a)) this.bus.emit(a, track, true)
    else if (track) {
      this.music = new Audio(track.data)
      this.music.volume = clamp(a.settings.volume, 0, 1)
      this.music.loop = true
      this.music.play().catch(() => {})
    }
    a.ui?.hud()
    a.say(
      this.phys.top
        ? 'Em jogo • WASD ou setas, P para pausar, Esc para parar'
        : 'Em jogo • WASD ou setas, Espaço para pular, P para pausar, Esc para parar',
    )
  }
  stop() {
    const a = this.a
    if (!a.running || this.loading) return
    this.phase = {}
    this.busy = false
    this.cpp?.dispose()
    this.cpp = null
    this.vm?.dispose()
    this.vm = null
    this.phys?.dispose()
    this.phys = null
    this.music?.pause()
    this.music = null
    this.bus.stop()
    a.p = this.base
    a.selected = this.selection
    a.running = false
    a.paused = false
    a.preview = false
    a.workspace = this.previous
    a.view.sync(true)
    this.keys.clear()
    this.press.clear()
    this.finished = false
    a.ui?.running(false)
    a.say('Teste encerrado. Edições preservadas.')
  }
  pause() {
    const a = this.a
    if (!a.running || this.loading || this.finished) return
    this.pauseEpoch++
    a.paused = !a.paused
    this.bus.pause(a.paused)
    if (a.paused) {
      this.music?.pause()
      this.keys.clear()
      this.press.clear()
    } else this.music?.play().catch(() => {})
    a.ui?.playControls()
    a.ui?.hud()
  }
  async restart() {
    if (this.loading) return
    if (this.a.running) {
      this.stop()
    }
    await this.start()
  }
  sound(name) {
    this.bus.play(this.a, name)
  }
  hud(text, duration = 2) {
    this.text = String(text).slice(0, 180)
    this.until = this.time + clamp(duration, 0.08, 300)
    this.a.ui?.hud()
  }
  end(text, won = true) {
    this.finished = true
    this.a.paused = true
    this.text = String(text).slice(0, 120)
    this.until = Infinity
    this.sound(won ? 'win' : 'hit')
    this.bus.stopMusic()
    this.music?.pause()
    this.a.ui?.playControls()
    this.a.ui?.hud()
  }
  addScore(amount) {
    this.score += amount
    const goal = this.a.settings.goal
    this.pendingGoal =
      goal > 0 &&
      this.score >= goal &&
      ![...this.a.view.entries.values()].some((e) => e.active && !e.collected && e.o.acao === 'vitória')
  }
  trigger(e, actor = this.phys.player) {
    const o = e.o,
      player = actor,
      goal = this.a.settings.goal
    switch (o.acao) {
      case 'coletar':
        this.addScore(o.valor)
        this.queue.push(['collect', o.id, this.object(e)])
        this.hide(e)
        if (!this.vm && !this.cpp) this.sound('coin')

        break
      case 'perigo':
        this.phys.respawn()
        this.hud('Tente de novo!')
        break
      case 'impulso': {
        const v = player.body.linvel()
        player.body.setLinvel({ x: v.x, y: o.valor > 0 ? o.valor : 12, z: v.z }, true)
        this.sound('jump')
        break
      }
      case 'vitória':
        if (this.score >= goal) this.end('Você venceu!')
        else this.hud('Faltam ' + (goal - this.score) + ' pontos')
        break
      case 'checkpoint':
        this.phys.spawn.copy(player.body.translation())
        this.hud('Ponto de retorno salvo')
        break
      case 'próxima cena':
        this.next = o.destination || this.a.p.scenes[0]?.name || ''
        if (!this.next) this.hud('Crie outra cena no projeto.')
        break
    }
  }
  hide(e) {
    e.collected = true
    e.group.visible = false
    e.body?.setEnabled(false)
    if (e.fx) e.fx.node.visible = false
  }
  object(e) {
    let p = e.group.getWorldPosition(new T.Vector3()),
      v = e.body?.linvel()
    let bounds
    if (this.cpp) {
      const box = new T.Box3().setFromObject(e.model)
      if (!box.isEmpty()) bounds = [...box.min.toArray(), ...box.max.toArray()]
    }
    return {
      bounds,
      id: e.o.id,
      name: e.o.nome,
      tag: e.o.tag,
      rx: (e.group.rotation.x * 180) / Math.PI,
      ry: (e.group.rotation.y * 180) / Math.PI,
      rz: (e.group.rotation.z * 180) / Math.PI,
      sx: e.group.scale.x,
      sy: e.group.scale.y,
      sz: e.group.scale.z,
      rgb: parseInt(e.o.cor.slice(1), 16),
      type: e.o.tipo,
      x: round(p.x),
      y: round(p.y),
      z: round(p.z),
      vx: v?.x || 0,
      vy: v?.y || 0,
      vz: v?.z || 0,
    }
  }
  scripts(dt, once = false) {
    if (!this.vm && !this.cpp) {
      this.queue = []
      return
    }
    const entries = this.a.view.entries
    const snapshot = {
      objects: [...entries.values()].filter((e) => e.active && !e.collected).map((e) => this.object(e)),
      score: this.score,
      t: this.time,
      dt,
      keys: Object.fromEntries([...this.keys].map((k) => [k, true])),
      pressed: Object.fromEntries([...this.press].map((k) => [k, true])),
      events: this.queue,
      player: this.phys.player?.o.id,
    }
    this.queue = []
    const commands = this.vm ? this.vm.tick(snapshot) : []
    if (this.cpp) {
      const phase = this.phase,
        epoch = this.pauseEpoch
      return this.cpp.call(snapshot).then((extra) => {
        if (phase === this.phase && epoch === this.pauseEpoch && (once || !this.a.paused))
          this.applyCommands([...commands, ...extra])
      })
    }
    this.applyCommands(commands)
  }
  applyCommands(commands) {
    const entries = this.a.view.entries
    for (let list of commands) {
      if (!Array.isArray(list)) fail('Comando inválido')
      const [op, target, ...args] = list,
        [x, y, z, c, color, name, body] = args
      if (op === 'log') {
        this.a.say(String(x))
        continue
      }
      if (op === 'hud') {
        this.hud(x, Number.isFinite(y) ? y : 2)
        continue
      }
      if (op === 'score' && Number.isFinite(x)) {
        this.addScore(x)
        continue
      }
      if (op === 'sound') {
        this.sound(String(x))
        continue
      }
      if (op === 'win' || op === 'lose') {
        this.end(x, op === 'win')
        break
      }
      if (op === 'scene') {
        this.next = String(x)
        continue
      }
      if (op === 'spawn') {
        let type = kind(x)
        if (
          !type ||
          ['modelo', 'malha', 'sprite'].includes(type) ||
          lightTypes.includes(type) ||
          !bodies.includes(body) ||
          !colorTest(color) ||
          ![y, z, c].every((n) => Number.isFinite(n) && Math.abs(n) < 10000)
        )
          fail('Confira os parâmetros de spawn.')
        if (this.spawned >= 250) fail('Limite de 250 objetos simultâneos por código.')
        let o = add(
          this.a.p,
          piece(
            type,
            { pos: [y, z, c], cor: color, nome: String(name).slice(0, 80), fisica: body },
            this.a.p.mode,
          ),
        )
        let group = new T.Group(),
          e = { o, group, spawned: true, active: true, ...buildModel(o, this.a.flat) }
        group.add(e.model)
        transform(group, o)
        this.a.view.root.add(group)
        group.updateMatrixWorld(true)
        entries.set(o.id, e)
        this.phys.add(e)
        this.spawned++
        continue
      }
      const e = entries.get(target) || [...entries.values()].find((k) => k.o.nome === target)
      if (!e || e.collected) continue
      let b = e.body,
        g = e.group
      if (op === 'destroy') {
        this.hide(e)
        if (e.spawned) {
          this.spawned--
          this.phys.remove(e)
          this.a.view.removeEntry(e)
          this.a.p.items = this.a.p.items.filter((o) => o !== e.o)
        }
        continue
      }
      if (op === 'effect') {
        if (e.o.efeito === x || !effects.includes(x)) continue
        if (e.fx) {
          e.fx.node.removeFromParent()
          e.fx.node.material.dispose()
          e.fx.node.geometry.dispose()
          e.fx = null
        }
        e.o.efeito = x
        if (x !== 'nenhum') {
          e.fx = particles(e.o, this.a.flat)
          this.a.view.effects.add(e.fx.node)
        }
        continue
      }
      if (op === 'animate') {
        if (animations.includes(x)) e.o.anim = x
        continue
      }
      if (op === 'color' && colorTest(x)) {
        e.o.cor = x
        e.model.traverse((m) => {
          if (m.isMesh) for (let mat of [].concat(m.material)) mat.color?.set(x)
        })
        continue
      }
      if (![x, y, z].every((t) => Number.isFinite(t) && Math.abs(t) < 100000))
        fail('Coordenadas inválidas na função ' + op)
      if (op === 'impulse') b?.applyImpulse({ x, y, z }, true)
      if (op === 'velocity') b?.setLinvel({ x, y, z }, true)
      if (op === 'move' || op === 'position') {
        const pos = new T.Vector3(x, y, z)
        if (op === 'move') pos.add(g.getWorldPosition(new T.Vector3()))
        worldTransform(e, pos, null)
        if (this.a.flat) pos.z = 0
        if (b) b.setTranslation(pos, true)
        if (e.kinematic) e.o.pos = g.position.toArray()
      }
      if (op === 'rotate') {
        if (e.o.fixRot) continue
        const d = Math.PI / 180,
          flat = this.a.flat
        g.quaternion
          .multiply(new T.Quaternion().setFromEuler(new T.Euler(flat ? 0 : x * d, flat ? 0 : y * d, z * d)))
          .normalize()
        if (b) b.setRotation(g.getWorldQuaternion(new T.Quaternion()), true)
      }
      if (op === 'scale') {
        if (e.collider || g.children.some((c) => c.userData.atomId)) {
          this.a.say(
            'Escala bloqueada em corpos físicos ou grupos durante Play. Use um objeto visual.',
            'error',
          )
          continue
        }
        g.scale.set(Math.max(0.001, x), Math.max(0.001, y), Math.max(0.001, z))
        e.fxBounds = null
      }
    }
  }
  async go(name) {
    const p = this.a.p,
      s = p.scenes.find((s) => s.id === name || s.name === name)
    this.next = ''
    if (!s) {
      this.hud('Cena ausente: ' + name)
      return
    }
    this.loading = true
    try {
      switchScene(p, s.id)
      await this.enter()
    } catch (e) {
      this.a.paused = true
      this.a.error(e)
    } finally {
      this.loading = false
      this.busy = false
    }
  }
  async step(dt, once = false) {
    if (this.loading || this.finished || !this.phys) return
    this.accumulator = once ? 1 / 60 : Math.min(0.12, this.accumulator + dt)
    if (this.busy) return
    const phase = this.phase
    this.busy = true
    try {
      while (this.accumulator >= 1 / 60) {
        this.time += 1 / 60
        this.phys.controls(1 / 60)
        const epoch = this.pauseEpoch,
          actions = this.scripts(1 / 60, once)
        this.press.clear()
        if (actions) await actions
        if (phase !== this.phase) return
        if (epoch !== this.pauseEpoch || (!once && this.a.paused)) {
          this.accumulator = 0
          return
        }
        if (this.pendingGoal && !this.next && !this.finished) {
          this.pendingGoal = false
          this.end('Meta atingida!')
        }
        if (this.finished) break
        this.phys.integrate(1 / 60)
        this.accumulator -= 1 / 60
        if (this.next) {
          await this.go(this.next)
          if (phase !== this.phase) return
          break
        }
        if (this.finished || (this.a.paused && !once)) break
      }
      this.a.ui?.hud()
      this.a.view.invalidate()
    } catch (e) {
      if (phase !== this.phase) return
      this.a.paused = true
      this.a.ui.playControls()
      this.a.error(e)
      this.hud(e.message, 300)
    } finally {
      if (phase === this.phase) this.busy = false
    }
  }
}
