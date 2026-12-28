import * as T from 'three'
export function pose(root, anim, t, active = false, jump = false, custom = null) {
  root.traverse((n) => {
    if (n !== root && n.isGroup) n.rotation.set(0, 0, 0)
  })
  const walk = anim === 'andar' || anim === 'correr' || active,
    run = anim === 'correr' || active
  let phase = t * (run ? 11 : 6.9),
    amp = walk ? Math.sin(phase) * (run ? 0.81 : 0.55) : 0
  for (let side of ['E', 'D']) {
    let s = side === 'E' ? 1 : -1,
      arm = root.getObjectByName('Braço ' + side),
      leg = root.getObjectByName('Perna ' + side)
    if (!arm || !leg) continue
    arm.rotation.x = jump ? -0.92 : amp * s
    leg.rotation.x = jump ? s * 0.62 : -amp * s
    arm.rotation.z = jump
      ? -s * 1.26
      : anim === 'acenar' && s < 0
        ? 2.46 + Math.sin(t * 12) * 0.38
        : -s * 0.128
  }
  let head = root.getObjectByName('Cabeça'),
    body = root.getObjectByName('Torso'),
    tail = root.getObjectByName('Cauda')
  if (head) {
    head.rotation.y = walk ? Math.sin(phase) * 0.04 : Math.sin(t * 1.54) * 0.137
    head.rotation.x = jump ? -0.16 : walk ? Math.cos(phase * 2) * 0.032 : Math.sin(t * 2.23) * 0.042
  }
  if (body) body.scale.y = 1 + Math.sin(t * 3) * 0.019
  if (tail) tail.rotation.y = Math.sin(t * 5) * 0.32
  if (custom)
    for (let [name, angles] of Object.entries(custom)) {
      const n = root.getObjectByName(name)
      if (n) n.rotation.set(...angles.map(T.MathUtils.degToRad))
    }
}
