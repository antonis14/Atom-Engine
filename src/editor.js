import { EditorView, basicSetup } from 'codemirror'
import { EditorState } from '@codemirror/state'
import { cpp, cppLanguage } from '@codemirror/lang-cpp'
import { compileCpp, installCompiler, cppSnippets } from './cpp.js'
import { javascript, javascriptLanguage } from '@codemirror/lang-javascript'
import { completeFromList } from '@codemirror/autocomplete'
import { oneDark } from '@codemirror/theme-one-dark'
import { keymap } from '@codemirror/view'
import { snippets, testScript } from './scripts.js'
import { $, $$, clamp, esc, clone, round, fail } from './util.js'
import { b, opt, I } from './icons.js'
import { insertKey, sample, animateEntry } from './animate.js'

const docs = [
  ['start()', 'Corre uma vez ao iniciar.'],
  ['update(dt)', 'Um passo a cada 1/60 s.'],
  ['onCollision(other, self)', 'Início de contato sólido.'],
  ['onTrigger(other, self)', 'Entrada em sensor.'],
  ['onExit(other, self)', 'Fim do contato.'],
  ['onCollect(item)', 'Coleta de um item.'],
  ['onKey(code)', 'Tecla nova, por exemplo KeyF.'],
  ['key("a")', 'Tecla mantida.'],
  ['hit("Space")', 'Pressionada neste passo.'],
  ['object("Cubo")', 'Procura por nome ou ID.'],
  ['tagged("Alvo")', 'Lista por tag.'],
  ['move(me,x,y,z)', 'Deslocamento.'],
  ['position(me,x,y,z)', 'Posição absoluta.'],
  ['rotate(me,x,y,z)', 'Giro em graus.'],
  ['scale(me,x,y,z)', 'Escala visual.'],
  ['impulse(player,x,y,z)', 'Impulso físico.'],
  ['velocity(me,x,y,z)', 'Velocidade absoluta.'],
  ['color(me,"#f69954")', 'Cor da peça.'],
  ['effect(me,"fogo")', 'Efeito local.'],
  ['animate(me,"pular")', 'Animação.'],
  ['spawn("esfera",0,5,0)', 'Cria um corpo livre.'],
  ['destroy(me)', 'Retira na partida.'],
  ['sound("coin")', 'coin, hit, jump, win ou áudio da biblioteca.'],
  ['hud("Olá",2)', 'Mensagem no visor.'],
  ['addScore(1)', 'Soma pontos.'],
  ['scene("Cena")', 'Abre outra cena.'],
  ['win("Vitória")', 'Termina com sucesso.'],
  ['lose("Tente de novo")', 'Termina sem sucesso.'],
  ['log(score)', 'Escreve no Console.'],
]
const cppDocs = [
  ['void start()', 'Executada no início da partida.'],
  ['void update(float dt)', 'Atualiza a cada passo de física.'],
  ['void onCollision(Id a, Id b)', 'Contato entre dois corpos.'],
  ['void onTrigger(Id a, Id b)', 'Entrada em um sensor.'],
  ['void onExit(Id a, Id b)', 'Fim do contato.'],
  ['void onCollect()', 'Item coletado. Use score para o total.'],
  ['Id object("Cubo")', 'Busca por nome. Retorna none se faltar.'],
  ['Id tagged("Alvo", 0)', 'Busca uma peça pela tag e pelo índice.'],
  ['Vec3 position(player)', 'Lê x, y e z.'],
  ['Vec3 velocity(player)', 'Lê vx, vy e vz.'],
  ['key("D")', 'Tecla mantida.'],
  ['hit("Space")', 'Pressionada neste passo.'],
  ['move(player,x,y,z)', 'Deslocamento.'],
  ['position(player,x,y,z)', 'Posição absoluta.'],
  ['rotate(o,x,y,z)', 'Giro em graus.'],
  ['scale(o,x,y,z)', 'Escala visual.'],
  ['impulse(player,x,y,z)', 'Impulso físico.'],
  ['velocity(player,x,y,z)', 'Velocidade absoluta.'],
  ['color(o,"#f69954")', 'Cor da peça.'],
  ['effect(o,"fogo")', 'Efeito local.'],
  ['animate(o,"andar")', 'Animação.'],
  ['spawn("esfera",0,5,0)', 'Cria um corpo livre.'],
  ['destroy(o)', 'Retira na partida.'],
  ['playSound("jump")', 'Reproduz um som.'],
  ['hud("Olá",2)', 'Mensagem no visor.'],
  ['addScore(1)', 'Soma pontos.'],
  ['scene("Cena")', 'Abre outra cena.'],
  ['win("Vitória")', 'Termina com sucesso.'],
  ['lose("Fim")', 'Termina sem sucesso.'],
  ['log("Teste")', 'Envia ao Console.'],
]
const CPP = '@cpp'
export class CodePane {
  constructor(ui) {
    this.a = ui.a
    this.ui = ui
    this.current = ''
    this.project = ''
    this.drafts = new Map()
  }
  init() {
    if (this.cm) return
    $('#code').innerHTML =
      '<div class="strip">' +
      b('cppEdit', 'Braces', 'Código C++ da cena', 'C++', 'id="cppEdit"') +
      '<select id="codeTarget" aria-label="Script em edição"></select>' +
      b('examples', 'FileCode2', 'Inserir código de exemplo', 'Exemplos') +
      '<input type="file" id="compilerFile" accept=".zip,.bin" hidden>' +
      b(
        'compilerFile',
        'FolderOpen',
        'Carregar compilador local • clang-wasm-0.3.0.zip',
        '',
        'id="loadCompiler"',
      ) +
      b('cppImport', 'FileUp', 'Abrir arquivo C++', '', 'id="cppImport"') +
      '<input type="file" id="nativeSource" accept=".cpp,.cc,.cxx" hidden>' +
      b('sourceDownload', 'FileDown', 'Baixar este código-fonte') +
      b('discardCode', 'RotateCcw', 'Descartar este rascunho') +
      '<div class="grow"></div><span id="dirtyCode"></span>' +
      b('codeRef', 'BookOpen', 'Referência de programação') +
      b('checkCode', 'Check', 'Verificar sintaxe', 'Verificar') +
      b('applyCode', 'Save', 'Aplicar script • Ctrl Enter', 'Aplicar', 'class="primary"') +
      '</div><div id="codeArea"><div id="cm"></div><div id="codeRef" class="scroll"><h4>JavaScript do jogo</h4><p>Disponíveis: player, me, time, dt, score, objects e state. Objetos têm id, name, type, tag, x, y, z, vx, vy e vz.</p>' +
      docs.map(([name, t]) => '<p><code>' + esc(name) + '</code><br>' + esc(t) + '</p>').join('') +
      '</div></div><div id="codeStatus">Ctrl + Enter para aplicar. Ctrl + Espaço para completar.</div>'
    this.cm = new EditorView({ parent: $('#cm'), state: this.newState('') })
    $('#codeTarget').onchange = (e) => this.show(e.target.value)
    $('#compilerFile').onchange = (e) =>
      this.a.safe(async () => {
        let f = e.target.files[0]
        e.target.value = ''
        if (!f) return
        installCompiler(await f.arrayBuffer())
        this.status('Compilador carregado. Use Aplicar para compilar.')
      })
    $('#nativeSource').onchange = (e) =>
      this.a.safe(async () => {
        let f = e.target.files[0]
        e.target.value = ''
        if (!f) return
        if (f.size > 150000) fail('Use um código-fonte de até 150 KB.')
        this.show(CPP)
        this.setText(await f.text())
      })
  }
  newState(source) {
    const a = this.a,
      native = this.current === CPP
    return EditorState.create({
      doc: source,
      extensions: [
        basicSetup,
        native ? cpp() : javascript(),
        oneDark,
        (native ? cppLanguage : javascriptLanguage).data.of({
          autocomplete: completeFromList(
            (native ? cppDocs : docs).map(([sig, description]) => ({
              label: sig.split('(')[0].split(' ').at(-1),
              type: 'function',
              detail: sig,
              info: description,
            })),
          ),
        }),
        keymap.of([
          {
            key: 'Ctrl-Enter',
            run: () => {
              a.safe(() => this.apply())
              return true
            },
          },
          {
            key: 'Mod-s',
            run: () => {
              a.safe(async () => {
                await this.apply()
                await a.saveNow()
              })
              return true
            },
          },
        ]),
        EditorView.lineWrapping,
        EditorView.updateListener.of((u) => {
          if (u.docChanged) {
            const str = u.state.doc.toString()
            if (str === this.source(this.current)) this.drafts.delete(this.current)
            else this.drafts.set(this.current, str)
            this.mark()
            this.status('Rascunho local • aplique para atualizar o projeto.')
          }
        }),
      ],
    })
  }
  source(k) {
    return k === CPP ? this.a.p.cpp?.source || '' : (k ? this.a.get(k) : this.a.p)?.script || ''
  }
  get examples() {
    return this.current === CPP ? cppSnippets : snippets
  }
  status(msg, err = false) {
    if (!this.cm) return
    $('#codeStatus').textContent = msg
    $('#codeStatus').classList.toggle('error', err)
  }
  mark() {
    $('#dirtyCode').textContent = this.drafts.size ? '● ' + this.drafts.size + ' pendente(s)' : ''
  }
  options() {
    const a = this.a
    $('#codeTarget').innerHTML = opt(
      [
        ['', 'Cena • JS · ' + a.p.sceneName],
        [CPP, 'Cena • C++ · ' + a.p.sceneName],
        ...a.p.items.map((o) => [o.id, o.nome + (o.script ? ' • JS' : '')]),
      ],
      this.current,
    )
  }
  show(k = this.current) {
    this.init()
    if (this.a.p.id !== this.project || this.a.p.sceneId !== this.scene) {
      this.drafts.clear()
      this.project = this.a.p.id
      this.scene = this.a.p.sceneId
    }
    this.current = k === CPP || this.a.get(k) ? k : ''
    const native = this.current === CPP
    $('#cppEdit').classList.toggle('on', native)
    $('#loadCompiler').hidden = $('#cppImport').hidden = !native
    $('#codeRef').innerHTML =
      (native
        ? '<h4>C++20 da cena</h4><p>Use player, score, time, dt e count. O cabeçalho Atom.hpp é incluído automaticamente. O compilador roda no navegador. Se necessário, carregue clang-wasm-0.3.0.zip pelo botão de pasta.</p>'
        : '<h4>JavaScript do jogo</h4><p>Use player, me, time, dt, score, objects e state. Objetos têm id, name, type, tag, x, y, z, vx, vy e vz.</p>') +
      (native ? cppDocs : docs)
        .map(([sig, info]) => '<p><code>' + esc(sig) + '</code><br>' + esc(info) + '</p>')
        .join('')
    this.options()
    this.cm.setState(this.newState(this.drafts.get(this.current) ?? this.source(this.current)))
    this.mark()
    this.status(
      native
        ? 'C++20 • Escolha um exemplo ou escreva void update(float dt). Ctrl + Enter compila localmente.'
        : 'JavaScript • Ctrl + Enter aplica o script. Pressione Play para testar.',
    )
    this.cm.requestMeasure()
  }
  setText(t) {
    this.cm.dispatch({ changes: { from: 0, to: this.cm.state.doc.length, insert: String(t) } })
    this.cm.focus()
  }
  insertExample(k) {
    const text = this.examples[k]
    if (!text) fail('Exemplo desconhecido')
    const current = this.cm.state.doc.toString()
    // Always preserve an existing script in undo history.
    this.setText(text)
    this.status('Exemplo em rascunho. Ctrl Z recupera o texto anterior.')
  }
  async check(src = this.cm.state.doc.toString(), k = this.current) {
    try {
      this.status(k === CPP ? 'Compilando C++ localmente…' : 'Verificando o script…')
      let compiled = null
      if (k === CPP) compiled = await compileCpp(src)
      else await testScript(src)
      this.status(
        k === CPP
          ? 'C++ compilado. Use Play para testar.'
          : 'Sintaxe válida. Use Play para verificar a lógica.',
      )
      return { compiled }
    } catch (e) {
      if (k !== this.current) this.show(k)
      this.status(e.message, true)
      this.a.say(e.message, 'error')
      return false
    }
  }
  commit(compiled = null) {
    if (!this.drafts.size) return true
    const drafts = [...this.drafts]
    for (let [k] of drafts)
      if (k && k !== CPP && !this.a.get(k))
        fail('Um rascunho perdeu o objeto associado. Desfaça a exclusão ou descarte o rascunho.')
    this.a.change('Scripts aplicados', (p) => {
      for (let [k, s] of drafts) {
        if (k === CPP) {
          if (s.trim() && s !== compiled?.source) fail('Compile as últimas alterações em C++ antes de rodar.')
          p.cpp = s.trim() ? compiled : null
        } else (k ? this.a.get(k) : p).script = s
      }
    })
    this.drafts.clear()
    this.options()
    this.mark()
    this.status('Scripts salvos no projeto.')
    return true
  }
  async apply() {
    if (!this.drafts.size) return this.check()
    const changes = new Map(this.drafts),
      scene = this.a.p.sceneId
    let compiled = null
    const revision = this.a.revision
    for (const [k, src] of changes) {
      const result = await this.check(src, k)
      if (!result) return false
      if (k === CPP) compiled = result.compiled
    }
    if (
      this.a.revision !== revision ||
      this.a.p.sceneId !== scene ||
      changes.size !== this.drafts.size ||
      [...changes].some(([k, s]) => this.drafts.get(k) !== s)
    ) {
      this.status('O rascunho foi alterado durante a verificação. Aplique de novo.', true)
      return false
    }
    return this.commit(compiled)
  }
}
export class Timeline {
  constructor(ui) {
    this.ui = ui
    this.a = ui.a
  }
  render() {
    const a = this.a,
      s = a.settings,
      o = a.item
    const h = $('#timeline')
    const all = a.p.items.filter((i) => i === o || i.keys.length > 0)
    all.sort((x, y) => +(y === o) - +(x === o))
    let scroll = $('#tracks')?.scrollTop || 0
    h.innerHTML =
      '<div class="strip">' +
      b('tlStart', 'SkipBack', 'Início') +
      b('tlPlay', a.playingTimeline ? 'Pause' : 'Play', 'Visualizar animação', '', 'id="tlToggle"') +
      b('tlEnd', 'SkipForward', 'Final') +
      '<input aria-label="Quadro" id="tlFrame" type="number" min="0" max="' +
      Math.round(s.duration * s.fps) +
      '" value="' +
      Math.round(a.frame * s.fps) +
      '"><span>/ ' +
      Math.round(s.duration * s.fps) +
      '</span><i class="sep"></i>' +
      b('addKey', 'DiamondPlus', 'Gravar pose • I', 'Gravar pose', 'class="primary"') +
      b('delKey', 'Trash2', 'Excluir chave do quadro atual') +
      b('poseKey', 'Pencil', 'Trazer a pose atual para edição', 'Editar pose') +
      '<div class="grow"></div><span>FPS</span><input id="tlFps" type="number" min="1" max="120" value="' +
      s.fps +
      '"><span>Seg.</span><input id="tlDuration" type="number" min=".1" max="600" step=".5" value="' +
      s.duration +
      '"></div>' +
      '<div class="scroll" id="tracks"><div class="scrub"><div class="trackName">Objeto / tempo</div><div class="track">' +
      Array.from(
        { length: 10 },
        (_, i) =>
          '<span class="tick" style="left:' + i * 10 + '%">' + round((s.duration * i) / 10, 2) + 's</span>',
      ).join('') +
      '<i class="cursor"></i></div></div>' +
      (all
        .map(
          (i) =>
            '<div class="scrub"><button class="trackName" data-act="sel:' +
            i.id +
            '">' +
            esc(i.nome) +
            '</button><div class="track" data-object="' +
            i.id +
            '">' +
            i.keys
              .map(
                (k, j) =>
                  '<button title="Quadro ' +
                  Math.round(k.t * s.fps) +
                  ' • arraste para mover" class="kf" data-k="' +
                  j +
                  '" style="left:' +
                  Math.min(100, (k.t / s.duration) * 100) +
                  '%"></button>',
              )
              .join('') +
            '<i class="cursor"></i></div></div>',
        )
        .join('') || '<div class="empty">Selecione uma peça para gravar sua primeira pose.</div>') +
      '</div>'
    $('#tracks').scrollTop = scroll
    $('#tlFrame').onchange = (e) => this.seek(+e.target.value / s.fps)
    $('#tlFps').onchange = (e) =>
      a.safe(() => a.change('Taxa de quadros atualizada', () => (s.fps = clamp(+e.target.value, 1, 120))))
    $('#tlDuration').onchange = (e) =>
      a.safe(() =>
        a.change('Duração atualizada', () => {
          s.duration = clamp(+e.target.value, 0.1, 600)
          a.frame = Math.min(a.frame, s.duration)
        }),
      )
    const track = $('#tracks')
    track.onpointerdown = (e) => {
      const area = e.target.closest('.track')
      if (!area) return
      e.preventDefault()
      const target = a.get(area.dataset.object),
        key = target?.keys[e.target.dataset.k]
      const r = area.getBoundingClientRect(),
        at = (e) => Math.round(clamp((e.clientX - r.left) / r.width, 0, 1) * s.duration * s.fps) / s.fps
      area.setPointerCapture(e.pointerId)
      this.seek(key ? key.t : at(e))
      let dest = null
      area.onpointermove = (m) => {
        dest = at(m)
        this.seek(dest)
        if (key) e.target.style.left = (100 * dest) / s.duration + '%'
      }
      area.onpointercancel = () => this.render()
      area.onpointerup = () => {
        area.onpointermove = null
        if (key && dest !== null) {
          a.safe(() =>
            a.change('Quadro deslocado', () => {
              target.keys = target.keys.filter((k) => k === key || Math.abs(k.t - dest) > 0.0001)
              key.t = dest
              target.keys.sort((x, y) => x.t - y.t)
            }),
          )
          this.seek(dest)
        }
      }
    }
    this.state()
  }
  seek(t) {
    let a = this.a
    if (a.motionTimer) a.stopTimeline()
    a.frame = clamp(t, 0, a.settings.duration)
    a.scrubbing = true
    a.playingTimeline = false
    a.view.selection()
    for (let e of a.view.entries.values()) animateEntry(e, a.frame, a, false)
    a.view.invalidate()
    this.state()
  }
  play() {
    const a = this.a
    if (a.motionTimer) a.stopTimeline()
    a.playingTimeline = !a.playingTimeline
    a.scrubbing = true
    a.view.selection()
    this.state()
  }
  state() {
    const a = this.a
    if (!$('#tlFrame')) return
    if ($('#tlFrame') !== document.activeElement) $('#tlFrame').value = Math.round(a.frame * a.settings.fps)
    $$('.cursor', $('#timeline')).forEach(
      (el) => (el.style.left = (a.frame / a.settings.duration) * 100 + '%'),
    )
    const t = $('#tlToggle')
    if (t.dataset.playing !== String(a.playingTimeline)) {
      t.innerHTML = I(a.playingTimeline ? 'Pause' : 'Play')
      t.dataset.playing = String(a.playingTimeline)
    }
  }
  key(remove = false, pose = false) {
    const a = this.a,
      o = a.item
    if (!o) fail('Selecione uma peça.')
    const node = a.view.entries.get(o.id).group.clone(false)
    const angles = clone(a.scrubbing ? sample(o, a.frame).pose : o.pose)
    a.change(remove ? 'Quadro excluído' : pose ? 'Pose pronta para edição' : 'Pose gravada', () => {
      if (pose) {
        let k = sample(o, a.frame)
        for (let v of ['pos', 'rot', 'dim']) o[v] = k[v].slice()
        o.pose = clone(k.pose || {})
      } else if (remove) o.keys = o.keys.filter((k) => Math.abs(k.t - a.frame) > 0.5 / a.settings.fps)
      else insertKey(o, node, a.frame, a.flat, angles)
    })
  }
}
