import type {
  Category,
  Element,
  FamilyType,
  LengthUnit,
  Level,
  Material,
  PropertyBag,
  UpAxis,
  Vec3,
} from './sceneV2'

/** Validated scene with binary data decoded — what the engine consumes. */

export type ResolvedGeometry =
  | {
      id: string
      kind: 'mesh'
      positions: Float32Array
      indices: Uint16Array | Uint32Array
      normals?: Float32Array
      uvs?: Float32Array
    }
  | { id: string; kind: 'box'; size: Vec3 }
  /** `uri` is already resolved against the document URL. */
  | { id: string; kind: 'gltf'; uri: string }

export type ResolvedElement = Omit<Element, 'matrix'> & { matrix: number[] }

export type ResolvedScene = {
  project: { id: string; name: string; source?: string; exportedAt: string }
  coordinateSystem: { units: LengthUnit; upAxis: UpAxis }
  geometries: Map<string, ResolvedGeometry>
  materials: Map<string, Material>
  elements: ResolvedElement[]
  elementsById: Map<string, ResolvedElement>
  categories: Map<string, Category>
  levels: Map<string, Level>
  familyTypes: Map<string, FamilyType>
  properties?: Record<string, PropertyBag>
  /** Absolute URL, resolved against the document URL. */
  propertiesUri?: string
}

export type SceneLoadResult = {
  scene: ResolvedScene
  warnings: string[]
  skippedElements: number
}
