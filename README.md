# Kotov Engine

View-only Three.js building viewer for Paul Kotov.

**Architectural invariant:** Three.js never talks to the database.

```text
SQLite (Revit domain model) → scene JSON → Three.js meshes
```

- **SQLite** stores families, types, instance/type parameters, materials, and domain geometry refs.
- A server transform builds a versioned **scene JSON** document.
- The engine loads **only** that JSON to draw the scene.

## Run

```bash
npm install
npm run dev
```

Open [http://127.0.0.1:4731](http://127.0.0.1:4731).

On first boot the app creates `data/kotov-engine.sqlite` from the seed.

## Useful commands

| Command | Description |
| --- | --- |
| `npm run dev` | Vite + `/api/*` on port **4731** |
| `npm run export-scene` | Write `public/scenes/demo-tower.scene.json` from SQLite |
| `npm run build` | Typecheck + production build |
| `npm run lint` | Oxlint |

## API (read-only)

- `GET /api/health`
- `GET /api/demo/project`
- `GET /api/projects/:id/scene` — **scene JSON** (draw input)
- `GET /api/elements/:id` — property bag from domain SQL (UI optional; not used by the engine)

## Docs in repo

- `docs/schema.sql` — SQLite domain DDL
- `docs/scene.schema.example.json` — scene JSON shape
- Architecture plan (project store): `docs/architecture-plan.md`

## Module layout

```text
server/db/      domain SQLite (no Three.js)
server/scene/   SQL → scene JSON transform (no Three.js)
src/engine/     Three.js (scene JSON only)
```

## Notes

- View-only — no write-back
- No Revit plugin in this repo; export contract aligns with `revit-mcp-server` family/parameter tools
- UI labels are bilingual RU/EN where useful
