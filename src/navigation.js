import * as T from 'three'
import { route } from './kernel.js'
import { clamp } from './util.js'

const V = T.Vector3
const P = T.Vector2
const lower = new V(),
  upper = new V(),
  origin = new V(),
  scale = new V(),
  rot = new T.Quaternion()
const box = new T.Box3(),
  matrix = new T.Matrix4()
const plane = (v, flat) => new P(v.x, flat ? v.y : v.z)

// Rebuild the navigation grid lazily for one actor, from world transforms.
// Only fixed/kinematic solids block paths. Characters can steer past each other.
export function findPath(phys, e, from, to, ignore) {
  const flat = phys.a.flat
  const radius = e.radius,
    foot = e.body.translation().y - e.half
  const margin = Math.max(4.5, radius * 6)
  const minX = Math.floor(Math.min(from.x, to.x) - margin),
    minY = Math.floor(Math.min(from.y, to.y) - margin)
  const width = Math.ceil(Math.max(from.x, to.x) + margin) - minX,
    height = Math.ceil(Math.max(from.y, to.y) + margin) - minY
  const size = Math.max(width / 125, height / 125, clamp(radius * 0.7, 0.16, 0.45))
  const w = Math.min(128, Math.ceil(width / size) + 2),
    h = Math.min(128, Math.ceil(height / size) + 2)
  let walls = new Uint8Array(w * h),
    support = new Uint8Array(w * h)
  const X = (x) => (x - minX) / size,
    Y = (y) => (y - minY) / size
  const index = (p) => gridIndex(X(p.x), Y(p.y), w, h)
  const fromIndex = (i) => new P(minX + (i % w) * size, minY + Math.floor(i / w) * size)
  function paint(grid, lowX, lowY, highX, highY, inside) {
    const x1 = Math.max(0, Math.ceil(X(lowX))),
      y1 = Math.max(0, Math.ceil(Y(lowY)))
    const x2 = Math.min(w - 1, Math.floor(X(highX))),
      y2 = Math.min(h - 1, Math.floor(Y(highY)))
    if (x2 < x1 || y2 < y1) return
    for (let y = y1; y <= y2; y++)
      if (!inside) grid.fill(1, y * w + x1, y * w + x2 + 1)
      else for (let x = x1; x <= x2; x++) if (inside(minX + x * size, minY + y * size)) grid[y * w + x] = 1
  }
  const obstacles = [...phys.a.view.entries.values()].filter(
    (o) => o.body && !o.dynamic && !o.sensor && o.active && !o.collected && o !== e && o !== ignore,
  )
  const stamp = [
    phys.a.revision,
    flat,
    w,
    h,
    size,
    minX,
    minY,
    radius,
    Math.round(foot * 20),
    e.half,
    ...obstacles.map((o) => {
      o.group.updateWorldMatrix(true, false)
      return o.o.id + ':' + o.group.matrixWorld.elements.join()
    }),
  ].join('|')
  const cache = (phys.gridCache ??= new Map()),
    cached = cache.get(stamp)
  if (cached) {
    walls = cached.walls.slice()
    support = cached.support
  } else {
    for (let other of obstacles) {
      if (
        !other.body ||
        other.dynamic ||
        other.sensor ||
        !other.active ||
        other.collected ||
        other === e ||
        other === ignore
      )
        continue
      const g = other.group
      g.updateWorldMatrix(true, false)
      g.matrixWorld.decompose(origin, rot, scale)
      if (other.o.tipo === 'árvore' && other.o.collider === 'auto') {
        scale.x *= 0.207
        scale.z = scale.x
      }
      scale.multiplyScalar(0.5)
      const half = scale.clone()
      box.set(lower.copy(scale).negate(), upper.copy(scale))
      box.applyMatrix4(matrix.compose(origin, rot, scale.set(1, 1, 1)))
      const a = box.min,
        b = box.max
      if (!flat) {
        const up = new V(0, 1, 0).applyQuaternion(rot)
        const slope = up.y > 0.76 && up.y < 0.999 && half.y < Math.max(half.x, half.z) * 0.3
        if (b.y <= foot + 0.22 || (slope && a.y < foot + 0.22)) {
          if (b.y >= foot - 0.6)
            paint(support, a.x + radius * 0.35, a.z + radius * 0.35, b.x - radius * 0.35, b.z - radius * 0.35)
          continue
        }
        if (a.y > foot + 2 * e.half) continue
      }
      const pad = radius + 0.05
      const inverse = rot.clone().invert(),
        test = new V()
      const upright = flat || Math.abs(new V(0, 1, 0).applyQuaternion(rot).y) > 0.999
      paint(
        walls,
        a.x - pad,
        (flat ? a.y : a.z) - pad,
        b.x + pad,
        (flat ? b.y : b.z) + pad,
        !upright
          ? null
          : (x, y) => {
              test
                .set(x - origin.x, flat ? y - origin.y : 0, flat ? 0 : y - origin.z)
                .applyQuaternion(inverse)
              return (
                Math.abs(test.x) <= half.x + pad &&
                Math.abs(flat ? test.y : test.z) <= (flat ? half.y : half.z) + pad
              )
            },
      )
    }
    if (cache.size >= 12) cache.delete(cache.keys().next().value)
    cache.set(stamp, { walls: walls.slice(), support })
  }
  const start = index(from),
    end = index(to)
  if (start < 0 || end < 0) return []
  if (!flat && support[start]) for (let i = 0; i < w * h; i++) if (!support[i]) walls[i] = 1
  walls[start] = 0
  const path = route(walls, w, h, start, end),
    out = []
  // Collapse collinear stair steps. Keep every actual turn to respect corners.
  for (let i = 1; i < path.length; i++) {
    if (i + 1 < path.length && path[i] - path[i - 1] === path[i + 1] - path[i]) continue
    out.push(fromIndex(path[i]))
  }
  if (path.at(-1) === end) out.push(to.clone())
  return out
}
function routeGoal(e, flat) {
  const path = [
    e.start,
    ...(e.o.navPath.length ? e.o.navPath : [e.o.navOffset]).map((v) => new V().fromArray(v).add(e.start)),
  ]
  let visit = e.brain.visit % path.length
  const here = plane(e.body.translation(), flat)
  let goal = plane(path[visit], flat)
  if (here.distanceTo(goal) < Math.max(0.2, e.o.navSpeed * 0.07) || e.brain.stall > 1.2) {
    e.brain.visit = (visit + 1) % path.length
    goal = plane(path[e.brain.visit], flat)
    e.brain.stall = 0
    e.brain.rethink = 0
  }
  return goal
}
export function driveAgent(phys, e, dt) {
  const { a, top } = phys,
    { o, body: b, brain } = e
  const flat = a.flat,
    side = flat && !top
  const pos = b.translation(),
    vel = b.linvel(),
    here = plane(pos, flat)
  const target = o.navTarget ? a.view.entries.get(o.navTarget) : phys.player
  const targetPos =
    target && target !== e && !target.collected && target.active
      ? plane(target.group.getWorldPosition(new V()), flat)
      : null
  const dist = targetPos ? targetPos.distanceTo(here) : Infinity
  let mode = o.navMode
  if (mode === 'vigiar') mode = dist < o.navRange ? 'perseguir' : 'patrulhar'
  let destination
  if (mode === 'patrulhar') destination = routeGoal(e, flat)
  else if (targetPos && (!o.navRange || dist <= o.navRange)) {
    if (mode === 'fugir') {
      const escape = here.clone().sub(targetPos)
      if (escape.lengthSq() < 1e-6) escape.set(1, 0)
      destination = escape
        .normalize()
        .multiplyScalar(Math.max(3, Math.min(9, o.navRange || 5)))
        .add(here)
    } else if (dist > (mode === 'seguir' ? o.navStop : 0.08)) destination = targetPos
  }
  const direction = new P()
  if (destination) {
    if (side) {
      if (Math.abs(destination.x - here.x) > 0.12) direction.x = Math.sign(destination.x - here.x)
    } else {
      brain.rethink -= dt
      if (
        brain.mode !== mode ||
        brain.rethink <= 0 ||
        !brain.goal ||
        brain.goal.distanceToSquared(destination) > 4
      ) {
        brain.path = findPath(phys, e, here, destination, mode === 'patrulhar' ? null : target)
        brain.mode = mode
        brain.rethink = (mode === 'patrulhar' ? 0.85 : 0.27) + e.seed * 0.085
        brain.goal = destination.clone()
      }
      let tolerance = clamp(o.navSpeed * dt * 1.5, 0.07, 0.38)
      while (brain.path.length && brain.path[0].distanceTo(here) < tolerance) brain.path.shift()
      if (brain.path.length) direction.copy(brain.path[0]).sub(here).normalize()
    }
  } else {
    brain.rethink = 0
    brain.path = []
  }
  const wants = direction.lengthSq() > 0.01
  const travelled = brain.previous?.distanceTo(here) || 0
  brain.stall = wants && travelled < o.navSpeed * dt * 0.12 ? brain.stall + dt : 0
  brain.previous = here
  const speed = o.navSpeed
  let dy = vel.y
  if (side && wants && brain.stall > 0.24 && phys.grounded(e)) {
    dy = a.settings.jump
    brain.stall = 0
  }
  b.setLinvel(
    { x: speed * direction.x, y: top ? speed * direction.y : dy, z: flat ? 0 : speed * direction.y },
    true,
  )
  e.walk = wants
  e.airborne = side && !phys.grounded(e)
  if (wants) {
    if (flat && Math.abs(direction.x) > 0.05)
      e.model.scale.x = Math.sign(direction.x) * Math.abs(e.model.scale.x)
    else if (!flat) {
      const angle = Math.atan2(direction.x, direction.y) - e.group.rotation.y,
        delta = angle - e.model.rotation.y
      e.model.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * 0.24
    }
  }
}

export function gridIndex(x, y, w, h) {
  return Number.isFinite(x) && Number.isFinite(y) && w > 0 && h > 0
    ? Math.max(0, Math.min(h - 1, Math.round(y))) * w + Math.max(0, Math.min(w - 1, Math.round(x)))
    : -1
}
