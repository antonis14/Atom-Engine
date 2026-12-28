import { vendor } from './vendor.js'
let R
import * as T from 'three'
import { clamp, fail } from './util.js'
import { playerMotor } from './kernel.js'
import { lightTypes } from './project.js'
import { driveAgent } from './navigation.js'
import { animateEntry } from './animate.js'

let ready
export const initPhysics = () =>
  (ready ??= vendor('physics')
    .then(async (module) => {
      R = module.default
      await R.init()
    })
    .catch((err) => {
      ready = null
      throw err
    }))
const zero = { x: 0, y: 0, z: 0 }
const v = (x) => new T.Vector3(x.x, x.y, x.z)
const q = (x) => new T.Quaternion(x.x, x.y, x.z, x.w)
function collisionShape(e, flat, sc, top) {
  let { o, model: m } = e,
    s = sc.clone().multiplyScalar(0.5)
  let type = o.collider,
    player = o.fisica === 'jogador' || !!e.brain
  if (flat) s.z = 0.24
  if (type === 'auto' && top && player)
    return R.ColliderDesc.cylinder(s.z, e.radius).setRotation(
      new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2),
    )
  if (type === 'auto') {
    type = player
      ? 'cápsula'
      : o.tipo === 'esfera' || o.tipo === 'círculo' || o.tipo === 'moeda'
        ? 'esfera'
        : o.tipo === 'cilindro'
          ? 'cilindro'
          : o.tipo === 'cápsula'
            ? 'cápsula'
            : o.tipo === 'terreno' || (o.tipo === 'malha' && o.fisica === 'fixo')
              ? 'malha'
              : o.tipo === 'cone'
                ? 'cone'
                : ['prisma', 'pirâmide', 'triângulo', 'hexágono', 'icosfera', 'malha'].includes(o.tipo)
                  ? 'convexo'
                  : o.tipo === 'árvore'
                    ? 'tronco'
                    : 'caixa'
  }
  const { x, y, z } = s
  if (type === 'esfera') {
    if (flat)
      return R.ColliderDesc.cylinder(z, Math.min(x, y)).setRotation(
        new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, 0), Math.PI / 2),
      )
    return R.ColliderDesc.ball(Math.min(x, y, z))
  }
  if (type === 'tronco')
    return R.ColliderDesc.cylinder(y * 0.77, Math.max(0.055, x * 0.207)).setTranslation(0, -y * 0.23, 0)
  if (type === 'cilindro') return R.ColliderDesc.cylinder(y, Math.min(x, z))
  if (type === 'cone') return R.ColliderDesc.cone(y, Math.min(x, z))
  if (type === 'cápsula') {
    let radius = Math.min(player ? x * 0.71 : x, y, flat ? 1e3 : z)
    return R.ColliderDesc.capsule(Math.max(0.001, y - radius), radius)
  }
  if ((type === 'malha' || type === 'convexo') && m.isMesh) {
    const geometry = m.geometry,
      p = geometry.attributes.position
    if (p.count < 100000 || type === 'malha') {
      let vertices = new Float32Array(p.count * 3)
      for (let i = 0; i < p.count; i++) {
        vertices[3 * i] = p.getX(i) * sc.x
        vertices[3 * i + 1] = p.getY(i) * sc.y
        vertices[3 * i + 2] = p.getZ(i) * sc.z
      }
      if (flat || o.tipo === 'triângulo') {
        const buffer = new Float32Array(vertices.length * 2)
        for (let i = 0; i < vertices.length; i += 3)
          for (let j of [0, vertices.length]) {
            buffer[i + j] = vertices[i]
            buffer[i + j + 1] = vertices[i + 1]
            buffer[i + j + 2] = (j ? -1 : 1) * Math.max(0.025, z)
          }
        vertices = buffer
      }
      if (type === 'malha' && !flat && o.fisica === 'fixo')
        return R.ColliderDesc.trimesh(
          vertices,
          new Uint32Array(geometry.index?.array || Array.from({ length: p.count }, (_, i) => i)),
        )
      const shape = R.ColliderDesc.convexHull(vertices)
      if (shape) return shape
    }
  }
  return R.ColliderDesc.cuboid(Math.max(x, 0.006), Math.max(y, 0.006), Math.max(z, 0.006))
}
export function worldTransform(e, position, rotation) {
  let n = e.group
  if (position !== null) n.position.copy(n.parent.worldToLocal(v(position)))
  if (rotation)
    n.quaternion.copy(n.parent.getWorldQuaternion(new T.Quaternion()).invert().multiply(q(rotation)))
  n.updateMatrixWorld(true)
}
export class Dynamics {
  constructor(sim) {
    this.sim = sim
    this.a = sim.a
    this.byCollider = new Map()
    this.agents = []
    this.motor = new Float32Array(5)
    this.top = this.a.flat && this.a.settings.style === 'superior'
    this.world = new R.World({ x: 0, y: this.top ? 0 : -this.a.settings.gravity, z: 0 })
    this.world.timestep = 1 / 60
    this.events = new R.EventQueue(true)
    const entries = this.a.view.entries
    for (let e of entries.values()) this.add(e)
    for (let e of entries.values())
      if (e.o.joint && e.body) {
        const parent = entries.get(e.o.joint)
        if (!parent?.body || parent === e) continue
        const dist = e.o.length || v(e.body.translation()).distanceTo(parent.body.translation())
        const anchor = new T.Vector3().fromArray(e.o.anchor),
          remote = new T.Vector3().fromArray(e.o.remoteAnchor)
        let type = e.o.link || 'corda',
          param =
            type === 'mola'
              ? R.JointData.spring(dist, e.o.stiffness, e.o.springDamping, remote, anchor)
              : R.JointData.rope(dist, remote, anchor)
        this.world.createImpulseJoint(param, parent.body, e.body, true)
      }
  }
  add(e) {
    const { o, group: g } = e,
      flat = this.a.flat
    if (!e.active || lightTypes.includes(o.tipo)) return
    const agent = o.navMode !== 'nenhum'
    let sensor =
      !agent &&
      (o.fisica === 'sensor' ||
        ['coletar', 'perigo', 'vitória', 'checkpoint', 'próxima cena', 'impulso'].includes(o.acao))
    if (!agent && !sensor && o.fisica === 'visual') return
    let dynamic = agent || (!sensor && ['livre', 'jogador'].includes(o.fisica))
    let moving = !!(
      o.keys.length ||
      ['flutuar', 'pular', 'balançar', 'girar'].includes(o.anim) ||
      o.fisica === 'cinemático'
    )
    let player = !agent && o.fisica === 'jogador' && !sensor
    if (player && this.player) {
      player = false
      this.a.say('Jogador adicional tratado como corpo livre: ' + o.nome, 'error')
    }
    let desc = dynamic
      ? R.RigidBodyDesc.dynamic()
      : moving
        ? R.RigidBodyDesc.kinematicPositionBased()
        : R.RigidBodyDesc.fixed()
    const pos = g.getWorldPosition(new T.Vector3()),
      rot = g.getWorldQuaternion(new T.Quaternion()),
      sc = g.getWorldScale(new T.Vector3())
    e.start = pos.clone()
    e.z = pos.z
    e.half = Math.abs(sc.y) * 0.5
    e.radius = this.top
      ? Math.max(0.02, Math.min(sc.x, sc.y) * 0.419)
      : Math.max(0.02, Math.min(sc.x * 0.355, e.half, flat ? 1e4 : sc.z * 0.5))
    if (agent) {
      e.brain = { visit: 1, rethink: 0, path: [], stall: 0 }
      e.seed = (this.agents.length * 0.6180339) % 1
      this.agents.push(e)
    }
    if (flat) pos.z = 0
    desc
      .setTranslation(pos.x, pos.y, pos.z)
      .setRotation(rot)
      .setGravityScale(o.gravity)
      .setLinearDamping(o.damping)
      .setCcdEnabled(dynamic)
    if (flat) desc.enabledTranslations(true, true, false).enabledRotations(false, false, true)
    if (player || agent || o.fixRot) desc.lockRotations()
    const b = this.world.createRigidBody(desc)
    let shape = collisionShape(e, flat, sc, this.top)
    shape
      .setRestitution(o.quique)
      .setFriction(player || agent ? 0 : o.atrito)
      .setSensor(sensor)
      .setMass(o.massa)
      .setActiveEvents(R.ActiveEvents.COLLISION_EVENTS)
    if (player || agent) shape.setFrictionCombineRule(R.CoefficientCombineRule.Min)
    else shape.setRestitutionCombineRule(R.CoefficientCombineRule.Max)
    let collider = this.world.createCollider(shape, b)
    this.byCollider.set(collider.handle, e)
    Object.assign(e, { body: b, collider, sensor, dynamic, kinematic: !dynamic && moving })
    if (player) {
      this.player = e
      this.spawn = e.start.clone()
      this.halfHeight = sc.y * 0.5
    } else if (!agent && dynamic && this.a.settings.kick)
      b.setLinvel({ x: 0, y: this.a.settings.kick, z: 0 }, true)
  }
  remove(e) {
    if (e.collider) this.byCollider.delete(e.collider.handle)
    if (e.body) this.world.removeRigidBody(e.body)
    if (e === this.player) this.player = null
    this.agents = this.agents.filter((other) => other !== e)
  }
  grounded(e) {
    if (this.top) return true
    let pos = e.body.translation(),
      h = e.half
    if (e.body.linvel().y > 0.75) return false
    const s = e.group.getWorldScale(new T.Vector3())
    h = Math.abs(s.y) * 0.5
    for (const [x, z] of [
      [0, 0],
      [-0.18, 0],
      [0.18, 0],
      ...(this.a.flat
        ? []
        : [
            [0, 0.18],
            [0, -0.18],
          ]),
    ]) {
      let hit = this.world.castRayAndGetNormal(
        new R.Ray({ x: pos.x + x * s.x, y: pos.y, z: pos.z + z * s.z }, { x: 0, y: -1, z: 0 }),
        h + 0.068,
        true,
        R.QueryFilterFlags.EXCLUDE_SENSORS,
        undefined,
        undefined,
        e.body,
      )
      if (hit && hit.normal.y > 0.42) return true
    }
    return false
  }
  controls(dt) {
    for (const agent of this.agents) if (!agent.collected) driveAgent(this, agent, dt)
    const e = this.player
    if (!e || e.collected) return
    const { keys, press, a } = this.sim,
      b = e.body,
      vel = b.linvel()
    let key = (...ks) => +ks.some((k) => keys.has(k))
    let x = key('KeyD', 'ArrowRight') - key('KeyA', 'ArrowLeft'),
      z = key('KeyS', 'ArrowDown') - key('KeyW', 'ArrowUp')
    if (!a.flat && a.settings.cam === 'câmera') {
      const f = a.view.cam.getWorldDirection(new T.Vector3())
      f.y = 0
      if (f.lengthSq() > 1e-8) {
        f.normalize()
        ;[x, z] = [-f.z * x - f.x * z, f.x * x - f.z * z]
      }
    }
    let grounded = this.grounded(e),
      jump = press.has('Space') || (a.flat && !this.top && (press.has('ArrowUp') || press.has('KeyW')))
    this.motor.set([vel.x, vel.y, this.top ? -vel.y : vel.z])
    let didJump = playerMotor(
      this.motor,
      x,
      a.flat && !this.top ? 0 : z,
      a.settings,
      grounded,
      jump && !this.top,
      dt,
    )
    if (didJump) this.sim.sound('jump')
    b.setLinvel(
      { x: this.motor[0], y: this.top ? -this.motor[2] : this.motor[1], z: a.flat ? 0 : this.motor[2] },
      true,
    )
    e.walk = !!(x || (z && (!a.flat || this.top)))
    e.airborne = !grounded
    if (e.model.userData.rig && e.walk) {
      if (a.flat) {
        if (x) e.model.scale.x = Math.sign(x) * Math.abs(e.model.scale.x)
      } else {
        let desired = Math.atan2(x, z) - e.group.rotation.y,
          current = e.model.rotation.y
        e.model.rotation.y += Math.atan2(Math.sin(desired - current), Math.cos(desired - current)) * 0.26
      }
    }
  }
  integrate(dt) {
    const { sim, a, world } = this
    for (let e of a.view.entries.values()) {
      if (e.collected) continue
      animateEntry(e, sim.time, a)
      if (e.kinematic) {
        let p = e.group.getWorldPosition(new T.Vector3())
        if (a.flat) p.z = 0
        e.body.setNextKinematicTranslation(p)
        e.body.setNextKinematicRotation(e.group.getWorldQuaternion(new T.Quaternion()))
      }
    }
    world.step(this.events)
    for (let e of a.view.entries.values())
      if (e.dynamic && !e.collected) {
        let b = e.body,
          p = v(b.translation())
        if (!this.top && p.y < a.settings.killY) {
          this.respawn(e)
          p = v(b.translation())
        }
        if (a.flat) p.z = e.z
        worldTransform(e, p, b.rotation())
      }
    const list = []
    this.events.drainCollisionEvents((x, y, started) =>
      list.push([this.byCollider.get(x), this.byCollider.get(y), started]),
    )
    for (let [x, y, started] of list) {
      if (!x || !y || x.collected || y.collected) continue
      sim.queue.push([started ? (x.sensor || y.sensor ? 'trigger' : 'touch') : 'exit', x.o.id, y.o.id])
      if (!started) continue
      const other = x === this.player ? y : y === this.player ? x : null
      if (other) sim.trigger(other)
      else
        for (const [pad, actor] of [
          [x, y],
          [y, x],
        ])
          if (pad.o.acao === 'impulso' && actor.o.fisica === 'livre' && actor.dynamic) sim.trigger(pad, actor)
    }
  }
  respawn(e = this.player) {
    if (!e) return
    const pos = (e === this.player ? this.spawn : e.start).clone()
    if (this.a.flat) pos.z = 0
    e.body.setTranslation(pos, true)
    e.body.setLinvel(zero, true)
    e.body.setAngvel(zero, true)
    if (e.brain) {
      e.brain.rethink = 0
      e.brain.stall = 0
    }
    if (e === this.player) {
      this.motor.fill(0)
      this.sim.sound('hit')
    }
  }
  dispose() {
    this.world?.free()
    this.events?.free()
    this.byCollider.clear()
    this.player = null
    this.agents.length = 0
  }
}
