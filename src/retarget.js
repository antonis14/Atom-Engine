import { jointsOf } from './project.js'
import { fail, clone } from './util.js'
// Transfer only channels present on both rigs. Preserve the target's root transform.
export function retarget(source, target, mapping = {}) {
  if (!source || !target || source === target) fail('Escolha dois personagens distintos.')
  function paths(o) {
    const paths = [],
      byName = new Map()
    if (o.skin)
      for (const { name, parent } of o.skin.bones) {
        const siblings = paths.filter((p) => p.parent === parent).length
        const path = (paths[parent]?.path ?? '') + '/' + siblings
        paths.push({ path, parent })
        byName.set(name, path)
      }
    else
      for (const [i, n] of jointsOf(o).entries())
        byName.set(n, n === 'Torso' ? '/0' : '/0/' + (i > 1 ? i - 1 : i))
    return byName
  }
  const from = paths(source),
    to = paths(target),
    pairs = new Map(),
    used = new Set()
  function pair(a, b) {
    if (!from.has(a) || !to.has(b) || used.has(b)) fail('Mapa de ossos inválido.')
    pairs.set(a, b)
    used.add(b)
  }
  for (const [a, b] of Object.entries(mapping)) pair(a, b)
  for (const a of from.keys()) if (!pairs.has(a) && to.has(a) && !used.has(a)) pair(a, a)
  if (source.skin || target.skin)
    for (const [a, path] of from)
      if (!pairs.has(a)) {
        const match = [...to].find(([b, p]) => p === path && !used.has(b))
        if (match) pair(a, match[0])
      }
  if (!pairs.size) fail('Não há articulações em comum.')
  const transfer = (pose) =>
    Object.fromEntries([...pairs].filter(([a]) => pose?.[a]).map(([a, b]) => [b, clone(pose[a])]))
  target.pose = transfer(source.pose)
  target.keys = source.keys.map((k) =>
    clone({ t: k.t, pos: target.pos, rot: target.rot, dim: target.dim, pose: transfer(k.pose) }),
  )
  for (const k of ['rate', 'anim', 'loop', 'easing', 'slerp']) target[k] = source[k]
}
