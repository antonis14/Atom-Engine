import * as T from 'three'
import { readTransform } from './animate.js'
import { piece, add, roots, remove } from './project.js'
import { clamp, round, fail } from './util.js'
const V = T.Vector3,
  roundTo = (x, m) => Math.round(x / m) * m
const transNames = { translate: 'Movimento', scale: 'Escala', rotate: 'Rotação' }
export class Interactions {
  constructor(v) {
    this.v = v
    this.a = v.A
    this.drag = null
    this.keyPan = false
    const c = v.cv
    v.gizmo.disconnect()
    c.style.touchAction = 'none'
    for (let [k, f] of Object.entries({
      pointerdown: 'down',
      pointermove: 'move',
      pointerup: 'up',
      pointercancel: 'cancel',
      lostpointercapture: 'lost',
      wheel: 'wheel',
      dblclick: 'dbl',
    })) {
      c.addEventListener(
        k,
        (e) => {
          try {
            this[f](e)
          } catch (err) {
            this.cancel()
            this.a.error(err)
          }
        },
        { passive: false },
      )
    }
    c.oncontextmenu = (e) => e.preventDefault()
  }
  coords(e, button) {
    const p = this.v.screen(e)
    p.button = button
    return p
  }
  gizmoStart() {
    const v = this.v,
      a = this.a
    a.stopTimeline()
    this.wasChange = false
    if (a.editMode === 'editar') v.modeling.beginTransform()
    else if (v.gizmo.object === v.pivot) {
      this.beforePivot = v.pivot.matrixWorld.clone().invert()
      this.set = v.selectedEntries().map((e) => [e, e.group.matrixWorld.clone()])
    }
  }
  gizmoChange() {
    const v = this.v,
      a = this.a
    if (!v.gizmo.dragging) return
    this.wasChange = true
    if (a.editMode === 'editar') {
      v.modeling.applyTransform()
      return
    }
    if (v.gizmo.object === v.pivot) {
      v.pivot.updateMatrixWorld(true)
      const delta = v.pivot.matrixWorld.clone().multiply(this.beforePivot)
      for (const [e, m] of this.set) {
        let n = e.group
        n.parent.matrixWorld
          .clone()
          .invert()
          .multiply(delta)
          .multiply(m)
          .decompose(n.position, n.quaternion, n.scale)
      }
    }
    for (let e of v.selectedEntries()) {
      const n = e.group
      for (let k of ['x', 'y', 'z']) n.scale[k] = Math.max(0.001, n.scale[k])
      this.record(e)
    }
    v.updateSelection()
  }
  record(entry) {
    const n = entry.group,
      o = entry.o
    const z = o.pos[2],
      depth = o.dim[2],
      rx = o.rot[0],
      ry = o.rot[1]
    readTransform(n, o)
    if (this.a.flat) {
      o.pos[2] = z
      o.dim[2] = depth
      o.rot[0] = rx
      o.rot[1] = ry
      n.position.z = z + o.layer * 0.14
      n.scale.z = depth
    }
  }
  gizmoEnd() {
    this.doneGizmo = this.wasChange
  }
  dbl(e) {
    if (!this.a.editing || this.a.editMode !== 'objeto' || this.drag) return
    const h = this.v.hit(e)
    if (h) this.a.select(h.entry.o.id, { focus: true })
  }
  wheel(e) {
    if (!this.a.editing) return
    e.preventDefault()
    const v = this.v
    const plane = new T.Plane().setFromNormalAndCoplanarPoint(v.cam.getWorldDirection(new V()), v.target)
    const before = v.viewPoint(e, plane)
    v.autoFrame = null
    v.distance = clamp(v.distance * Math.exp(clamp(e.deltaY, -300, 300) * 0.00155), 0.12, 1800)
    if (before && v.flat) {
      let after = v.viewPoint(e, plane)
      if (after) v.target.add(before.sub(after))
    }
    v.invalidate()
  }
  down(e) {
    const a = this.a,
      v = this.v
    if (!a.editing || this.drag) return
    if (a.motionTimer) a.stopTimeline()
    e.preventDefault()
    v.cv.focus({ preventScroll: true })
    v.cv.setPointerCapture(e.pointerId)
    v.updateCamera()
    const d = (this.drag = {
      x: e.clientX,
      y: e.clientY,
      pointer: e.pointerId,
      type: 'idle',
      changed: false,
      yaw: v.yaw,
      pitch: v.pitch,
      target: v.target.clone(),
    })
    if (e.button !== 0 || e.altKey || this.keyPan || a.tool === 'pan' || a.tool === 'orbit') {
      d.type = a.flat || e.button === 1 || this.keyPan || a.tool === 'pan' || e.shiftKey ? 'pan' : 'orbit'
      d.right = e.button === 2
      return
    }
    if (a.flat && ['paint', 'erase'].includes(a.tool)) {
      d.type = 'tile'
      d.cells = new Set()
      this.paint(e)
      return
    }
    const g = v.gizmo
    if (g.object && g.enabled) {
      v.gizmoVisual.updateMatrixWorld(true)
      g.pointerHover(this.coords(e, 0))
      if (
        a.flat &&
        g.axis &&
        ((a.tool === 'rotate' && !['Z', 'E'].includes(g.axis)) ||
          (a.tool !== 'rotate' && ['Z', 'XZ', 'YZ'].includes(g.axis)))
      )
        g.axis = null
      if (g.axis && !e.shiftKey) {
        v.configureGizmo(e.ctrlKey)
        g.pointerDown(this.coords(e, 0))
        if (g.dragging) {
          d.type = 'gizmo'
          return
        }
      }
    }
    const h = v.hit(e)
    if (a.editMode !== 'objeto') {
      if (h && h.entry.o === a.item) {
        if (a.editMode === 'esculpir') {
          d.type = 'sculpt'
          v.modeling.startBrush(h)
          this.stroke(e, h)
          return
        }
        if (a.editMode === 'editar') {
          v.modeling.pick(h, e.shiftKey, e.altKey)
          return
        }
      } else if (h) {
        a.select(h.entry.o.id)
        return
      }
      d.type = a.flat ? 'pan' : 'orbit'
      return
    }
    if (!h) {
      d.type = a.flat ? 'pan' : 'orbit'
      d.clear = true
      return
    }
    if (!a.selected.includes(h.entry.o.id) || e.shiftKey) a.select(h.entry.o.id, { toggle: e.shiftKey })
    if (e.shiftKey || !a.selected.length || a.objects.some((o) => o.locked)) return
    d.type = 'direct'
    d.entries = v.selectedEntries().map((ent) => {
      const n = ent.group
      return { ent, pos: n.getWorldPosition(new V()), rot: n.rotation.clone(), dim: n.scale.clone() }
    })
    const normal = a.flat
      ? new V(0, 0, 1)
      : Math.abs(Math.sin(v.pitch)) > 0.23
        ? new V(0, 1, 0)
        : v.cam.getWorldDirection(new V())
    d.plane = new T.Plane().setFromNormalAndCoplanarPoint(normal, h.point)
    d.start = v.viewPoint(e, d.plane)
  }
  paint(e) {
    let v = this.v,
      a = this.a,
      d = this.drag,
      pt = v.dropPoint(e),
      step = a.tileSize || 1
    const x = round(roundTo(pt.x, step)),
      y = round(roundTo(pt.y, step)),
      k = x + ',' + y
    if (d.cells.has(k)) return
    d.cells.add(k)
    const found = a.p.items.find(
      (o) => o.tile && o.pos[0] === x && o.pos[1] === y && o.layer === (a.tileLayer || 0),
    )
    if (found) remove(a.p, [found.id])
    if (a.tool !== 'erase' && !e.ctrlKey) {
      if (a.p.items.length >= 1600) fail('Limite de peças da cena atingido.')
      let tipo = a.tile || 'retângulo'
      let item = piece(
        tipo,
        {
          nome: 'Tile ' + k,
          pos: [x, y, 0],
          dim: [step, step, 0.16],
          tile: true,
          layer: a.tileLayer || 0,
          cor: a.tileColor || '#67b579',
        },
        '2D',
      )
      if (a.tileImage) {
        item.tipo = 'sprite'
        item.tex = a.tileImage
        item.cor = '#ffffff'
        item.fisica = 'fixo'
      }
      add(a.p, item)
    } else if (!found) return
    a.selected = []
    v.sync()
    d.changed = true
  }
  stroke(e, h) {
    if (!h || h.entry.o !== this.a.item) return
    if (this.v.modeling.stroke(h, e)) this.drag.changed = true
  }
  move(e) {
    const v = this.v,
      d = this.drag,
      a = this.a
    if (!a.editing) return
    if (!d) {
      if (a.editMode === 'esculpir') {
        v.modeling.hover(v.hit(e))
        return
      }
      if (v.gizmo.object) v.gizmo.pointerHover(this.coords(e, -1))
      v.cv.style.cursor =
        a.tool === 'pan'
          ? 'grab'
          : v.gizmo.axis
            ? 'move'
            : ['paint', 'erase'].includes(a.tool)
              ? 'crosshair'
              : 'default'
      return
    }
    if (d.pointer !== e.pointerId) return
    let dx = e.clientX - d.x,
      dy = e.clientY - d.y
    if (d.type === 'gizmo') {
      v.configureGizmo(e.ctrlKey)
      v.gizmo.pointerMove(this.coords(e, -1))
      return
    }
    if (d.type === 'tile') {
      this.paint(e)
      return
    }
    if (d.type === 'sculpt') {
      this.stroke(e, v.hit(e))
      return
    }
    if (!d.changed && Math.hypot(dx, dy) < 3) return
    if (d.type === 'idle') return
    d.changed = true
    if (d.type === 'pan' || d.type === 'orbit') v.autoFrame = null
    if (d.type === 'pan') {
      const f = (v.distance * 0.768) / v.h
      v.target.copy(d.target).add(new V(-dx * f, dy * f, 0).applyQuaternion(v.cam.quaternion))
      v.invalidate()
      return
    }
    if (d.type === 'orbit') {
      v.yaw = d.yaw - dx * 0.009
      v.pitch = clamp(d.pitch + dy * 0.009, -1.569, 1.569)
      v.invalidate()
      return
    }
    if (d.type === 'direct') {
      const pt = v.viewPoint(e, d.plane)
      if (!pt || !d.start) return
      let dist = pt.sub(d.start),
        snap = a.snap || e.ctrlKey
      if (e.shiftKey && !a.flat) dist.set(0, (-dy * v.distance * 0.768) / v.h, 0)
      if (dist.length() > v.distance * 4) return
      for (let { ent, pos, rot, dim } of d.entries) {
        const n = ent.group
        if (a.tool === 'translate') {
          let world = pos.clone().add(dist)
          if (snap)
            for (let k of ['x', 'y', 'z']) if (Math.abs(dist[k]) > 1e-5) world[k] = roundTo(world[k], a.step)
          n.position.copy(n.parent.worldToLocal(world))
        } else if (a.tool === 'rotate') {
          let angle = dx * 0.016
          n.rotation.copy(rot)
          n.rotation[a.flat ? 'z' : 'y'] += snap ? roundTo(angle, Math.PI / 12) : angle
        } else {
          let f = clamp(Math.exp((dx - dy) * 0.008), 0.015, 120)
          n.scale.copy(dim).multiplyScalar(snap ? Math.max(0.1, roundTo(f, 0.1)) : f)
        }
        this.record(ent)
      }
      v.updateSelection()
    }
  }
  up(e) {
    const v = this.v,
      d = this.drag,
      a = this.a
    if (!d || e.pointerId !== d.pointer) return
    this.drag = null
    if (v.cv.hasPointerCapture(e.pointerId)) v.cv.releasePointerCapture(e.pointerId)
    if (d.type === 'gizmo') {
      this.doneGizmo = false
      v.gizmo.pointerUp(this.coords(e, 0))
      v.configureGizmo()
      if (this.doneGizmo) a.accept(transNames[a.tool] || 'Transformação', { keepMode: true })
      else v.selection()
      return
    }
    if (d.changed) {
      if (['direct', 'sculpt', 'tile'].includes(d.type)) {
        let name =
          d.type === 'sculpt' ? 'Pincel aplicado' : d.type === 'tile' ? 'Mapa atualizado' : transNames[a.tool]
        a.accept(name || 'Transformação', { keepMode: true })
      }
      return
    }
    if (d.right) {
      let h = v.hit(e)
      if (h && !a.selected.includes(h.entry.o.id)) a.select(h.entry.o.id)
      a.ui.context(e, h?.entry.o)
      return
    }
    if (d.clear) a.select([])
  }
  lost(e) {
    if (this.drag?.pointer === e.pointerId) this.cancel()
  }
  cancel() {
    const d = this.drag,
      v = this.v
    this.drag = null
    if (v.gizmo.dragging) {
      v.gizmo.dragging = false
      v.gizmo.axis = null
    }
    if (d && ['direct', 'gizmo', 'sculpt', 'tile'].includes(d.type)) this.a.cancel()
  }
}
