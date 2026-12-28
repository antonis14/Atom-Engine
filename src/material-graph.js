import { Color } from 'three'
import { fail } from './util.js'
export function bakeMaterial(nodes, u = 0.5, v = 0.5) {
  if (!Array.isArray(nodes) || !nodes.length || nodes.length > 64) fail('Grafo de material inválido.')
  const values = []
  const read = (i) => {
    if (!Number.isInteger(i) || !values[i]) fail('Use a saída de um nó anterior.')
    return values[i].clone()
  }
  const unit = (n) => {
    if (!Number.isFinite(n) || n < 0 || n > 1) fail('Valor fora do intervalo 0 a 1.')
    return n
  }
  for (const node of nodes) {
    switch (node.op) {
      case 'color':
        if (!/^#[0-9a-f]{6}$/i.test(node.value)) fail('Cor inválida.')
        values.push(new Color(node.value))
        break
      case 'noise':
      case 'checker': {
        const scale = node.scale ?? 8
        if (!Number.isInteger(scale) || scale < 1 || scale > 64) fail('Frequência inválida.')
        const x = Math.floor(u * scale),
          y = Math.floor(v * scale)
        const hash = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453
        values.push(
          read(node.a).lerp(read(node.b), node.op === 'checker' ? (x + y) % 2 : hash - Math.floor(hash)),
        )
        break
      }
      case 'mix':
        values.push(read(node.a).lerp(read(node.b), unit(node.factor)))
        break
      case 'multiply':
        values.push(read(node.a).multiply(read(node.b)))
        break
      case 'surface':
        if (node !== nodes.at(-1)) fail('A superfície deve encerrar o grafo.')
        return {
          mat: 'liso',
          cor: '#' + read(node.color).getHexString(),
          metal: unit(node.metal ?? 0),
          rough: unit(node.rough ?? 0.68),
          glow: unit(node.glow ?? 0),
        }
      default:
        fail('Nó desconhecido.')
    }
  }
  fail('Falta a saída surface.')
}

export function graphCanvas(nodes, size = 128) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const ctx = canvas.getContext('2d'),
    pixels = ctx.createImageData(size, size)
  for (let i = 0; i < size * size; i++) {
    const color = parseInt(
      bakeMaterial(nodes, ((i % size) + 0.5) / size, (Math.floor(i / size) + 0.5) / size).cor.slice(1),
      16,
    )
    pixels.data.set([color >> 16, (color >> 8) & 255, color & 255, 255], 4 * i)
  }
  ctx.putImageData(pixels, 0, 0)
  return canvas
}
