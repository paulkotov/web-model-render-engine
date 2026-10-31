import { describe, expect, it } from 'vitest'
import { resolveScene, SceneValidationError } from './resolveScene'
import { SCENE_FORMAT, type SceneDocumentV2 } from './sceneV2'

function makeDoc(overrides: Partial<SceneDocumentV2> = {}): SceneDocumentV2 {
  return {
    format: SCENE_FORMAT,
    version: 2,
    project: { id: 'p', name: 'Project', exportedAt: '2026-10-31T00:00:00Z' },
    coordinateSystem: { units: 'meters', upAxis: 'y' },
    geometries: [
      { id: 'g-box', kind: 'box', size: [1, 2, 3] },
      { id: 'g-tri', kind: 'mesh', positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 2] },
    ],
    materials: [{ id: 'm', name: 'Default', color: '#808080' }],
    elements: [
      { id: 'e1', name: 'Box', categoryId: 'OST_Walls', parts: [{ geometryId: 'g-box', materialId: 'm' }] },
    ],
    ...overrides,
  }
}

describe('resolveScene — document rejection', () => {
  it.each([
    ['wrong format', { format: 'other' }],
    ['wrong version', { version: 3 }],
    ['missing coordinateSystem', { coordinateSystem: undefined }],
    ['unknown units', { coordinateSystem: { units: 'inches', upAxis: 'y' } }],
  ])('rejects %s', async (_label, patch) => {
    await expect(resolveScene({ ...makeDoc(), ...patch })).rejects.toBeInstanceOf(SceneValidationError)
  })

  it('rejects duplicate element ids', async () => {
    const doc = makeDoc()
    doc.elements.push({ ...doc.elements[0]! })
    await expect(resolveScene(doc)).rejects.toThrow(/Duplicate id "e1" in "elements"/)
  })

  it('rejects legacy v1 documents with a pointer to the data service', async () => {
    await expect(resolveScene({ version: 1, nodes: [] })).rejects.toThrow(/data service/)
  })

  it('rejects non-objects', async () => {
    await expect(resolveScene(null)).rejects.toBeInstanceOf(SceneValidationError)
  })
})

describe('resolveScene — element validation', () => {
  it('resolves a valid document with identity matrix and typed arrays', async () => {
    const { scene, warnings, skippedElements } = await resolveScene(makeDoc())
    expect(warnings).toEqual([])
    expect(skippedElements).toBe(0)
    expect(scene.elements[0]!.matrix).toEqual([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])
    expect(scene.elementsById.get('e1')?.name).toBe('Box')
    const tri = scene.geometries.get('g-tri')
    expect(tri?.kind === 'mesh' && tri.indices).toBeInstanceOf(Uint16Array)
  })

  it('skips elements with unresolved references', async () => {
    const doc = makeDoc({
      elements: [
        { id: 'a', name: 'A', categoryId: 'c', parts: [{ geometryId: 'missing', materialId: 'm' }] },
        { id: 'b', name: 'B', categoryId: 'c', parts: [{ geometryId: 'g-box', materialId: 'nope' }] },
        { id: 'c', name: 'C', categoryId: 'c', parts: [{ geometryId: 'g-box', materialId: 'm' }] },
      ],
    })
    const { scene, warnings, skippedElements } = await resolveScene(doc)
    expect(skippedElements).toBe(2)
    expect(scene.elements.map((e) => e.id)).toEqual(['c'])
    expect(warnings).toHaveLength(2)
  })

  it('skips elements whose matrix is not 16 finite numbers', async () => {
    const doc = makeDoc()
    doc.elements[0]!.matrix = [1, 0, 0]
    const { skippedElements, warnings } = await resolveScene(doc)
    expect(skippedElements).toBe(1)
    expect(warnings[0]).toMatch(/matrix/)
  })

  it.each([
    ['positions not divisible by 3', { positions: [0, 0, 0, 1], indices: [0, 0, 0] }],
    ['index out of range', { positions: [0, 0, 0, 1, 0, 0, 0, 1, 0], indices: [0, 1, 3] }],
    ['NaN coordinate', { positions: [0, 0, 0, 1, 0, 0, 0, Number.NaN, 0], indices: [0, 1, 2] }],
  ])('marks a mesh invalid on %s and skips its elements', async (_label, mesh) => {
    const doc = makeDoc({
      geometries: [{ id: 'g', kind: 'mesh', ...mesh }],
      elements: [{ id: 'e', name: 'E', categoryId: 'c', parts: [{ geometryId: 'g', materialId: 'm' }] }],
    })
    const { scene, warnings, skippedElements } = await resolveScene(doc)
    expect(scene.geometries.has('g')).toBe(false)
    expect(skippedElements).toBe(1)
    expect(warnings.some((w) => w.includes('is invalid'))).toBe(true)
  })

  it('falls back to a neutral color for invalid material colors', async () => {
    const doc = makeDoc({ materials: [{ id: 'm', name: 'M', color: 'red' }] })
    const { scene, warnings } = await resolveScene(doc)
    expect(scene.materials.get('m')?.color).toBe('#b0b8bc')
    expect(warnings).toHaveLength(1)
  })
})

describe('resolveScene — binary buffers', () => {
  const positions = new Float32Array([0, 0, 0, 1, 0, 0, 0, 1, 0])
  const indices = new Uint32Array([0, 1, 2])
  const bytes = new Uint8Array(positions.byteLength + indices.byteLength)
  bytes.set(new Uint8Array(positions.buffer), 0)
  bytes.set(new Uint8Array(indices.buffer), positions.byteLength)

  const binaryDoc = (uri: string) =>
    makeDoc({
      buffers: [{ id: 'b', uri, byteLength: bytes.byteLength }],
      geometries: [
        {
          id: 'g',
          kind: 'mesh',
          positions: { buffer: 'b', byteOffset: 0, count: 9, componentType: 'float32' },
          indices: { buffer: 'b', byteOffset: 36, count: 3, componentType: 'uint32' },
        },
      ],
      elements: [{ id: 'e', name: 'E', categoryId: 'c', parts: [{ geometryId: 'g', materialId: 'm' }] }],
    })

  it('decodes accessors from a data: URI', async () => {
    const uri = `data:application/octet-stream;base64,${Buffer.from(bytes).toString('base64')}`
    const { scene, warnings } = await resolveScene(binaryDoc(uri))
    expect(warnings).toEqual([])
    const g = scene.geometries.get('g')
    expect(g?.kind).toBe('mesh')
    if (g?.kind !== 'mesh') return
    expect(Array.from(g.positions)).toEqual(Array.from(positions))
    expect(g.indices).toBeInstanceOf(Uint32Array)
  })

  it('resolves relative buffer URIs against the document URL', async () => {
    const requested: string[] = []
    await resolveScene(binaryDoc('model.bin'), {
      baseUrl: 'https://example.test/scenes/model.scene.json',
      fetchBuffer: async (url) => {
        requested.push(url)
        return bytes.buffer
      },
    })
    expect(requested).toEqual(['https://example.test/scenes/model.bin'])
  })

  it('skips geometry when an accessor exceeds the buffer', async () => {
    const doc = binaryDoc('model.bin')
    const g = doc.geometries[0]!
    if (g.kind === 'mesh' && !Array.isArray(g.indices)) g.indices.byteOffset = 40
    const { skippedElements } = await resolveScene(doc, {
      baseUrl: 'https://example.test/',
      fetchBuffer: async () => bytes.buffer,
    })
    expect(skippedElements).toBe(1)
  })
})
