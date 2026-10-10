import * as THREE from 'three'
import type { SceneDocumentV1, SceneNodeV1 } from '../data/scene'

/** Build Three.js objects strictly from scene JSON nodes. */
export function buildSceneFromDocument(
  root: THREE.Group,
  document: SceneDocumentV1,
): void {
  for (const node of document.nodes) {
    root.add(nodeToMesh(node))
  }
}

function nodeToMesh(node: SceneNodeV1): THREE.Mesh {
  const geometry = geometryFromNode(node)
  const material = new THREE.MeshStandardMaterial({
    color: new THREE.Color(node.material.color),
    roughness: node.material.roughness ?? 0.72,
    metalness: node.material.metalness ?? 0.08,
  })
  const mesh = new THREE.Mesh(geometry, material)
  mesh.name = node.name
  mesh.castShadow = true
  mesh.receiveShadow = true
  mesh.position.set(...node.transform.position)
  mesh.rotation.set(
    THREE.MathUtils.degToRad(node.transform.rotationEulerDeg[0]),
    THREE.MathUtils.degToRad(node.transform.rotationEulerDeg[1]),
    THREE.MathUtils.degToRad(node.transform.rotationEulerDeg[2]),
  )
  mesh.scale.set(...node.transform.scale)
  mesh.userData.elementId = node.id
  mesh.userData.propertyRef = node.propertyRef
  mesh.userData.categoryId = node.categoryId
  mesh.userData.geometryKind = node.geometry.kind
  return mesh
}

function geometryFromNode(node: SceneNodeV1): THREE.BufferGeometry {
  if (node.geometry.kind === 'box') {
    const [x, y, z] = node.geometry.size
    return new THREE.BoxGeometry(x, y, z)
  }

  if (node.geometry.kind === 'mesh') {
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute(
      'position',
      new THREE.Float32BufferAttribute(node.geometry.positions, 3),
    )
    if (node.geometry.normals?.length) {
      geometry.setAttribute(
        'normal',
        new THREE.Float32BufferAttribute(node.geometry.normals, 3),
      )
    }
    if (node.geometry.uvs?.length) {
      geometry.setAttribute(
        'uv',
        new THREE.Float32BufferAttribute(node.geometry.uvs, 2),
      )
    }
    geometry.setIndex(node.geometry.indices)
    if (!node.geometry.normals?.length) {
      geometry.computeVertexNormals()
    }
    return geometry
  }

  // glTF reserved — MVP placeholder
  return new THREE.BoxGeometry(1, 1, 1)
}
