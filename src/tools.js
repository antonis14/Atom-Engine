import * as T from 'three'
import { esc, round, clamp, $, $$, fail } from './util.js'
import { opt, I, b, icons } from './icons.js'
import { shapes } from './project.js'
import { toMesh } from './mesh.js'

export class ViewTools {
  constructor(ui) {
    this.ui = ui
    this.a = ui.a
    this.uv = false
    const canvas = $('#uvCanvas')
    new ResizeObserver(() => this.drawUV()).observe(canvas)
    canvas.onpointerdown = (e) => {
      if (!this.a.item?.mesh) return
      const x = e.clientX,
        y = e.clientY
      canvas.setPointerCapture(e.pointerId)
      canvas.onpointermove = (m) => this.drawUV([m.clientX - x, m.clientY - y])
      canvas.onpointerup = (m) => {
        canvas.onpointermove = canvas.onpointerup = null
        let side = Math.max(32, Math.min(canvas.clientWidth, canvas.clientHeight) - 24)
        this.a.safe(() =>
          this.a.view.modeling.operation('uv-mover', [(m.clientX - x) / side, (y - m.clientY) / side]),
        )
      }
      canvas.onpointercancel = () => {
        canvas.onpointermove = null
        this.drawUV()
      }
    }
  }
  render() {
    const a = this.a,
      v = a.view,
      mod = a.workspace === 'modelo',
      two = a.flat,
      editing = a.editing
    if (!editing) this.uv = false
    const bar = $('#contextBar')
    $('#toolRail').innerHTML = editing
      ? [
          ['translate', 'Move', 'Mover • W'],
          ['rotate', 'Rotate3d', 'Girar • E'],
          ['scale', 'Scaling', 'Escalar • R'],
          null,
          ['pan', 'Hand', 'Deslocar câmera • Q'],
          ...(!two
            ? [['orbit', 'Orbit', 'Orbitar câmera']]
            : [
                ['paint', 'Paintbrush', 'Pintar blocos'],
                ['erase', 'Eraser', 'Apagar blocos'],
              ]),
          null,
          ['focus', 'Focus', 'Focar seleção • F'],
          ['snap', 'Magnet', 'Encaixe na grade • Ctrl ao arrastar'],
        ]
          .map((t) =>
            t
              ? b(
                  t[0] === 'focus' || t[0] === 'snap' ? t[0] : 'tool:' + t[0],
                  t[1],
                  t[2],
                  '',
                  a.tool === t[0] || (t[0] === 'snap' && a.snap) ? 'class="on"' : '',
                )
              : '<i></i>',
          )
          .join('')
      : ''
    bar.innerHTML = ''
    if (editing && mod) {
      let edit = a.editMode === 'editar',
        brush = a.editMode === 'esculpir'
      bar.innerHTML =
        '<select id="meshMode" title="Modo da oficina" aria-label="Modo da oficina">' +
        opt(
          [
            ['objeto', 'Objeto'],
            ['editar', 'Editar malha'],
            ['esculpir', 'Esculpir'],
          ],
          a.editMode,
        ) +
        '</select><i class="sep"></i>' +
        (edit
          ? [
              ['vértice', 'CircleDot', 'Vértice • 1'],
              ['aresta', 'PenTool', 'Aresta • 2'],
              ['face', 'BoxSelect', 'Face • 3'],
            ]
              .map(([m, i, t]) => b('component:' + m, i, t, '', a.editSelect === m ? 'class="on"' : ''))
              .join('') +
            b(
              'singleFace',
              'Triangle',
              'Selecionar um único triângulo',
              '',
              a.singleFace ? 'class="on"' : '',
            ) +
            b('xray', 'Scan', 'Atravessar a malha com o aramado', '', a.xray ? 'class="on"' : '') +
            '<i class="sep"></i>' +
            b('mod:extrudar', 'BringToFront', 'Extrudar região • E', 'Extrudar') +
            b('mod:inserir', 'SquareDashed', 'Inserir contorno • I', 'Inserir') +
            '<input type="number" aria-label="Distância de extrusão" title="Extrusão em coordenadas locais" id="extrudeDistance" value="' +
            (a.extrusion ?? 0.2) +
            '" step=".05" min="-50" max="50">'
          : brush
            ? '<select id="brushMode" aria-label="Pincel">' +
              opt(
                [
                  ['inflar', 'Inflar'],
                  ['suavizar', 'Suavizar'],
                  ['desenhar', 'Desenhar'],
                  ['puxar', 'Puxar'],
                  ['aplanar', 'Aplanar'],
                ],
                a.brush,
              ) +
              '</select><label>Raio</label><input type="number" id="brushRadius" value="' +
              a.radius +
              '" step=".05" min=".01" max="12"><label>Força</label><input type="number" id="brushForce" value="' +
              a.force +
              '" step=".05" min=".01" max="1">' +
              b('sym', 'FlipHorizontal', 'Simetria no eixo X', 'X', a.symmetry ? 'class="on"' : '')
            : b('meshEdit', 'Waypoints', 'Editar malha • Tab', 'Editar') +
              b('meshSculpt', 'Brush', 'Esculpir', 'Esculpir') +
              b('bool', 'Combine', 'Operações entre sólidos', 'Sólidos')) +
        '<div class="grow"></div>' +
        b('modMenu', 'MoreHorizontal', 'Operações da malha', 'Malha')
      if ($('#meshMode')) $('#meshMode').onchange = (e) => a.safe(() => v.modeling.switch(e.target.value))
      if ($('#brushMode')) $('#brushMode').onchange = (e) => (a.brush = e.target.value)
      for (let [k, s] of [
        ['#brushRadius', 'radius'],
        ['#brushForce', 'force'],
        ['#extrudeDistance', 'extrusion'],
      ])
        if ($(k)) $(k).onchange = (e) => (a[s] = clamp(+e.target.value, +e.target.min, +e.target.max))
    }
    if (editing && two && !mod)
      bar.innerHTML =
        b('tab:tiles', 'Grid2x2', 'Paleta de blocos', 'Mapa 2D') +
        b('tool:paint', 'Paintbrush', 'Pintar', 'Pintar', a.tool === 'paint' ? 'class="on"' : '') +
        b('tool:erase', 'Eraser', 'Borracha', 'Apagar', a.tool === 'erase' ? 'class="on"' : '') +
        b('pixels', 'Paintbrush', 'Desenhar sprite e quadros', 'Sprite') +
        b('import', 'FileImage', 'Importar PNG, JPG ou WebP') +
        '<div class="grow"></div>' +
        b('world', 'SlidersHorizontal', 'Configurar regras e física', 'Mundo')
    $('#viewFoot').innerHTML = editing
      ? b('toggleLocal', null, 'Orientação dos eixos', a.local ? 'Local' : 'Global') +
        b('snapValue', null, 'Passo de encaixe', a.step + ' m', a.snap ? 'class="on"' : '')
      : ''
    $('#cornerAxis').hidden = !editing || two
    $('#viewLabel').hidden = !editing
    this.status()
    $('#uvArea').hidden = !this.uv
    if (this.uv) {
      $('#uvCommands').innerHTML =
        '<select id="uvProjection" aria-label="Projeção">' +
        opt(
          [
            ['frente', 'Frontal'],
            ['topo', 'Topo'],
            ['cubo', 'Cúbica'],
            ['esfera', 'Esférica'],
          ],
          a.proj || 'cubo',
        ) +
        '</select>' +
        b('map', 'Grid2x2', 'Projetar UV') +
        b('uvTurn', 'RotateCcw', 'Girar textura') +
        b('uvMore', 'Plus', 'Ampliar UV') +
        b('uvLess', 'Minus', 'Reduzir UV') +
        '<div class="grow"></div>' +
        b('uv', 'X', 'Fechar UV')
      $('#uvProjection').onchange = (e) => (a.proj = e.target.value)
      this.drawUV()
    }
    v.invalidate()
  }
  orientation(cam) {
    const el = $('#cornerAxis')
    if (el.hidden || !this.a.editing) return
    const key =
      cam.quaternion
        .toArray()
        .map((x) => round(x, 4))
        .join() + this.a.view.orthographic
    if (el.dataset.key === key) return
    el.dataset.key = key
    const q = cam.quaternion.clone().invert()
    const axes = []
    for (let [i, color] of ['#f06b68', '#91cf71', '#639cfa'].entries())
      for (let sign of [-1, 1]) {
        let dir = new T.Vector3().setComponent(i, sign).applyQuaternion(q),
          x = 40 + dir.x * 27,
          y = 40 - dir.y * 27
        let label = 'XYZ'[i],
          key = label.toLowerCase()
        axes.push({
          z: dir.z,
          html:
            '<g data-act="axis:' +
            (sign === 1 ? '' : '-') +
            key +
            '"><line x1="40" y1="40" x2="' +
            x +
            '" y2="' +
            y +
            '" stroke="' +
            color +
            '" stroke-width="1.7"/><circle cx="' +
            x +
            '" cy="' +
            y +
            '" r="' +
            (sign === 1 ? 8 : 4.1) +
            '" fill="' +
            (sign === 1 ? color : '#353a43') +
            '" stroke="' +
            color +
            '"/>' +
            (sign === 1
              ? '<text x="' +
                x +
                '" y="' +
                (y + 3.3) +
                '" text-anchor="middle" fill="#171b21" font-size="10" font-weight="700">' +
                label +
                '</text>'
              : '') +
            '</g>',
        })
      }
    el.innerHTML =
      '<svg width="80" height="80" viewBox="0 0 80 80">' +
      axes
        .sort((x, y) => x.z - y.z)
        .map((a) => a.html)
        .join('') +
      '<g data-act="axis:persp"><circle cx="40" cy="40" r="4" fill="#eee"/></g></svg>' +
      b('projection', null, 'Mudar projeção', this.a.view.orthographic ? 'Orto' : 'Persp')
  }
  status() {
    const a = this.a,
      o = a.item
    let detail =
      a.editMode === 'editar'
        ? a.view.modeling.indices.length + ' vértices · ' + a.view.modeling.faces.length + ' faces'
        : a.editMode === 'esculpir'
          ? 'Ctrl inverte · Shift suaviza'
          : a.flat
            ? 'XY · 2D'
            : a.selected.length > 1
              ? a.selected.length + ' objetos'
              : o?.nome || 'Sem seleção'
    $('#viewLabel').textContent = detail
  }
  tiles() {
    const a = this.a,
      el = $('#tiles')
    el.innerHTML =
      '<div class="strip">' +
      b(
        'tool:paint',
        'Paintbrush',
        'Pintar • arraste na cena',
        'Pintar',
        a.tool === 'paint' ? 'class="on"' : '',
      ) +
      b('tool:erase', 'Eraser', 'Apagar bloco', 'Apagar', a.tool === 'erase' ? 'class="on"' : '') +
      '<i class="sep"></i>Tamanho <input id="tileSize" aria-label="Tamanho da célula" type="number" min=".1" max="20" step=".25" value="' +
      (a.tileSize || 1) +
      '"> Camada <input id="tileLayer" aria-label="Camada" type="number" min="-50" max="50" value="' +
      (a.tileLayer || 0) +
      '"><input type="color" title="Cor do bloco" id="tileColor" value="' +
      (a.tileColor || '#67b579') +
      '">' +
      b('pixels', 'Paintbrush', 'Desenhar sprite') +
      b('import', 'Import', 'Importar sprite') +
      '</div><div class="tileList scroll">' +
      ['retângulo', 'plataforma', 'círculo', 'triângulo', 'estrela', 'moeda', 'árvore', 'coração', 'cristal']
        .map((t) =>
          b(
            'tile:' + t,
            icons[t],
            shapes[t],
            shapes[t],
            !a.tileImage && (a.tile || 'retângulo') === t ? 'class="on"' : '',
          ),
        )
        .join('') +
      a.p.assets
        .filter((e) => e.type === 'image')
        .map(
          (t) =>
            '<button data-act="tileImage:' +
            t.id +
            '" class="' +
            (t.id === a.tileImage ? 'on' : '') +
            '"><img src="' +
            esc(t.data) +
            '"><span>' +
            esc(t.name) +
            '</span></button>',
        )
        .join('') +
      '</div>'
    for (let [k, prop] of [
      ['tileSize', 'tileSize'],
      ['tileLayer', 'tileLayer'],
      ['tileColor', 'tileColor'],
    ])
      $('#' + k).onchange = (e) =>
        (a[prop] =
          e.target.type === 'number' ? clamp(+e.target.value, +e.target.min, +e.target.max) : e.target.value)
  }
  drawUV(offset = [0, 0]) {
    if (!this.uv) return
    const cv = $('#uvCanvas')
    if (!cv.clientWidth) return
    const w = (cv.width = cv.clientWidth),
      h = (cv.height = cv.clientHeight),
      c = cv.getContext('2d')
    let s = Math.max(32, Math.min(w, h) - 24),
      x = (w - s) / 2,
      y = (h - s) / 2
    for (let i = 0; i < 12; i++)
      for (let j = 0; j < 12; j++) {
        c.fillStyle = (i + j) % 2 ? '#45464c' : '#35363b'
        c.fillRect(x + (i * s) / 12, y + (j * s) / 12, s / 12 + 0.2, s / 12 + 0.2)
      }
    const o = this.a.item,
      e = this.a.view.entries.get(o?.id)
    if (!e?.model.isMesh) return
    const { uv, f } = o.mesh || toMesh(e.model.geometry)
    if (!uv) return
    c.lineWidth = 0.75
    c.strokeStyle = '#ffb453'
    c.beginPath()
    for (let i = 0; i < f.length; i += 3)
      for (let j = 0; j < 4; j++) {
        let k = 2 * f[i + (j % 3)]
        c[j ? 'lineTo' : 'moveTo'](offset[0] + x + s * uv[k], offset[1] + y + s * (1 - uv[k + 1]))
      }
    c.stroke()
  }
}
