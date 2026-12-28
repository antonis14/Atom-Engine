import { clone, id, fail, unique } from './util.js'
import { validate, migrate, remove, duplicate, descendants, roots, piece, add, empty } from './project.js'
import { prepare, evictAssets } from './assets.js'

let db
function openDB() {
  if (db) return db
  db = new Promise((ok, bad) => {
    const req = indexedDB.open('atom.studio.project', 1)
    req.onupgradeneeded = () => {
      req.result.createObjectStore('projects', { keyPath: 'id' })
      req.result.createObjectStore('meta', { keyPath: 'id' })
    }
    req.onsuccess = () => ok(req.result)
    req.onerror = () => bad(req.error)
  })
  return db
}
export async function writeProject(p) {
  const conn = await openDB()
  return new Promise((ok, bad) => {
    const tx = conn.transaction(['projects', 'meta'], 'readwrite')
    tx.objectStore('projects').put(p)
    tx.objectStore('meta').put({
      id: p.id,
      mode: p.mode,
      title: p.title,
      count: p.items.length,
      updated: Date.now(),
    })
    tx.oncomplete = () => ok()
    tx.onabort = () => bad(tx.error || Error('Falha no banco local.'))
  })
}
export async function queryDB(key) {
  const conn = await openDB()
  return new Promise((ok, bad) => {
    let req = key
      ? conn.transaction('projects').objectStore('projects').get(key)
      : conn.transaction('meta').objectStore('meta').getAll()
    req.onsuccess = () => ok(req.result)
    req.onerror = () => bad(req.error)
  })
}
export async function restoreProject() {
  try {
    let last = localStorage.getItem('atom.active.v4')
    if (last) {
      let data = await queryDB(last)
      if (data) {
        let p = migrate(data)
        await prepare(p)
        return { p }
      }
    }
    let old = localStorage.getItem('atom-v1')
    if (old && !localStorage.getItem('atom.migrated.v4')) {
      let q = migrate(JSON.parse(old))
      q.id = id()
      q.title += ' • importado'
      await writeProject(q)
      localStorage.setItem('atom.migrated.v4', q.id)
      return { notice: 'Cena anterior preservada em Arquivo → Abrir projeto.' }
    }
  } catch (e) {
    return { notice: 'Não foi possível restaurar o projeto anterior. ' + e.message }
  }
  return {}
}
const sizeCost = (p) => p.items.reduce((t, o) => t + (o.mesh ? o.mesh.v.length + o.mesh.f.length : 300), 0)
export class Session {
  constructor(p, game = false) {
    this.p = validate(p)
    this.game = game
    this.selected = []
    this.past = []
    this.future = []
    this.logs = []
    this.messages = []
    this.running = false
    this.paused = false
    this.preview = false
    this.frame = 0
    this.playingTimeline = false
    this.workspace = game ? 'jogo' : p.mode === 'Modelo' ? 'modelo' : 'cena'
    this.tool = 'translate'
    this.snap = false
    this.step = 0.5
    this.local = false
    this.showGrid = true
    this.style = 'material'
    this.editMode = 'objeto'
    this.editSelect = 'face'
    this.brush = 'inflar'
    this.radius = 0.38
    this.force = 0.36
    this.symmetry = false
    this.multi = false
    this.revision = 0
    this.saveEpoch = 0
    this.historySize = 0
    this.resetSelection()
    this.baseline = this.snapshot()
  }
  get flat() {
    return this.p.mode === '2D'
  }
  get item() {
    return this.get(this.selected.at(-1))
  }
  get editing() {
    return !this.game && !this.running && !this.preview
  }
  get settings() {
    return this.p.settings
  }
  get(id) {
    return this.p.items.find((o) => o.id === id)
  }
  get objects() {
    return this.selected.map((k) => this.get(k)).filter(Boolean)
  }
  resetSelection() {
    let o =
      this.p.items.find((o) => o.fisica === 'jogador') ||
      this.p.items.find((o) => o.tipo !== 'grupo' && !o.locked)
    this.selected = o ? [o.id] : []
  }
  snapshot() {
    return { p: clone(this.p), sel: this.selected.slice() }
  }
  assertEdit() {
    if (!this.editing) fail('Pare o teste ou volte à Cena para editar.')
  }
  ensure() {
    this.selected = [...new Set(this.selected.filter((k) => this.get(k)))]
  }
  say(message, type = 'info') {
    let text = String(message).slice(0, 1600)
    this.logs.push({ text, type, at: new Date().toLocaleTimeString('pt-BR') })
    if (this.logs.length > 180) this.logs.shift()
    this.ui?.notify(text, type)
  }
  error(e) {
    this.say(e?.message || String(e), 'error')
  }
  safe(f) {
    try {
      let r = f()
      if (r && typeof r.then === 'function') r.catch((e) => this.error(e))
      return r
    } catch (e) {
      this.error(e)
    }
  }
  select(ids, opts = {}) {
    if (this.running) return
    if (this.motionTimer) this.stopTimeline()
    if (!Array.isArray(ids)) ids = ids ? [ids] : []
    const prev = this.selected.at(-1)
    if (opts.toggle) {
      for (let k of ids) {
        if (this.selected.includes(k)) this.selected = this.selected.filter((t) => t !== k)
        else this.selected.push(k)
      }
    } else this.selected = ids
    this.ensure()
    if (prev !== this.selected.at(-1)) {
      this.view?.clearComponent()
      if (!opts.keepMode) this.editMode = 'objeto'
    }
    this.baseline.sel = this.selected.slice()
    this.ui?.onSelection()
    this.view?.selection()
    if (opts.focus) this.view?.frame(true)
  }
  change(label, mutate, flags = {}) {
    this.assertEdit()
    this.stopTimeline()
    if (this.changing) fail('Alteração já em curso.')
    this.changing = true
    try {
      const result = mutate(this.p)
      this.accept(label, flags)
      return result
    } catch (e) {
      this.cancel()
      throw e
    } finally {
      this.changing = false
    }
  }
  accept(label, flags = {}) {
    validate(this.p)
    this.ensure()
    const prev = this.baseline
    if (!flags.keepMode) this.view?.clearComponent()
    if (!this.item) this.editMode = 'objeto'
    this.view?.sync()
    const snap = this.snapshot()
    this.past.push({ ...prev, label })
    this.historySize += sizeCost(prev.p)
    while (this.past.length > 75 || (this.historySize > 4000000 && this.past.length > 2))
      this.historySize -= sizeCost(this.past.shift().p)
    this.baseline = snap
    this.future = []
    this.revision++
    if (this.selected.at(-1) !== prev.sel.at(-1)) this.ui?.onSelection(false)
    this.ui?.render(flags)
    this.requestSave()
    if (!flags.quiet) this.say(label)
    if (flags.focus) this.view?.frame(true)
  }
  cancel() {
    this.p = clone(this.baseline.p)
    this.selected = this.baseline.sel.slice()
    this.view?.clearComponent()
    this.view?.sync(true)
    this.ui?.render()
  }
  history(redo = false) {
    this.assertEdit()
    this.stopTimeline()
    let a = redo ? this.future : this.past,
      b = redo ? this.past : this.future
    if (!a.length) return
    const t = a.pop()
    b.push({ ...this.baseline, label: t.label })
    this.baseline = t
    this.editMode = 'objeto'
    this.cancel()
    this.historySize = this.past.reduce((n, x) => n + sizeCost(x.p), 0)
    this.revision++
    this.ui?.onSelection()
    this.requestSave()
    this.say((redo ? 'Refeito • ' : 'Desfeito • ') + t.label)
  }
  insert(tipo, props = {}, at) {
    return this.change('Objeto adicionado', (p) => {
      let o = piece(tipo, props, p.mode)
      if (!props.pos) o.pos = at || this.view.spawn(o)
      add(p, o)
      this.selected = [o.id]
      this.editMode = 'objeto'
      return o
    })
  }
  deleteSelection() {
    if (!this.selected.length) fail('Selecione um objeto.')
    if (this.objects.some((o) => o.locked)) fail('Desbloqueie o objeto antes de excluir.')
    this.change('Seleção excluída', (p) => {
      remove(p, this.selected)
      this.selected = []
    })
  }
  copySelection() {
    this.clipboard = clone(descendants(this.p.items, this.selected))
    this.say('Seleção copiada')
  }
  duplicate(paste = false) {
    let objects = paste ? this.clipboard : descendants(this.p.items, this.selected)
    if (!objects?.length) fail('Selecione objetos para copiar.')
    this.change(paste ? 'Objetos colados' : 'Seleção duplicada', (p) => {
      const list = duplicate(p, objects, [1, 0, this.flat ? 0 : 0.35])
      this.selected = roots(
        p.items,
        list.map((o) => o.id),
      ).map((o) => o.id)
      this.editMode = 'objeto'
    })
  }
  async open(raw, options = {}) {
    this.assertEdit()
    this.stopTimeline()
    let p = migrate(clone(raw))
    if (!options.sameId) p.id = id()
    if (options.sameId && this.p.id === p.id) return
    await prepare(p)
    if (!this.game) await this.saveNow(true)
    evictAssets(p)
    this.p = p
    this.resetSelection()
    this.baseline = this.snapshot()
    this.revision++
    this.past = []
    this.future = []
    this.historySize = 0
    this.frame = 0
    this.editMode = 'objeto'
    this.style = 'material'
    this.tool = 'translate'
    this.workspace = p.mode === 'Modelo' ? 'modelo' : 'cena'
    this.view.clearComponent()
    this.view.reset()
    this.ui.projectChanged()
    this.view.sync(true)
    this.view.frame(false, true)
    this.requestSave()
    this.say('Projeto aberto • ' + p.title)
  }
  async saveNow(silent = false) {
    if (this.game) return
    clearTimeout(this.saveTimer)
    let p = this.baseline.p,
      epoch = ++this.saveEpoch
    try {
      await writeProject(p)
      if (epoch === this.saveEpoch) {
        localStorage.setItem('atom.active.v4', p.id)
        this.ui?.saved(true)
        if (!silent) this.say('Salvo neste navegador • ' + p.title)
      }
    } catch (e) {
      this.ui?.saved(false)
      this.say('Salvamento local indisponível. Baixe uma cópia JSON antes de fechar.', 'error')
      if (!silent) throw e
    }
  }
  requestSave() {
    if (this.game) return
    clearTimeout(this.saveTimer)
    this.ui?.saved(false)
    this.saveTimer = setTimeout(() => this.saveNow(true), 220)
  }
  previewMotion() {
    this.stopTimeline()
    this.motionFrame = this.frame
    this.frame = 0
    this.playingTimeline = true
    this.view.selection()
    this.motionTimer = setTimeout(() => this.stopTimeline(), 2600)
  }
  stopTimeline() {
    if (this.motionTimer) {
      clearTimeout(this.motionTimer)
      this.motionTimer = null
      this.frame = this.motionFrame
    }
    if (this.playingTimeline || this.scrubbing) {
      this.playingTimeline = false
      this.scrubbing = false
      this.view?.sync()
      this.ui?.timelineState()
    }
  }
}
