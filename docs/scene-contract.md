# Scene data contract (v2)

This document is the interface between two separate systems:

- **Data service** (a separate backend, not in this repo): extracts the Revit model, stores it in SQL and converts it into scene documents. It owns every extraction, unit and format conversion.
- **Engine** (this repo): fetches a scene document, validates it and renders it with Three.js. It never converts data formats, and it never talks to Revit or the database.

```text
┌──────────── data service (separate) ────────────┐        ┌──────── engine (this repo) ────────┐
Revit ──extract──▶ SQL ──convert──▶ scene document v2 ──HTTP──▶ validate ──▶ Three.js render
└─────────────────────────────────────────────────┘        └────────────────────────────────────┘
```

This page defines what a scene document must contain, with a focus on **geometry**.

- Types: [`src/data/sceneV2.ts`](../src/data/sceneV2.ts)
- Validation: [`src/data/resolveScene.ts`](../src/data/resolveScene.ts)
- Minimal example: [`scene.example.json`](./scene.example.json)
- Fixtures: `public/scenes/demo-tower.scene.json` (meters, Y-up, inline arrays) and `public/scenes/sample-block.scene.json` (feet, Z-up, binary buffer, instancing, lazy properties). They are hand-made stand-ins for data-service output, used for development and tests.

Only v2 is accepted. A legacy v1 document (`version: 1`, `nodes[]`) is rejected with a message asking for a v2 export from the data service.

### Serving requirements (data service)

- Serve the scene document as `application/json`. Relative `buffers[].uri`, `gltf` URIs and `propertiesUri` are resolved against the document's final URL, after redirects.
- If the service is on another origin, enable CORS (`GET`) for the document, its buffers, glTF assets and the properties endpoint.
- The engine is pointed at the service with `?scene=<url>` or the `VITE_SCENE_URL` build variable.

---

## 1. Document shape

```ts
type SceneDocumentV2 = {
  format: 'web-model-renderer/scene'
  version: 2
  project: { id: string; name: string; source?: string; exportedAt: string }

  coordinateSystem: {
    units: 'meters' | 'millimeters' | 'feet'
    upAxis: 'y' | 'z'            // Revit native = 'z'; right-handed in both cases
  }

  buffers?: BufferRef[]          // only when binary encoding is used
  geometries: Geometry[]
  materials: Material[]
  elements: Element[]

  // Optional lookup tables (labels in the properties panel)
  categories?: Array<{ id: string; name: string; nameRu?: string }>
  levels?: Array<{ id: string; name: string; elevation?: number }>   // document units
  familyTypes?: Array<{ id: string; familyName: string; typeName: string; categoryId: string }>

  // Optional: inline properties, or a URL loaded on first selection
  properties?: Record<string, PropertyBag>
  propertiesUri?: string
}
```

`coordinateSystem` describes the data as sent; it is not a conversion request. The engine only places the model in its scene by applying one root transform: scale to meters and, for Z-up documents, rotate −90° about X. The service can therefore send Revit-native feet and Z-up as is.

### 1.1 Geometry

```ts
type Geometry =
  | {
      id: string
      kind: 'mesh'                       // triangle list
      positions: number[] | Accessor     // xyz; length % 3 === 0
      indices: number[] | Accessor       // 0-based; length % 3 === 0
      normals?: number[] | Accessor      // xyz per vertex; computed if absent
      uvs?: number[] | Accessor          // uv per vertex
      bbox?: { min: Vec3; max: Vec3 }
    }
  | { id: string; kind: 'box'; size: Vec3 }   // centered at the local origin
  | { id: string; kind: 'gltf'; uri: string } // external asset with its own materials
```

- Winding: counter-clockwise is the front face. If you're unsure, set the material's `doubleSided: true`.
- **Instanced families** (doors, windows, furniture, columns): export the geometry **once per family type** in local coordinates, and give each instance a `matrix`. Each `(geometry, material)` pair is drawn as one `InstancedMesh`.
- **System families** (walls, floors, roofs, stairs): the geometry is unique per element. Export it in **world coordinates** with an identity matrix.
- `gltf` URIs are resolved against the document URL. The asset's own materials are used; `parts[].materialId` must still reference an existing material.

### 1.2 Material

```ts
type Material = {
  id: string
  name: string
  color: string          // "#rrggbb"
  opacity?: number       // 0..1, = 1 - Revit Transparency / 100
  roughness?: number     // default 0.7
  metalness?: number     // default 0.05
  doubleSided?: boolean
}
```

When Revit gives no material, use one shared fallback material, for example `id: "default"`.

### 1.3 Element

```ts
type Element = {
  id: string                         // Revit UniqueId
  elementId?: number                 // Revit ElementId (display only)
  name: string
  categoryId: string                 // BuiltInCategory, e.g. "OST_Walls"
  levelId?: string
  familyTypeId?: string
  matrix?: number[]                  // 16 numbers, column-major; default identity
  parts: Array<{ geometryId: string; materialId: string }>
  bbox?: { min: Vec3; max: Vec3 }    // world, document units
  propertyRef?: string               // key into properties / propertiesUri
}
```

How a Revit `Transform` becomes the column-major matrix:

```text
[ BasisX.X, BasisX.Y, BasisX.Z, 0,
  BasisY.X, BasisY.Y, BasisY.Z, 0,
  BasisZ.X, BasisZ.Y, BasisZ.Z, 0,
  Origin.X, Origin.Y, Origin.Z, 1 ]
```

### 1.4 Binary buffers (recommended for real models)

```ts
type BufferRef = { id: string; uri: string; byteLength: number }  // relative, absolute or data: URI
type Accessor = {
  buffer: string          // BufferRef.id
  byteOffset: number
  count: number           // number of scalars, not vertices
  componentType: 'float32' | 'uint16' | 'uint32'
}
```

- Positions, normals and UVs use `float32`. Indices use `uint16`, or `uint32` when there are more than 65,535 vertices.
- Keep offsets aligned to the component size; unaligned data is copied.
- Inline arrays and accessors can be mixed in the same document.
- A document opened as a local file has no base URL, so its buffers must be `data:` URIs.

### 1.5 Properties (not needed to render)

```ts
type PropertyBag = {
  elementId: string
  familyName?: string
  familyTypeName?: string
  revitUniqueId?: string
  parameters: Array<{
    name: string
    scope: 'instance' | 'type'
    valueText: string           // displayed as is, followed by `unit` when set
    valueNumber?: number | null
    unit?: string | null
    storageType: string
  }>
  materials?: Array<{ id: string; name: string; role: string }>
}
```

`propertiesUri` points to a JSON object `Record<propertyRef, PropertyBag>`. It is fetched once, on the first selection.

---

## 2. Validation (what the engine does on load)

**The document is rejected** (an error overlay is shown) when:
- `format` or `version` doesn't match, or `coordinateSystem` is missing or invalid
- `geometries`, `materials` or `elements` is not an array
- an id is duplicated within `geometries`, `materials`, `elements` or `buffers`

**An element is skipped, with a warning,** when:
- a `parts[].geometryId` or `materialId` doesn't resolve, or `parts` is empty
- its geometry is invalid: `positions.length % 3 !== 0`, `indices.length % 3 !== 0`, an index out of range, NaN or Infinity, an accessor outside its buffer, or a wrong component type
- `matrix` isn't 16 finite numbers

**It's only a warning** when:
- a material color isn't `#rrggbb` (a neutral color is used instead)
- normals or UVs have the wrong length (they're ignored, and normals are recomputed)
- a glTF asset fails to load (its parts aren't drawn)

The top bar shows the counts of elements, draw calls, skipped elements and warnings, and the warnings are listed under the warning pill. They're also logged to the browser console.

---

## 3. Producer notes (for the data service)

These notes are guidance for the data service's Revit extraction. None of this runs in the engine.

Each element needs: **id + category + transform + one or more (triangle mesh, material) pairs**. Everything else is optional.

| Need | Revit API |
| --- | --- |
| Triangles grouped by material, with instance transforms | `CustomExporter` + `IExportContext`: `OnElementBegin`, `OnInstanceBegin` (transform stack), `OnMaterial`, `OnPolymesh` (points, facets, normals, UVs). Recommended. |
| Alternative traversal | `element.get_Geometry(options)` → `Solid` → `Face.Triangulate()`; `GeometryInstance.GetSymbolGeometry()` + `.Transform` for families |
| Reuse family geometry | Key geometry by `FamilySymbol` id; emit it once, then one matrix per instance |
| Coarse fallback | `element.get_BoundingBox(null)` → `kind: 'box'` |
| Material | `Material.Color`, `Material.Transparency`; fall back to `"default"` |
| Ids | `Element.UniqueId` (element), `ElementId` (debug) |
| Detail | Pick `Options.DetailLevel` to fit the triangle budget; skip invisible and analytical elements |
