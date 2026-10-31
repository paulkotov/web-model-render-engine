# Three.js Engine

View-only Three.js renderer for building models. It draws a **scene document** produced outside this repo. In practice that means Revit data that was extracted, stored in SQL and exported. The engine never talks to Revit or the database.

```text
Revit ──extract──▶ SQL (external) ──export──▶ scene document v2 ──▶ this engine (Three.js)
```

The data contract, with geometry, materials, element transforms, validation rules and a Revit extraction guide, is in [`docs/scene-contract.md`](docs/scene-contract.md).

## Run

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:4731](http://127.0.0.1:4731).

## Choosing a scene

The scene document is resolved in this order:

1. `?scene=<url>`, e.g. `/?scene=/scenes/sample-block.scene.json` or any CORS-enabled URL
2. `VITE_SCENE_URL` (build-time env)
3. `public/scenes/demo-tower.scene.json`

The top bar also switches between the bundled samples and opens a local `.json` file. A local file has no base URL, so its binary buffers must be `data:` URIs.

| Sample                                    | What it shows                                                                              |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| `public/scenes/demo-tower.scene.json`     | meters, Y-up, inline arrays, inline properties                                             |
| `public/scenes/sample-block.scene.json`   | feet, Z-up (Revit native), `.bin` buffer, instancing, multi-part elements, lazy properties |

## Commands

| Command                                    | Description                                          |
| ------------------------------------------ | ---------------------------------------------------- |
| `npm run dev`                              | Vite dev server on port **4731**                     |
| `npm run build`                            | Typecheck + production build                         |
| `npm test`                                 | Vitest: validation, v1 adapter, units, scene builder |
| `npm run lint`                             | Oxlint                                               |
| `npm run generate-sample`                  | Regenerate `public/scenes/sample-block.*`            |
| `npm run convert-v1 -- <in.json> [out]`    | Convert a legacy v1 scene document to v2             |

## Module layout

```text
src/data/     contract types (sceneV2, legacy sceneV1), validation + buffer decoding, v1 adapter, loaders
src/engine/   Three.js only: units/axis root transform, instanced scene builder, picking + overlay
              highlight, bbox-fitted environment, render-on-demand loop
src/ui/       React: scene source, loader hook, canvas host, properties panel (Suspense + use())
scripts/      sample generator, v1 → v2 converter
```

## Engine notes

- One draw call per `(geometry, material)` pair. Pairs shared by several elements become an `InstancedMesh`, and clicks map `instanceId` back to the element.
- Frames are rendered only when the camera, scene, selection or size changes.
- The camera, controls, shadows, fog and grid are fitted to the model's bounding box.
- Selection is drawn as an overlay, so shared materials are never modified.
- `gltf` geometry is loaded with `GLTFLoader`, which is code-split and fetched only when a scene uses it.
- UI labels are bilingual (RU/EN) where useful. The viewer is view-only, with no write-back.
