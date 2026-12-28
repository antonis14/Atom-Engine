// Keep user code off the rendering thread. Only values and commands cross this boundary.
let instance,
  data,
  commands,
  current,
  first = true
const handles = new Map(),
  byId = [],
  decode = new TextDecoder()
const ops = [
  'position',
  'velocity',
  'move',
  'rotate',
  'scale',
  'impulse',
  'effect',
  'color',
  'animate',
  'destroy',
  'sound',
  'hud',
  'log',
  'score',
  'win',
  'lose',
  'scene',
  'spawn',
]
const vector = ['x', 'y', 'z', 'vx', 'vy', 'vz', 'rx', 'ry', 'rz', 'sx', 'sy', 'sz', 'rgb']
function text(ptr) {
  if (!ptr) return ''
  let buf = new Uint8Array(instance.exports.memory.buffer)
  if (ptr < 0 || ptr >= buf.length) throw Error('Texto C++ fora da memória do jogo.')
  let stop = ptr
  while (stop < buf.length && stop - ptr < 512 && buf[stop] !== 0) stop++
  return decode.decode(buf.subarray(ptr, stop))
}
const bridge = {
  ray(x, y, z, dx, dy, dz, range, ignore) {
    const length = Math.hypot(dx, dy, dz)
    if (!length || range < 0) return -1
    const origin = [x, y, z],
      direction = [dx / length, dy / length, dz / length]
    let nearest = -1
    for (const [id, obj] of current) {
      if (id === ignore || !obj.bounds) continue
      let low = 0,
        high = range
      for (let i = 0; i < 3; i++) {
        const d = direction[i],
          a = obj.bounds[i] - origin[i],
          b = obj.bounds[i + 3] - origin[i]
        if (!d) {
          if (a > 0 || b < 0) high = -1
          continue
        }
        low = Math.max(low, Math.min(a / d, b / d))
        high = Math.min(high, Math.max(a / d, b / d))
      }
      if (low <= high) {
        range = low
        nearest = id
      }
    }
    return nearest
  },
  get(n, k) {
    return current.get(n)?.[vector[k]] ?? 0
  },
  find(ptr, tag, nth) {
    const name = text(ptr)
    for (const [n, o] of current)
      if (tag ? o.tag === name : o.name === name || o.id === name) {
        if (nth-- === 0) return n
      }
    return -1
  },
  key(ptr, newKey) {
    const k = text(ptr),
      list = newKey ? data.pressed : data.keys
    return Object.hasOwn(list, k) || Object.hasOwn(list, 'Key' + k.toUpperCase()) ? 1 : 0
  },
  cmd(code, n, x, y, z, ptr, ptr2) {
    if (commands.length >= 512) throw Error('Máximo de 512 ações C++ por passo.')
    const op = ops[code]
    if (!op || (code < 10 && !current.has(n))) return
    const id = code < 10 ? byId[n] : null
    let args
    if (code < 6) args = [x, y, z]
    else if (code === 9) args = []
    else if (code === 11) args = [text(ptr), x]
    else if (code === 13) args = [x]
    else if (code === 17) args = [text(ptr), x, y, z, text(ptr2), text(ptr), 'livre']
    else args = [text(ptr)]
    commands.push([op, id, ...args])
  },
}
self.onmessage = async (e) => {
  try {
    if (e.data.module) {
      const module = await WebAssembly.compile(e.data.module)
      for (const item of WebAssembly.Module.imports(module))
        if (item.module !== 'atom' || item.kind !== 'function' || !Object.hasOwn(bridge, item.name))
          throw Error('Dependência externa não suportada.')
      instance = await WebAssembly.instantiate(module, { atom: bridge })
      if (!instance.exports.atom_frame || !instance.exports.atom_event || !instance.exports.memory)
        throw Error('Recompile o script C++ no painel Código.')
      instance.exports.__wasm_call_ctors?.()
      self.postMessage({ ok: true })
      return
    }
    data = e.data
    commands = []
    current = new Map()
    for (const o of data.objects) {
      if (!handles.has(o.id)) {
        handles.set(o.id, byId.length)
        byId.push(o.id)
      }
      current.set(handles.get(o.id), o)
    }
    const { atom_frame, atom_event } = instance.exports
    atom_frame(data.t, data.dt, data.score, current.size, handles.get(data.player) ?? -1, first ? 1 : 0)
    first = false
    for (const [kind, x, y] of data.events) {
      const type = { touch: 1, trigger: 2, collect: 3, exit: 4 }[kind]
      if (type) atom_event(type, handles.get(x) ?? -1, handles.get(y) ?? -1)
    }
    self.postMessage({ commands })
  } catch (e) {
    self.postMessage({ error: e?.message || String(e) })
  }
}
