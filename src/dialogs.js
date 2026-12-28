import { RELEASE } from './version.js'
import { I, b, icons, opt, logo } from './icons.js'
import { $, $$, esc, fail, clone, id, bytes } from './util.js'
import {
  add,
  piece,
  shapes,
  flatTypes,
  artTypes,
  primitives,
  lightTypes,
  migrate,
  validate,
  nextScene,
  switchScene,
} from './project.js'
import { queryDB } from './state.js'
import { buildScene } from './gallery.js'
import { deliver } from './delivery.js'
import { snippets } from './scripts.js'

const menus = {
  file: [
    ['new', 'Novo projeto', 'FilePlus2', 'Ctrl Alt N'],
    ['open', 'Abrir projeto', 'FolderOpen', 'Ctrl O'],
    ['save', 'Salvar no navegador', 'Save', 'Ctrl S'],
    ['deliver:json', 'Baixar projeto JSON', 'FileJson', 'Ctrl Shift S'],
    ['saveAs', 'Salvar cópia como…', 'Copy'],
    ['rename', 'Renomear projeto', 'PenLine'],
    null,
    ['scenes', 'Gerenciar cenas', 'Clapperboard'],
    ['import', 'Importar recurso…', 'Import'],
    ['export', 'Exportar…', 'Upload'],
  ],
  edit: [
    ['undo', 'Desfazer', 'Undo2', 'Ctrl Z'],
    ['redo', 'Refazer', 'Redo2', 'Ctrl Y'],
    null,
    ['copy', 'Copiar', 'Copy', 'Ctrl C'],
    ['paste', 'Colar', 'Files', 'Ctrl V'],
    ['duplicate', 'Duplicar', 'Copy', 'Ctrl D'],
    ['delete', 'Excluir', 'Trash2', 'Del'],
    null,
    ['selectAll', 'Selecionar tudo', 'BoxSelect', 'Ctrl A'],
    ['focus', 'Focar seleção', 'Focus', 'F'],
    ['frame', 'Enquadrar tudo', 'Scan', 'Shift F'],
  ],
  object: [
    ['addMenu', 'Adicionar objeto', 'Plus', 'Shift A'],
    ['insert:grupo', 'Criar grupo vazio', 'FolderPlus'],
    ['group', 'Agrupar seleção', 'Group', 'Ctrl G'],
    ['ungroup', 'Desagrupar', 'Ungroup', 'Ctrl Shift G'],
    ['prefab', 'Salvar como prefab', 'PackagePlus'],
    null,
    ['meshEdit', 'Editar malha', 'Waypoints', 'Tab'],
    ['meshSculpt', 'Esculpir', 'Brush'],
    ['materials', 'Aplicar materiais', 'Blend'],
    ['effects', 'Adicionar efeitos', 'Flame'],
    ['objectCode', 'Adicionar script', 'Braces'],
  ],
  window: [
    ['picture', 'Prévia do jogo', 'MonitorPlay'],
    ['showLeft', 'Hierarquia', 'PanelLeft'],
    ['showRight', 'Inspetor', 'PanelRight'],
    ['smallDock', 'Painel inferior', 'PanelBottom'],
    null,
    ['tab:assets', 'Projeto', 'FolderOpen'],
    ['tab:console', 'Console', 'Terminal'],
    ['space:animar', 'Animação', 'Clapperboard'],
    ['space:codigo', 'Código', 'Braces'],
    ['openChat', 'Assistente', 'MessagesSquare'],
    ['pixels', 'Editor de sprites', 'Paintbrush'],
    ['uv', 'Editor UV', 'Grid2x2'],
    ['big', 'Ampliar o visor', 'Maximize', 'Shift Espaço'],
    ['resetLayout', 'Restaurar layout', 'RotateCcw'],
  ],
  help: [
    ['shortcuts', 'Atalhos e controles', 'Keyboard'],
    ['manual', 'Como usar o Atom', 'BookOpen'],
    ['link', 'Automação por código', 'Plug'],
    ['about', 'Sobre o Atom', 'Info'],
  ],
  item: [
    ['focus', 'Focar seleção', 'Focus', 'F'],
    ['renameItem', 'Renomear', 'Pencil', 'F2'],
    ['duplicate', 'Duplicar', 'Copy', 'Ctrl D'],
    ['group', 'Agrupar', 'Group', 'Ctrl G'],
    ['ungroup', 'Desagrupar', 'Ungroup'],
    ['prefab', 'Criar prefab', 'PackagePlus'],
    null,
    ['objectCode', 'Editar script', 'Braces'],
    ['meshEdit', 'Editar malha', 'Waypoints'],
    ['meshSculpt', 'Esculpir', 'Brush'],
    ['ground', 'Ao chão', 'BringToFront'],
    ['exportSelection', 'Exportar seleção', 'Upload'],
    null,
    ['delete', 'Excluir', 'Trash2', 'Del'],
  ],
  shader: [
    ['style:material', 'Material', 'Blend'],
    ['style:argila', 'Argila', 'Circle'],
    ['style:arame', 'Aramado', 'Waypoints'],
    null,
    'Qualidade do visor',
    ['quality:rápida', 'Leve • sem sombras', 'Cpu'],
    ['quality:média', 'Equilibrada', 'Monitor'],
    ['quality:alta', 'Alta', 'Sun'],
  ],
  sections: [
    ['reveal:transform', 'Transformação', 'Move3d'],
    ['reveal:shape', 'Geometria', 'Box'],
    ['reveal:material', 'Material', 'Blend'],
    ['reveal:physics', 'Corpo e colisor', 'Cuboid'],
    ['reveal:agent', 'IA de personagem', 'Bot'],
    ['reveal:event', 'Evento de contato', 'Zap'],
    ['reveal:fx', 'Partículas', 'Sparkles'],
    ['reveal:animation', 'Animação', 'Clapperboard'],
    ['objectCode', 'Script JavaScript', 'Braces'],
  ],
  boolean: [
    ['mod:unir', 'Juntar malhas', 'Merge'],
    ['mod:somar', 'União booleana', 'Combine'],
    ['mod:cortar', 'Subtrair da primeira', 'Scissors'],
    ['mod:interseção', 'Interseção', 'Blend'],
  ],
  model: [
    ['mod:subdividir', 'Subdividir', 'Grid2x2'],
    ['mod:loop', 'Subdivisão Loop', 'Grid2x2'],
    ['mod:taubin', 'Suavização Taubin', 'Blend'],
    ['mod:suavizar', 'Suavizar vértices', 'Blend'],
    ['mod:soldar', 'Soldar coincidentes', 'Merge'],
    ['mod:espelhar', 'Inverter em X', 'FlipHorizontal'],
    ['mirrorY', 'Inverter em Y', 'FlipVertical'],
    ['mirrorZ', 'Inverter em Z', 'FlipVertical'],
    ['bool', 'Operações entre sólidos', 'Combine'],
    null,
    ['uv', 'Mapeamento UV', 'Grid2x2'],
  ],
  quick: [
    ['say:cubo azul', 'Cubo azul', 'Box'],
    ['say:esfera verde', 'Esfera verde', 'Circle'],
    ['say:triângulo', 'Triângulo', 'Triangle'],
    ['say:ajuda', 'Mais exemplos', 'CircleHelp'],
  ],
}
function cards(items) {
  return (
    '<div class="cards">' +
    items
      .map(
        ([act, t, icon, description]) =>
          '<button data-act="' +
          esc(act) +
          '">' +
          I(icon, 24) +
          '<strong>' +
          esc(t) +
          '</strong><small>' +
          esc(description) +
          '</small></button>',
      )
      .join('') +
    '</div>'
  )
}
const nameInput = (label) =>
  '<div class="prop"><span>Nome</span><input id="renameValue" maxlength="98" value="' +
  esc(label) +
  '"></div>'
export class Dialogs {
  constructor(ui) {
    this.ui = ui
    this.a = ui.a
    this.box = $('#modal')
    this.popupEl = $('#popup')
    document.addEventListener(
      'pointerdown',
      (e) => {
        if (!e.target.closest('#popup, [data-act^="menu:"]')) this.hideMenu()
      },
      true,
    )
    this.box.addEventListener('click', (e) => {
      if (e.target === this.box) {
        let r = this.box.getBoundingClientRect()
        if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)
          this.box.close()
      }
    })
    this.box.onclose = () => {
      this.confirmFn = null
      this.ui.a.view.invalidate()
    }
    this.box.onkeydown = (e) => {
      if (e.key === 'Enter' && e.target.id === 'renameValue') {
        e.preventDefault()
        $('#confirmButton')?.click()
      }
    }
  }
  modal(title, html, action, fn) {
    const box = this.box
    this.hideMenu()
    $('#modalTitle').textContent = title
    $('#warning').textContent = ''
    $('#modalContent').innerHTML =
      html +
      (action
        ? '<div class="groupBtn"><div class="grow"></div>' +
          b('close', null, 'Cancelar', 'Cancelar') +
          b('confirm', 'Check', action, action, 'class="primary" id="confirmButton"') +
          '</div>'
        : '')
    this.confirmFn = fn
    if (!box.open) box.showModal()
    box.scrollTop = 0
    let f = $('#renameValue')
    if (f) {
      f.focus()
      f.select()
    }
  }
  async confirm() {
    const btn = $('#confirmButton')
    if (btn) btn.disabled = true
    try {
      if ((await this.confirmFn?.()) !== false) this.close()
    } finally {
      if (btn) btn.disabled = false
    }
  }
  close() {
    if (this.box.open) this.box.close()
  }
  popup(target, list) {
    const menu = this.popupEl
    if (!Array.isArray(list)) list = menus[list]
    if (!list) return
    const r = target?.getBoundingClientRect?.()
    menu.innerHTML = list
      .map((t) => {
        if (!t) return '<hr>'
        if (typeof t === 'string') return '<small>' + esc(t) + '</small>'
        return (
          '<button data-act="' +
          esc(t[0]) +
          '">' +
          I(t[2] || 'Box', 14) +
          '<span>' +
          esc(t[1]) +
          '</span>' +
          (t[3] ? '<kbd>' + esc(t[3]) + '</kbd>' : '') +
          '</button>'
        )
      })
      .join('')
    menu.hidden = false
    menu.scrollTop = 0
    let x = r?.left ?? target?.clientX ?? innerWidth * 0.42,
      y = r?.bottom ?? target?.clientY ?? innerHeight * 0.25
    menu.style.left = Math.max(3, Math.min(innerWidth - menu.offsetWidth - 5, x)) + 'px'
    menu.style.top = Math.max(3, Math.min(innerHeight - menu.offsetHeight - 6, y + 3)) + 'px'
  }
  hideMenu() {
    this.popupEl.hidden = true
  }
  menuAdd(el, catalog = false) {
    const a = this.a,
      list = ['Cena', ...lightTypes.map((k) => ['insert:' + k, shapes[k], icons[k]]), null]
    list.push(
      a.flat ? '2D' : 'Malhas',
      ...(a.flat ? flatTypes : primitives).map((t) => ['insert:' + t, shapes[t], icons[t]]),
    )
    list.push(
      null,
      'Modelos prontos',
      ...artTypes
        .filter((t) => !a.flat || !flatTypes.includes(t))
        .map((t) => ['insert:' + t, shapes[t], icons[t]]),
    )
    this.popup(el, list)
  }
  newProject() {
    this.modal(
      'Novo projeto',
      '<p>O Atom guarda o projeto atual na biblioteca local antes de abrir outro.</p>' +
        cards([
          ['newMode:3D', 'Jogo 3D', 'Box', 'Cena vazia para criar seu jogo'],
          ['newMode:2D', 'Jogo 2D', 'Layers', 'Sprites e mapa de blocos'],
          ['newMode:studio', 'Modelagem 3D', 'Waypoints', 'Oficina com cubo editável'],
          ['newMode:island', 'Vale dos Cristais', 'TreePine', 'Exemplo 3D jogável'],
          ['newMode:side', 'Caminho das Nuvens', 'CloudSun', 'Plataforma 2D jogável'],
          ['newMode:maze', 'Jardim das Lanternas', 'Flower2', 'Vista superior 2D e patrulhas'],
          ['newMode:fox', 'Estudo de raposa', 'Cat', 'Modelo articulado'],
        ]),
    )
  }
  templatePrompt(p) {
    this.modal(
      'Criar projeto',
      nameInput(p.title) + '<p>' + esc(p.mode) + ' • ' + p.items.length + ' objetos iniciais.</p>',
      'Criar e abrir',
      async () => {
        p.title = $('#renameValue').value.trim() || p.title
        await this.ui.open(p)
      },
    )
  }
  async openDialog() {
    let items = []
    try {
      items = (await queryDB()).sort((a, b) => b.updated - a.updated)
    } catch {}
    this.modal(
      'Abrir projeto',
      '<div class="groupBtn">' +
        b('chooseProject', 'FolderOpen', 'Abrir arquivo', 'Abrir arquivo JSON', 'class="solid"') +
        b('loadImport', 'Import', 'Mesclar recursos', 'Incorporar à cena atual', 'class="solid"') +
        '</div><h3>Projetos deste navegador</h3>' +
        (items
          .map(
            (p) =>
              '<button class="recent" data-act="recent:' +
              p.id +
              '">' +
              I(p.mode === '2D' ? 'Layers' : 'Box') +
              '<span>' +
              esc(p.title) +
              '</span><small>' +
              esc(p.mode) +
              ' · ' +
              p.count +
              ' objetos · ' +
              new Date(p.updated).toLocaleDateString('pt-BR') +
              '</small></button>',
          )
          .join('') || '<p>Salve um projeto para encontrá-lo aqui.</p>'),
    )
  }
  scenes() {
    const p = this.a.p
    this.modal(
      'Cenas do projeto',
      '<p>Atual • ' +
        esc(p.sceneName) +
        '</p><div class="groupBtn">' +
        b('newScene', 'Plus', 'Nova cena', 'Nova cena', 'class="primary"') +
        b('cloneScene', 'Copy', 'Duplicar', 'Duplicar cena', 'class="solid"') +
        b('sceneRename', 'PenLine', 'Renomear', 'Renomear', 'class="solid"') +
        '</div><h3>Outras cenas</h3>' +
        (p.scenes
          .map(
            (s) =>
              '<div class="flex"><button class="recent" data-act="switch:' +
              s.id +
              '">' +
              I('Clapperboard') +
              '<span>' +
              esc(s.name) +
              '</span><small>' +
              s.items.length +
              ' objetos</small></button>' +
              b('deleteScene:' + s.id, 'Trash2', 'Excluir cena') +
              '</div>',
          )
          .join('') || '<p>Crie uma segunda cena para definir transições em Eventos ou por código.</p>'),
    )
  }
  rename(which, key) {
    let a = this.a,
      obj = which === 'item' ? a.item : which === 'asset' ? a.p.assets.find((e) => e.id === key) : a.p
    if (!obj) fail('Selecione um objeto.')
    const prop =
      which === 'item' ? 'nome' : which === 'asset' ? 'name' : which === 'scene' ? 'sceneName' : 'title'
    this.modal(
      which === 'copy' ? 'Salvar cópia' : 'Renomear',
      nameInput(obj[prop] + (which === 'copy' ? ' • cópia' : '')),
      'Salvar',
      async () => {
        const value = $('#renameValue').value.trim()
        if (!value) fail('Digite um nome.')
        if (which === 'copy') await this.ui.open({ ...clone(a.p), title: value })
        else a.change('Nome atualizado', () => (obj[prop] = value))
      },
    )
  }
  export(selected = false) {
    this.modal(
      'Exportar',
      '<div class="prop"><span>Incluir no modelo</span><select id="scope">' +
        opt(
          [
            ['all', 'Toda a cena'],
            ['selection', 'Somente seleção'],
          ],
          selected ? 'selection' : 'all',
        ) +
        '</select></div><h3>Modelos e imagens</h3>' +
        cards([
          ['deliver:glb', 'glTF binário', 'Package', 'GLB • materiais e chaves'],
          ['deliver:wedges', 'Roblox com prismas', 'Triangle', 'Rojo • inclui cunhas'],
          ['deliver:rojo', 'Roblox Studio', 'Box', 'Rojo • peças estáticas'],
          ['deliver:obj', 'Wavefront', 'Box', 'OBJ • geometria estática'],
          ['deliver:stl', 'Malha STL', 'Pyramid', 'Triângulos em binário'],
          ['deliver:png', 'Imagem PNG', 'Image', 'Conteúdo do canvas'],
          ['deliver:json', 'Projeto Atom', 'FileJson', 'JSON completo e editável'],
        ]) +
        '<h3>Jogo completo</h3>' +
        cards([
          ['deliver:html', 'Página offline', 'Globe', 'HTML independente'],
          ['deliver:zip', 'Pacote web', 'Archive', 'ZIP com index.html'],
          ['deliver:exe', 'Windows x64', 'MonitorPlay', 'EXE • abre no navegador'],
        ]) +
        '<p style="margin-top:12px">Rojo converte cubos, esferas, círculos e cilindros em peças ancoradas. Consulte report.json para ver omissões. O lançador do Windows é local, sem assinatura. Ele grava o HTML incorporado na pasta temporária e abre o navegador padrão. Modelos GLB não incluem código, partículas ou simulação física.</p>',
    )
  }
  link() {
    this.modal(
      'Conectar ferramentas • Atom ' + RELEASE,
      '<p>O projeto fica no computador. Um agente autorizado a usar esta página pode acessar <code>window.atom</code>. O texto abaixo também pode ser copiado, alterado e carregado como um projeto separado.</p>' +
        '<pre>atom.command("cubo azul; círculo")\natom.batch([{op:"add", tipo:"esfera", props:{pos:[0,4,0],fisica:"livre"}}])\nawait atom.download("glb")</pre>' +
        '<textarea id="jsonProject" spellcheck="false" aria-label="JSON do projeto" style="height:25vh"></textarea><div class="groupBtn">' +
        b('copyJson', 'Copy', 'Copiar projeto', 'Copiar JSON', 'class="solid"') +
        b('deliver:json', 'FileJson', 'Salvar arquivo', 'Baixar arquivo', 'class="solid"') +
        b('aiPrefs', 'Plug', 'Formas 3D', 'Formas 3D', 'class="solid"') +
        '</div>',
      'Abrir cópia',
      async () => {
        await this.ui.open(JSON.parse($('#jsonProject').value))
      },
    )
    $('#jsonProject').value = JSON.stringify(this.a.p, null, 2)
  }
  aiPrefs() {
    this.modal(
      'Formas 3D',
      '<p>O assistente usa uma lista fechada de formas e cores. Experimente cubo azul, triângulo, retângulo ou círculo. Não há envio de dados. Para automação externa consulte AUTOMATION.md.</p>',
    )
  }
  shortcuts() {
    this.modal(
      'Controles do Atom',
      '<table>' +
        [
          ['Arraste na peça', 'Mover no plano do chão (3D) ou na tela (2D)'],
          ['Arraste nas setas', 'Mover em um único eixo'],
          ['Shift ao arrastar', 'Mover verticalmente após iniciar o arraste'],
          ['Alt + arraste', 'Orbitar em 3D'],
          ['Botão do meio', 'Deslocar a câmera'],
          ['W · E · R', 'Mover, girar, escalar no modo Objeto'],
          ['F / Shift F', 'Focar seleção ou enquadrar tudo'],
          ['Ctrl + arraste', 'Encaixar na grade'],
          ['Shift + clique', 'Seleção múltipla no visor'],
          ['Ctrl + clique', 'Seleção múltipla na Hierarquia'],
          ['Shift A', 'Adicionar'],
          ['Ctrl D · Del', 'Duplicar, excluir'],
          ['Tab', 'Alternar entre objeto e malha'],
          ['1 · 2 · 3', 'Vértice, aresta, face em Editar'],
          ['E · I', 'Extrudar, inserir contorno no modo Editar'],
          ['Ctrl / Shift no pincel', 'Inverter ou suavizar em Esculpir'],
          ['I', 'Gravar chave em objeto'],
          ['Ctrl Z / Ctrl Y', 'Desfazer ou refazer'],
          ['Ctrl S', 'Salvar projeto neste navegador'],
          ['Ctrl Shift S', 'Baixar arquivo editável'],
          ['F5 · P · Esc', 'Jogar, pausar, parar'],
          ['Shift Espaço', 'Ampliar ou restaurar visor'],
          ['WASD · setas · Espaço', 'Movimento e salto no jogo'],
        ]
          .map((x) => '<tr><td>' + x[0] + '</td><td>' + x[1] + '</td></tr>')
          .join('') +
        '</table>',
    )
  }
  manual() {
    this.modal(
      'Guia rápido',
      '<h3>Primeiro jogo</h3><p>Em Novo projeto escolha um exemplo. No Vale dos Cristais, use Play, colete três cristais e entre no portal. Use o painel Mundo para mudar velocidade, gravidade e câmera.</p><h3>Montar uma cena</h3><p>Clique nos objetos da biblioteca ou arraste para o visor. Para criar um grupo, use Shift + clique nas peças e Ctrl G. Para criar uma cópia reutilizável, salve a seleção como prefab.</p><h3>Modelagem e animação</h3><p>Em Modelagem, selecione uma peça e entre em Editar. Selecione uma face e pressione E. Use o pincel em Esculpir. Na Animação, registre duas poses com tempos diferentes e reproduza. Para exportar ao Blender, prefira GLB.</p><h3>Chat e código</h3><p>Em 3D, use “triângulo azul” ou “esfera verde”. Para programar, abra Código e escolha um exemplo. Confirme com Aplicar. Play executa o script em ambiente JavaScript separado.</p><h3>Guardar</h3><p>O navegador guarda o projeto localmente por endereço. Faça uma cópia JSON para transportar ou manter um backup.</p>',
    )
  }
}
