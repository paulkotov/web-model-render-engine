/**
 * Dev/test fixture, not a converter: real scenes come from the separate data
 * service. Writes public/scenes/sample-block.{scene.json,bin,properties.json},
 * a three-level block in Revit-native units (feet, Z-up) that exercises the v2
 * contract — binary buffers, shared geometry/materials (instancing), multi-part
 * elements, rotated instance matrices, transparency and lazy properties.
 *
 * Usage: npm run generate-sample
 */
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import {
  SCENE_FORMAT,
  type Accessor,
  type Element,
  type Geometry,
  type PropertyBag,
  type SceneDocumentV2,
  type Vec3,
} from '../src/data/sceneV2.ts'

const OUT_DIR = path.resolve(import.meta.dirname, '../public/scenes')
const NAME = 'sample-block'

const LEVELS = [
  { id: 'lvl-1', name: 'Level 1', elevation: 0 },
  { id: 'lvl-2', name: 'Level 2', elevation: 12 },
  { id: 'lvl-3', name: 'Level 3', elevation: 24 },
]
const ROOF = { id: 'lvl-roof', name: 'Roof', elevation: 36 }

class BinaryWriter {
  private chunks: Buffer[] = []
  private length = 0

  float32(values: number[]): Accessor {
    return this.push(Buffer.from(new Float32Array(values).buffer), values.length, 'float32')
  }

  uint16(values: number[]): Accessor {
    return this.push(Buffer.from(new Uint16Array(values).buffer), values.length, 'uint16')
  }

  toBuffer(): Buffer {
    return Buffer.concat(this.chunks)
  }

  private push(data: Buffer, count: number, componentType: Accessor['componentType']): Accessor {
    const byteOffset = this.length
    const padding = (4 - (data.length % 4)) % 4
    this.chunks.push(data, Buffer.alloc(padding))
    this.length += data.length + padding
    return { buffer: 'bin0', byteOffset, count, componentType }
  }
}

/** Axis-aligned box with per-face vertices so faces stay flat-shaded. CCW from outside. */
function boxMesh(min: Vec3, max: Vec3) {
  const [x0, y0, z0] = min
  const [x1, y1, z1] = max
  const faces: Array<{ n: Vec3; c: Vec3[] }> = [
    { n: [1, 0, 0], c: [[x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [x1, y0, z1]] },
    { n: [-1, 0, 0], c: [[x0, y1, z0], [x0, y0, z0], [x0, y0, z1], [x0, y1, z1]] },
    { n: [0, 1, 0], c: [[x1, y1, z0], [x0, y1, z0], [x0, y1, z1], [x1, y1, z1]] },
    { n: [0, -1, 0], c: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]] },
    { n: [0, 0, 1], c: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]] },
    { n: [0, 0, -1], c: [[x0, y1, z0], [x1, y1, z0], [x1, y0, z0], [x0, y0, z0]] },
  ]
  const positions: number[] = []
  const normals: number[] = []
  const indices: number[] = []
  faces.forEach(({ n, c }, face) => {
    for (const corner of c) {
      positions.push(...corner)
      normals.push(...n)
    }
    const b = face * 4
    indices.push(b, b + 1, b + 2, b, b + 2, b + 3)
  })
  return { positions, normals, indices }
}

/** Column-major, rotation about Z then translation (Revit Transform layout). */
function placement(origin: Vec3, rotationZDeg = 0): number[] {
  const r = (rotationZDeg * Math.PI) / 180
  const c = Math.round(Math.cos(r) * 1e9) / 1e9
  const s = Math.round(Math.sin(r) * 1e9) / 1e9
  return [c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, ...origin, 1]
}

const bin = new BinaryWriter()
const geometries: Geometry[] = []
const elements: Element[] = []
const properties: Record<string, PropertyBag> = {}
let nextElementId = 310_000

function addWorldMesh(id: string, min: Vec3, max: Vec3): string {
  const mesh = boxMesh(min, max)
  geometries.push({
    id,
    kind: 'mesh',
    positions: bin.float32(mesh.positions),
    normals: bin.float32(mesh.normals),
    indices: bin.uint16(mesh.indices),
    bbox: { min, max },
  })
  return id
}

function addElement(
  element: Omit<Element, 'elementId' | 'propertyRef'>,
  parameters: Array<[string, 'instance' | 'type', string, number | null, string | null]>,
  familyName: string,
  familyTypeName: string,
): void {
  const elementId = nextElementId++
  elements.push({ ...element, elementId, propertyRef: element.id })
  properties[element.id] = {
    elementId: element.id,
    familyName,
    familyTypeName,
    revitUniqueId: `9f1c2a7e-${elementId.toString(16).padStart(8, '0')}-sample`,
    parameters: parameters.map(([name, scope, valueText, valueNumber, unit]) => ({
      name,
      scope,
      valueText,
      valueNumber,
      unit,
      storageType: valueNumber === null ? 'String' : 'Double',
    })),
  }
}

// Floors: system families, unique world-space geometry, identity matrix.
for (const level of [...LEVELS, ROOF]) {
  const top = level.elevation
  const geometryId = addWorldMesh(`g-slab-${level.id}`, [-2, -2, top - 1], [62, 42, top])
  addElement(
    {
      id: `blk-slab-${level.id}`,
      name: `Floor · ${level.name}`,
      categoryId: 'OST_Floors',
      levelId: level.id,
      familyTypeId: 'ft-slab',
      parts: [{ geometryId, materialId: 'm-concrete' }],
    },
    [
      ['Level', 'instance', level.name, null, null],
      ['Area', 'instance', '4096', 4096, 'ft²'],
      ['Thickness', 'type', '1', 1, 'ft'],
    ],
    'Floor',
    'Generic 12"',
  )
}

// Stops under the roof slab so the top faces do not z-fight.
const coreGeometry = addWorldMesh('g-core', [24, 14, 0], [36, 26, ROOF.elevation - 1])
addElement(
  {
    id: 'blk-core',
    name: 'Core shaft',
    categoryId: 'OST_Walls',
    levelId: 'lvl-1',
    familyTypeId: 'ft-core',
    parts: [{ geometryId: coreGeometry, materialId: 'm-core' }],
  },
  [
    ['Base Constraint', 'instance', 'Level 1', null, null],
    ['Unconnected Height', 'instance', '35', 35, 'ft'],
  ],
  'Basic Wall',
  'Core Shaft 12"',
)

// Family geometry, defined once in local coordinates and placed by matrix.
geometries.push(
  { id: 'g-column', kind: 'box', size: [1.5, 1.5, 11] },
  { id: 'g-pane', kind: 'box', size: [9.6, 0.2, 10] },
  {
    id: 'g-sill',
    kind: 'mesh',
    ...boxMesh([-5, -0.3, -5.5], [5, 0.3, -5]),
  },
)

for (const level of LEVELS) {
  for (const x of [0, 20, 40, 60]) {
    for (const y of [0, 20, 40]) {
      addElement(
        {
          id: `blk-col-${level.id}-${x}-${y}`,
          name: 'Concrete column',
          categoryId: 'OST_StructuralColumns',
          levelId: level.id,
          familyTypeId: 'ft-column',
          matrix: placement([x, y, level.elevation + 5.5]),
          parts: [{ geometryId: 'g-column', materialId: 'm-column' }],
        },
        [
          ['Base Level', 'instance', level.name, null, null],
          ['Mark', 'instance', `C-${x / 20 + 1}${String.fromCharCode(65 + y / 20)}`, null, null],
          ['b', 'type', '1.5', 1.5, 'ft'],
          ['h', 'type', '1.5', 1.5, 'ft'],
        ],
        'Concrete-Square-Column',
        '18 x 18',
      )
    }
  }

  const facades: Array<{ side: string; along: number[]; origin: (t: number) => Vec3; rot: number }> = [
    { side: 'S', along: [5, 15, 25, 35, 45, 55], origin: (t) => [t, -2.5, 0], rot: 0 },
    { side: 'N', along: [5, 15, 25, 35, 45, 55], origin: (t) => [t, 42.5, 0], rot: 180 },
    { side: 'E', along: [5, 15, 25, 35], origin: (t) => [62.5, t, 0], rot: 90 },
    { side: 'W', along: [5, 15, 25, 35], origin: (t) => [-2.5, t, 0], rot: 270 },
  ]
  for (const facade of facades) {
    facade.along.forEach((t, i) => {
      const [ox, oy] = facade.origin(t)
      addElement(
        {
          id: `blk-cw-${level.id}-${facade.side}${i + 1}`,
          name: `Curtain panel ${facade.side}${i + 1}`,
          categoryId: 'OST_CurtainWallPanels',
          levelId: level.id,
          familyTypeId: 'ft-curtain',
          matrix: placement([ox, oy, level.elevation + 6], facade.rot),
          parts: [
            { geometryId: 'g-pane', materialId: 'm-glass' },
            { geometryId: 'g-sill', materialId: 'm-aluminum' },
          ],
        },
        [
          ['Level', 'instance', level.name, null, null],
          ['Facade', 'instance', facade.side, null, null],
          ['Width', 'type', '10', 10, 'ft'],
          ['Height', 'type', '10', 10, 'ft'],
        ],
        'System Panel',
        'Glazed 10\'',
      )
    })
  }
}

const binary = bin.toBuffer()
const doc: SceneDocumentV2 = {
  format: SCENE_FORMAT,
  version: 2,
  project: {
    id: 'sample-block',
    name: 'Sample Block',
    source: 'SampleBlock.rvt',
    exportedAt: '2026-10-31T12:00:00Z',
  },
  coordinateSystem: { units: 'feet', upAxis: 'z' },
  buffers: [{ id: 'bin0', uri: `${NAME}.bin`, byteLength: binary.length }],
  geometries,
  materials: [
    { id: 'm-concrete', name: 'Concrete, Cast-in-Place', color: '#a7a39b', roughness: 0.9 },
    { id: 'm-core', name: 'Concrete, Core', color: '#8d8a84', roughness: 0.85 },
    { id: 'm-column', name: 'Concrete, Precast', color: '#6f7b80', roughness: 0.75 },
    {
      id: 'm-glass',
      name: 'Glass, Clear Glazing',
      color: '#9ec9d6',
      opacity: 0.35,
      roughness: 0.05,
      metalness: 0.1,
      doubleSided: true,
    },
    { id: 'm-aluminum', name: 'Aluminum, Anodized', color: '#c8ccce', roughness: 0.35, metalness: 0.6 },
  ],
  elements,
  categories: [
    { id: 'OST_Floors', name: 'Floors', nameRu: 'Перекрытия' },
    { id: 'OST_Walls', name: 'Walls', nameRu: 'Стены' },
    { id: 'OST_StructuralColumns', name: 'Structural Columns', nameRu: 'Несущие колонны' },
    { id: 'OST_CurtainWallPanels', name: 'Curtain Panels', nameRu: 'Панели витража' },
  ],
  levels: [...LEVELS, ROOF],
  familyTypes: [
    { id: 'ft-slab', familyName: 'Floor', typeName: 'Generic 12"', categoryId: 'OST_Floors' },
    { id: 'ft-core', familyName: 'Basic Wall', typeName: 'Core Shaft 12"', categoryId: 'OST_Walls' },
    { id: 'ft-column', familyName: 'Concrete-Square-Column', typeName: '18 x 18', categoryId: 'OST_StructuralColumns' },
    { id: 'ft-curtain', familyName: 'System Panel', typeName: "Glazed 10'", categoryId: 'OST_CurtainWallPanels' },
  ],
  propertiesUri: `${NAME}.properties.json`,
}

await mkdir(OUT_DIR, { recursive: true })
await writeFile(path.join(OUT_DIR, `${NAME}.bin`), binary)
await writeFile(path.join(OUT_DIR, `${NAME}.scene.json`), `${JSON.stringify(doc, null, 2)}\n`)
await writeFile(path.join(OUT_DIR, `${NAME}.properties.json`), `${JSON.stringify(properties, null, 2)}\n`)
console.log(
  `${NAME}: ${elements.length} elements, ${geometries.length} geometries, ${binary.length} bytes binary`,
)
