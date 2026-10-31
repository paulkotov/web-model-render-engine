/** Legacy scene document v1. Accepted on load and converted by `adaptV1`. */

export type Vec3 = [number, number, number]

export type SceneParameter = {
  name: string
  scope: 'instance' | 'type'
  valueText: string
  valueNumber: number | null
  unit: string | null
  storageType: string
}

export type ScenePropertyBag = {
  elementId: string
  familyName: string
  familyTypeName: string
  revitUniqueId: string
  parameters: SceneParameter[]
  materials: Array<{ id: string; name: string; role: string }>
}

export type SceneGeometry =
  | { kind: 'box'; size: Vec3 }
  | {
      kind: 'mesh'
      positions: number[]
      indices: number[]
      normals?: number[]
      uvs?: number[]
    }
  | { kind: 'gltf'; uri: string }

export type SceneNodeV1 = {
  id: string
  name: string
  categoryId: string
  categoryName: string
  categoryNameRu: string
  levelId: string | null
  levelName: string | null
  familyId: string
  familyName: string
  familyTypeId: string
  familyTypeName: string
  transform: {
    position: Vec3
    rotationEulerDeg: Vec3
    scale: Vec3
  }
  geometry: SceneGeometry
  material: {
    color: string
    roughness?: number
    metalness?: number
  }
  propertyRef: string
}

export type SceneDocumentV1 = {
  version: 1
  project: {
    id: string
    name: string
    sourceRevit: string
    exportedAt: string
  }
  units: 'meters'
  upAxis: 'y'
  nodes: SceneNodeV1[]
  properties: Record<string, ScenePropertyBag>
}
