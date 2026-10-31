import { Euler, MathUtils, Matrix4, Quaternion, Vector3 } from 'three'
import type { SceneDocumentV1, SceneNodeV1 } from './sceneV1'
import {
  SCENE_FORMAT,
  type Category,
  type Element,
  type FamilyType,
  type Geometry,
  type Level,
  type Material,
  type SceneDocumentV2,
} from './sceneV2'

export function isSceneDocumentV1(input: unknown): input is SceneDocumentV1 {
  return (
    typeof input === 'object' &&
    input !== null &&
    (input as { version?: unknown }).version === 1 &&
    Array.isArray((input as { nodes?: unknown }).nodes)
  )
}

/**
 * Convert a v1 document (one geometry + one color per node, Euler transform)
 * to v2. Identical boxes, glTF URIs and materials are shared so the engine can
 * instance them.
 */
export function adaptV1(doc: SceneDocumentV1): SceneDocumentV2 {
  const geometries = new Map<string, Geometry>()
  const materials = new Map<string, Material>()
  const categories = new Map<string, Category>()
  const levels = new Map<string, Level>()
  const familyTypes = new Map<string, FamilyType>()
  const elements: Element[] = []

  for (const node of doc.nodes) {
    const geometryId = addGeometry(geometries, node)
    const materialId = addMaterial(materials, node)

    categories.set(node.categoryId, {
      id: node.categoryId,
      name: node.categoryName,
      nameRu: node.categoryNameRu || undefined,
    })
    if (node.levelId) {
      levels.set(node.levelId, { id: node.levelId, name: node.levelName ?? node.levelId })
    }
    familyTypes.set(node.familyTypeId, {
      id: node.familyTypeId,
      familyName: node.familyName,
      typeName: node.familyTypeName,
      categoryId: node.categoryId,
    })

    elements.push({
      id: node.id,
      name: node.name,
      categoryId: node.categoryId,
      levelId: node.levelId ?? undefined,
      familyTypeId: node.familyTypeId,
      matrix: transformToMatrix(node.transform),
      parts: [{ geometryId, materialId }],
      propertyRef: node.propertyRef,
    })
  }

  return {
    format: SCENE_FORMAT,
    version: 2,
    project: {
      id: doc.project.id,
      name: doc.project.name,
      source: doc.project.sourceRevit,
      exportedAt: doc.project.exportedAt,
    },
    coordinateSystem: { units: doc.units, upAxis: doc.upAxis },
    geometries: [...geometries.values()],
    materials: [...materials.values()],
    elements,
    categories: [...categories.values()],
    levels: [...levels.values()],
    familyTypes: [...familyTypes.values()],
    properties: doc.properties,
  }
}

function addGeometry(table: Map<string, Geometry>, node: SceneNodeV1): string {
  const g = node.geometry
  if (g.kind === 'box') {
    const id = `box-${g.size.join('x')}`
    if (!table.has(id)) table.set(id, { id, kind: 'box', size: g.size })
    return id
  }
  if (g.kind === 'gltf') {
    const id = `gltf-${g.uri}`
    if (!table.has(id)) table.set(id, { id, kind: 'gltf', uri: g.uri })
    return id
  }
  const id = `mesh-${node.id}`
  table.set(id, {
    id,
    kind: 'mesh',
    positions: g.positions,
    indices: g.indices,
    normals: g.normals,
    uvs: g.uvs,
  })
  return id
}

function addMaterial(table: Map<string, Material>, node: SceneNodeV1): string {
  const { color, roughness, metalness } = node.material
  const id = `mat-${color.replace('#', '')}-${roughness ?? 'd'}-${metalness ?? 'd'}`
  if (!table.has(id)) {
    table.set(id, { id, name: `${node.categoryName} ${color}`, color, roughness, metalness })
  }
  return id
}

function transformToMatrix(t: SceneNodeV1['transform']): number[] {
  const [rx, ry, rz] = t.rotationEulerDeg.map(MathUtils.degToRad) as [number, number, number]
  return new Matrix4()
    .compose(
      new Vector3(...t.position),
      new Quaternion().setFromEuler(new Euler(rx, ry, rz, 'XYZ')),
      new Vector3(...t.scale),
    )
    .toArray()
}
