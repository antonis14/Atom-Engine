import { graphCanvas } from './material-graph.js'
export function editGraph(dialog, o) {
  const nodes = structuredClone(
    o.matGraph ?? [
      { op: 'color', value: o.cor },
      { op: 'color', value: '#edf4ff' },
      { op: 'checker', a: 0, b: 1, scale: 8 },
      { op: 'surface', color: 2, rough: o.rough, metal: o.metal, glow: Math.min(o.glow, 1) },
    ],
  )
  dialog.modal(
    'Grafo de material',
    '<div id="graphPanel"><div class="groupBtn"><span id="swatch"></span><div>As entradas usam a saída de nós anteriores. O padrão tem prioridade sobre a textura.</div></div><div id="graphNodes"></div><div class="groupBtn"><select id="kind"><option value="color">Cor</option><option value="mix">Mistura</option><option value="multiply">Multiplicar</option><option value="noise">Ruído</option><option value="checker">Xadrez</option></select><button id="appendNode">Adicionar</button><button id="popNode">Remover último</button><button id="unlink">Desvincular</button></div></div>',
    'Aplicar',
    () => window.atom.batch([{ op: 'material', id: o.id, nodes }]),
  )
  const panel = document.querySelector('#graphPanel'),
    get = (id) => panel.querySelector('#' + id)
  const preview = () => get('swatch').replaceChildren(graphCanvas(nodes, 64))
  const labels = {
    color: 'Cor',
    mix: 'Mistura',
    multiply: 'Multiplicar',
    noise: 'Ruído',
    checker: 'Xadrez',
    surface: 'Superfície',
  }
  function render() {
    const cards = get('graphNodes')
    cards.replaceChildren()
    nodes.forEach((n, i) => {
      const row = document.createElement('div')
      row.className = 'nodeCard'
      row.textContent = i + ' · ' + labels[n.op]
      const field = (name, label, type, def) => {
        const wrap = document.createElement('label')
        wrap.textContent = label + ' '
        const input = document.createElement(type === 'link' ? 'select' : 'input')
        if (type === 'link') for (let j = 0; j < i; j++) input.add(new Option('← ' + j, j))
        else {
          input.type = type
          input.min = name === 'scale' ? 1 : 0
          input.max = name === 'scale' ? 64 : 1
          input.step = name === 'scale' ? 1 : 0.01
        }
        input.value = n[name] ?? def
        input.onchange = () => {
          if (!input.checkValidity() || input.value === '') {
            input.value = n[name] ?? def
            return
          }
          n[name] = type === 'color' ? input.value : +input.value
          preview()
        }
        wrap.append(input)
        row.append(wrap)
      }
      if (n.op === 'color') field('value', '', 'color')
      else if (n.op === 'surface') {
        field('color', 'Entrada', 'link')
        field('metal', 'Metal', 'number', 0)
        field('rough', 'Rugosidade', 'number', 0.68)
        field('glow', 'Emissão', 'number', 0)
      } else {
        field('a', 'A', 'link')
        field('b', 'B', 'link')
        if (n.op === 'mix') field('factor', 'Fator', 'number', 0.5)
        if (['noise', 'checker'].includes(n.op)) field('scale', 'Escala', 'number', 8)
      }
      cards.append(row)
    })
    get('appendNode').disabled = nodes.length >= 64
    get('popNode').disabled = nodes.length <= 2
    preview()
  }
  get('appendNode').onclick = () => {
    const op = get('kind').value,
      i = nodes.length - 1
    const node = op === 'color' ? { op, value: '#649ff2' } : { op, a: nodes.at(-1).color, b: 0 }
    if (op === 'mix') node.factor = 0.5
    nodes.splice(i, 0, node)
    nodes.at(-1).color = i
    render()
  }
  get('popNode').onclick = () => {
    nodes.splice(-2, 1)
    nodes.at(-1).color = Math.min(nodes.length - 2, nodes.at(-1).color)
    render()
  }
  get('unlink').onclick = () => {
    window.atom.batch([{ op: 'set', id: o.id, props: { matGraph: null } }])
    dialog.close()
  }
  render()
}
