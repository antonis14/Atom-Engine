import { b, I, opt, icons } from './icons.js'
import { $, $$, esc, clamp, fail, round, id, clone } from './util.js'
import { buildScene } from './gallery.js'
import { deliver } from './delivery.js'
import { respond } from './assistant.js'
import { dispatch } from './actions.js'
import { Inspector } from './inspector.js'
import { Hierarchy } from './hierarchy.js'
import { Library } from './library.js'
import { ViewTools } from './tools.js'
import { CodePane, Timeline } from './editor.js'
import { Dialogs } from './dialogs.js'
import { PixelStudio } from './pixels.js'

export class Studio {
  constructor(a) {
    this.a = a
    a.ui = this
    this.right = 'inspect'
    this.bottom = 'assets'
    this.mobile = innerWidth <= 700
    this.dialogs = new Dialogs(this)
    this.pixels = new PixelStudio(this)

    this.tools = new ViewTools(this)
    this.inspect = new Inspector(this)
    this.tree = new Hierarchy(this)
    this.code = new CodePane(this)
    this.timeline = new Timeline(this)
    this.library = new Library(this)
    this.bind()
    if (this.mobile) document.body.classList.add('noLeft', 'noRight')
    if (!a.game) {
      this.render()
      this.tab('assets')
      this.chat()
    } else this.playControls()
  }
  bind() {
    const a = this.a
    document.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-act]')
      if (btn && !btn.disabled) {
        e.stopPropagation()
        e.preventDefault()
        this.action(btn.dataset.act, btn)
      }
    })
    $('#chatForm').onsubmit = (e) => {
      e.preventDefault()
      this.ask($('#cmd').value)
    }
    $('#cmd').onkeydown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault()
        $('#chatForm').requestSubmit()
      }
      if (e.key === 'ArrowUp' && !e.target.value && this.lastCommand) {
        e.preventDefault()
        e.target.value = this.lastCommand
      }
    }
    $('#cmd').oninput = (e) => {
      e.target.style.height = 'auto'
      e.target.style.height = Math.min(96, e.target.scrollHeight) + 'px'
    }
    for (let k of ['projectFile', 'importFile'])
      $('#' + k).onchange = (e) =>
        a.safe(async () => {
          let files = Array.from(e.target.files)
          e.target.value = ''
          if (!files.length) return
          if (k === 'projectFile') await this.open(JSON.parse(await files[0].text()))
          else await this.library.import(files)
        })
    $('#assets').ondragover = (e) => {
      if (e.dataTransfer.types.includes('Files')) e.preventDefault()
    }
    $('#assets').ondrop = (e) => {
      e.preventDefault()
      if (e.dataTransfer.files.length) a.safe(() => this.library.import(e.dataTransfer.files))
    }
    document.addEventListener('keydown', (e) => a.safe(() => this.key(e)))
    document.addEventListener('keyup', (e) => {
      a.sim.keys.delete(e.code)
      if (e.code === 'Space') a.view.interact.keyPan = false
    })
    window.addEventListener('blur', () => {
      a.view.interact.keyPan = false
    })
    window.addEventListener('resize', () => {
      if (innerWidth <= 700 !== this.mobile) {
        this.mobile = innerWidth <= 700
        for (let side of ['noLeft', 'noRight']) document.body.classList.toggle(side, this.mobile)
      }
    })
    for (const el of $$('.resizer')) {
      el.onpointerdown = (e) => {
        e.preventDefault()
        el.setPointerCapture(e.pointerId)
        document.body.classList.remove('short', 'growDock')
        const r = $('#work').getBoundingClientRect(),
          target = el.dataset.resize
        let left = $('#hierarchy').clientWidth,
          right = $('#rightPane').clientWidth
        el.onpointermove = (m) => {
          const val =
            target === 'left'
              ? clamp(m.clientX, 140, r.width - right - 320)
              : target === 'right'
                ? clamp(r.width - m.clientX, 240, r.width - left - 320)
                : clamp(r.bottom - m.clientY, 92, r.height - 180)
          $('#work').style.setProperty('--' + target, val + 'px')
          document.body.classList.remove('no' + (target === 'left' ? 'Left' : 'Right'))
        }
        el.onpointerup = el.onpointercancel = () => {
          el.onpointermove = null
        }
      }
    }
    document.addEventListener('pointerdown', (e) => {
      let btn = e.target.closest('[data-key]')
      if (btn) {
        e.preventDefault()
        btn.setPointerCapture(e.pointerId)
        let code = btn.dataset.key
        a.sim.keys.add(code)
        a.sim.press.add(code)
        a.sim.queue.push(['key', code])
        btn.onpointerup = btn.onpointercancel = () => a.sim.keys.delete(code)
      }
    })
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && !a.game) a.saveNow(true)
    })
    window.addEventListener('pagehide', () => {
      if (!a.game) a.saveNow(true)
    })
  }
  action(name, target) {
    this.a.safe(() => dispatch(this, name, target))
  }
  key(e) {
    const a = this.a,
      code = e.code,
      mod = e.ctrlKey || e.metaKey,
      shift = e.shiftKey
    if (this.dialogs.box.open) return
    if (code === 'Escape' && !$('#popup').hidden) {
      this.dialogs.hideMenu()
      e.preventDefault()
      return
    }
    if (e.target.closest('input,textarea,select,[contenteditable=true],.cm-editor')) {
      if (mod && code === 'KeyS' && !e.target.closest('.cm-editor')) {
        e.preventDefault()
        e.target.blur()
        this.action(shift ? 'deliver:json' : 'save')
      }
      if (code === 'Escape') e.target.blur()
      return
    }
    if (a.running) {
      if (code === 'Escape') {
        this.action('stop')
        return
      }
      if (code === 'KeyP' && !e.repeat) {
        a.sim.pause()
        return
      }
      if (code === 'F5') {
        e.preventDefault()
        this.action('restart')
        return
      }
      if (!e.repeat && !a.paused) {
        a.sim.keys.add(code)
        a.sim.press.add(code)
        a.sim.queue.push(['key', code])
      }
      if (['Space', 'ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp'].includes(code)) e.preventDefault()
      return
    }
    if (a.game) {
      if (code === 'Enter' || code === 'Space') this.action('restart')
      return
    }
    if (e.repeat) return
    if (code === 'Escape') {
      if (a.view.interact.drag) a.view.interact.cancel()
      else if (document.body.classList.contains('big')) this.action('big')
      else if (a.editMode !== 'objeto') a.view.modeling.switch('objeto')
      else if (a.preview) this.space('cena')
      else {
        a.stopTimeline()
        a.select([])
      }
      return
    }
    if (e.altKey && mod && code === 'KeyN') {
      e.preventDefault()
      this.action('new')
      return
    }
    let act
    if (mod)
      act = {
        KeyZ: shift ? 'redo' : 'undo',
        KeyY: 'redo',
        KeyG: shift ? 'ungroup' : 'group',
        KeyD: 'duplicate',
        KeyC: 'copy',
        KeyV: 'paste',
        KeyS: shift ? 'deliver:json' : 'save',
        KeyA: 'selectAll',
        KeyO: 'open',
      }[code]
    else if (shift) act = { KeyA: 'addMenu', KeyF: 'frame', Space: 'big' }[code]
    else {
      if (code === 'Tab' && a.editMode !== 'objeto') {
        e.preventDefault()
        a.view.modeling.switch('objeto')
        return
      }
      if (code === 'Space') {
        e.preventDefault()
        a.view.interact.keyPan = true
        return
      }
      act = {
        KeyW: 'tool:translate',
        KeyQ: 'tool:pan',
        KeyE: a.editMode === 'editar' ? 'mod:extrudar' : 'tool:rotate',
        KeyR: 'tool:scale',
        KeyF: 'focus',
        KeyG: 'grid',
        KeyI: a.editMode === 'editar' ? 'mod:inserir' : 'addKey',
        KeyS: 'tool:scale',
        Delete: 'delete',
        Backspace: 'delete',
        F2: 'renameItem',
        F5: 'play',
        Tab: 'meshEdit',
        Numpad1: 'axis:z',
        Numpad3: 'axis:x',
        Numpad7: 'axis:y',
        Numpad5: 'projection',
      }[code]
      if (a.editMode === 'editar' && ['Digit1', 'Digit2', 'Digit3'].includes(code))
        act = 'component:' + ['vértice', 'aresta', 'face'][Number(code.at(-1)) - 1]
    }
    if (act) {
      e.preventDefault()
      this.action(act)
    }
  }
  async open(p, sameId = false) {
    if (!(await this.applyDraftAsync())) fail('Aplique ou corrija o código antes de trocar de projeto.')
    await this.a.open(p, { sameId })
  }
  toggleSide(name) {
    if (this.mobile) document.body.classList.add('no' + (name === 'Left' ? 'Right' : 'Left'))
    document.body.classList.toggle('no' + name)
  }
  space(work) {
    const a = this.a
    if (a.running) return
    const prev = a.workspace
    a.workspace = work
    a.preview = work === 'jogo'
    a.stopTimeline()
    a.editMode = 'objeto'
    a.view.clearComponent()
    if (work !== 'modelo') this.tools.uv = false
    if (!['translate', 'rotate', 'scale'].includes(a.tool)) a.tool = 'translate'
    document.body.classList.toggle('codeSpace', work === 'codigo')
    if (work === 'codigo') this.tab('code', true)
    else if (work === 'animar') {
      this.inspect.sections.animation = true
      this.tab('timeline', true)
    } else if (prev === 'codigo' || work === 'modelo') this.tab('assets', true)
    a.view.sync(true)
    this.render()
    if (work === 'animar' && a.item) this.component('animation')
  }
  tab(name, keep = false) {
    const a = this.a
    if (a.running || a.game) return
    if (!keep && a.workspace === 'codigo' && name !== 'code') {
      a.workspace = 'cena'
      document.body.classList.remove('codeSpace')
    }
    if (name === 'tiles' && !a.flat) fail('Abra um projeto 2D para pintar o mapa.')
    this.bottom = name
    document.body.classList.remove('short')
    for (let x of $$('.dock')) x.hidden = x.id !== name
    if (name === 'assets') this.library.render()
    if (name === 'timeline') this.timeline.render()
    if (name === 'code') this.code.show()
    if (name === 'console') this.logs()
    if (name === 'tiles') this.tools.tiles()
    this.nav()
  }
  rightTab(name) {
    this.right = name
    document.body.classList.remove('noRight')
    if (this.mobile) document.body.classList.add('noLeft')
    $('#rightPane').classList.toggle('chatting', name === 'chat')
    this.inspect.render()
    this.chat()
    this.nav()
  }
  component(section) {
    this.rightTab('inspect')
    let el = $('details[data-section="' + section + '"]')
    if (!el) fail('O componente não se aplica a esta seleção.')
    el.open = true
    el.scrollIntoView({ block: 'nearest' })
  }
  popup(t, list) {
    this.dialogs.popup(t, list)
  }
  context(e, o) {
    if (o) this.popup(e, 'item')
    else this.dialogs.menuAdd(e)
  }
  templatePrompt(p) {
    this.dialogs.templatePrompt(p)
  }
  applyDraft() {
    return this.code.commit()
  }
  async applyDraftAsync() {
    return !this.code.drafts.size || this.code.apply()
  }
  onSelection(full = true) {
    $('#inspector').scrollTop = 0
    if (this.right === 'world') this.rightTab('inspect')
    if (full) {
      this.inspect.render()
      if (this.a.item) this.tree.reveal()
      else this.tree.render()
      this.tools.render()
      if (this.bottom === 'timeline') this.timeline.render()
      this.chatTarget()
    }
  }
  saved(ok) {
    $('#saveState').innerHTML = I(ok ? 'CheckCheck' : 'Clock', 13) + (ok ? 'Salvo' : 'Salvando…')
  }
  projectChanged() {
    this.tree.reset()
    this.tools.uv = false
    this.right = 'inspect'
    $('#rightPane').classList.remove('chatting')
    this.code.drafts.clear()
    this.code.current = ''
    this.library.folder = 'forms'
    $('#assetFilter').value = ''
    this.a.messages = []
    this.chat()
    clearTimeout(this.noticeTimer)
    $('#hint').textContent = ''
    document.body.classList.remove('codeSpace', 'short', 'big')
    this.tab('assets')
    this.render()
  }
  render() {
    const a = this.a
    if (a.game) return
    this.tree.render()
    this.inspect.render()
    this.tools.render()
    if (this.bottom === 'timeline') this.timeline.render()
    if (this.bottom === 'assets' && this.assetKey !== this.calcKey()) {
      this.assetKey = this.calcKey()
      this.library.render()
    }
    if (this.bottom === 'code' && this.code.cm) {
      this.code.options()
      if (
        !this.code.drafts.has(this.code.current) &&
        this.code.cm.state.doc.toString() !== this.code.source(this.code.current)
      )
        this.code.show()
    }
    this.nav()
    this.chatTarget()
  }
  calcKey() {
    let p = this.a.p
    return (
      p.id +
      p.mode +
      p.assets.map((t) => t.name + t.id).join('') +
      p.scenes.map((t) => t.name + t.id).join('')
    )
  }
  nav() {
    let a = this.a,
      p = a.p
    $('#projectName').innerHTML =
      '<button data-act="rename" title="Renomear projeto"><strong>' +
      esc(p.title) +
      '</strong>' +
      I('ChevronRight', 12) +
      '<span>' +
      esc(p.mode) +
      '</span></button>'
    let active = new Set([
      'space:' + a.workspace,
      'tab:' + this.bottom,
      a.preview || a.running ? 'game' : 'scene',
      this.right === 'chat' ? 'openChat' : this.right,
    ])
    if (a.picture) active.add('picture')
    if (a.showGrid) active.add('grid')
    if (a.showSky || a.flat) active.add('sky')
    if (this.tools.uv) active.add('uv')
    for (let n of $$(
      '#spaces button,#bottomTabs button,#rightTabs button,.sceneTabs button,.rightCommands button',
    ))
      n.classList.toggle('on', active.has(n.dataset.act))
    $('[data-act="tab:tiles"]').hidden = !a.flat
    $('[data-act=undo]').disabled = !a.past.length
    $('[data-act=redo]').disabled = !a.future.length
    $('#stats').textContent = p.items.length + ' objetos  ·  ' + p.mode
    this.playControls()
  }
  modelStatus() {
    this.tools.status()
  }
  orientation(cam) {
    this.tools.orientation(cam)
  }
  timelineState() {
    this.timeline.state()
  }
  syncValues() {
    this.inspect.sync()
  }
  playControls() {
    let a = this.a
    $('#play').disabled = a.running
    $('#pause').disabled = !a.running || !!a.sim.finished
    $('#pause').classList.toggle('on', a.paused)
    $('#pause').title = a.paused ? 'Continuar • P' : 'Pausar • P'
    $('#stop').disabled = !a.running
    $('#step').disabled = !a.paused || !!a.sim.finished
    $('#big').innerHTML = I(document.body.classList.contains('big') ? 'Minimize2' : 'Maximize')
    $('#runtimeButtons').innerHTML =
      a.game && a.running
        ? b('pause', a.paused ? 'Play' : 'Pause', a.paused ? 'Continuar' : 'Pausar') +
          b('restart', 'RotateCcw', 'Reiniciar') +
          b('stop', 'Square', 'Parar')
        : ''
    if (a.running && matchMedia('(pointer:coarse)').matches)
      $('#runtimeButtons').insertAdjacentHTML(
        'afterbegin',
        '<div class="touchMove">' +
          [
            ['KeyA', 'ArrowLeft'],
            ['KeyD', 'ArrowRight'],
            ['KeyW', 'ArrowUp'],
            ['KeyS', 'ArrowDown'],
            ['Space', 'ChevronsUpDown'],
          ]
            .map(([k, i]) => '<button data-key="' + k + '">' + I(i, 22) + '</button>')
            .join('') +
          '</div>',
      )
  }
  running(yes) {
    const a = this.a
    document.body.classList.toggle('running', yes)
    document.body.classList.toggle('codeSpace', !yes && a.workspace === 'codigo')
    for (let x of $$('#hierarchy,#rightPane,#bottomPane,#menuBar,.leftCommands,.rightCommands,#viewTabs'))
      x.inert = yes
    $('#gameHUD').innerHTML = ''
    this.lastHUD = ''
    if (!a.game) this.render()
    else this.playControls()
    if (yes) $('#cv').focus({ preventScroll: true })
    a.view.invalidate()
  }
  endGame() {
    $('#gameHUD').innerHTML =
      '<div class="result">Jogo encerrado' +
      b('restart', 'Play', 'Jogar novamente', 'Jogar novamente', 'class="primary"') +
      '</div>'
  }
  hud() {
    const a = this.a,
      s = a.sim
    if (!a.running) return
    let html = ''
    if (a.settings.showHUD)
      html =
        '<div>' + I('Diamond') + esc(s.score) + (a.settings.goal ? ' / ' + a.settings.goal : '') + '</div>'
    if (s.finished)
      html +=
        '<div class="result">' +
        esc(s.text) +
        b('restart', 'RotateCcw', 'Reiniciar', 'Jogar novamente', 'class="primary"') +
        '</div>'
    else if (a.paused)
      html +=
        '<div class="result">Pausa' + b('pause', 'Play', 'Retomar', 'Continuar', 'class="primary"') + '</div>'
    else if (s.time < s.until) html += '<div>' + esc(s.text) + '</div>'
    if (this.lastHUD !== html) {
      $('#gameHUD').innerHTML = html
      this.lastHUD = html
    }
  }
  notify(text, type) {
    if (type === 'error' && this.dialogs.box.open) $('#warning').textContent = text
    const msg = $('#msg')
    msg.className = type
    msg.innerHTML = I(type === 'error' ? 'CircleAlert' : 'Terminal', 14) + '<span>' + esc(text) + '</span>'
    if (this.bottom === 'console') this.logs()
    if (
      type === 'error' ||
      text.startsWith('Efeito') ||
      text.startsWith('Criei') ||
      text.startsWith('Importado') ||
      text.startsWith('Exportação') ||
      text.includes('preservada')
    ) {
      const el = $('#hint')
      clearTimeout(this.noticeTimer)
      el.textContent = text
      el.className = type
      this.noticeTimer = setTimeout(() => (el.textContent = ''), type === 'error' ? 6800 : 3100)
    }
  }
  logs() {
    $('#logs').innerHTML = this.a.logs
      .map(
        (e) =>
          '<div class="log ' +
          e.type +
          '">' +
          I(e.type === 'error' ? 'CircleAlert' : 'Terminal', 13) +
          '<time>' +
          esc(e.at) +
          '</time>' +
          esc(e.text) +
          '</div>',
      )
      .join('')
    $('#logCount').textContent = this.a.logs.length + ' mensagens'
    $('#logs').scrollTop = $('#logs').scrollHeight
  }
  chatTarget() {
    const a = this.a
    $('#chatTarget').innerHTML =
      I(a.item ? icons[a.item.tipo] || 'Box' : 'Clapperboard', 13) +
      esc(a.selected.length > 1 ? a.selected.length + ' peças' : a.item?.nome || a.p.sceneName)
  }
  chat() {
    const a = this.a
    this.chatTarget()
    $('#aiTitle .offline').innerHTML = '<i></i>' + 'Formas 3D'
    $('[data-act=toggleChat]').innerHTML = I(this.right === 'chat' ? 'ChevronDown' : 'ChevronUp')
    $('#chatHistory').innerHTML = a.messages.length
      ? a.messages
          .map(
            (m) =>
              '<div class="line ' +
              m.role +
              '"><strong>' +
              { user: 'Você', atom: 'Atom', erro: 'Ajuste necessário' }[m.role] +
              '</strong>' +
              esc(m.text) +
              '</div>',
          )
          .join('')
      : '<div class="line"><strong>Atom</strong>Crio formas simples em cenas 3D e Modelo. Peça uma forma e uma cor. Separe pedidos com ponto e vírgula.</div>' +
        [
          ['quadrado verde', 'Box'],
          ['círculo azul', 'Circle'],
          ['triângulo vermelho', 'Triangle'],
          ['retângulo laranja', 'Box'],
          ['ajuda', 'CircleHelp'],
        ]
          .map(([t, i]) => b('say:' + t, i, t, t, 'class="solid"'))
          .join('')
    $('#chatHistory').scrollTop = $('#chatHistory').scrollHeight
  }
  async ask(text) {
    if (!text.trim()) return
    $('#cmd').value = ''
    $('#cmd').style.height = ''
    this.lastCommand = text
    respond(this.a, text)
    if (this.right !== 'chat') this.a.say(this.a.messages.at(-1).text)
  }
}
