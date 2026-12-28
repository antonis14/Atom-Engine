export const $ = (s, root = document) => root.querySelector(s)
export const $$ = (s, root = document) => [...root.querySelectorAll(s)]
export const clamp = (x, a, b) => Math.min(b, Math.max(a, x))
export const clone = (x) => structuredClone(x)
export const id = () => crypto.getRandomValues(new Uint32Array(2)).join('-')
export const normalize = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
export const round = (x, n = 4) => Number(x.toFixed(n)) || 0
export const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[x],
  )
export const fail = (msg) => {
  throw new Error(msg)
}
export const safeName = (s) =>
  String(s || 'Atom')
    .replace(/[\\/:*?"<>|\x00-\x1f]/g, '_')
    .slice(0, 95)
    .trim() || 'Atom'
export const oneFrame = () => new Promise((ok) => requestAnimationFrame(ok))
export const download = (name, ...data) => {
  const url = URL.createObjectURL(data[0] instanceof Blob && data.length === 1 ? data[0] : new Blob(data))
  let a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 20000)
}
export function readData(blob) {
  return new Promise((ok, bad) => {
    let r = new FileReader()
    r.onload = () => ok(r.result)
    r.onerror = () => bad(r.error)
    r.readAsDataURL(blob)
  })
}
export const from64 = (data) => Uint8Array.from(atob(data.split(',').pop()), (c) => c.charCodeAt(0))
export function rand(seed = 397) {
  return () => {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
export const colorTest = (v) => typeof v === 'string' && /^#[\da-f]{6}$/i.test(v)
export const arr3 = (a) =>
  Array.isArray(a) && a.length === 3 && a.every((x) => Number.isFinite(x) && Math.abs(x) < 1e6)
export const unique = (label, names) => {
  if (!names.includes(label)) return label
  let i = 2
  while (names.includes(label + ' ' + i)) i++
  return label + ' ' + i
}
export function whenReady(btn, fn) {
  btn.disabled = true
  return Promise.resolve()
    .then(fn)
    .finally(() => (btn.disabled = false))
}
export function bytes(n) {
  return n < 1024 ? n + ' B' : n < 1048576 ? (n / 1024).toFixed(1) + ' KB' : (n / 1048576).toFixed(1) + ' MB'
}
