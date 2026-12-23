/**
 * Scene document v2 — the engine's input contract (see docs/scene-contract.md).
 * Produced externally (Revit extract → SQL → export); the engine only renders it.
 */

export type Vec3 = [number, number, number]

export type LengthUnit = 'meters' | 'millimeters' | 'feet'
export type UpAxis = 'y' | 'z'

export type ComponentType = 'float32' | 'uint16' | 'uint32'

export type BufferRef = {
  id: string
  /** Relative to the scene document URL, absolute, or a `data:` URI. */
  uri: string
  byteLength: number
}

export type Accessor = {
  buffer: string
  byteOffset: number
  /** Number of scalars, not vertices. */
  count: number
  componentType: ComponentType
}

export type NumberSource = number[] | Accessor

export type MeshGeometry = {
  id: string
  kind: 'mesh'
  positions: NumberSource
  indices: NumberSource
  normals?: NumberSource
  uvs?: NumberSource
  bbox?: { min: Vec3; max: Vec3 }
}

export type BoxGeometry = {
  id: string
  kind: 'box'
  size: Vec3
}

export type GltfGeometry = {
  id: string
  kind: 'gltf'
  uri: string
}

export type Geometry = MeshGeometry | BoxGeometry | GltfGeometry

export type Material = {
  id: string
  name: string
  color: string
  opacity?: number
  roughness?: number
  metalness?: number
  doubleSided?: boolean
}

export type ElementPart = {
  geometryId: string
  materialId: string
}

export type Element = {
  id: string
  elementId?: number
  name: string
  categoryId: string
  levelId?: string
  familyTypeId?: string
  /** 16 numbers, column-major. Defaults to identity. */
  matrix?: number[]
  parts: ElementPart[]
  bbox?: { min: Vec3; max: Vec3 }
  propertyRef?: string
}

export type PropertyParameter = {
  name: string
  scope: 'instance' | 'type'
  valueText: string
  valueNumber?: number | null
  unit?: string | null
  storageType: string
}

export type PropertyBag = {
  elementId: string
  familyName?: string
  familyTypeName?: string
  revitUniqueId?: string
  parameters: PropertyParameter[]
  materials?: Array<{ id: string; name: string; role: string }>
}

export type Category = { id: string; name: string; nameRu?: string }
export type Level = { id: string; name: string; elevation?: number }
export type FamilyType = {
  id: string
  familyName: string
  typeName: string
  categoryId: string
}

export const SCENE_FORMAT = 'web-model-renderer/scene'

export type SceneDocumentV2 = {
  format: typeof SCENE_FORMAT
  version: 2
  project: {
    id: string
    name: string
    source?: string
    exportedAt: string
  }
  coordinateSystem: {
    units: LengthUnit
    upAxis: UpAxis
  }
  buffers?: BufferRef[]
  geometries: Geometry[]
  materials: Material[]
  elements: Element[]
  categories?: Category[]
  levels?: Level[]
  familyTypes?: FamilyType[]
  properties?: Record<string, PropertyBag>
  /** URL of a JSON object `Record<propertyRef, PropertyBag>`, loaded on first selection. */
  propertiesUri?: string
}
