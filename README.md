# Three.js Engine

View-only Three.js renderer for building models.

Data extraction and conversion are handled by a **separate backend service**. That service extracts the Revit model, stores it in SQL and serves **scene documents v2**. This repo is only the engine: it fetches a scene document, validates it and renders it. It contains no extraction, no format conversion and no database access.

```text
data service (separate):  Revit ──▶ SQL ──▶ scene document v2 ──HTTP──▶  engine (this repo): validate ──▶ Three.js
```

The contract between the two, covering geometry, materials, element transforms, validation rules and serving requirements, is in [`docs/scene-contract.md`](docs/scene-contract.md).

## Run

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:4731](http://127.0.0.1:4731).

## Choosing a scene

The scene document is resolved in this order:

1. `?scene=<url>`, typically a data-service endpoint (CORS-enabled when on another origin)
2. `VITE_SCENE_URL` (build-time env; set it to the data service in deployments)
3. `public/scenes/demo-tower.scene.json` (bundled fixture)

The top bar also switches between the bundled fixtures and opens a local `.json` file. A local file has no base URL, so its binary buffers must be `data:` URIs.

The bundled fixtures are hand-made stand-ins for data-service output, used for development and tests:

| Fixture                                   | What it shows                                                                              |
| ----------------------------------------- | ------------------------------------------------------------------------------------------ |
| `public/scenes/demo-tower.scene.json`     | meters, Y-up, inline arrays, inline properties                                             |
| `public/scenes/sample-block.scene.json`   | feet, Z-up (Revit native), `.bin` buffer, instancing, multi-part elements, lazy properties |

## Commands

| Command                                    | Description                                          |
| ------------------------------------------ | ---------------------------------------------------- |
| `npm run dev`                              | Vite dev server on port **4731**                     |
| `npm run build`                            | Typecheck + production build                         |
| `npm test`                                 | Vitest: validation, buffers, units, scene builder    |
| `npm run lint`                             | Oxlint                                               |
| `npm run generate-sample`                  | Regenerate the `public/scenes/sample-block.*` fixture |

## Module layout

```text
src/data/     contract types (sceneV2), validation + buffer decoding, loaders (URL / local file)
src/engine/   Three.js only: units/axis root transform, instanced scene builder, picking + overlay
              highlight, bbox-fitted environment, render-on-demand loop
src/ui/       React: scene source, loader hook, canvas host, properties panel (Suspense + use())
scripts/      fixture generator (dev/test data only)
```

## Engine notes

- One draw call per `(geometry, material)` pair. Pairs shared by several elements become an `InstancedMesh`, and clicks map `instanceId` back to the element.
- Frames are rendered only when the camera, scene, selection or size changes.
- The camera, controls, shadows, fog and grid are fitted to the model's bounding box.
- Selection is drawn as an overlay, so shared materials are never modified.
- `gltf` geometry is loaded with `GLTFLoader`, which is code-split and fetched only when a scene uses it.
- UI labels are mostly Russian. A few are bilingual RU/EN (for example the properties header and the retry button), and the control hint is English only. The viewer is view-only, with no write-back.
