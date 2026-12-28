import * as T from 'three'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { rand } from './util.js'

const shade = (c, l) => '#' + new T.Color(c).offsetHSL(0, 0, l).getHexString()
// Condense each rigid island to one geometry, preserving its palette.
function batch(group, flat, lit, o) {
  const parts = group.children.filter((node) => node.isMesh)
  if (!parts.length) return
  const geometries = []
  for (let item of parts) {
    item.updateMatrix()
    let g = item.geometry.index ? item.geometry.toNonIndexed() : item.geometry
    g.applyMatrix4(item.matrix)
    const count = g.attributes.position.count,
      colors = new Float32Array(count * 3)
    for (let i = 0; i < count; i++) item.material.color.toArray(colors, i * 3)
    g.setAttribute('color', new T.BufferAttribute(colors, 3))
    for (const k of Object.keys(g.attributes))
      if (!['position', 'color', 'normal'].includes(k)) g.deleteAttribute(k)
    geometries.push(g)
    item.removeFromParent()
  }
  const geometry = mergeGeometries(geometries)
  const material =
    flat || !lit
      ? new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })
      : new T.MeshStandardMaterial({
          vertexColors: true,
          roughness: o.rough,
          metalness: o.metal,
          emissive: new T.Color(o.cor),
          emissiveIntensity: o.glow,
          flatShading: !o.smooth,
          side: T.DoubleSide,
        })
  material.opacity = o.alpha
  material.transparent = o.alpha < 1
  let mesh = new T.Mesh(geometry, material)
  mesh.name = 'Superfície'
  group.add(mesh)
  for (const g of geometries) g.dispose()
  for (const item of parts) {
    item.geometry.dispose()
    item.material.dispose()
  }
}
export function artwork(o, flat = false) {
  const root = new T.Group(),
    content = new T.Group(),
    joints = {},
    r = rand(o.seed ?? 88),
    c = o.cor
  root.add(content)
  let target = content
  const joint = (name, x, y, z) => {
    const j = new T.Group()
    j.name = name
    j.position.set(x, y, z)
    content.add(j)
    joints[name] = j
    target = j
    return j
  }
  function place(g, col, x, y, z, rx = 0, ry = 0, rz = 0) {
    const mesh = new T.Mesh(g, new T.MeshBasicMaterial({ color: col }))
    mesh.position.set(x, y, z)
    mesh.rotation.set(rx, ry, rz)
    target.add(mesh)
    return mesh
  }
  function box(color, x, y, z, w, h, d, b = 0.02, rz = 0, ry = 0, rx = 0) {
    return place(
      b
        ? new RoundedBoxGeometry(w, h, d, 1, Math.min(b, w * 0.47, h * 0.47, d * 0.47))
        : new T.BoxGeometry(w, h, d),
      color,
      x,
      y,
      z,
      rx,
      ry,
      rz,
    )
  }
  function ball(color, x, y, z, w, h = w, d = w, segments = 14) {
    return place(new T.SphereGeometry(0.5, segments, 10).scale(w, h, d), color, x, y, z)
  }
  function poly(color, x, y, z, w, h = w, d = w, detail = 0) {
    let m = place(new T.DodecahedronGeometry(0.5, detail).scale(w, h, d), color, x, y, z, 0, r() * Math.PI, 0)
    return m
  }
  function pipe(color, x, y, z, top, base, h, n = 10, rz = 0, rx = 0, ry = 0) {
    let g = new T.CylinderGeometry(top, base, h, n)
    if (n < 14) {
      g = g.toNonIndexed()
      g.computeVertexNormals()
    }
    return place(g, color, x, y, z, rx, ry, rz)
  }
  function ring(color, x, y, z, a, b, n = 24, rx = 0) {
    return place(new T.TorusGeometry(a, b, 8, n), color, x, y, z, rx)
  }
  function bar(color, a, b, rad, rad2 = rad) {
    const A = new T.Vector3(...a),
      B = new T.Vector3(...b),
      d = B.clone().sub(A),
      center = A.lerp(B, 0.5)
    let m = pipe(color, ...center.toArray(), rad2, rad, d.length(), 8)
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d.normalize())
    return m
  }
  const dark = '#273345',
    ink = '#172133',
    snow = '#f6efda',
    gold = '#ffc04c',
    umber = '#704935',
    wood = '#b9743e',
    rock = '#666b79'
  switch (o.tipo) {
    case 'personagem':
    case 'robô': {
      const robot = o.tipo === 'robô'
      joint('Torso', 0, 0.79, 0)
      box(dark, 0, 0.1, -0.24, 0.48, 0.55, 0.19, 0.065)
      box(shade(c, -0.12), 0, 0.04, -0.33, 0.34, 0.26, 0.11, 0.035)
      box(c, 0, 0.025, 0.01, 0.55, 0.56, 0.4, 0.115)
      box(ink, 0, -0.147, 0.01, 0.56, 0.085, 0.407, 0.022)
      box('#bbb8a3', 0, -0.146, 0.224, 0.148, 0.09, 0.024, 0.015)
      box(snow, 0, 0.078, 0.215, 0.29, 0.173, 0.035, 0.023)
      box('#52738a', -0.044, 0.095, 0.237, 0.106, 0.066, 0.016, 0.004)
      ball('#ee5842', 0.078, 0.087, 0.238, 0.04, 0.04, 0.024, 8)
      for (let s of [-1, 1]) {
        box(dark, s * 0.204, 0.095, 0.2, 0.042, 0.295, 0.045, 0.012)
        box(gold, s * 0.204, 0.04, 0.229, 0.048, 0.06, 0.015, 0.002)
      }
      pipe('#aa4128', 0, 0.267, 0, 0.277, 0.261, 0.105, 20)
      pipe('#f4a039', 0, 0.305, 0, 0.24, 0.27, 0.058, 20)
      box('#bf4630', -0.245, 0.176, 0.18, 0.118, 0.246, 0.055, 0.023, -0.37)
      joint('Cabeça', 0, 1.105, 0)
      box(robot ? c : snow, 0, 0.278, 0.005, 0.8, 0.645, 0.648, robot ? 0.085 : 0.215)
      box(robot ? dark : '#b9b4a7', 0, 0.255, 0.194, 0.75, 0.452, 0.314, robot ? 0.07 : 0.145)
      box(ink, 0, 0.263, 0.235, 0.71, 0.423, 0.294, robot ? 0.065 : 0.14)
      box('#1c4256', 0, 0.265, 0.326, 0.612, 0.318, 0.137, 0.068)
      box('#192d3d', 0, 0.239, 0.36, 0.583, 0.249, 0.08, 0.04)
      for (let s of [-1, 1]) {
        box('#87ffed', s * 0.129, 0.252, 0.406, 0.052, 0.118, 0.023, 0.01)
        pipe(dark, s * 0.394, 0.23, 0, 0.138, 0.138, 0.08, 18, Math.PI / 2)
        pipe(c, s * 0.44, 0.23, 0, 0.093, 0.093, 0.03, 18, Math.PI / 2)
      }
      box('#74bcc7', -0.138, 0.35, 0.403, 0.193, 0.015, 0.012, 0.004)
      if (robot) {
        pipe(dark, 0, 0.678, 0, 0.014, 0.014, 0.22)
        ball(gold, 0, 0.79, 0, 0.098)
      } else {
        box(c, 0, 0.579, -0.024, 0.116, 0.049, 0.333, 0.018)
        box('#e5b87d', 0, 0.56, 0.152, 0.117, 0.039, 0.063, 0.01)
      }
      for (let s of [-1, 1]) {
        let side = s < 0 ? 'E' : 'D'
        joint('Braço ' + side, s * 0.344, 0.947, 0)
        ball(c, 0, -0.053, 0, 0.217, 0.245, 0.256)
        box(robot ? rock : snow, s * 0.02, -0.206, 0, 0.19, 0.237, 0.211, 0.071)
        pipe(c, s * 0.022, -0.296, 0, 0.104, 0.107, 0.075, 16)
        box(dark, s * 0.022, -0.377, 0.031, 0.198, 0.175, 0.235, 0.066)
        ball(ink, -s * 0.05, -0.358, 0.132, 0.083, 0.095, 0.077)
        joint('Perna ' + side, s * 0.151, 0.59, 0)
        box(robot ? rock : '#cecabb', 0, -0.185, 0, 0.233, 0.371, 0.284, 0.08)
        box(c, 0, -0.255, 0.123, 0.176, 0.15, 0.063, 0.025)
        pipe(dark, 0, -0.39, 0, 0.136, 0.126, 0.107, 14)
        box(dark, 0, -0.466, 0.038, 0.257, 0.164, 0.391, 0.059)
        box(ink, 0, -0.55, 0.038, 0.27, 0.065, 0.401, 0.02)
      }
      break
    }
    case 'raposa': {
      joint('Torso', 0, 0.62, 0)
      ball(c, 0, 0, -0.1, 0.66, 0.65, 1.14)
      ball(snow, 0, -0.04, 0.285, 0.5, 0.51, 0.4)
      joint('Cauda', 0, 0.57, -0.51)
      bar(c, [0, 0, 0], [0.22, 0.24, -0.53], 0.1, 0.23)
      bar(snow, [0.22, 0.24, -0.53], [0.3, 0.51, -0.82], 0.23, 0.02)
      joint('Cabeça', 0, 0.86, 0.36)
      poly(c, 0, 0.2, 0.057, 0.98, 0.85, 0.82, 1)
      poly(snow, 0, 0.056, 0.32, 0.76, 0.4, 0.393)
      for (let s of [-1, 1]) {
        pipe(c, s * 0.297, 0.57, 0, 0.016, 0.233, 0.5, 4, -s * 0.22, 0, Math.PI / 4)
        pipe('#754334', s * 0.322, 0.589, 0.092, 0.009, 0.122, 0.307, 4, -s * 0.22, 0, Math.PI / 4)
        ball(ink, s * 0.18, 0.219, 0.437, 0.085, 0.117, 0.049)
        ball('#ffffff', s * 0.184 - 0.014, 0.242, 0.46, 0.021)
        poly(snow, s * 0.33, 0.043, 0.2, 0.38, 0.3, 0.38)
      }
      poly(ink, 0, 0.11, 0.534, 0.164, 0.109, 0.117)
      for (let s of [-1, 1])
        for (let t of [-1, 1]) {
          joint((t < 0 ? 'Perna ' : 'Braço ') + (s < 0 ? 'E' : 'D'), s * 0.227, 0.54, t * 0.32 - 0.067)
          pipe(c, 0, -0.15, 0, 0.115, 0.081, 0.36, 8)
          box('#50352d', 0, -0.408, 0.025, 0.176, 0.247, 0.215, 0.05)
        }
      break
    }
    case 'árvore': {
      pipe('#774329', 0, 0.77, 0, 0.105, 0.178, 1.52, 8)
      for (let i = 0; i < 4; i++) {
        let radius = 1 - i * 0.176,
          h = 1.54 - i * 0.112,
          y = 1.28 + 0.572 * i
        let color = shade(c, i * 0.038 - 0.06)
        pipe(shade(color, -0.05), 0, y - 0.39, 0, radius * 0.89, radius, 0.155, 9, 0, 0, 0.3 * i)
        pipe(color, 0, y - 0.451 + h / 2, 0, i === 3 ? 0.009 : radius * 0.178, radius, h, 9, 0, 0, 0.3 * i)
      }
      break
    }
    case 'cogumelo': {
      pipe('#f8e5c4', 0, 0.26, 0, 0.113, 0.189, 0.52, 9)
      ball('#ffe7c0', 0, 0.45, 0, 0.78, 0.18, 0.78, 11)
      ball(c, 0, 0.541, 0, 0.797, 0.44, 0.797, 12)
      for (let i = 0; i < 6; i++)
        ball(snow, 0.235 * Math.cos(i * 1.047), 0.704, 0.235 * Math.sin(i * 1.047), 0.098, 0.052, 0.098, 7)
      break
    }
    case 'pedra':
    case 'montanha': {
      if (o.tipo === 'pedra') {
        const m = poly(c, 0, 0, 0, 1, 0.92, 1)
        m.rotation.x = 0.15
        m.rotation.z = 0.18
        poly(shade(c, 0.045), 0.34, -0.16, 0.14, 0.52, 0.51, 0.54)
      } else {
        pipe(c, 0, 0.45, 0, 0.016, 0.68, 0.9, 7)
        pipe(snow, 0, 0.82, 0, 0.012, 0.17, 0.18, 7)
        pipe(shade(c, -0.09), -0.41, 0.31, 0, 0.02, 0.5, 0.62, 7)
      }
      break
    }
    case 'flor': {
      for (let i = 0; i < 4; i++) {
        let x = r() - 0.5,
          z = r() - 0.5,
          h = 0.49 + r() * 0.57
        bar('#54803a', [x, 0, z], [x + 0.04, h, z], 0.019, 0.019)
        poly(i === 2 ? gold : c, x + 0.04, h, z, 0.292, 0.166, 0.292)
        poly('#ef9633', x + 0.04, h + 0.071, z, 0.118)
        pipe('#65a343', x - 0.072, 0.193, z, 0, 0.082, 0.407, 4, 0.37)
      }
      break
    }
    case 'ilha':
    case 'plataforma': {
      if (o.tipo === 'plataforma') {
        box('#794a38', 0, 0.42, 0, 3.96, 0.84, 0.97, 0.055)
        box('#ae7042', 0, 0.646, 0.006, 3.99, 0.292, 0.99, 0.068)
        box(c, 0, 0.9, 0, 4, 0.2, 1, 0.041)
        for (let i = 0; i < 12; i++)
          box(shade(c, -0.07), -1.846 + i * 0.336, 0.789, 0.465, 0.31, 0.162 + r() * 0.14, 0.087, 0.04)
        for (let i = 0; i < 10; i++)
          poly('#925740', -1.78 + r() * 3.56, 0.12 + r() * 0.49, 0.48, 0.087 + r() * 0.16, 0.112, 0.051)
      } else {
        // Chamfered octagonal shelf with distinct geological strata.
        const layer = (bottom, top, lo, hi, col) => {
          let vs = [],
            ix = [],
            a = [
              [-0.4, -0.5],
              [0.4, -0.5],
              [0.5, -0.39],
              [0.5, 0.39],
              [0.4, 0.5],
              [-0.4, 0.5],
              [-0.5, 0.39],
              [-0.5, -0.39],
            ]
          for (let [y, s] of [
            [bottom, lo],
            [top, hi],
          ])
            for (let [x, z] of a) vs.push(x * s, y, z * s)
          for (let i = 0; i < 8; i++) {
            let j = (i + 1) % 8
            ix.push(i, i + 8, j, j, i + 8, j + 8)
            if (i > 0 && i < 7) ix.push(8, 9 + i, 8 + i, 0, i, i + 1)
          }
          let g = new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(vs, 3))
          g.setIndex(ix)
          g = g.toNonIndexed()
          g.computeVertexNormals()
          place(g, col, 0, 0, 0)
        }
        layer(0, 0.31, 0.76, 0.953, '#514a53')
        layer(0.307, 0.56, 0.954, 0.997, '#7c5c53')
        layer(0.553, 0.819, 0.995, 0.981, '#a2704e')
        layer(0.793, 0.938, 0.985, 1, shade(c, -0.126))
        layer(0.934, 1, 1, 0.992, c)
        for (let i = 0; i < 18; i++) {
          let t = i * 0.047 - 0.402
          poly(
            i % 3 === 0 ? '#937263' : '#735850',
            t,
            0.398 + r() * 0.234,
            0.46,
            0.047 + r() * 0.06,
            0.25 + r() * 0.2,
            0.08,
          )
        }
      }
      break
    }
    case 'moeda': {
      pipe(c, 0, 0, 0, 0.5, 0.5, 0.146, 32, 0, Math.PI / 2)
      for (let s of [-1, 1]) {
        ring('#ffea81', 0, 0, s * 0.077, 0.443, 0.038)
        box('#fff198', 0, 0, s * 0.083, 0.327, 0.327, 0.038, 0.01, Math.PI / 4)
        box('#e18827', 0, 0, s * 0.105, 0.182, 0.182, 0.019, 0.004, Math.PI / 4)
      }
      break
    }
    case 'cristal': {
      pipe(c, 0, 0.09, 0, 0.35, 0.35, 0.409, 5)
      pipe(shade(c, 0.11), 0, 0.487, 0, 0.001, 0.35, 0.39, 5)
      pipe(shade(c, -0.16), 0, -0.263, 0, 0.35, 0.001, 0.303, 5)
      break
    }
    case 'portal': {
      for (let s of [-1, 1]) {
        box('#535567', s * 1, 0.16, 0, 0.622, 0.32, 0.81, 0.045)
        for (let i = 0; i < 4; i++) {
          box(i % 2 ? '#999791' : '#797a82', s * 1, 0.501 + 0.369 * i, 0, 0.407, 0.35, 0.55, 0.028)
          if (i % 2 === 1) box(c, s * 1, 0.49 + 0.369 * i, 0.291, 0.145, 0.145, 0.061, 0.005, Math.PI / 4)
        }
        box('#55505b', s * 1, 1.774, 0, 0.53, 0.163, 0.646, 0.025)
        box(gold, s * 1, 1.683, 0.001, 0.417, 0.046, 0.602, 0.008)
        box(c, s * 0.765, 0.998, 0.01, 0.075, 1.63, 0.084, 0.011)
      }
      for (let i = 0; i < 11; i++) {
        let a = (i * Math.PI) / 10
        box(
          i === 5 ? '#dba34f' : i % 2 ? '#8a8785' : '#a39c90',
          Math.cos(a),
          1.93 + Math.sin(a),
          0,
          i === 5 ? 0.63 : 0.46,
          0.289,
          0.58,
          0.016,
          a,
        )
      }
      place(new T.TorusGeometry(0.767, 0.042, 8, 26, Math.PI), c, 0, 1.814, 0.012)
      box('#e3ca99', 0, 0.071, 0, 1.574, 0.142, 0.718, 0.032)
      break
    }
    case 'fogueira': {
      for (let i = 0; i < 9; i++)
        poly(
          i % 2 ? '#8e8c86' : '#666973',
          0.48 * Math.sin(0.698 * i),
          0.106,
          0.48 * Math.cos(0.698 * i),
          0.291,
          0.213,
          0.26,
        )
      for (let i = 0; i < 6; i++) {
        let s = Math.sin(i * 1.047),
          a = Math.cos(i * 1.047)
        bar(i % 2 ? c : shade(c, -0.1), [s * 0.36, 0.07, a * 0.36], [s * 0.06, 0.46, a * 0.06], 0.091, 0.079)
      }
      break
    }
    case 'poste': {
      box(dark, 0, 0.1, 0, 0.49, 0.2, 0.49, 0.045)
      pipe(umber, 0, 0.98, 0, 0.103, 0.144, 1.65, 8)
      box(dark, 0, 1.77, 0, 0.46, 0.102, 0.46, 0.016)
      box('#ffe990', 0, 2.059, 0, 0.365, 0.48, 0.365, 0.047)
      for (let x of [-1, 1])
        for (let z of [-1, 1]) box(c, x * 0.182, 2.052, z * 0.182, 0.041, 0.49, 0.041, 0.006)
      pipe(dark, 0, 2.414, 0, 0.066, 0.399, 0.257, 4, 0, 0, Math.PI / 4)
      ball(gold, 0, 2.574, 0, 0.093)
      break
    }
    case 'casa': {
      box('#ae805a', 0, 0.12, 0, 3.65, 0.24, 2.853, 0.033)
      box('#ffdeb0', 0, 1.23, 0, 3.45, 2.1, 2.73, 0.04)
      pipe('#ffdeb0', 0, 2.655, 0, 2, 2, 2.72, 3, 0, -Math.PI / 2).scale.z = 0.427
      for (let s of [-1, 1]) {
        box(c, s * 0.982, 2.893, 0, 2.551, 0.23, 3.26, 0.041, -s * 0.621)
        box('#85452f', s * 1.696, 1.25, 1.362, 0.089, 2.12, 0.12, 0.024)
        box(wood, s * 1.035, 1.32, 1.383, 0.69, 0.818, 0.09, 0.024)
        box('#83b5c7', s * 1.035, 1.32, 1.433, 0.554, 0.68, 0.025, 0.003)
        box(snow, s * 1.035, 1.32, 1.475, 0.042, 0.69, 0.041)
        box(snow, s * 1.035, 1.32, 1.475, 0.57, 0.042, 0.041)
      }
      box('#ac7862', 1.149, 3.137, -0.577, 0.371, 1.38, 0.42)
      box(rock, 1.149, 3.858, -0.577, 0.471, 0.139, 0.55)
      box('#714738', 0, 0.951, 1.395, 0.86, 1.532, 0.16, 0.061)
      ball(gold, 0.28, 0.938, 1.51, 0.092)
      ring(umber, 0, 2.573, 1.367, 0.282, 0.043)
      pipe('#65a8bb', 0, 2.573, 1.378, 0.25, 0.25, 0.02, 18, 0, Math.PI / 2)
      break
    }
    case 'castelo': {
      box(c, 0, 1, 0, 3.7, 2, 3.7)
      for (let i = 0; i < 6; i++)
        for (let s of [-1, 1]) box(c, -1.65 + i * 0.66, 2, s * 1.82, 0.34, 0.5, 0.33)
      for (let s of [-1, 1])
        for (let t of [-1, 1]) {
          pipe(c, 1.82 * s, 1.56, 1.82 * t, 0.59, 0.63, 3.16, 9)
          pipe('#b34742', 1.82 * s, 3.89, 1.82 * t, 0.023, 0.846, 1.68, 9)
          box(dark, 1.82 * s, 2.57, 1.82 * t + 0.563, 0.16, 0.382, 0.057)
        }
      box(umber, 0, 0.804, 1.879, 1.226, 1.608, 0.11, 0.055)
      break
    }
    case 'baú': {
      box(c, 0, 0.33, 0, 1.5, 0.66, 0.93, 0.054)
      box(shade(c, 0.059), 0, 0.82, 0, 1.49, 0.392, 0.92, 0.144)
      box(ink, 0, 0.64, 0, 1.53, 0.059, 0.96)
      for (let s of [-1, 1]) box('#564239', s * 0.502, 0.52, 0, 0.14, 1.056, 0.969, 0.055)
      box(gold, 0, 0.604, 0.513, 0.277, 0.26, 0.098)
      ball(ink, 0, 0.624, 0.561, 0.079)
      break
    }
    case 'ponte': {
      for (let i = 0; i < 12; i++)
        box(shade(c, r() * 0.073), i * 0.34 - 1.87, 0.114, 0, 0.311, 0.182, 1.68, 0.021)
      for (let s of [-1, 1]) {
        for (let i of [-1, 0, 1]) box(umber, i * 1.85, 0.428, s * 0.78, 0.141, 0.856, 0.141)
        box(c, 0, 0.704, s * 0.78, 3.82, 0.105, 0.129)
      }
      break
    }
    case 'espada': {
      box(c, 0, 1.141, 0, 0.256, 1.364, 0.128, 0.015)
      pipe(c, 0, 1.944, 0, 0, 0.18, 0.275, 4, 0, 0, Math.PI / 4).scale.z = 0.5
      box(gold, 0, 0.527, 0, 0.782, 0.152, 0.211, 0.03)
      box(umber, 0, 0.288, 0, 0.131, 0.47, 0.137)
      ball(gold, 0, 0.064, 0, 0.168)
      break
    }
    case 'mesa':
    case 'cadeira': {
      let chair = o.tipo === 'cadeira',
        w = chair ? 0.8 : 2,
        d = chair ? 0.82 : 1.17,
        y = chair ? 0.768 : 0.912
      box(c, 0, y, 0, w, 0.143, d, 0.034)
      for (let s of [-1, 1])
        for (let t of [-1, 1])
          box(shade(c, -0.07), s * (w * 0.5 - 0.094), y * 0.48, t * (d * 0.5 - 0.088), 0.112, y, 0.112)
      if (chair) {
        for (let s of [-1, 1]) box(umber, s * 0.31, 1.206, -0.32, 0.096, 0.811, 0.119)
        box(c, 0, 1.39, -0.32, 0.797, 0.394, 0.16)
      }
      break
    }
    case 'barril': {
      pipe(c, 0, 0.25, 0, 0.48, 0.4, 0.5, 14)
      pipe(c, 0, 0.75, 0, 0.4, 0.48, 0.5, 14)
      for (let s of [-1, 1]) pipe(ink, 0, 0.5 + s * 0.313, 0, 0.46, 0.46, 0.082, 14)
      ring(dark, 0, 0.995, 0, 0.392, 0.03, 14, Math.PI / 2)
      break
    }
    case 'nuvem': {
      ball(c, 0, 0, 0, 2.8, 0.65, 0.9)
      ball(c, -0.407, 0.302, 0, 1.193, 1.08, 1.04)
      ball(c, 0.45, 0.217, 0, 1.015, 0.85, 0.923)
      break
    }
    case 'foguete': {
      pipe(snow, 0, 1.38, 0, 0.52, 0.52, 1.85, 24)
      pipe(c, 0, 2.661, 0, 0.042, 0.521, 0.747, 24)
      pipe(dark, 0, 0.32, 0, 0.29, 0.399, 0.32, 12)
      ring(c, 0, 1.774, 0.523, 0.262, 0.052)
      pipe('#204469', 0, 1.774, 0.52, 0.228, 0.228, 0.049, 24, 0, Math.PI / 2)
      for (let s of [-1, 1]) box(c, 0.557 * s, 0.588, 0, 0.327, 1.082, 0.232, 0.075, s * 0.254)
      break
    }
    case 'caneca': {
      let pts = [
        [0, 0],
        [0.42, 0],
        [0.475, 0.041],
        [0.49, 0.095],
        [0.518, 1.08],
        [0.505, 1.102],
        [0.456, 1.11],
        [0.437, 1.094],
        [0.4, 0.105],
        [0, 0.105],
      ]
      place(
        new T.LatheGeometry(
          pts.map(([x, y]) => new T.Vector2(x, y)),
          48,
        ),
        c,
        0,
        0,
        0,
      )
      place(new T.TorusGeometry(0.325, 0.075, 12, 36), c, 0.545, 0.585, 0)
      pipe('#452819', 0, 1.013, 0, 0.436, 0.436, 0.021, 36)
      break
    }
    default:
      box(c, 0, 0.5, 0, 1, 1, 1)
  }
  for (let j of [content, ...Object.values(joints)]) batch(j, flat, true, o)
  if (joints.Torso)
    for (const child of Object.values(joints)) if (child !== joints.Torso) joints.Torso.attach(child)
  const bounds = new T.Box3().setFromObject(content)
  let size = bounds.getSize(new T.Vector3()),
    center = bounds.getCenter(new T.Vector3())
  content.scale.set(1 / (size.x || 1), 1 / (size.y || 1), 1 / (size.z || 1))
  content.position.copy(center).multiply(content.scale).negate()
  root.userData.rig = Object.keys(joints).length > 0
  return root
}
export { pose } from './rig.js'
