import type {
  ResolvedElement,
  ResolvedGeometry,
  ResolvedScene,
  SceneLoadResult,
} from './resolvedScene'
import {
  SCENE_FORMAT,
  type Accessor,
  type BufferRef,
  type Category,
  type ComponentType,
  type FamilyType,
  type LengthUnit,
  type Level,
  type Material,
  type UpAxis,
  type Vec3,
} from './sceneV2'

/** The document cannot be rendered at all (contract section 4, "reject"). */
export class SceneValidationError extends Error {
  override name = 'SceneValidationError'
}

export type FetchBuffer = (
  url: string,
  signal?: AbortSignal,
) => Promise<ArrayBuffer>

export type ResolveOptions = {
  /** URL of the document; relative buffer / glTF / properties URIs resolve against it. */
  baseUrl?: string
  fetchBuffer?: FetchBuffer
  signal?: AbortSignal
}

const UNITS: readonly LengthUnit[] = ['meters', 'millimeters', 'feet']
const UP_AXES: readonly UpAxis[] = ['y', 'z']
const COLOR_RE = /^#[0-9a-f]{6}$/i
const FALLBACK_COLOR = '#b0b8bc'
const IDENTITY = [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1]
const MAX_WARNINGS = 200

type Json = Record<string, unknown>

const isObject = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0

const defaultFetchBuffer: FetchBuffer = async (url, signal) => {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`HTTP ${response.status}`)
  return response.arrayBuffer()
}

class Warnings {
  readonly list: string[] = []
  private dropped = 0

  add(message: string): void {
    if (this.list.length < MAX_WARNINGS) this.list.push(message)
    else this.dropped += 1
  }

  finish(): string[] {
    if (this.dropped > 0) this.list.push(`…and ${this.dropped} more warnings`)
    return this.list
  }
}

/**
 * Validate a v2 scene document and decode its binary buffers.
 * Throws `SceneValidationError` for document-level problems; element-level
 * problems skip the element and are reported in `warnings`.
 */
export async function resolveScene(
  input: unknown,
  options: ResolveOptions = {},
): Promise<SceneLoadResult> {
  const doc = assertDocument(input)
  const warnings = new Warnings()
  const resolveUri = (uri: string): string | null => {
    try {
      return new URL(uri, options.baseUrl).href
    } catch {
      return null
    }
  }

  const geometryList = doc.geometries as unknown[]
  const materialList = doc.materials as unknown[]
  const elementList = doc.elements as unknown[]
  assertUniqueIds('geometries', geometryList)
  assertUniqueIds('materials', materialList)
  assertUniqueIds('elements', elementList)

  const buffers = await loadBuffers(doc.buffers, options, resolveUri, warnings)

  const geometries = new Map<string, ResolvedGeometry>()
  const invalidGeometries = new Set<string>()
  for (const raw of geometryList) {
    const id = (raw as Json).id as string
    const result = resolveGeometry(raw as Json, buffers, resolveUri)
    if (typeof result === 'string') {
      invalidGeometries.add(id)
      warnings.add(`Geometry "${id}": ${result}`)
    } else {
      if (result.warning) warnings.add(`Geometry "${id}": ${result.warning}`)
      geometries.set(id, result.geometry)
    }
  }

  const materials = new Map<string, Material>()
  for (const raw of materialList) {
    const material = resolveMaterial(raw as Json, warnings)
    materials.set(material.id, material)
  }

  const elements: ResolvedElement[] = []
  const elementsById = new Map<string, ResolvedElement>()
  let skippedElements = 0
  for (const raw of elementList) {
    const result = resolveElement(raw as Json, geometries, invalidGeometries, materials)
    if (typeof result === 'string') {
      skippedElements += 1
      warnings.add(`Element "${String((raw as Json).id)}" skipped: ${result}`)
      continue
    }
    elements.push(result)
    elementsById.set(result.id, result)
  }

  let propertiesUri: string | undefined
  if (isString(doc.propertiesUri)) {
    propertiesUri = resolveUri(doc.propertiesUri) ?? undefined
    if (!propertiesUri) {
      warnings.add(`propertiesUri "${doc.propertiesUri}" cannot be resolved`)
    }
  }

  const scene: ResolvedScene = {
    project: doc.project as ResolvedScene['project'],
    coordinateSystem: doc.coordinateSystem as ResolvedScene['coordinateSystem'],
    geometries,
    materials,
    elements,
    elementsById,
    categories: toMap(doc.categories as Category[] | undefined),
    levels: toMap(doc.levels as Level[] | undefined),
    familyTypes: toMap(doc.familyTypes as FamilyType[] | undefined),
    properties: isObject(doc.properties)
      ? (doc.properties as ResolvedScene['properties'])
      : undefined,
    propertiesUri,
  }

  return { scene, warnings: warnings.finish(), skippedElements }
}

function assertDocument(input: unknown): Json {
  if (!isObject(input)) throw new SceneValidationError('Scene document must be a JSON object')
  if (input.version === 1 && Array.isArray(input.nodes)) {
    throw new SceneValidationError(
      'Scene v1 documents are not supported; export the scene as v2 from the data service',
    )
  }
  if (input.format !== SCENE_FORMAT) {
    throw new SceneValidationError(
      `Unsupported format ${JSON.stringify(input.format)}; expected "${SCENE_FORMAT}"`,
    )
  }
  if (input.version !== 2) {
    throw new SceneValidationError(
      `Unsupported version ${JSON.stringify(input.version)}; expected 2`,
    )
  }
  const project = input.project
  if (!isObject(project) || !isString(project.id) || typeof project.name !== 'string') {
    throw new SceneValidationError('project.id and project.name are required')
  }
  const cs = input.coordinateSystem
  if (
    !isObject(cs) ||
    !UNITS.includes(cs.units as LengthUnit) ||
    !UP_AXES.includes(cs.upAxis as UpAxis)
  ) {
    throw new SceneValidationError(
      'coordinateSystem.units (meters|millimeters|feet) and coordinateSystem.upAxis (y|z) are required',
    )
  }
  for (const key of ['geometries', 'materials', 'elements'] as const) {
    if (!Array.isArray(input[key])) {
      throw new SceneValidationError(`"${key}" must be an array`)
    }
  }
  return input
}

function assertUniqueIds(table: string, items: unknown[]): void {
  const seen = new Set<string>()
  for (const item of items) {
    if (!isObject(item) || !isString(item.id)) {
      throw new SceneValidationError(`Every entry in "${table}" needs a string id`)
    }
    if (seen.has(item.id)) {
      throw new SceneValidationError(`Duplicate id "${item.id}" in "${table}"`)
    }
    seen.add(item.id)
  }
}

async function loadBuffers(
  raw: unknown,
  options: ResolveOptions,
  resolveUri: (uri: string) => string | null,
  warnings: Warnings,
): Promise<Map<string, ArrayBuffer>> {
  const buffers = new Map<string, ArrayBuffer>()
  if (raw === undefined) return buffers
  if (!Array.isArray(raw)) {
    warnings.add('"buffers" must be an array; ignored')
    return buffers
  }
  assertUniqueIds('buffers', raw)

  const fetchBuffer = options.fetchBuffer ?? defaultFetchBuffer
  await Promise.all(
    (raw as BufferRef[]).map(async (ref) => {
      const url = isString(ref.uri) ? resolveUri(ref.uri) : null
      if (!url) {
        warnings.add(`Buffer "${ref.id}": uri ${JSON.stringify(ref.uri)} cannot be resolved`)
        return
      }
      try {
        const data = await fetchBuffer(url, options.signal)
        if (typeof ref.byteLength === 'number' && data.byteLength < ref.byteLength) {
          warnings.add(
            `Buffer "${ref.id}": ${data.byteLength} bytes received, ${ref.byteLength} declared`,
          )
        }
        buffers.set(ref.id, data)
      } catch (error) {
        if (options.signal?.aborted) throw error
        warnings.add(`Buffer "${ref.id}" failed to load: ${errorMessage(error)}`)
      }
    }),
  )
  return buffers
}

type GeometryResult = { geometry: ResolvedGeometry; warning?: string } | string

function resolveGeometry(
  raw: Json,
  buffers: Map<string, ArrayBuffer>,
  resolveUri: (uri: string) => string | null,
): GeometryResult {
  const id = raw.id as string

  if (raw.kind === 'box') {
    const size = raw.size
    if (!isVec3(size) || size.some((v) => v <= 0)) {
      return 'box size must be three positive numbers'
    }
    return { geometry: { id, kind: 'box', size } }
  }

  if (raw.kind === 'gltf') {
    const uri = isString(raw.uri) ? resolveUri(raw.uri) : null
    if (!uri) return `glTF uri ${JSON.stringify(raw.uri)} cannot be resolved`
    return { geometry: { id, kind: 'gltf', uri } }
  }

  if (raw.kind !== 'mesh') return `unknown kind ${JSON.stringify(raw.kind)}`

  const positions = readFloats(raw.positions, buffers)
  if (typeof positions === 'string') return `positions: ${positions}`
  if (positions.length === 0 || positions.length % 3 !== 0) {
    return 'positions length must be a non-zero multiple of 3'
  }
  if (!allFinite(positions)) return 'positions contain NaN or Infinity'
  const vertexCount = positions.length / 3

  const indices = readIndices(raw.indices, buffers)
  if (typeof indices === 'string') return `indices: ${indices}`
  if (indices.length === 0 || indices.length % 3 !== 0) {
    return 'indices length must be a non-zero multiple of 3'
  }
  for (let i = 0; i < indices.length; i++) {
    if (indices[i]! >= vertexCount) {
      return `index ${indices[i]} out of range (vertex count ${vertexCount})`
    }
  }

  const dropped: string[] = []
  let normals: Float32Array | undefined
  if (raw.normals !== undefined) {
    const read = readFloats(raw.normals, buffers)
    if (typeof read === 'string' || read.length !== positions.length || !allFinite(read)) {
      dropped.push('normals')
    } else {
      normals = read
    }
  }
  let uvs: Float32Array | undefined
  if (raw.uvs !== undefined) {
    const read = readFloats(raw.uvs, buffers)
    if (typeof read === 'string' || read.length !== vertexCount * 2 || !allFinite(read)) {
      dropped.push('uvs')
    } else {
      uvs = read
    }
  }

  return {
    geometry: { id, kind: 'mesh', positions, indices, normals, uvs },
    warning: dropped.length
      ? `invalid ${dropped.join(' and ')} ignored (normals are recomputed)`
      : undefined,
  }
}

function readFloats(
  source: unknown,
  buffers: Map<string, ArrayBuffer>,
): Float32Array | string {
  if (Array.isArray(source)) {
    if (!source.every((v) => typeof v === 'number')) return 'array must contain numbers'
    return Float32Array.from(source as number[])
  }
  const view = readAccessor(source, buffers)
  if (typeof view === 'string') return view
  if (!(view instanceof Float32Array)) return 'componentType must be float32'
  return view
}

function readIndices(
  source: unknown,
  buffers: Map<string, ArrayBuffer>,
): Uint16Array | Uint32Array | string {
  if (Array.isArray(source)) {
    let max = 0
    for (const v of source) {
      if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) {
        return 'array must contain non-negative integers'
      }
      if (v > max) max = v
    }
    return max < 65536
      ? Uint16Array.from(source as number[])
      : Uint32Array.from(source as number[])
  }
  const view = readAccessor(source, buffers)
  if (typeof view === 'string') return view
  if (view instanceof Float32Array) return 'componentType must be uint16 or uint32'
  return view
}

const BYTES: Record<ComponentType, number> = { float32: 4, uint16: 2, uint32: 4 }

function readAccessor(
  source: unknown,
  buffers: Map<string, ArrayBuffer>,
): Float32Array | Uint16Array | Uint32Array | string {
  if (!isObject(source)) return 'must be a number array or an accessor'
  const accessor = source as Partial<Accessor>
  const bytes = BYTES[accessor.componentType as ComponentType]
  if (!bytes) return `unknown componentType ${JSON.stringify(accessor.componentType)}`
  const buffer = isString(accessor.buffer) ? buffers.get(accessor.buffer) : undefined
  if (!buffer) return `buffer ${JSON.stringify(accessor.buffer)} is not available`
  const offset = accessor.byteOffset ?? 0
  const count = accessor.count
  if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(count) || count! < 0) {
    return 'byteOffset and count must be non-negative integers'
  }
  const end = offset + count! * bytes
  if (end > buffer.byteLength) {
    return `range ${offset}..${end} exceeds buffer length ${buffer.byteLength}`
  }
  // Typed-array views require aligned offsets; copy the slice otherwise.
  const aligned = offset % bytes === 0
  const data = aligned ? buffer : buffer.slice(offset, end)
  const start = aligned ? offset : 0
  switch (accessor.componentType as ComponentType) {
    case 'float32':
      return new Float32Array(data, start, count)
    case 'uint16':
      return new Uint16Array(data, start, count)
    case 'uint32':
      return new Uint32Array(data, start, count)
  }
}

function resolveMaterial(raw: Json, warnings: Warnings): Material {
  const id = raw.id as string
  let color = raw.color
  if (typeof color !== 'string' || !COLOR_RE.test(color)) {
    warnings.add(`Material "${id}": color ${JSON.stringify(color)} is not #rrggbb; using ${FALLBACK_COLOR}`)
    color = FALLBACK_COLOR
  }
  return {
    id,
    name: typeof raw.name === 'string' ? raw.name : id,
    color: color as string,
    opacity: unitInterval(raw.opacity),
    roughness: unitInterval(raw.roughness),
    metalness: unitInterval(raw.metalness),
    doubleSided: raw.doubleSided === true ? true : undefined,
  }
}

function resolveElement(
  raw: Json,
  geometries: Map<string, ResolvedGeometry>,
  invalidGeometries: Set<string>,
  materials: Map<string, Material>,
): ResolvedElement | string {
  if (!isString(raw.categoryId)) return 'categoryId is required'
  if (!Array.isArray(raw.parts) || raw.parts.length === 0) return 'parts must be a non-empty array'

  for (const part of raw.parts as unknown[]) {
    if (!isObject(part)) return 'every part must be an object'
    const { geometryId, materialId } = part
    if (!isString(geometryId) || !geometries.has(geometryId)) {
      return invalidGeometries.has(geometryId as string)
        ? `geometry "${geometryId}" is invalid`
        : `geometry ${JSON.stringify(geometryId)} not found`
    }
    if (!isString(materialId) || !materials.has(materialId)) {
      return `material ${JSON.stringify(materialId)} not found`
    }
  }

  let matrix = IDENTITY
  if (raw.matrix !== undefined) {
    const m = raw.matrix
    if (!Array.isArray(m) || m.length !== 16 || !m.every(isFiniteNumber)) {
      return 'matrix must be 16 finite numbers'
    }
    matrix = m as number[]
  }

  return {
    ...(raw as unknown as Omit<ResolvedElement, 'matrix'>),
    name: typeof raw.name === 'string' ? raw.name : (raw.id as string),
    matrix,
  }
}

function toMap<T extends { id: string }>(items: T[] | undefined): Map<string, T> {
  const map = new Map<string, T>()
  if (!Array.isArray(items)) return map
  for (const item of items) if (isObject(item) && isString(item.id)) map.set(item.id, item)
  return map
}

const isFiniteNumber = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v)

function isVec3(v: unknown): v is Vec3 {
  return Array.isArray(v) && v.length === 3 && v.every(isFiniteNumber)
}

function allFinite(values: ArrayLike<number>): boolean {
  for (let i = 0; i < values.length; i++) if (!Number.isFinite(values[i])) return false
  return true
}

function unitInterval(v: unknown): number | undefined {
  return isFiniteNumber(v) ? Math.min(1, Math.max(0, v)) : undefined
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error)
}

