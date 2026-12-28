import { zipSync, strToU8 } from 'fflate'
import { Matrix4 } from 'three'
import { fail } from './util.js'
import { descendants } from './project.js'
export function rojo(a, selection, { wedges = false } = {}) {
  if (a.flat) fail('O formato Rojo exige uma cena 3D.')
  const chosen = selection ? new Set(descendants(a.p.items, a.selected).map((o) => o.id)) : null
  const tree = { $className: 'Model' }
  const report = {
    names: {},
    skipped: [],
    notes:
      'Static snapshot. Rounded edges are approximated as straight edges. Units = studs. No scripts, textures, effects, animation or gameplay.',
  }
  a.view.root.updateMatrixWorld(true)
  let count = 0
  for (const o of a.p.items) {
    if (chosen && !chosen.has(o.id)) continue
    const e = a.view.entries.get(o.id)
    if (!e?.active || !o.visible || o.tipo === 'grupo') continue
    const shape = new Map([
      ['cubo', 'Block'],
      ['esfera', 'Ball'],
      ['cilindro', 'Cylinder'],
      ['círculo', 'Cylinder'],
    ]).get(o.tipo)
    const wedge = wedges && ['triângulo', 'prisma'].includes(o.tipo)
    if ((!shape && !wedge) || o.mesh || o.forma.join() !== '1,0,0') {
      report.skipped.push(o.nome)
      continue
    }
    for (const sign of wedge ? [-1, 1] : [0]) {
      const m = e.group.matrixWorld.clone()
      if (wedge)
        m.multiply(new Matrix4().makeTranslation(0.25 * sign, 0, 0))
          .multiply(new Matrix4().makeScale(0.5, 1, 1))
          .multiply(new Matrix4().makeRotationY((-sign * Math.PI) / 2))
      if (o.tipo === 'cilindro') m.multiply(new Matrix4().makeRotationZ(Math.PI / 2))
      if (o.tipo === 'círculo') m.multiply(new Matrix4().makeRotationY(Math.PI / 2))
      const v = m.elements
      const size = [0, 4, 8].map((i) => Math.hypot(v[i], v[i + 1], v[i + 2]))
      if (size.some((n) => n < 0.001 || n > 2048)) {
        report.skipped.push(o.nome)
        continue
      }
      const axes = [0, 1, 2].map((i) => [0, 1, 2].map((j) => v[4 * i + j] / size[i]))
      if (
        axes.some((axis, i) =>
          axes.slice(i + 1).some((other) => Math.abs(axis.reduce((s, u, j) => s + u * other[j], 0)) > 1e-5),
        )
      ) {
        report.skipped.push(o.nome)
        continue
      }
      const key = 'Part_' + ++count + '_' + o.nome.replace(/[^a-zA-Z0-9_]/g, '_').slice(0, 50)
      report.names[key] = o.nome
      tree[key] = {
        $className: wedge ? 'WedgePart' : 'Part',
        $properties: {
          Anchored: true,
          CanCollide: !['sensor', 'visual'].includes(o.fisica),
          Shape: shape,
          Size: size,
          Color: [1, 3, 5].map((i) => parseInt(o.cor.slice(i, i + 2), 16) / 255),
          Transparency: 1 - o.alpha,
          CFrame: [...v.slice(12, 15), ...[0, 1, 2].flatMap((j) => axes.map((axis) => axis[j]))],
        },
      }
    }
  }
  report.wedges = Object.values(tree).filter((n) => n.$className === 'WedgePart').length

  if (!count) fail('Escolha cubos, esferas, círculos ou cilindros sem deformação para Rojo.')
  const json = (value) => strToU8(JSON.stringify(value, null, 2))
  return zipSync({
    'default.project.json': json({ name: 'Atom', tree }),
    'report.json': json(report),
    'README.txt': strToU8(
      'rojo build default.project.json -o Atom.rbxm\nConfira report.json para peças omitidas.',
    ),
  })
}
