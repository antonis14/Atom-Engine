import * as T from 'three'
export function bindSkin(g, mat, skin) {
  g.setAttribute('skinIndex', new T.Uint16BufferAttribute(skin.indices, 4))
  g.setAttribute('skinWeight', new T.Float32BufferAttribute(skin.weights, 4))
  const model = new T.SkinnedMesh(g, mat),
    bones = []
  for (const b of skin.bones) {
    const bone = new T.Bone()
    bone.name = b.name
    bone.position.fromArray(b.pos)
    ;(bones[b.parent] ?? model).add(bone)
    bones.push(bone)
  }
  model.normalizeSkinWeights()
  model.updateMatrixWorld(true)
  model.bind(new T.Skeleton(bones))
  model.frustumCulled = false
  return model
}
export function poseSkin(model, angles) {
  for (const bone of model.skeleton.bones) {
    const v = angles?.[bone.name] ?? [0, 0, 0]
    bone.rotation.set(...v.map(T.MathUtils.degToRad))
  }
  model.boundingSphere = model.boundingBox = null
}
import { fromMesh } from './mesh.js'
import { skinVertices, skinFour } from './kernel.js'
import { fail } from './util.js'
// Destructive bake on the transaction copy. One pair of bones per vertex.
export function bakeSkin(o, links, matrices) {
  if (o?.skin) fail('Desvincule o esqueleto antes do bake.')
  if (!o?.mesh) fail('Converta o objeto em malha antes de aplicar pesos.')
  if (Array.isArray(links) && links.length === (8 * o.mesh.v.length) / 3) {
    if (
      !Array.isArray(matrices) ||
      !matrices.length ||
      matrices.length % 16 ||
      matrices.length > 2048 ||
      !matrices.every(Number.isFinite) ||
      !links.every(
        (v, i) =>
          Number.isFinite(v) && v >= 0 && (i % 8 >= 4 || (Number.isInteger(v) && v < matrices.length / 16)),
      )
    )
      fail('Pesos inválidos.')
    const g = fromMesh(o.mesh, o.smooth)
    try {
      Object.assign(o.mesh, skinFour(o.mesh.v, g.attributes.normal.array, links, matrices))
    } finally {
      g.dispose()
    }
    return
  }
  if (
    !Array.isArray(links) ||
    links.length !== o.mesh.v.length ||
    !Array.isArray(matrices) ||
    !matrices.length ||
    matrices.length % 16 ||
    matrices.length > 2048 ||
    !matrices.every(Number.isFinite) ||
    !links.every((v, i) =>
      i % 3 === 2
        ? Number.isFinite(v) && v >= 0 && v <= 1
        : Number.isInteger(v) && v >= 0 && v < matrices.length / 16,
    )
  )
    fail('Pesos ou matrizes inválidos.')
  delete o.mesh.normals
  o.mesh.v = skinVertices(o.mesh.v, links, matrices)
}
