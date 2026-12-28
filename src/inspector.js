import { I, b, opt, icons } from './icons.js'
import { $, $$, clamp, esc, round, clone, colorTest, fail } from './util.js'
import {
  jointsOf,
  bodies,
  behaviors,
  events,
  mats,
  animations,
  shapes,
  effects,
  primitives,
  lightTypes,
  artTypes,
  descendants,
} from './project.js'
import { clips } from './assets.js'
import { transform, readTransform } from './animate.js'

export function reparent(a, child, target) {
  const o = a.get(child)
  if (!o || o.locked || child === target || descendants(a.p.items, [child]).some((i) => i.id === target))
    fail('Não é possível mover para este nível.')
  const v = a.view,
    group = v.entries.get(child).group,
    parent = v.entries.get(target)?.group || v.root
  parent.attach(group)
  readTransform(group, o)
  if (a.flat) o.pos[2] = round(o.pos[2] - o.layer * 0.14)
  o.parent = target
}
const prettify = (t) => t.charAt(0).toUpperCase() + t.slice(1)
export class Inspector {
  constructor(ui) {
    this.ui = ui
    this.a = ui.a
    this.panel = $('#inspector')
    this.sections = {}
    this.panel.addEventListener(
      'toggle',
      (e) => {
        if (e.target.dataset.section) this.sections[e.target.dataset.section] = e.target.open
      },
      true,
    )
    this.panel.onchange = (e) =>
      this.a.safe(() => {
        const el = e.target
        if (el.dataset.prop) this.change(el)
        if (el.id === 'jointName') {
          this.joint = el.value
          this.render()
        }
        if (el.dataset.bone != null) this.changeJoint(el)
      })
    this.panel.oninput = (e) => {
      const f = e.target
      if (f.type === 'color' && f.dataset.prop === 'cor') {
        const e = this.a.view.entries.get(this.a.item?.id)
        if (e?.model.isMesh) {
          e.model.material.color.set(f.value)
          this.a.view.invalidate()
        }
      }
    }
    this.panel.onpointerdown = (e) => this.scrub(e)
  }
  rigControls(o) {
    const list = jointsOf(o)
    if (!list.length) return ''
    if (!list.includes(this.joint)) this.joint = list[0]
    const v = o.pose?.[this.joint] || [0, 0, 0]
    return (
      '<div class="prop"><span class="fieldLabel">Articulação</span><select id="jointName">' +
      opt(list, this.joint) +
      '</select></div>' +
      '<div class="prop vector"><span class="fieldLabel">Ângulo °</span><div class="group">' +
      v
        .map(
          (x, i) =>
            '<div class="axis ' +
            'xyz'[i] +
            '"><span>' +
            'XYZ'[i] +
            '</span><input type="number" aria-label="' +
            esc(this.joint) +
            ' ' +
            'XYZ'[i] +
            '" value="' +
            round(x, 2) +
            '" min="-360" max="360" step="1" data-bone="' +
            i +
            '"></div>',
        )
        .join('') +
      '</div></div>' +
      '<div class="groupBtn">' +
      b('jointReset', 'RotateCcw', 'Voltar a articulação ao movimento automático', 'Soltar') +
      b('jointRest', 'PersonStanding', 'Remover os ângulos manuais', 'Repouso') +
      b('addKey', 'DiamondPlus', 'Gravar a pose no quadro atual', 'Gravar pose', 'class="solid"') +
      '</div>'
    )
  }
  changeJoint(el) {
    const a = this.a,
      o = a.item
    if (!o || o.locked || !Number.isFinite(el.valueAsNumber)) {
      this.render()
      return
    }
    const v = clamp(el.valueAsNumber, -360, 360),
      joint = this.joint
    a.change('Pose • ' + joint, () => {
      o.pose ??= {}
      o.pose[joint] ??= [0, 0, 0]
      o.pose[joint][+el.dataset.bone] = v
    })
  }
  section(k, label, icon, info, html, initial = false) {
    return (
      '<details class="component" data-section="' +
      k +
      '" ' +
      ((this.sections[k] ?? initial) ? 'open' : '') +
      '><summary>' +
      I('ChevronDown') +
      I(icon) +
      '<span>' +
      esc(label) +
      '</span><span class="grow"></span><small>' +
      esc(info) +
      '</small></summary><div class="compBody">' +
      html +
      '</div></details>'
    )
  }
  field(k, label, options, min, max, step = 0.1) {
    const value = this.obj[k],
      key = esc(k),
      title = esc(label)
    let tag = 'data-prop="' + key + '" aria-label="' + title + '"',
      html
    if (Array.isArray(options))
      html =
        '<select ' +
        tag +
        '>' +
        opt(
          options.map((t) => (Array.isArray(t) ? t : [t, prettify(t)])),
          value,
        ) +
        '</select>'
    else if (typeof value === 'boolean')
      html = '<input type="checkbox" ' + tag + (value ? ' checked' : '') + '>'
    else if (options === 'color')
      html =
        '<div class="group"><input type="color" class="color" ' +
        tag +
        ' value="' +
        esc(value || '#ffb34d') +
        '"><input class="swatch" ' +
        tag +
        ' value="' +
        esc(value || '') +
        '" placeholder="Auto">' +
        (k === 'fxColor' ? b('fxReset', 'RotateCcw', 'Cor padrão') : '') +
        '</div>'
    else if (typeof value === 'number')
      html =
        '<input type="number" ' +
        tag +
        ' min="' +
        min +
        '" max="' +
        max +
        '" step="' +
        step +
        '" value="' +
        round(value) +
        '">'
    else html = '<input ' + tag + ' value="' + esc(value) + '" maxlength="100">'
    return (
      '<div class="prop"><div class="fieldLabel" title="' + title + '">' + title + '</div>' + html + '</div>'
    )
  }
  vector(k, label, axis = 'XYZ') {
    const v = this.obj[k],
      a = this.a,
      range =
        k === 'rot'
          ? [-99999, 99999, 1]
          : k === 'dim'
            ? [0.001, 9999, 0.1]
            : k === 'forma'
              ? [-40, 40, 0.05]
              : [-99999, 99999, 0.1]
    const idx = a.flat && k !== 'forma' ? (k === 'rot' ? [2] : [0, 1]) : [0, 1, 2]
    return (
      '<div class="prop vector"><span class="fieldLabel" title="' +
      esc(label) +
      '">' +
      esc(label) +
      '</span><div class="group">' +
      idx
        .map(
          (i) =>
            '<div class="axis ' +
            'xyz'[i] +
            '"><span data-scrub title="Arraste para ajustar">' +
            axis[i] +
            '</span><input type="number" aria-label="' +
            esc(label) +
            ' ' +
            axis[i] +
            '" data-prop="' +
            k +
            '" data-idx="' +
            i +
            '" min="' +
            range[0] +
            '" max="' +
            range[1] +
            '" step="' +
            range[2] +
            '" value="' +
            round(v[i], 3) +
            '"></div>',
        )
        .join('') +
      '</div></div>'
    )
  }
  render() {
    const a = this.a,
      p = a.p,
      sel = a.item,
      world = this.ui.right === 'world'
    const old = this.panel.scrollTop
    this.obj = world ? p.settings : sel
    const field = (...args) => this.field(...args),
      sec = (...args) => this.section(...args),
      num = (k, t, min, max, step) => field(k, t, null, min, max, step)
    if (world) {
      this.panel.innerHTML =
        '<div class="head">' +
        I('Globe', 24) +
        '<input class="name" value="' +
        esc(p.sceneName) +
        '" data-rename="scene" aria-label="Nome da cena">' +
        b('scenes', 'Layers', 'Gerenciar cenas') +
        '</div>' +
        sec(
          'gameplay',
          'Jogo',
          'Gamepad2',
          '',
          num('speed', 'Velocidade', 0, 150) +
            num('killY', 'Limite de queda', -100000, 100000) +
            num('jump', 'Salto', 0, 150) +
            num('gravity', 'Gravidade', 0, 250) +
            num('accel', 'Aceleração', 1, 500) +
            num('goal', 'Meta', 0, 9999, 1) +
            num('kick', 'Impulso inicial', 0, 100) +
            (a.flat ? field('style', 'Movimento', ['lateral', 'superior']) : '') +
            field('showHUD', 'Placar'),
          true,
        ) +
        sec(
          'environment',
          'Ambiente',
          'CloudSun',
          '',
          field('sky', 'Céu', 'color') +
            field('horizon', 'Horizonte', 'color') +
            num('haze', 'Névoa', 0, 20) +
            field('night', 'Modo noite') +
            num('sun', 'Sol', 0, 12) +
            num('ambient', 'Ambiente', 0, 12) +
            field('shadows', 'Sombras'),
          true,
        ) +
        sec(
          'camera',
          'Câmera do jogo',
          'Video',
          p.settings.cam,
          field('cam', 'Modo', ['seguir', 'fixa', 'câmera']) +
            num('distance', 'Distância', 0.3, 300) +
            (a.flat ? num('viewWidth', 'Largura mín.', 0, 1000) : '') +
            num('camX', 'Desvio X', -500, 500) +
            num('camY', 'Altura', -500, 500) +
            num('camZ', 'Centro Z', -500, 500) +
            num('fov', 'Campo visual', 10, 130, 1) +
            '<div class="miniNote">Em Câmera, a primeira câmera visível define o ponto de vista do jogo. Use “Adicionar” para criar uma.</div>',
          true,
        ) +
        sec(
          'audio',
          'Áudio',
          'AudioLines',
          '',
          field('music', 'Trilha', [
            ['', 'Sem música'],
            ...p.assets.filter((a) => a.type === 'audio').map((a) => [a.id, a.name]),
          ]) +
            num('volume', 'Geral', 0, 1, 0.05) +
            num('musicVolume', 'Música', 0, 1, 0.05) +
            num('sfxVolume', 'Efeitos', 0, 1, 0.05) +
            b('import', 'Import', 'Importar um arquivo de áudio', 'Importar áudio', 'class="solid"'),
          true,
        ) +
        sec(
          'timeline',
          'Animação',
          'Clapperboard',
          '',
          num('fps', 'Quadros / s', 1, 120, 1) + num('duration', 'Duração (s)', 0.1, 600, 0.5),
        ) +
        '<div class="tail">' +
        b('sceneCode', 'Braces', 'Editar o código da cena', 'Código da cena', 'class="solid"') +
        '</div>'
    } else if (!sel) {
      this.panel.innerHTML =
        '<div class="empty">' +
        I('MousePointer2', 23) +
        '<p>Selecione uma peça na cena<br>ou na Hierarquia.</p>' +
        b('addMenu', 'Plus', 'Criar peça', 'Adicionar objeto', 'class="solid"') +
        '</div>'
    } else {
      let o = sel,
        mesh = !lightTypes.includes(o.tipo),
        multi = a.selected.length > 1
      let html =
        '<div class="head"><div class="typeIcon">' +
        I(icons[o.tipo] || 'Box', 21) +
        '</div><input class="name" data-prop="nome" value="' +
        esc(o.nome) +
        '" aria-label="Nome do objeto" maxlength="100">' +
        b('lock:' + o.id, o.locked ? 'Lock' : 'LockOpen', o.locked ? 'Desbloquear' : 'Bloquear') +
        '</div>' +
        '<div class="meta"><input data-prop="visible" type="checkbox" aria-label="Visível" ' +
        (o.visible ? 'checked' : '') +
        '><span>' +
        esc(shapes[o.tipo]) +
        '</span><i class="sep"></i>Tag<input data-prop="tag" value="' +
        esc(o.tag) +
        '" aria-label="Tag" placeholder="Sem tag">' +
        (a.flat
          ? '<span>Ordem</span><input type="number" data-prop="layer" min="-100" max="100" step="1" value="' +
            o.layer +
            '" style="width:44px">'
          : '') +
        '</div>'
      if (multi)
        html +=
          '<div class="miniNote" style="padding:0 10px 8px">' +
          a.selected.length +
          ' selecionados. O Inspetor altera a última peça. As alças atuam no conjunto.</div>'
      html += sec(
        'transform',
        'Transformação',
        'Move3d',
        o.parent ? 'Local' : 'Global',
        this.vector('pos', 'Posição') +
          this.vector('rot', 'Rotação') +
          this.vector('dim', 'Escala') +
          '<div class="groupBtn">' +
          b('resetTransform', 'RotateCcw', 'Redefinir posição, ângulos e dimensões', 'Redefinir') +
          b('ground', 'BringToFront', 'Apoiar na altura zero', 'Ao chão') +
          b('focus', 'Focus', 'Enquadrar a seleção • F', 'Focar') +
          '</div>',
        true,
      )
      if (o.tipo === 'luz')
        html += sec(
          'light',
          'Iluminação',
          'Sun',
          '',
          field('lightType', 'Tipo', ['ponto', 'sol']) +
            field('cor', 'Luz', 'color') +
            num('power', 'Potência', 0, 1000) +
            num('range', 'Alcance', 0, 500),
          true,
        )
      if (o.tipo === 'câmera')
        html += sec(
          'cam',
          'Câmera',
          'Video',
          '',
          num('camFov', 'Campo visual', 10, 130) +
            b('useCamera', 'Video', 'Usar câmera no jogo', 'Usar no jogo', 'class="solid"') +
            b('alignCamera', 'Scan', 'Alinhar com o visor atual', 'Alinhar ao visor', 'class="solid"'),
          true,
        )
      if (mesh) {
        let geo =
          primitives.includes(o.tipo) && !o.mesh
            ? this.vector('forma', 'Forma', 'TIC') +
              '<div class="miniNote">T • topo &nbsp; I • inclinação &nbsp; C • curva</div>' +
              num('segments', 'Segmentos', 3, 128, 1) +
              (['cubo', 'prisma', 'estrela', 'hexágono', 'engrenagem'].includes(o.tipo)
                ? num('bevel', 'Chanfro', 0, 0.47, 0.01)
                : '')
            : ''
        if (o.tipo === 'terreno' && !o.mesh)
          geo +=
            num('height', 'Elevação', 0.01, 4) +
            num('freq', 'Frequência', 0.3, 25) +
            num('seed', 'Semente', 0, 100000, 1)
        if (o.tipo === 'texto') geo += field('text', 'Texto')
        if (o.tipo === 'sprite')
          geo +=
            num('cols', 'Colunas', 1, 128, 1) +
            num('rows', 'Linhas', 1, 128, 1) +
            num('spriteFPS', 'Quadros/s', 1, 120, 1) +
            b('pixels:edit', 'Pencil', 'Editar folha de pixels', 'Editar sprite', 'class="solid"')
        if (!artTypes.includes(o.tipo) && o.tipo !== 'modelo') geo += field('smooth', 'Suavizar')
        geo +=
          '<div class="groupBtn">' +
          b('meshEdit', 'Waypoints', 'Editar vértices, arestas e faces', 'Editar malha', 'class="solid"') +
          b('meshSculpt', 'Brush', 'Escultura', 'Esculpir', 'class="solid"') +
          '</div>'
        html += sec(
          'shape',
          'Geometria',
          'Box',
          o.mesh ? o.mesh.v.length / 3 + ' vtx • ' + o.mesh.f.length / 3 + ' tri' : shapes[o.tipo],
          geo,
          a.workspace === 'modelo',
        )
        let art = artTypes.includes(o.tipo) || o.tipo === 'plataforma'
        let material = field('cor', art ? 'Paleta' : 'Cor base', 'color')
        if (!art && o.tipo !== 'modelo') {
          material +=
            field('mat', 'Superfície', mats) +
            field('tex', 'Textura', [
              ['', 'Automática'],
              ...p.assets.filter((a) => a.type === 'image').map((a) => [a.id, a.name]),
            ])
          if (!['texto', 'sprite'].includes(o.tipo))
            material += b(
              'pixels:texture',
              'Paintbrush',
              'Pintura de textura e UV',
              'Pintar textura',
              'class="solid"',
            )
          if (!a.flat && !['texto', 'sprite'].includes(o.tipo))
            material += b(
              'graphEdit',
              'Blend',
              'Editar nós de cor e superfície',
              'Grafo de material',
              'class="solid"',
            )
          if (o.tex || o.matGraph || o.mat !== 'liso') material += num('tiling', 'Repetição', 0.1, 200)
          if (!a.flat)
            material +=
              num('rough', 'Rugosidade', 0, 1, 0.05) +
              num('metal', 'Metálico', 0, 1, 0.05) +
              num('glow', 'Emissão', 0, 12, 0.1)
        }
        if (art) {
          material += '<p class="miniNote">Paleta por vértice. Sem textura ou padrão de superfície.</p>'
          if (!a.flat)
            material +=
              num('rough', 'Rugosidade', 0, 1, 0.05) +
              num('metal', 'Metálico', 0, 1, 0.05) +
              num('glow', 'Emissão', 0, 12, 0.1) +
              field('smooth', 'Suavizar')
        }
        material += num('alpha', 'Opacidade', 0, 1, 0.05)
        if (!a.flat) material += field('shadow', 'Sombra')
        material +=
          '<div class="groupBtn">' +
          b('materialSave', 'Save', 'Salvar na biblioteca', 'Salvar material') +
          b('materials', 'Palette', 'Ver materiais', 'Biblioteca') +
          '</div>'
        html += sec('material', 'Material', 'Blend', art ? 'Paleta' : o.mat, material, true)
        let body = field('fisica', 'Corpo', bodies)
        if (o.fisica !== 'visual')
          body +=
            field('collider', 'Colisor', [
              'auto',
              'caixa',
              'esfera',
              'cápsula',
              'cilindro',
              'cone',
              'convexo',
              'malha',
            ]) +
            num('atrito', 'Atrito', 0, 4, 0.05) +
            num('quique', 'Restituição', 0, 1, 0.05)
        if (['livre', 'jogador'].includes(o.fisica)) {
          body +=
            num('massa', 'Massa (kg)', 0.01, 10000) +
            num('gravity', 'Gravidade ×', -10, 100) +
            num('damping', 'Arrasto', 0, 40) +
            field('fixRot', 'Fixar rotação') +
            field('joint', 'Vincular a', [
              ['', 'Sem junta'],
              ...p.items
                .filter((n) => n !== o && !lightTypes.includes(n.tipo) && n.fisica !== 'visual')
                .map((n) => [n.id, n.nome]),
            ])
          if (o.joint)
            body +=
              field('link', 'Junta', ['corda', 'mola']) +
              num('length', 'Comprimento', 0.05, 300) +
              this.vector('anchor', 'Âncora') +
              this.vector('remoteAnchor', 'Outra ponta') +
              (o.link === 'mola'
                ? num('stiffness', 'Rigidez', 0, 10000) + num('springDamping', 'Amortecimento', 0, 1000)
                : '')
          if (o.fisica === 'jogador')
            body += b(
              'world',
              'Gamepad2',
              'Alterar movimento e física',
              'Configurar jogador',
              'class="solid"',
            )
        }
        html += sec('physics', 'Física', 'Cuboid', o.fisica, body)
        let nav = field('navMode', 'Ação', behaviors)
        if (o.navMode !== 'nenhum') {
          nav += num('navSpeed', 'Velocidade', 0, 80)
          if (o.navMode !== 'patrulhar') {
            nav +=
              field('navTarget', 'Alvo', [
                ['', 'Jogador'],
                ...p.items.filter((n) => n.id !== o.id).map((n) => [n.id, n.nome]),
              ]) + num('navRange', 'Alcance', 0, 10000)
            if (o.navMode === 'seguir') nav += num('navStop', 'Distância', 0, 100)
            nav += '<div class="miniNote">Alcance em metros. Use zero para seguir sem limite.</div>'
          }
          if (o.navMode === 'patrulhar' || o.navMode === 'vigiar') {
            nav +=
              '<div class="miniNote">Pontos em relação ao início da patrulha. O último trecho retorna à origem.</div>' +
              this.vector('navOffset', 'Destino')
            nav +=
              '<div class="groupBtn">' +
              b('navPoint', 'Plus', 'Acrescentar destino à rota', 'Adicionar ponto', 'class="solid"') +
              (o.navPath.length ? b('navClear', 'RotateCcw', 'Usar só o destino', 'Redefinir') : '') +
              '</div>'
            nav += o.navPath
              .map(
                (v, i) =>
                  '<div class="prop"><span class="fieldLabel">Ponto ' +
                  (i + 1) +
                  '</span><div class="group"><span class="grow">' +
                  v
                    .slice(0, a.flat ? 2 : 3)
                    .map((x) => round(x, 2))
                    .join(' · ') +
                  '</span>' +
                  b('navRemove:' + i, 'X', 'Remover ponto') +
                  '</div></div>',
              )
              .join('')
          }
          if (a.flat && a.settings.style === 'lateral')
            nav +=
              '<div class="miniNote">Na vista lateral, o personagem se desloca no eixo X e tenta saltar obstáculos.</div>'
          if (o.acao === 'perigo')
            nav +=
              '<div class="miniNote">Ao tocar neste personagem, o jogador volta ao ponto de retorno.</div>'
        }
        html += sec('agent', 'IA de personagem', 'Bot', o.navMode === 'nenhum' ? '' : o.navMode, nav)
        html += sec(
          'event',
          'Eventos',
          'Zap',
          o.acao,
          field('acao', 'Ao tocar', events) +
            (['coletar', 'impulso'].includes(o.acao) ? num('valor', 'Valor', 0, 1000) : '') +
            (o.acao === 'próxima cena'
              ? field('destination', 'Cena', [['', 'Próxima'], ...p.scenes.map((s) => [s.id, s.name])])
              : ''),
        )
      }
      let fx = field('efeito', 'Emissor', effects)
      if (o.efeito !== 'nenhum') {
        fx +=
          num('intensidade', 'Partículas', 1, 2000, 1) +
          num('fxSize', 'Tamanho', 0.01, 50) +
          num('fxWidth', 'Dispersão', 0.01, 50) +
          num('fxSpeed', 'Velocidade', 0.01, 20) +
          num('fxLife', 'Duração ×', 0.01, 30) +
          this.vector('fxWind', 'Vento') +
          num('fxGravity', 'Gravidade', -100, 100, 0.1) +
          num('fxEndSize', 'Tamanho final ×', 0, 10, 0.05) +
          field('fxColor', 'Cor', 'color') +
          this.vector('fxOffset', 'Desvio')
      }
      html += sec('fx', 'Partículas', 'Sparkles', o.efeito, fx, o.tipo === 'emissor')
      let animation =
        field('anim', 'Movimento', animations) +
        num('rate', 'Velocidade', 0, 20) +
        field('loop', 'Repetir') +
        field('slerp', 'Rotação esférica') +
        field('easing', 'Curva', [
          [0, 'Linear'],
          [1, 'Suave'],
          [2, 'Constante'],
          [3, 'Acelerar'],
          [4, 'Desacelerar'],
        ])
      if (clips(o).length) animation += field('clip', 'Clipe', [['', 'Nenhum'], ...clips(o)])
      animation += this.rigControls(o)
      animation += b('space:animar', 'Clapperboard', 'Linha do tempo', 'Animar', 'class="solid"')
      html += sec(
        'animation',
        'Animação',
        'Clapperboard',
        o.keys.length ? o.keys.length + ' chaves' : o.anim,
        animation,
        a.workspace === 'animar',
      )
      const skip = new Set(descendants(p.items, [o.id]).map((n) => n.id))
      html += sec(
        'hier',
        'Hierarquia',
        'GitBranch',
        a.get(o.parent)?.nome || 'Raiz',
        field('parent', 'Pai', [
          ['', 'Raiz da cena'],
          ...p.items.filter((n) => !skip.has(n.id)).map((n) => [n.id, n.nome]),
        ]),
      )
      html += sec(
        'script',
        'Script',
        'FileCode2',
        o.script.trim() ? o.script.split('\n').length + ' linhas' : '',
        b('objectCode', 'Braces', 'Editar script JS', 'Editar código', 'class="solid"') +
          b('scriptSave', 'Save', 'Salvar script na biblioteca', 'Salvar script', 'class="solid"'),
      )
      html +=
        '<div class="tail">' +
        b(
          'components',
          'Plus',
          'Adicionar ou configurar componente',
          'Adicionar componente',
          'class="solid"',
        ) +
        b('duplicate', 'Copy', 'Duplicar • Ctrl D') +
        b('delete', 'Trash2', 'Excluir • Del') +
        '</div>'
      this.panel.innerHTML = html
      if (o.locked)
        $$('[data-prop],[data-bone]', this.panel).forEach((el) => {
          if (el.dataset.prop !== 'visible') el.disabled = true
        })
    }
    let rename = $('[data-rename]', this.panel)
    if (rename)
      rename.onchange = () =>
        a.safe(() => a.change('Cena renomeada', (p) => (p.sceneName = rename.value.trim() || p.sceneName)))
    this.panel.scrollTop = old
  }
  change(f) {
    const a = this.a,
      k = f.dataset.prop,
      i = f.dataset.idx
    const world = this.ui.right === 'world'
    const data = world ? a.settings : a.item
    let v = f.type === 'checkbox' ? f.checked : f.value
    if (f.type === 'number') {
      if (!Number.isFinite(f.valueAsNumber)) {
        this.render()
        return
      }
      v = clamp(f.valueAsNumber, Number(f.min), Number(f.max))
      if (f.step === '1') v = Math.round(v)
    }
    if (k === 'easing') v = Number(v)
    if (['cor', 'fxColor', 'sky', 'horizon'].includes(k) && !colorTest(v)) {
      this.render()
      fail('Use uma cor #RRGGBB.')
    }
    if (k === 'nome' && !v.trim()) {
      this.render()
      return
    }
    if (Object.is(i === undefined ? data[k] : data[k][+i], v)) return
    a.change(
      'Propriedade atualizada',
      () => {
        if (k === 'parent') {
          reparent(a, a.item.id, v)
          return
        }
        if (i !== undefined) data[k][+i] = v
        else data[k] = v
        if (k === 'navMode' && v !== 'nenhum') {
          data.fisica = 'livre'
          data.fixRot = true
        }
        if (k === 'fisica' && v !== 'livre') data.navMode = 'nenhum'
        if (k === 'fisica' && v === 'jogador')
          for (let o of a.p.items) if (o !== data && o.fisica === 'jogador') o.fisica = 'fixo'
        if (k === 'efeito' && v !== 'nenhum' && !data.intensidade) data.intensidade = 90
      },
      { quiet: true },
    )
  }
  scrub(e) {
    const span = e.target.closest('[data-scrub]')
    if (!span || !this.a.editing) return
    const input = span.nextElementSibling
    if (input.disabled) return
    let start = e.clientX,
      v = +input.value
    e.preventDefault()
    span.setPointerCapture(e.pointerId)
    span.onpointermove = (evt) => {
      let value =
        v + (evt.clientX - start) * (evt.shiftKey ? 0.001 : input.dataset.prop === 'rot' ? 0.49 : 0.021)
      input.value = round(clamp(value, +input.min, +input.max), 3)
      const data = clone(this.a.item)
      data[input.dataset.prop][+input.dataset.idx] = +input.value
      if (input.dataset.prop !== 'forma') {
        const group = this.a.view.entries.get(data.id).group
        transform(group, data)
        this.a.view.updateSelection()
        input.value = round(clamp(value, +input.min, +input.max), 3)
      }
    }
    span.onpointerup = () => {
      span.onpointermove = null
      this.a.safe(() => this.change(input))
    }
    span.onpointercancel = () => {
      span.onpointermove = null
      this.a.view.sync()
      this.render()
    }
  }
  sync() {
    const o = this.a.item
    if (!o || this.ui.right !== 'inspect') return
    for (let el of $$('input[data-idx]', this.panel))
      if (document.activeElement !== el) el.value = round(o[el.dataset.prop][+el.dataset.idx], 3)
  }
}
