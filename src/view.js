import { bindSkin, poseSkin } from './skinning.js'
import * as T from 'three'
import { TransformControls } from 'three/addons/controls/TransformControls.js'
import { artTypes, lightTypes, roots, piece } from './project.js'
import { geometry, meshVersion } from './mesh.js'
import { artwork, pose } from './art.js'
import { surface, importedModel } from './assets.js'
import { particles, followEffect } from './effects.js'
import { transform, readTransform, animateEntry } from './animate.js'
import { clamp, round, fail, $, id } from './util.js'
import { Interactions } from './interaction.js'
import { ModelTools } from './model-tools.js'
export const V = T.Vector3
const LOOK = [
  'tipo',
  'cor',
  'bevel',
  'forma',
  'mat',
  'segments',
  'smooth',
  'metal',
  'rough',
  'alpha',
  'glow',
  'tex',
  'tiling',
  'height',
  'freq',
  'seed',
  'source',
  'clip',
  'text',
  'shadow',
  'camFov',
  'lightType',
  'range',
  'power',
  'efeito',
  'intensidade',
  'fxSize',
  'fxSpeed',
  'fxWidth',
  'fxColor',
  'fxOffset',
  'fxLife',
  'fxWind',
  'fxGravity',
  'fxEndSize',

  'cols',
  'rows',
  'layer',
]
function key(o, flat, style) {
  return JSON.stringify([
    flat,
    style,
    meshVersion(o.mesh),
    meshVersion(o.skin),
    meshVersion(o.matGraph),
    ...LOOK.map((k) => o[k]),
  ])
}
function dispose(root) {
  if (!root) return
  root.removeFromParent()
  root.traverse((n) => {
    if (n.isSkinnedMesh) n.skeleton.dispose()
    if (!n.userData.shared) n.geometry?.dispose()
    if (n.material)
      for (let m of [].concat(n.material)) {
        if (!n.userData.shared && !m.map?.userData.sharedTex) m.map?.dispose()
        m.dispose()
      }
    if (n.isLight) n.dispose?.()
  })
}
function marker(tipo, cor) {
  let g = new T.Group(),
    mesh
  if (tipo === 'câmera') {
    mesh = new T.Mesh(new T.BoxGeometry(0.5, 0.37, 0.4), new T.MeshBasicMaterial({ color: '#94a7bd' }))
    let f = new T.LineSegments(
      new T.EdgesGeometry(
        new T.CylinderGeometry(0.14, 0.45, 0.46, 4, 1, true)
          .rotateY(Math.PI / 4)
          .rotateX(Math.PI / 2)
          .translate(0, 0, -0.43),
      ),
      new T.LineBasicMaterial({ color: 0xbcd7ef }),
    )
    g.add(f)
  } else
    mesh = new T.Mesh(
      new T.IcosahedronGeometry(0.137, 0),
      new T.MeshBasicMaterial({ color: cor, wireframe: true }),
    )
  g.add(mesh)
  g.traverse((n) => (n.userData.helper = true))
  return g
}
export function buildModel(o, flat) {
  let model, mixer, clips, light, helper
  if (artTypes.includes(o.tipo) || o.tipo === 'plataforma') model = artwork(o, flat)
  else if (o.tipo === 'modelo') {
    let m = importedModel(o)
    model = m.root
    mixer = m.mixer
    clips = m.clips
  } else if (lightTypes.includes(o.tipo)) {
    model = new T.Group()
    if (o.tipo !== 'grupo') {
      helper = marker(o.tipo, o.tipo === 'emissor' ? '#ffc47a' : o.cor)
      model.add(helper)
    }
    if (o.tipo === 'luz') {
      light =
        o.lightType === 'sol'
          ? new T.DirectionalLight(o.cor, o.power)
          : new T.PointLight(o.cor, o.power, o.range)
      model.add(light)
      if (light.isDirectionalLight) {
        light.target.position.set(0, -1, -0.35)
        model.add(light.target)
      }
    }
  } else if (o.skin) model = bindSkin(geometry(o, flat), surface(o, flat), o.skin)
  else model = new T.Mesh(geometry(o, flat), surface(o, flat))
  model.name = o.nome
  return { model, mixer, clips, light, helper }
}
export class View {
  constructor(A, canvas) {
    this.A = A
    A.view = this
    this.cv = canvas
    this.el = canvas.parentElement
    this.renderer = new T.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: false,
    })
    const r = this.renderer
    r.setPixelRatio(Math.min(2, devicePixelRatio || 1))
    r.shadowMap.enabled = true
    r.shadowMap.type = T.PCFSoftShadowMap
    this.scene = new T.Scene()
    this.entries = new Map()
    this.root = new T.Group()
    this.effects = new T.Group()
    this.editor = new T.Group()
    this.scene.add(this.root, this.effects, this.editor)
    this.sun = new T.DirectionalLight('#fff0dc', 2.3)
    this.sun.position.set(-6, 11, 6)
    this.sun.castShadow = true
    this.sun.shadow.mapSize.set(1536, 1536)
    this.sun.shadow.autoUpdate = false
    this.sun.shadow.needsUpdate = true
    Object.assign(this.sun.shadow.camera, { left: -11, right: 11, top: 11, bottom: -11, near: 0.1, far: 50 })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.sun.shadow.bias = -0.00035
    this.sun.shadow.normalBias = 0.021
    this.ambient = new T.HemisphereLight(0xfffaff, 0xa6b7df, 1.45)
    this.rim = new T.DirectionalLight(0xb7ddff, 0.62)
    this.rim.position.set(3, 4, -6)
    this.scene.add(this.sun, this.sun.target, this.ambient, this.rim)
    this.grid = new T.GridHelper(160, 160, 0x696e76, 0x686e78)
    this.grid.material.transparent = true
    this.grid.material.opacity = 0.41
    this.grid.material.depthWrite = false
    this.editor.add(this.grid)
    this.axisLines = [0xb45454, 0x4e8ace].map((c, i) => {
      const g = new T.BufferGeometry().setFromPoints([
        new V(i ? 0 : -80, 0, i ? -80 : 0),
        new V(i ? 0 : 80, 0, i ? 80 : 0),
      ])
      let line = new T.Line(g, new T.LineBasicMaterial({ color: c, transparent: true, opacity: 0.86 }))
      this.editor.add(line)
      return line
    })
    this.boxes = new T.Group()
    this.editor.add(this.boxes)
    this.pivot = new T.Object3D()
    this.scene.add(this.pivot)
    this.persp = new T.PerspectiveCamera(42, 1, 0.012, 8000)
    this.ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 8000)
    this.cam = this.persp
    this.target = new V()
    this.pointer = new T.Vector2()
    this.ray = new T.Raycaster()
    this.gizmo = new TransformControls(this.cam, canvas)
    this.gizmo.setSize(0.87)
    this.gizmoVisual = this.gizmo.getHelper()
    this.editor.add(this.gizmoVisual)
    this.modeling = new ModelTools(this)
    this.interact = new Interactions(this)
    this.gizmo.addEventListener('change', () => this.invalidate())
    this.gizmo.addEventListener('mouseDown', () => this.interact.gizmoStart())
    this.gizmo.addEventListener('objectChange', () => this.interact.gizmoChange())
    this.gizmo.addEventListener('mouseUp', () => this.interact.gizmoEnd())
    this.reset()
    this.resize = new ResizeObserver(() => this.measure())
    this.resize.observe(this.el)
    this.measure()
  }
  reset() {
    this.yaw = this.A.p.mode === 'Modelo' ? 0.684 : 0.465
    this.pitch = this.A.p.mode === 'Modelo' ? 0.42 : 0.467
    this.orthographic = false
    this.target.set(0, 1, 0)
    this.distance = 13
    this.modeling.clear()
    this.interact.drag = null
  }
  get editing() {
    return this.A.editing
  }
  get aspect() {
    return Math.max(0.1, this.w / Math.max(1, this.h))
  }
  get flat() {
    return this.A.flat
  }
  measure() {
    const w = this.el.clientWidth,
      h = this.el.clientHeight
    if (!w || !h) return
    this.w = w
    this.h = h
    this.renderer.setSize(w, h, false)
    if (this.autoFrame && this.A.editing && !this.interact?.drag) this.frame(...this.autoFrame)
    this.invalidate()
  }
  invalidate() {
    this.dirty = true
  }
  clearComponent() {
    this.modeling.clear()
  }
  removeEntry(entry) {
    if (!entry) return
    entry.mixer?.stopAllAction()
    entry.group.removeFromParent()
    dispose(entry.model)
    dispose(entry.fx?.node)
    this.entries.delete(entry.o.id)
  }
  sync(force = false) {
    const A = this.A,
      p = A.p
    const ids = new Set(p.items.map((o) => o.id))
    for (let [k, e] of this.entries) if (force || !ids.has(k)) this.removeEntry(e)
    this.hasMotion = false
    const lights = [],
      fires = []
    for (let o of p.items) {
      let sig = key(o, A.flat, A.style),
        e = this.entries.get(o.id)
      if (!e || e.sig !== sig) {
        this.removeEntry(e)
        let group = new T.Group(),
          data = buildModel(o, A.flat)
        e = { ...data, group, sig, o }
        this.entries.set(o.id, e)
        e.group.userData.atomId = o.id
        e.group.add(e.model)
        if (o.efeito !== 'nenhum' && o.intensidade > 0) {
          e.fx = particles(o, A.flat)
          this.effects.add(e.fx.node)
        }
        e.model.traverse((m) => {
          if (!m.isMesh || m.userData.helper) return
          m.castShadow = m.receiveShadow = o.shadow && !A.flat && o.alpha > 0.5
          if (A.style === 'arame' && A.editing) for (let mat of [].concat(m.material)) mat.wireframe = true
          if (A.style === 'argila' && A.editing) {
            const prev = m.material
            m.material = new T.MeshStandardMaterial({
              color: '#b8bdc2',
              roughness: 0.82,
              flatShading: !o.smooth,
              side: T.DoubleSide,
            })
            for (let mat of [].concat(prev)) {
              if (!m.userData.shared && !mat.map?.userData.sharedTex) mat.map?.dispose()
              mat.dispose()
            }
          }
        })
      }
      e.o = o
      e.group.name = o.nome
      e.group.visible = o.visible !== false
      e.collected = false
      e.walk = false
      e.airborne = false
      e.body = null
      e.dynamic = false
      e.brain = null
      e.collider = null
      e.kinematic = false
      transform(e.group, o)
      if (A.flat) {
        e.group.rotation.x = 0
        e.group.rotation.y = 0
        e.group.position.z = o.pos[2] + o.layer * 0.14
        e.model.traverse((n) => {
          if (n.isMesh) n.renderOrder = o.layer
        })
      }
      if (e.helper) e.helper.visible = A.editing
      if (e.fx?.fire) fires.push([e, e.fx.fire])
      if (e.light) lights.push([e, e.light])
      if (e.fx || e.model.userData.rig || e.mixer || (o.tipo === 'sprite' && o.cols * o.rows > 1))
        this.hasMotion = true
      if (o.skin) poseSkin(e.model, o.pose)
      if (e.model.userData.rig) {
        e.model.rotation.set(0, 0, 0)
        pose(e.model, 'parado', 0, false, false, o.pose)
      }
      if (e.fx) e.fxBounds = null
    }
    // Detach before reparenting to avoid transient cycles when restoring history.
    for (let e of this.entries.values())
      if (e.group.parent?.userData.atomId !== e.o.parent) e.group.removeFromParent()
    for (let o of p.items) {
      const e = this.entries.get(o.id),
        par = this.entries.get(o.parent)
      if (!e.group.parent) (par?.group || this.root).add(e.group)
      e.active = e.group.visible
      for (let a = par; a; a = this.entries.get(a.o.parent)) e.active = e.active && a.group.visible
    }
    this.root.updateMatrixWorld(true)
    this.lightSets = [
      [lights, 8],
      [fires, 4],
    ]
    this.fitShadows()
    this.environment()
    this.selection()
  }
  fitShadows() {
    const bounds = new T.Box3()
    for (const e of this.entries.values())
      if (e.active && e.o.shadow && !e.light && !e.helper) bounds.expandByObject(e.model)
    if (bounds.isEmpty()) return
    const c = bounds.getCenter(new T.Vector3()),
      r = Math.max(4, bounds.getSize(new T.Vector3()).length() * 0.55)
    this.sun.target.position.copy(c)
    this.sun.position
      .set(-6, 11, 6)
      .normalize()
      .multiplyScalar(r * 2)
      .add(c)
    Object.assign(this.sun.shadow.camera, { left: -r, right: r, bottom: -r, top: r, far: r * 4 })
    this.sun.shadow.camera.updateProjectionMatrix()
    this.sun.shadow.needsUpdate = true
  }
  prioritizeLights() {
    const point = new T.Vector3()
    for (const [list, max] of this.lightSets || []) {
      for (const pair of list)
        pair[2] =
          pair[0].active && !pair[0].collected
            ? pair[0].group.getWorldPosition(point).distanceToSquared(this.cam.position)
            : Infinity
      list.sort((a, b) => a[2] - b[2])
      list.forEach((pair, i) => (pair[1].visible = i < max && Number.isFinite(pair[2])))
    }
  }
  environment() {
    const A = this.A,
      s = (this.lighting = A.settings.night
        ? {
            ...A.settings,
            sky: '#101630',
            horizon: '#39446a',
            ambient: A.settings.ambient * 0.35,
            sun: A.settings.sun * 0.18,
            haze: Math.max(0.25, A.settings.haze),
          }
        : A.settings),
      game = !A.editing,
      sky = s.night || game || A.flat || A.showSky,
      mod = A.workspace === 'modelo'
    this.editor.visible = !game
    this.cv.style.background = sky
      ? 'linear-gradient(180deg,' + s.sky + ' 0%,' + s.horizon + ' 86%)'
      : mod
        ? 'radial-gradient(ellipse at 50% 34%,#535559,#34363a)'
        : 'linear-gradient(180deg, #434850 0%, #35393e 74%,#31353b)'
    this.rim.intensity = s.night ? 0.3 : 0.62
    this.fog ??= new T.FogExp2()
    this.fog.color.set(s.horizon)
    this.fog.density = s.haze * 0.01
    this.scene.fog = s.haze > 0 ? this.fog : null
    this.ambient.intensity = s.ambient
    this.sun.intensity = s.sun
    this.sun.castShadow = s.shadows && !A.flat && A.quality !== 'rápida'
    this.sun.shadow.needsUpdate = true
    this.grid.rotation.x = A.flat ? Math.PI / 2 : 0
    this.grid.position.set(
      0,
      A.flat ? 0 : -0.002,
      A.flat
        ? Math.min(-4, ...Array.from(this.entries.values(), (e) => e.group.matrixWorld.elements[14] - 1))
        : 0,
    )
    this.grid.visible = A.showGrid
    this.axisLines.forEach((line, i) => {
      line.visible = A.showGrid
      line.rotation.x = A.flat ? Math.PI / 2 : 0
      line.position.z = A.flat ? this.grid.position.z + 0.01 : 0
      if (i) line.material.color.set(A.flat ? 0x57b479 : 0x4e8ace)
    })
    for (const e of this.entries.values()) if (e.helper) e.helper.visible = !game
    this.invalidate()
  }
  frame(selected = false, initial = false) {
    this.autoFrame = [selected, initial]
    const A = this.A,
      box = new T.Box3()
    const rootsToFit = selected
      ? A.objects
      : A.p.items.filter((o) => !o.parent && !['câmera', 'luz'].includes(o.tipo))
    this.root.updateMatrixWorld(true)
    let includesEffect = false
    for (let o of rootsToFit) {
      const e = this.entries.get(o.id)
      if (!e?.active) continue
      box.expandByObject(e.group)
      if (e.fx && (selected || rootsToFit.length < 4)) {
        includesEffect = true
        followEffect(e, A.flat, this.cv.height, 0.47)
        e.fx.node.geometry.computeBoundingBox()
        box.expandByObject(e.fx.node)
      }
    }
    if (box.isEmpty()) {
      this.target.set(0, 0.6, 0)
      this.distance = 9
    } else {
      box.getCenter(this.target)
      let d = box.getSize(new V())
      this.distance = Math.max(
        1.6,
        Math.max(
          (d.x + Math.abs(Math.sin(this.yaw)) * d.z * 0.4) / this.aspect,
          d.y + Math.sin(this.pitch) * d.z,
        ) *
          1.64 +
          d.z * 0.69,
      )
      if (A.flat) this.distance = Math.max(2, Math.max(d.x / this.aspect, d.y) * 1.48)
      if (initial && A.settings.initialFrame && !A.flat) {
        const { distance, width, target } = A.settings.initialFrame
        this.distance = Math.max(distance, width / this.aspect)
        this.target.fromArray(target)
      }
      if (initial && A.flat && A.item?.fisica === 'jogador') {
        this.distance = 14
        this.target.set(-3, 1.8, 0)
      }
      if (!includesEffect && A.p.mode === 'Modelo' && rootsToFit.length === 1)
        this.distance = Math.max(2, (Math.max(d.x, d.y, d.z) * 3.2) / Math.min(1, this.aspect))
    }
    if (A.flat) this.target.z = 0
    this.invalidate()
  }
  spawn(o) {
    let p = this.target.clone()
    p.y = o.tipo === 'grupo' || o.tipo === 'emissor' ? 0 : o.dim[1] / 2
    if (o.tipo === 'luz') p.y = 3
    if (this.flat) p.z = 0
    const taken = this.A.p.items.filter(
      (q) => !q.parent && !['grupo', 'luz', 'câmera'].includes(q.tipo) && q.visible && q.dim[0] < 5,
    )
    const start = p.x
    for (
      let i = 0;
      i < 25 &&
      taken.some(
        (q) =>
          Math.abs(q.pos[0] - p.x) < (q.dim[0] + o.dim[0]) * 0.47 &&
          Math.abs(q.pos[2] - p.z) < (q.dim[2] + o.dim[2]) * 0.5,
      );
      i++
    )
      p.x = start + (i % 2 ? 1 : -1) * (1 + Math.floor(i / 2)) * (o.dim[0] + 0.25)
    return p.toArray().map((x) => round(x))
  }
  selectedEntries() {
    return roots(this.A.p.items, this.A.selected)
      .map((o) => this.entries.get(o.id))
      .filter((e) => e?.active)
  }
  selection() {
    const A = this.A,
      g = this.gizmo
    this.boxes.children.slice().forEach(dispose)
    if (!this.editing || A.playingTimeline || A.scrubbing) {
      g.detach()
      this.modeling.clear()
      this.invalidate()
      return
    }
    const selected = this.selectedEntries()
    this.root.updateMatrixWorld(true)
    if (A.editMode === 'objeto') {
      for (let e of selected) {
        const helper = new T.BoxHelper(e.group, e.o.locked ? 0xa6aeb5 : 0xffa638)
        helper.material.transparent = true
        helper.material.opacity = 0.89
        helper.material.depthTest = false
        helper.material.depthWrite = false
        helper.renderOrder = 910
        helper.frustumCulled = false
        this.boxes.add(helper)
        if (['patrulhar', 'vigiar'].includes(e.o.navMode)) {
          const offsets = e.o.navPath.length ? e.o.navPath : [e.o.navOffset]
          const path = [
            new V(),
            ...offsets.map((t) => new V(t[0], A.flat ? t[1] : 0, A.flat ? 0 : t[2])),
            new V(),
          ]
          const line = new T.Line(
            new T.BufferGeometry().setFromPoints(path),
            new T.LineDashedMaterial({
              color: 0xffcc52,
              depthTest: false,
              depthWrite: false,
              transparent: true,
              dashSize: 0.18,
              gapSize: 0.12,
            }),
          )
          line.renderOrder = 905
          line.computeLineDistances()
          line.update = () => e.group.getWorldPosition(line.position)
          line.update()
          this.boxes.add(line)
          const pts = new T.Points(
            new T.BufferGeometry().setFromPoints(path.slice(1, -1)),
            new T.PointsMaterial({
              color: 0xffd679,
              size: 7,
              sizeAttenuation: false,
              depthTest: false,
              depthWrite: false,
              transparent: true,
            }),
          )
          pts.renderOrder = 906
          pts.update = () => e.group.getWorldPosition(pts.position)
          pts.update()
          this.boxes.add(pts)
        }
      }
    }
    if (!g.dragging) {
      g.detach()
      const can =
        selected.length &&
        selected.every((e) => !e.o.locked) &&
        ['translate', 'scale', 'rotate'].includes(A.tool)
      if (A.editMode === 'objeto' && can) {
        if (selected.length === 1) g.attach(selected[0].group)
        else {
          this.pivot.position.set(0, 0, 0)
          this.pivot.scale.setScalar(1)
          this.pivot.quaternion.identity()
          for (let e of selected) this.pivot.position.add(e.group.getWorldPosition(new V()))
          this.pivot.position.divideScalar(selected.length)
          this.pivot.updateMatrixWorld(true)
          g.attach(this.pivot)
        }
      }
      this.modeling.display()
      this.configureGizmo()
    }
    this.invalidate()
  }
  configureGizmo(mod = false) {
    const A = this.A,
      g = this.gizmo
    let mode = ['translate', 'scale', 'rotate'].includes(A.tool) ? A.tool : 'translate'
    g.setMode(mode)
    g.setSpace(A.local || mode === 'scale' ? 'local' : 'world')
    g.showX = g.showY = !A.flat || mode !== 'rotate'
    g.showZ = !A.flat || mode === 'rotate'
    let snap = A.snap || mod
    g.setTranslationSnap(snap ? A.step : null)
    g.setRotationSnap(snap ? Math.PI / 12 : null)
    g.setScaleSnap(snap ? 0.1 : null)
  }
  updateSelection() {
    this.autoFrame = null
    this.sun.shadow.needsUpdate = true
    this.root.updateMatrixWorld(true)
    this.boxes.children.forEach((h) => h.update())
    this.invalidate()
    this.A.ui?.syncValues()
  }
  aim(axis) {
    if (this.flat) return
    const preset = {
      x: [Math.PI / 2, 0],
      y: [0, Math.PI / 2 - 0.0001],
      z: [0, 0],
      '-x': [-Math.PI / 2, 0],
      '-y': [0, -Math.PI / 2 + 0.0001],
      '-z': [Math.PI, 0],
    }
    if (preset[axis]) {
      ;[this.yaw, this.pitch] = preset[axis]
      this.orthographic = true
    } else {
      this.yaw = 0.64
      this.pitch = 0.45
      this.orthographic = false
    }
    this.invalidate()
  }
  updateCamera(game = !this.A.editing, aspect = this.aspect) {
    const A = this.A,
      s = A.settings
    let ortho = A.flat || (!game && this.orthographic)
    this.cam = ortho ? this.ortho : this.persp
    this.gizmo.camera = this.cam
    let cam = this.cam,
      d = game ? s.distance : this.distance,
      target = this.target.clone(),
      follow,
      custom
    cam.up.set(0, 1, 0)
    if (game) {
      follow = [...this.entries.values()].find((e) => e.active && e.o.fisica === 'jogador')
      custom = [...this.entries.values()].find((e) => e.active && e.o.tipo === 'câmera')
      if (s.cam === 'câmera' && custom) {
        custom.group.getWorldPosition(target)
      } else if (s.cam === 'seguir' && follow) {
        follow.group.getWorldPosition(target)
        target.y += A.flat ? s.camY : 0.44
        if (A.flat) target.x += s.camX
      } else target.set(s.camX, s.camY, s.camZ)
    }
    if (ortho) {
      let h = game && A.flat ? Math.max(d * 0.384, s.viewWidth / (2 * aspect)) : d * 0.384
      Object.assign(cam, { left: -h * aspect, right: h * aspect, top: h, bottom: -h })
    } else {
      cam.fov = game ? s.fov : 42
      cam.aspect = aspect
    }
    if (A.flat) {
      cam.position.set(target.x, target.y, 120)
      cam.lookAt(target.x, target.y, 0)
    } else if (game && s.cam === 'câmera' && custom) {
      custom.group.getWorldPosition(cam.position)
      custom.group.getWorldQuaternion(cam.quaternion)
      cam.fov = custom.o.camFov
    } else {
      if (game) {
        if (s.cam === 'seguir' && follow) cam.position.set(target.x + s.camX, target.y + s.camY, target.z + d)
        else cam.position.set(target.x, target.y + d * 0.37, target.z + d)
      } else
        cam.position.setFromSphericalCoords(ortho ? 500 : d, Math.PI / 2 - this.pitch, this.yaw).add(target)
      cam.lookAt(target)
    }
    cam.updateProjectionMatrix()
    cam.updateMatrixWorld(true)
    if (!game) this.A.ui?.orientation(cam)
  }
  screen(e) {
    const r = this.cv.getBoundingClientRect()
    return new T.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2)
  }
  rayFor(e) {
    this.updateCamera()
    this.ray.setFromCamera(this.screen(e), this.cam)
    return this.ray
  }
  hit(e, includeLocked = false) {
    const ray = this.rayFor(e)
    let hits = ray.intersectObject(this.root, true),
      base = null
    for (let h of hits) {
      let m = h.object
      if (!m.isMesh && !m.isLineSegments) continue
      while (m && !m.userData.atomId) m = m.parent
      const ent = this.entries.get(m?.userData.atomId)
      if (!ent?.active || ent.collected) continue
      if (!includeLocked && ent.o.locked) continue
      return { ...h, entry: ent }
    }
    return base
  }
  viewPoint(e, plane) {
    return this.rayFor(e).ray.intersectPlane(plane, new V())
  }
  dropPoint(e) {
    let plane = this.flat ? new T.Plane(new V(0, 0, 1), 0) : new T.Plane(new V(0, 1, 0), 0)
    let point = this.viewPoint(e, plane)
    if (!point || point.distanceTo(this.target) > 4 * this.distance) point = this.target.clone()
    return point
  }
  coordinates(id) {
    const e = this.entries.get(id)
    if (!e || !e.active) return null
    this.updateCamera()
    let p = e.group.getWorldPosition(new V()).project(this.cam),
      rect = this.cv.getBoundingClientRect()
    return {
      x: rect.left + (p.x + 1) * rect.width * 0.5,
      y: rect.top + (1 - p.y) * rect.height * 0.5,
      inside: Math.abs(p.x) <= 1 && Math.abs(p.y) <= 1 && Math.abs(p.z) <= 1,
    }
  }
  quality(value) {
    this.A.quality = value
    this.renderer.setPixelRatio(Math.min(value === 'rápida' ? 1 : 2, devicePixelRatio || 1))
    const shadow = this.sun.shadow
    const size = value === 'alta' ? 2048 : 1536
    if (shadow.mapSize.x !== size) {
      shadow.map?.dispose()
      shadow.map = null
      shadow.mapSize.set(size, size)
    }
    this.measure()
    this.environment()
    this.A.say('Qualidade de visualização • ' + value)
  }
  withoutGuides(render) {
    const guides = [this.editor]
    for (let e of this.entries.values()) if (e.helper) guides.push(e.helper)
    let status = guides.map((g) => g.visible)
    guides.forEach((g) => (g.visible = false))
    try {
      return render()
    } finally {
      guides.forEach((g, i) => (g.visible = status[i]))
    }
  }
  snapshot() {
    const out = document.createElement('canvas')
    out.width = this.cv.width
    out.height = this.cv.height
    const c = out.getContext('2d'),
      a = this.A
    if (a.settings.night || a.flat || a.showSky || !a.editing) {
      const grad = c.createLinearGradient(0, 0, 0, out.height * 0.86)
      grad.addColorStop(0, this.lighting.sky)
      grad.addColorStop(1, this.lighting.horizon)
      c.fillStyle = grad
      c.fillRect(0, 0, out.width, out.height)
    }
    this.withoutGuides(() => {
      this.updateCamera()
      this.renderer.render(this.scene, this.cam)
      c.drawImage(this.cv, 0, 0)
    })
    this.invalidate()
    return new Promise((ok, bad) =>
      out.toBlob((blob) => (blob ? ok(blob) : bad(Error('Falha na captura do visor.')))),
    )
  }
  drawPreview() {
    const el = $('#cameraPreview')
    if (!el) return
    const show = this.A.editing && this.A.picture && this.w > 280 && this.h > 190
    el.hidden = !show
    if (!show) return
    const w = Math.min(308, Math.max(140, Math.round(this.w * 0.35))),
      h = Math.round((w * 9) / 16)
    el.style.width = w + 2 + 'px'
    el.style.height = h + 24 + 'px'
    const rect = el.getBoundingClientRect(),
      cv = this.cv.getBoundingClientRect(),
      x = Math.round(rect.left - cv.left + el.clientLeft),
      y = Math.round(cv.bottom - rect.bottom + el.clientTop)
    this.withoutGuides(() => {
      const r = this.renderer
      this.updateCamera(true, w / h)
      const saved = r.getClearColor(new T.Color()),
        alpha = r.getClearAlpha()
      try {
        r.setScissorTest(true)
        r.setScissor(x, y, w, h)
        r.setViewport(x, y, w, h)
        for (let e of this.entries.values())
          if (e.fx) e.fx.node.material.uniforms.pixels.value = h * r.getPixelRatio() * 0.5
        r.setClearColor(this.lighting.sky, 1)
        r.render(this.scene, this.cam)
      } finally {
        for (let e of this.entries.values())
          if (e.fx) e.fx.node.material.uniforms.pixels.value = this.cv.height * 0.5
        r.setScissorTest(false)
        r.setViewport(0, 0, this.w, this.h)
        r.setClearColor(saved, alpha)
        this.updateCamera()
      }
    })
  }
  draw(t) {
    this.prioritizeLights()
    if (!this.w || !this.h) return
    if (!this.A.editing || this.A.playingTimeline || this.A.scrubbing) this.sun.shadow.needsUpdate = true
    this.updateCamera()
    this.root.updateMatrixWorld(true)
    for (const e of this.entries.values()) if (e.fx) followEffect(e, this.flat, this.cv.height, t)
    this.renderer.render(this.scene, this.cam)
    this.drawPreview()
    this.dirty = false
  }
  tick(dt, time) {
    let A = this.A
    if (A.running) {
      if (!A.paused) A.sim.step(dt)
      if (!A.paused || this.dirty) this.draw(A.sim.time)
      return
    }
    let animate = A.playingTimeline || A.preview
    if (A.playingTimeline) {
      A.frame = (A.frame + dt) % A.settings.duration
      A.ui.timelineState()
    }
    if (animate || this.hasMotion || this.dirty) {
      for (let e of this.entries.values()) {
        if (animate || A.scrubbing) animateEntry(e, A.preview ? time : A.frame, A, animate)
        else if (e.model.userData.rig || e.mixer || e.o.tipo === 'sprite') {
          if (!e.o.keys.length) animateEntry(e, time, A, true, true)
        }
      }
      this.draw(A.playingTimeline || A.scrubbing ? A.frame : time)
    }
  }
}
