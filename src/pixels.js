import { $, $$, esc, clone, clamp, id, unique, download, fail, safeName } from './util.js'
import { I, opt } from './icons.js'
import { piece, add } from './project.js'
import { prime } from './assets.js'
import { toMesh } from './mesh.js'

const palette = [
  '#191e32',
  '#39415a',
  '#6f7d99',
  '#b6c1d2',
  '#ebedf4',
  '#ffffff',
  '#702d40',
  '#be4b51',
  '#ed6860',
  '#fb9250',
  '#ffcc40',
  '#ffedb1',
  '#1f574c',
  '#2e995c',
  '#63c768',
  '#a2df80',
  '#acf3c5',
  '#53dfc4',
  '#234378',
  '#3a70cb',
  '#57a6e7',
  '#84dbec',
  '#6642a2',
  '#b279e3',
]
const tools = [
  ['pen', 'Pencil', 'Lápis'],
  ['erase', 'Eraser', 'Borracha'],
  ['bucket', 'PaintBucket', 'Preencher região'],
  ['pick', 'Pipette', 'Capturar cor'],
  ['line', 'PenLine', 'Linha reta'],
]
const button = (k, i, t, label = '') =>
  '<button type="button" data-px="' +
  k +
  '" title="' +
  esc(t) +
  '" aria-label="' +
  esc(t) +
  '">' +
  I(i, 16) +
  (label ? '<span>' + label + '</span>' : '') +
  '</button>'
function canvas(w, h = w) {
  let c = document.createElement('canvas')
  c.width = w
  c.height = h
  return c
}
function copy(source, size) {
  let n = canvas(size || source.width, size || source.height),
    c = n.getContext('2d')
  c.imageSmoothingEnabled = false
  c.drawImage(source, 0, 0, n.width, n.height)
  return n
}
function icon(type, n) {
  const pixels = canvas(16),
    c = pixels.getContext('2d')
  const templates = {
    Cristal: [
      '......1111......',
      '.....123321.....',
      '....12333321....',
      '...1234443321...',
      '..123444443321..',
      '.12344444443321.',
      '1233333333333321',
      '1122223333222211',
      '.11222233222211.',
      '..112223322211..',
      '...1122332211...',
      '....11233211....',
      '.....112211.....',
      '......1111......',
    ],
    Gota: [
      '......1111......',
      '.....122321.....',
      '.....123431.....',
      '....12333421....',
      '...1233333421...',
      '..123333333321..',
      '..123333333321..',
      '.12333333333321.',
      '.12311333311321.',
      '.12311333311321.',
      '.12333333333321.',
      '.11233222233211.',
      '..111222222111..',
      '....11111111....',
    ],
    Fagulha: [
      '.......1........',
      '.......11.......',
      '......1321......',
      '......13421.....',
      '....1.13421.1...',
      '...12123432121..',
      '...13232433231..',
      '..123333433321..',
      '..123344443321..',
      '..123344443321..',
      '..112334433211..',
      '...1123333211...',
      '....11222211....',
      '......1111......',
    ],
  }
  const colors =
    type === 'Fagulha'
      ? ['', '#a83227', '#eb5725', '#ffaa24', '#fff394']
      : type === 'Cristal'
        ? ['', '#203b73', '#318cca', '#53e8dd', '#e2ffff']
        : ['', '#191e32', '#4f65ba', '#84c5ea', '#edfbff']
  templates[type].forEach((row, y) =>
    [...row].forEach((v, x) => {
      if (v !== '.') {
        c.fillStyle = colors[+v]
        c.fillRect(x, y + 1, 1, 1)
      }
    }),
  )
  return copy(pixels, n)
}
export class PixelStudio {
  constructor(ui) {
    this.ui = ui
    this.a = ui.a
  }
  async open(mode = 'new') {
    const a = this.a,
      o = mode === 'new' ? null : a.item
    if (mode !== 'new' && (!o || o.locked)) fail('Selecione uma peça desbloqueada.')
    if (mode === 'edit' && o.tipo !== 'sprite') fail('Selecione um sprite.')
    const isTexture = mode === 'texture'
    const asset = a.p.assets.find((t) => t.type === 'image' && t.id === o?.tex)
    this.base = o
    this.mode = mode
    this.past = []
    this.future = []
    this.size = isTexture ? 64 : 16
    this.frames = []
    this.index = 0
    this.tool = 'pen'
    this.mirror = false
    this.grid = true
    this.color = palette[9]
    this.ghost = false
    this.fps = o?.spriteFPS || 8
    this.uv = null
    let resampled = false
    if (asset) {
      const im = new Image()
      im.src = asset.data
      await im.decode()
      const cols = isTexture ? 1 : o.cols || 1,
        rows = isTexture ? 1 : o.rows || 1
      if (cols * rows > 32) fail('O editor de pixels suporta até 32 quadros. Ajuste a folha antes de editar.')
      const w = im.width / cols,
        h = im.height / rows
      const n = (this.size = clamp(Math.round(Math.max(w, h)), 8, 128))
      resampled = w !== n || h !== n
      for (let i = 0; i < cols * rows; i++) {
        let frame = canvas(n),
          ctx = frame.getContext('2d', { willReadFrequently: true })
        ctx.imageSmoothingEnabled = false
        ctx.drawImage(im, (i % cols) * w, Math.floor(i / cols) * h, w, h, 0, 0, n, n)
        this.frames.push(frame)
      }
    }
    if (!this.frames.length) this.frames = [canvas(this.size)]
    if (isTexture) {
      const model = a.view.entries.get(o.id)?.model
      if (model?.geometry) this.uv = o.mesh || toMesh(model.geometry)
      if (!asset) {
        const ctx = this.frame.getContext('2d', { willReadFrequently: true })
        ctx.fillStyle = o.cor
        ctx.fillRect(0, 0, this.size, this.size)
      }
    }
    this.ui.dialogs.box.addEventListener('close', () => clearInterval(this.timer), { once: true })
    this.ui.dialogs.modal(
      isTexture ? 'Pintura de textura' : 'Editor de sprites',
      '<div id="pixelStudio"><div class="pxHead"><input id="pxName" maxlength="90" aria-label="Nome do recurso" value="' +
        esc(asset?.name || o?.nome || (isTexture ? 'Textura' : 'Pixel')) +
        '"><select id="pxSize" aria-label="Resolução">' +
        opt(
          [...new Set([8, 16, 24, 32, 48, 64, 96, 128, this.size])]
            .sort((a, b) => a - b)
            .map((k) => [k, k + ' × ' + k]),
          this.size,
        ) +
        '</select>' +
        button('undo', 'Undo2', 'Desfazer traço') +
        button('redo', 'Redo2', 'Refazer traço') +
        button('png', 'Download', 'Baixar folha PNG', 'PNG') +
        '</div>' +
        '<div class="pxMain"><div class="pxRail">' +
        tools.map((x) => button(...x)).join('') +
        button('mirror', 'FlipHorizontal', 'Espelhar traço no eixo X') +
        button('grid', 'Grid2x2', 'Exibir grade') +
        button('clear', 'Trash2', 'Limpar quadro') +
        '</div>' +
        '<div class="pxPaper"><canvas id="pxCanvas" width="512" height="512" aria-label="Área de desenho"></canvas></div>' +
        '<div class="pxSide">' +
        (isTexture
          ? button('guide', 'Waypoints', 'Exibir ou ocultar UV', 'Malha UV')
          : '<canvas id="pxPreview" width="128" height="128"></canvas>') +
        '<input type="color" id="pxColor" title="Cor de desenho" value="' +
        this.color +
        '"><div class="pxColors">' +
        palette
          .map(
            (c) =>
              '<button data-px="' + c + '" aria-label="Cor ' + c + '" style="background:' + c + '"></button>',
          )
          .join('') +
        '</div>' +
        '<select id="pxPreset" aria-label="Desenhos prontos">' +
        opt([['', 'Desenhos…'], 'Cristal', 'Gota', 'Fagulha'], '') +
        '</select>' +
        '<small id="pxStatus"></small></div></div>' +
        (!isTexture
          ? '<div class="pxFoot">' +
            button('prev', 'ChevronLeft', 'Quadro anterior') +
            '<span id="pxIndex"></span>' +
            button('next', 'ChevronRight', 'Próximo quadro') +
            button('add', 'Plus', 'Novo quadro') +
            button('copy', 'Copy', 'Duplicar quadro') +
            button('delete', 'Trash2', 'Remover quadro') +
            button('ghost', 'Layers', 'Ver quadro anterior') +
            '<div class="grow"></div>FPS<input type="number" id="pxFps" min="1" max="60" value="' +
            this.fps +
            '"></div><div id="pxFrames" class="scroll"></div>'
          : '') +
        (resampled
          ? '<p>Uma cópia quadrada de até 128 px será usada. O arquivo original continuará na Biblioteca.</p>'
          : '') +
        '</div>',
      isTexture ? 'Aplicar textura' : o ? 'Salvar nova versão' : 'Criar sprite',
      () => this.save(),
    )
    const el = $('#pixelStudio')
    this.cv = $('#pxCanvas')
    this.guide = !!this.uv
    el.onclick = (e) => {
      const op = e.target.closest('[data-px]')?.dataset.px
      if (op) {
        e.preventDefault()
        a.safe(() => this.action(op))
      }
    }
    $('#pxColor').oninput = (e) => {
      this.color = e.target.value
      this.tool = 'pen'
      this.refresh()
    }
    $('#pxSize').onchange = (e) => {
      this.before()
      this.size = +e.target.value
      this.frames = this.frames.map((f) => copy(f, this.size))
      this.refresh()
    }
    $('#pxPreset').onchange = (e) => {
      if (!e.target.value) return
      this.before()
      this.frames[this.index] = icon(e.target.value, this.size)
      e.target.value = ''
      this.refresh()
    }
    if ($('#pxFps')) $('#pxFps').onchange = (e) => (this.fps = clamp(Math.round(+e.target.value || 8), 1, 60))
    el.onkeydown = (e) => {
      if (e.target.matches('input')) return
      if (e.ctrlKey && ['KeyZ', 'KeyY'].includes(e.code)) {
        e.preventDefault()
        this.action(e.code === 'KeyZ' ? 'undo' : 'redo')
      }
    }
    this.cv.oncontextmenu = (e) => e.preventDefault()
    this.cv.onpointerdown = (e) => this.penDown(e)
    this.refresh()
    clearInterval(this.timer)
    if (!isTexture)
      this.timer = setInterval(() => {
        const prev = $('#pxPreview')
        if (!prev || !this.ui.dialogs.box.open) {
          clearInterval(this.timer)
          return
        }
        const c = prev.getContext('2d')
        c.imageSmoothingEnabled = false
        c.clearRect(0, 0, 128, 128)
        c.drawImage(
          this.frames[Math.floor(performance.now() * 0.001 * this.fps) % this.frames.length],
          0,
          0,
          128,
          128,
        )
      }, 32)
  }
  get frame() {
    return this.frames[this.index]
  }
  state() {
    return { index: this.index, size: this.size, frames: this.frames.map((f) => copy(f)) }
  }
  before() {
    $('#warning').textContent = ''
    this.past.push(this.state())
    if (this.past.length > 35) this.past.shift()
    this.future = []
  }
  action(op) {
    if (tools.some((t) => t[0] === op)) this.tool = op
    else if (op.startsWith('#')) {
      this.color = op
      this.tool = 'pen'
    } else if (op.startsWith('at')) this.index = +op.slice(2)
    else if (['mirror', 'ghost', 'grid', 'guide'].includes(op)) this[op] = !this[op]
    else if (op === 'undo' || op === 'redo') {
      const src = op === 'undo' ? this.past : this.future,
        dst = op === 'undo' ? this.future : this.past
      if (src.length) {
        dst.push(this.state())
        Object.assign(this, src.pop())
      }
    } else if (op === 'png')
      return this.sheet().toBlob((blob) => download(safeName($('#pxName').value) + '.png', blob))
    else if (op === 'next' || op === 'prev')
      this.index = (this.index + this.frames.length + (op === 'next' ? 1 : -1)) % this.frames.length
    else {
      if (['add', 'copy'].includes(op) && this.frames.length >= 32) fail('Limite de 32 quadros.')
      this.before()
      if (op === 'clear') this.frames[this.index] = canvas(this.size)
      if (op === 'add' || op === 'copy') {
        this.frames.splice(this.index + 1, 0, op === 'copy' ? copy(this.frame) : canvas(this.size))
        this.index++
      }
      if (op === 'delete' && this.frames.length > 1) {
        this.frames.splice(this.index, 1)
        this.index = Math.min(this.frames.length - 1, this.index)
      }
    }
    this.refresh()
  }
  paint() {
    const c = this.cv.getContext('2d'),
      s = 512 / this.size
    c.clearRect(0, 0, 512, 512)
    c.imageSmoothingEnabled = false
    if (this.ghost && this.index > 0) {
      c.globalAlpha = 0.29
      c.drawImage(this.frames[this.index - 1], 0, 0, 512, 512)
      c.globalAlpha = 1
    }
    c.drawImage(this.frame, 0, 0, 512, 512)
    if (this.guide && this.uv?.uv) {
      const { uv, f } = this.uv
      c.strokeStyle = '#ffb54ec0'
      c.lineWidth = 1.1
      c.beginPath()
      for (let i = 0; i < f.length; i += 3)
        for (let j = 0; j < 4; j++) {
          const k = 2 * f[i + (j % 3)]
          c[j ? 'lineTo' : 'moveTo'](uv[k] * 512, (1 - uv[k + 1]) * 512)
        }
      c.stroke()
    }
    if (this.grid && this.size <= 64) {
      c.strokeStyle = '#12172169'
      c.lineWidth = 1
      c.beginPath()
      for (let i = 0; i <= this.size; i++) {
        let x = Math.round(i * s) + 0.5
        c.moveTo(x, 0)
        c.lineTo(x, 512)
        c.moveTo(0, x)
        c.lineTo(512, x)
      }
      c.stroke()
    }
  }
  refresh() {
    $('#pxSize').value = this.size
    $('#pxColor').value = this.color
    if ($('#pxIndex')) $('#pxIndex').textContent = this.index + 1 + ' / ' + this.frames.length
    $('#pxStatus').textContent = tools.find((k) => k[0] === this.tool)[2]
    for (let el of $$('[data-px]')) {
      const k = el.dataset.px
      el.classList.toggle('on', k === this.tool || k === this.color || this[k] === true)
      el.disabled =
        (k === 'undo' && !this.past.length) ||
        (k === 'redo' && !this.future.length) ||
        (k === 'delete' && this.frames.length === 1)
    }
    const strip = $('#pxFrames')
    if (strip) {
      strip.innerHTML = this.frames
        .map(
          (f, i) =>
            '<button type="button" title="Quadro ' +
            (i + 1) +
            '" class="' +
            (i === this.index ? 'on' : '') +
            '" data-px="at' +
            i +
            '"><img src="' +
            f.toDataURL() +
            '" alt="' +
            (i + 1) +
            '"></button>',
        )
        .join('')
      $('.on', strip)?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
    }
    this.paint()
  }
  fill(c, x, y) {
    const n = this.size,
      data = c.getImageData(0, 0, n, n),
      u = new Uint32Array(data.data.buffer)
    let old = u[y * n + x]
    c.fillStyle = this.color
    c.fillRect(x, y, 1, 1)
    const val = new Uint32Array(c.getImageData(x, y, 1, 1).data.buffer)[0]
    if (old === val) return
    let todo = [y * n + x]
    while (todo.length) {
      let i = todo.pop()
      if (u[i] !== old) continue
      u[i] = val
      if (i >= n) todo.push(i - n)
      if (i < u.length - n) todo.push(i + n)
      if (i % n) todo.push(i - 1)
      if (i % n < n - 1) todo.push(i + 1)
    }
    c.putImageData(data, 0, 0)
  }
  penDown(e) {
    e.preventDefault()
    const cv = this.cv,
      n = this.size,
      frame = this.frame,
      c = frame.getContext('2d', { willReadFrequently: true })
    const coord = (e) => {
      const r = cv.getBoundingClientRect()
      return [
        clamp(Math.floor(((e.clientX - r.left) * n) / r.width), 0, n - 1),
        clamp(Math.floor(((e.clientY - r.top) * n) / r.height), 0, n - 1),
      ]
    }
    let [x0, y0] = coord(e)
    if (this.tool === 'pick' || e.altKey) {
      const [r, g, b] = c.getImageData(x0, y0, 1, 1).data
      this.color = '#' + [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')
      this.tool = 'pen'
      this.refresh()
      return
    }
    this.before()
    if (this.tool === 'bucket' && e.button !== 2) {
      this.fill(c, x0, y0)
      this.refresh()
      return
    }
    const erase = e.button === 2 || this.tool === 'erase',
      line = this.tool === 'line',
      base = line ? copy(frame) : null
    function pixel(x, y) {
      if (erase) c.clearRect(x, y, 1, 1)
      else c.fillRect(x, y, 1, 1)
    }
    const stroke = (m) => {
      if (line) {
        c.clearRect(0, 0, n, n)
        c.drawImage(base, 0, 0)
      }
      c.fillStyle = this.color
      const [x1, y1] = coord(m),
        len = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
      for (let i = 0; i <= len; i++) {
        const x = Math.round(x0 + ((x1 - x0) * i) / len),
          y = Math.round(y0 + ((y1 - y0) * i) / len)
        pixel(x, y)
        if (this.mirror) pixel(n - 1 - x, y)
      }
      if (!line) {
        x0 = x1
        y0 = y1
      }
      this.paint()
    }
    cv.setPointerCapture(e.pointerId)
    stroke(e)
    cv.onpointermove = stroke
    cv.onpointerup = cv.onpointercancel = () => {
      cv.onpointermove = null
      this.refresh()
    }
  }
  sheet() {
    const sheet = canvas(this.size * this.frames.length, this.size),
      c = sheet.getContext('2d')
    this.frames.forEach((frame, i) => c.drawImage(frame, i * this.size, 0))
    return sheet
  }
  async save() {
    let a = this.a,
      n = this.frames.length,
      name = unique(
        $('#pxName').value.trim() || 'Pixel',
        a.p.assets.map((k) => k.name),
      )
    const sheet = this.sheet(),
      data = sheet.toDataURL()
    if (
      !sheet
        .getContext('2d')
        .getImageData(0, 0, sheet.width, sheet.height)
        .data.some((v, i) => i % 4 === 3 && v)
    )
      fail('Desenhe alguns pixels ou escolha um desenho pronto antes de salvar.')
    const asset = { type: 'image', name, id: id(), data }
    await prime(asset)
    const props = { cor: '#ffffff', cols: n, rows: 1, spriteFPS: this.fps, tex: asset.id }
    const sprite = piece('sprite', { ...props, nome: name, dim: [1.5, 1.5, 0.04] }, a.p.mode)
    sprite.pos = a.view.spawn(sprite)
    asset.defaults = clone(sprite)
    a.change(this.mode === 'texture' ? 'Textura pintada' : 'Sprite salvo', (p) => {
      p.assets.push(asset)
      if (this.base) {
        if (this.mode === 'texture') Object.assign(this.base, { tex: asset.id, mat: 'liso', cor: '#ffffff' })
        else Object.assign(this.base, props)
      } else {
        const obj = add(p, sprite)
        a.selected = [obj.id]
        a.editMode = 'objeto'
        a.tool = 'translate'
      }
    })
    this.ui.library.folder = 'media'
    this.ui.tab('assets')
  }
}
