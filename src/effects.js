import * as T from 'three'
import { clamp, rand } from './util.js'
const palette = {
  fogo: ['#fff387', '#ff4611'],
  faíscas: ['#fff5c1', '#ff7719'],
  neve: ['#ffffff', '#b2dcff'],
  magia: ['#d5ffff', '#55caff'],
  fumaça: ['#b3a9a3', '#646878'],
  chuva: ['#c0e2ff', '#70aaf4'],
  explosão: ['#ffed9a', '#ff5722'],
  poeira: ['#ffddb3', '#b57752'],
  bolhas: ['#93e9fa', '#5b99ff'],
  vagalumes: ['#ffffbb', '#ffb01c'],
  confete: ['#f15857', '#7886ff'],
  raio: ['#f8ffff', '#7482ff'],
}
import { particleVertex as vertexShader } from './particle-shader.js'
const fragmentShader =
  '\n#include <fog_pars_fragment>\nvarying vec4 col;uniform int type;void main(){vec2 p=gl_PointCoord*2.-1.;float d=length(p);float a=1.-smoothstep(.14,1.,d); if(type==1){p.x*=1.28+(.5-p.y)*.36; a=1.-smoothstep(.35,1.,length(p));}if(type==2){p.x*=6.;a=1.-smoothstep(.12,1.,length(p));}if(type==3){a=(1.-smoothstep(.85,.99,d))*(.15+.85*smoothstep(.53,.85,d));}if(type==4){a=1.-smoothstep(.59,.78,max(abs(p.x*1.8),abs(p.y)));}if(type==5||type==12){a=max(a,1.-smoothstep(0.,.08,abs(p.x*p.y)*6.+d*.08))*(1.-smoothstep(.7,1.,d));}if(type==6)a=pow(1.-smoothstep(.0,1.,d),1.8);if(type==7)a=1.-smoothstep(.2,1.,length(p*vec2(3.,1.)));if(type==8)a*=.55+.45*cos(6.*atan(p.y,p.x));if(type==9)a=exp(-4.*abs(p.x)-1.8*abs(p.y));if(a<.01)discard;gl_FragColor=vec4(col.rgb,col.a*a);\n#include <colorspace_fragment>\n#include <fog_fragment>\n}'
export function particles(o, flat) {
  const kind = o.efeito,
    n = Math.round(clamp(o.intensidade, 0, 2000)),
    rnd = rand(o.seed)
  let g = new T.BufferGeometry(),
    pos = new T.BufferAttribute(new Float32Array(n * 3), 3),
    tint = new T.BufferAttribute(new Float32Array(n * 4), 4),
    size = new T.BufferAttribute(new Float32Array(n), 1)
  for (let [k, a] of Object.entries({ position: pos, tint, size }))
    g.setAttribute(k, a.setUsage(T.DynamicDrawUsage))
  const [base, end] = palette[kind] || palette.magia
  const A = new T.Color(o.fxColor || base),
    B = new T.Color(o.fxColor ? new T.Color(o.fxColor).multiplyScalar(0.17) : end),
    C = new T.Color()
  const glow = ['magia', 'raio', 'faíscas', 'vagalumes', 'explosão'].includes(kind)
  const mat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader,
    fragmentShader,
    blending: glow ? T.AdditiveBlending : T.NormalBlending,
    fog: true,
    uniforms: {
      ...T.UniformsUtils.clone(T.UniformsLib.fog),
      type: {
        value:
          {
            fogo: 1,
            chuva: 2,
            bolhas: 3,
            confete: 4,
            magia: 5,
            vagalumes: 12,
            poeira: 10,
            explosão: 11,
            fumaça: 6,
            faíscas: 7,
            neve: 8,
            raio: 9,
          }[kind] || 0,
      },
      pixels: { value: 300 },
      t: { value: 0 },
      baseTint: { value: A },
      endTint: { value: B },
      planar: { value: flat },
      customColor: { value: !!o.fxColor },
      width: { value: o.fxWidth },
      factor: { value: o.fxSize },
      life: { value: o.fxLife },
      wind: { value: o.fxWind },
      gravity: { value: o.fxGravity },
      endScale: { value: o.fxEndSize },
    },
  })
  const node = new T.Points(g, mat)
  node.name = 'Efeito • ' + kind
  node.renderOrder = 500
  node.frustumCulled = false
  const particles = Array.from({ length: n }, (_, i) => [
    rnd(),
    rnd() * Math.PI * 2,
    rnd(),
    rnd(),
    rnd(),
    rnd(),
  ])
  g.setAttribute(
    'seedA',
    new T.Float32BufferAttribute(
      particles.flatMap((s) => s.slice(0, 3)),
      3,
    ),
  )
  g.setAttribute(
    'seedB',
    new T.Float32BufferAttribute(
      particles.flatMap((s) => s.slice(3)),
      3,
    ),
  )
  g.setAttribute(
    'slot',
    new T.Float32BufferAttribute(
      particles.flatMap((s, i) => [i, i / n]),
      2,
    ),
  )
  let initialized = false
  let fire
  if (kind === 'fogo' && !flat && n) {
    fire = new T.PointLight(o.fxColor || '#ff9138', 1.3, 4, 1.6)
    node.add(fire)
  }
  let lastTime
  function update(t, pixels) {
    if (t === lastTime) {
      mat.uniforms.pixels.value = pixels * 0.5
      return
    }
    lastTime = t
    t *= o.fxSpeed / Math.max(0.02, o.fxLife)
    mat.uniforms.pixels.value = pixels * 0.5
    if (fire) {
      fire.position.y = 0.47 * o.fxSize
      fire.intensity = (1.78 + 0.34 * Math.sin(t * 17) + 0.08 * Math.sin(32 * t)) * o.fxSize
      fire.distance = 3.4 * o.fxSize
    }
    mat.uniforms.t.value = t
    if (initialized) return
    initialized = true
    const factor = o.fxSize,
      width = o.fxWidth
    for (let i = 0; i < n; i++) {
      let [age, a, b, c, d, e] = particles[i],
        u = (age + t * (0.56 + b * 0.73)) % 1
      let x = 0,
        y = 0,
        z = 0,
        sz = 0.09,
        opacity = Math.sin(u * Math.PI),
        r = width * c
      C.copy(A).lerp(B, u)
      switch (kind) {
        case 'fogo': {
          let spark = i % 7 === 0
          r = (0.06 + 0.33 * Math.sqrt(c)) * width * (1 - u * 0.86)
          x = Math.sin(a) * r + Math.sin(t * 5 - u * 5) * u * 0.117
          z = Math.cos(a) * r
          y = 0.05 + u * (spark ? 2.15 : 1.44) * (0.61 + e * 0.6)
          sz = spark ? 0.047 + e * 0.038 : (0.67 + 0.17 * d) * (1 - u * 0.84)
          opacity = spark ? Math.sin(u * Math.PI) : Math.min(1, u * 15 + 0.3) * (1 - u * u) * 0.94
          C.copy(B).lerp(A, 1 - Math.min(1, u * 1.5 + c * 0.19))
          if (spark) C.copy(A)
          break
        }
        case 'faíscas':
          r = (0.3 + b) * u * width * 1.77
          x = Math.cos(a) * r
          z = Math.sin(a) * r
          y = 4 * u * (1 - u) * (0.55 + c * 1.7)
          sz = 0.09 * (1 - u) + 0.035
          break
        case 'magia':
          a += t * 2.2 + u * 1.6
          r = (0.5 + b * 0.44) * width
          x = Math.sin(a) * r
          z = Math.cos(a) * r
          y = u * 2.5 - 0.48 + Math.sin(a * 2) * 0.19
          sz = 0.115 + 0.14 * e
          break
        case 'neve':
        case 'chuva': {
          if (kind === 'chuva') u = (t * 1.95 + age) % 1
          x = (b - 0.5) * width * 7 + Math.sin(t * 2 + e * 8) * 0.18
          z = (d - 0.5) * width * 5
          y = 4.5 - u * 4.5
          sz = kind === 'chuva' ? 0.29 : 0.065 + 0.122 * c
          opacity = Math.min(1, 4 * u, 5 * (1 - u)) * 0.95
          break
        }
        case 'fumaça':
        case 'poeira': {
          r = width * (0.25 + u) * (c + 0.23)
          x = Math.sin(a + t) * r + u * 0.48
          z = Math.cos(a + t) * r
          y = u * (kind === 'fumaça' ? 2.4 : 0.39)
          sz = 0.47 + u * 0.95
          opacity *= 0.27
          break
        }
        case 'explosão':
          u = (t * 0.78) % 1
          r = (1 - (1 - u) ** 4) * width * (0.6 + 1.5 * e)
          x = Math.cos(a) * r
          z = Math.sin(a) * r
          y = r * (b * 1.69 - 0.22) + u * (0.56 - 1.47 * u)
          sz = 0.12 + (1 - u) * d * 0.51
          opacity = (1 - u) ** 1.5
          break
        case 'vagalumes':
          x = width * (Math.cos(a + t * 0.4) * 1.78 + c - 0.5)
          y = 0.9 + 0.85 * Math.sin(a + t) + e
          z = width * Math.sin(t + b * 18)
          sz = 0.1 + 0.09 * e
          opacity = 0.38 + 0.61 * opacity
          break
        case 'bolhas':
          x = Math.sin(a + u) * r
          z = Math.cos(a + u) * r
          y = u * (2 + d)
          sz = 0.1 + 0.42 * b
          opacity *= 0.86
          break
        case 'confete':
          x = (e - 0.5) * width * 4 + Math.sin(u * 9) * 0.11
          z = (b - 0.5) * 2
          y = 3.1 - u * 3.1
          sz = 0.165
          if (!o.fxColor) C.setHSL(c, 0.85, 0.6)
          break
        case 'raio':
          u = i / n
          y = 2.55 * u
          x =
            width *
            (0.14 * Math.sin(Math.floor(t * 14) + u * 13) + 0.075 * Math.sin(u * 28 + Math.floor(t * 13)))
          z = 0.07 * c
          sz = 0.16
          opacity = 0.3 + 0.7 * Math.cos(t * 12) ** 2
          break
      }
      const ageSeconds = kind === 'raio' ? 0 : u * o.fxLife
      x += o.fxWind[0] * ageSeconds
      y += o.fxWind[1] * ageSeconds - 0.5 * o.fxGravity * ageSeconds * ageSeconds
      z += o.fxWind[2] * ageSeconds
      sz *= 1 + (o.fxEndSize - 1) * u
      pos.setXYZ(i, x * factor, y * factor, flat ? 0.16 : factor * z)
      size.setX(i, sz * factor)
      tint.setXYZW(i, C.r, C.g, C.b, opacity)
    }
    pos.needsUpdate = tint.needsUpdate = size.needsUpdate = true
  }
  return { node, update, fire }
}
export function followEffect(entry, flat, pixels, time) {
  const { fx, o, group, model } = entry
  if (!fx) return
  const node = fx.node
  node.visible = entry.active && !entry.collected
  if (!node.visible) return
  if (o.tipo === 'emissor') group.getWorldPosition(node.position)
  else {
    const signature = group.scale.toArray().join(',')
    if (entry.fxScale !== signature || entry.fxMesh !== o.mesh) {
      entry.fxBounds = null
      entry.fxScale = signature
      entry.fxMesh = o.mesh
    }
    let box = entry.fxBounds
    if (!box) {
      box = entry.fxBounds = new T.Box3()
      model.traverse((m) => {
        if (!m.isMesh || m.userData.helper) return
        let g = m.geometry
        if (!g.boundingBox) g.computeBoundingBox()
        box.union(
          g.boundingBox
            .clone()
            .applyMatrix4(new T.Matrix4().copy(group.matrixWorld).invert().multiply(m.matrixWorld)),
        )
      })
      if (box.isEmpty()) box.setFromCenterAndSize(new T.Vector3(), new T.Vector3(1, 1, 1))
    }
    let world = box.clone().applyMatrix4(group.matrixWorld)
    world.getCenter(node.position)
    if (!['magia', 'vagalumes'].includes(o.efeito)) node.position.y = world.max.y + 0.015
    if (flat) node.position.z = world.max.z + 0.025
  }
  node.position.x += o.fxOffset[0]
  node.position.y += o.fxOffset[1]
  node.position.z += o.fxOffset[2]
  node.scale.setScalar(1)
  fx.update(time, pixels)
}
