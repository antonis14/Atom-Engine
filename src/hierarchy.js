import { $, $$, esc, normalize, fail } from './util.js'
import { roots, descendants } from './project.js'
import { reparent } from './inspector.js'
import { b, I, icons } from './icons.js'

export class Hierarchy {
  constructor(ui) {
    this.ui = ui
    this.a = ui.a
    this.tree = $('#tree')
    this.reset()
    $('#treeFilter').oninput = () => this.render()
    const t = this.tree
    t.onclick = (e) => {
      if (e.target.closest('button')) return
      const el = e.target.closest('[data-node]')
      if (!el) {
        this.a.select([])
        return
      }
      if (e.shiftKey && this.a.selected.length) {
        let list = $$('.treeRow', t).map((i) => i.dataset.node)
        let a = list.indexOf(this.a.selected.at(-1)),
          d = list.indexOf(el.dataset.node)
        if (a >= 0) {
          this.a.select(list.slice(Math.min(a, d), Math.max(a, d) + 1))
          return
        }
      }
      this.a.select(el.dataset.node, { toggle: e.ctrlKey || e.metaKey })
    }
    t.ondblclick = (e) => {
      let el = e.target.closest('[data-node]')
      if (el && !e.target.closest('button')) this.a.select(el.dataset.node, { focus: true })
    }
    t.oncontextmenu = (e) => {
      e.preventDefault()
      let o = this.a.get(e.target.closest('[data-node]')?.dataset.node)
      if (o && !this.a.selected.includes(o.id)) this.a.select(o.id)
      ui.context(e, o)
    }
    t.ondragstart = (e) => {
      let el = e.target.closest('[data-node]')
      if (el) {
        e.dataTransfer.setData('application/node-atom', el.dataset.node)
        e.dataTransfer.effectAllowed = 'move'
      }
    }
    let dest = $('#hierarchy')
    dest.ondragover = (e) => {
      e.preventDefault()
      let el = e.target.closest('[data-node]')
      if (this.hover === el) return
      this.hover?.classList.remove('drop')
      this.hover = el
      el?.classList.add('drop')
    }
    dest.ondragleave = (e) => {
      if (!dest.contains(e.relatedTarget)) this.hover?.classList.remove('drop')
    }
    dest.ondrop = (e) => {
      e.preventDefault()
      let key = e.dataTransfer.getData('application/node-atom')
      const parent = e.target.closest('[data-node]')?.dataset.node || ''
      this.hover?.classList.remove('drop')
      if (!key || key === parent) return
      this.a.safe(() =>
        this.a.change('Hierarquia alterada', () => {
          reparent(this.a, key, parent)
          this.closed.delete(parent)
        }),
      )
    }
  }
  reset() {
    this.closed = new Set(this.a.p.items.filter((o) => o.tipo === 'grupo').map((o) => o.id))
    this.rootClosed = false
    $('#treeFilter').value = ''
  }
  reveal() {
    const a = this.a
    for (let o = a.item; o?.parent; o = a.get(o.parent)) this.closed.delete(o.parent)
    this.rootClosed = false
    this.render()
    let el = $('.treeRow.sel', this.tree)
    if (el) el.scrollIntoView({ block: 'nearest' })
  }
  render() {
    const a = this.a,
      p = a.p,
      q = normalize($('#treeFilter').value)
    let all = p.items,
      children = new Map()
    for (let o of all) {
      if (!children.has(o.parent)) children.set(o.parent, [])
      children.get(o.parent).push(o)
    }
    const html = (o, depth = 0) => {
      const kids = children.get(o.id),
        sel = a.selected.includes(o.id),
        closed = this.closed.has(o.id)
      let icon = o.tipo === 'grupo' && !closed ? 'FolderOpen' : icons[o.tipo] || 'Box'
      return (
        '<div class="treeRow' +
        (sel ? ' sel' : '') +
        (o.visible ? '' : ' hidden') +
        '" data-node="' +
        o.id +
        '" title="' +
        esc(o.nome) +
        '" style="padding-left:' +
        (depth * 13 + 6) +
        'px" draggable="true">' +
        (kids?.length && !q
          ? b(
              'fold:' + o.id,
              closed ? 'ChevronRight' : 'ChevronDown',
              closed ? 'Expandir' : 'Recolher',
              '',
              'class="fold"',
            )
          : '<i style="width:16px;flex:none"></i>') +
        '<div class="treeIcon ' +
        (o.tipo === 'grupo' ? 'folder' : o.fisica === 'jogador' ? 'player' : '') +
        '">' +
        I(icon, 15) +
        '</div><span class="treeName">' +
        esc(o.nome) +
        '</span>' +
        (o.script ? I('Braces', 12) : '') +
        (o.efeito !== 'nenhum'
          ? '<i class="statusDot" title="' +
            esc(o.efeito) +
            '" style="background:' +
            (o.efeito === 'fogo' ? '#f99856' : '#71bcd6') +
            '"></i>'
          : '') +
        b(
          'lock:' + o.id,
          o.locked ? 'Lock' : 'LockOpen',
          o.locked ? 'Desbloquear' : 'Bloquear',
          '',
          o.locked ? '' : 'class="quiet"',
        ) +
        b(
          'eye:' + o.id,
          o.visible ? 'Eye' : 'EyeOff',
          o.visible ? 'Ocultar' : 'Mostrar',
          '',
          o.visible ? 'class="quiet"' : '',
        ) +
        '</div>' +
        (!closed && kids && !q ? kids.map((x) => html(x, depth + 1)).join('') : '')
      )
    }
    let content = q
      ? all
          .filter((o) => normalize(o.nome + ' ' + o.tipo + ' ' + o.tag).includes(q))
          .map((o) => html(o))
          .join('')
      : this.rootClosed
        ? ''
        : (children.get('') || []).map((o) => html(o)).join('')
    $('#sceneRoot').innerHTML =
      '<button data-act="collapseScene">' +
      I(this.rootClosed ? 'ChevronRight' : 'ChevronDown', 13) +
      I('Clapperboard', 14) +
      '<span>' +
      esc(p.sceneName) +
      '</span></button>' +
      b('scenes', 'MoreHorizontal', 'Gerenciar cenas')
    this.tree.innerHTML =
      content ||
      (!this.rootClosed
        ? '<div class="empty">' + (q ? 'Nada encontrado.' : 'Cena vazia<br>Use + para adicionar.') + '</div>'
        : '')
    $('#treeFoot').innerHTML =
      '<span>' +
      all.length +
      ' objetos</span><span>' +
      a.selected.length +
      ' selecionado' +
      (a.selected.length === 1 ? '' : 's') +
      '</span>'
  }
}
