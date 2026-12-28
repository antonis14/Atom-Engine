import { poseSkin } from './skinning.js'
import * as T from 'three'
import { blend, cpp } from './kernel.js'
import { pose } from './rig.js'
import { spriteFrame } from './assets.js'
import { round } from './util.js'
export function transform(node, o) {
  node.position.fromArray(o.pos)
  node.rotation.set(...o.rot.map(T.MathUtils.degToRad))
  node.scale.fromArray(o.dim)
}
export function readTransform(node, o) {
  o.pos = node.position.toArray().map((x) => round(x, 5))
  o.rot = [node.rotation.x, node.rotation.y, node.rotation.z].map((t) => round(T.MathUtils.radToDeg(t), 4))
  o.dim = node.scale.toArray().map((t) => Math.max(0.001, round(t, 5)))
}
export function sample(o, time) {
  if (!o.keys.length) return o
  let keys = o.keys
  let lo = 0,
    hi = keys.length
  while (lo < hi) {
    const mid = (lo + hi) >> 1
    if (keys[mid].t <= time) lo = mid + 1
    else hi = mid
  }
  const next = lo === keys.length ? -1 : lo
  if (next < 0) return keys.at(-1)
  if (!next) return keys[0]
  let a = keys[next - 1],
    b = keys[next],
    t = (time - a.t) / (b.t - a.t)
  const names = [...new Set([...Object.keys(a.pose || {}), ...Object.keys(b.pose || {})])]
  const pack = (k) => [...k.pos, ...k.rot, ...k.dim, ...names.flatMap((n) => k.pose?.[n] || [0, 0, 0])]
  const values = blend(pack(a), pack(b), t, o.easing)
  // Preserve intentional full Euler turns. Short rotations can opt into shortest-arc SLERP.
  function rotate(left, right, start) {
    if (!o.slerp) return values.slice(start, start + 3)
    const q = (v) => new T.Quaternion().setFromEuler(new T.Euler(...v.map(T.MathUtils.degToRad)))
    return new T.Euler()
      .setFromQuaternion(q(left).slerp(q(right), cpp.ease(t, o.easing)))
      .toArray()
      .slice(0, 3)
      .map(T.MathUtils.radToDeg)
  }
  const pose = Object.fromEntries(
    names.map((n, i) => [n, rotate(a.pose?.[n] || [0, 0, 0], b.pose?.[n] || [0, 0, 0], 9 + 3 * i)]),
  )
  return { pos: values.slice(0, 3), rot: rotate(a.rot, b.rot, 3), dim: values.slice(6, 9), pose }
}
export function insertKey(o, node, time, flat = false, angles = o.pose) {
  const data = { t: round(time, 5), pose: structuredClone(angles || {}) }
  readTransform(node, data)
  if (flat) {
    data.pos[2] = o.pos[2]
    data.rot = [0, 0, data.rot[2]]
  }
  o.keys = o.keys.filter((k) => Math.abs(k.t - data.t) > 0.0001)
  o.keys.push(data)
  o.keys.sort((a, b) => a.t - b.t)
}
export function animateEntry(entry, elapsed, A, playing = true, idleOnly = false) {
  let { group: g, o, model, mixer } = entry
  const anim = idleOnly ? 'parado' : o.anim
  if (!g.visible) return
  const t = o.rate * elapsed,
    clipTime = o.loop && playing ? t % A.settings.duration : t
  const custom = o.keys.length > 0,
    frame = custom ? sample(o, clipTime) : o
  let animated = anim !== 'parado' || custom
  if (!entry.body || !playing || entry.kinematic || !A.running) {
    if (animated || !playing) {
      transform(g, frame)
      if (A.flat) {
        g.position.z = frame.pos[2] + o.layer * 0.14
        g.rotation.x = 0
        g.rotation.y = 0
      }
      if (!custom) {
        if (anim === 'girar') g.rotation[A.flat ? 'z' : 'y'] += t * 2
        if (anim === 'flutuar' || anim === 'pular')
          g.position.y += anim === 'flutuar' ? Math.sin(t * 2.25) * 0.17 : Math.abs(Math.sin(t * 2.75)) * 0.8
        if (anim === 'balançar') g.rotation.z += Math.sin(t * 3) * 0.28
        if (anim === 'pulsar') g.scale.multiplyScalar(1 + Math.sin(t * 3) * 0.115)
      }
    }
  }
  if (o.tipo === 'sprite') spriteFrame(o, model.material, t)
  if (o.skin) poseSkin(model, frame.pose)
  if (model.userData.rig) pose(model, anim, t, entry.walk, entry.airborne, frame.pose)
  if (mixer) mixer.setTime(t)
}
