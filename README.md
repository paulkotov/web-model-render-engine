# Kotov Engine

View-only Three.js building viewer for Paul Kotov.

**Architectural invariant:** Three.js never talks to the database.

```text
SQLite domain model → scene JSON → Three.js meshes
```

**MVP domain DB recommendation: SQLite** (not Mongo). Relational BIM refs (families/types/instances, shared materials/geometry) + one local file beat a document store for this view-only pipeline. Revisit Mongo only if raw nested MCP dumps must be stored as-is; grow to Postgres with the same schema when hosting needs it. Details in the project architecture plan.

- **SQLite** stores the fuller Revit-oriented domain: families/types/instances, parameters, materials, levels/categories, geometry assets.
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
- Architecture plan + MCP mapping (project store): `docs/architecture-plan.md`, `docs/revit-mcp-mapping.md`
- `server/ingest/` — adapter stubs: proposed `revit-mcp-server` JSON → SQLite upsert (no Three.js)
- `fixtures/revit-extract/` — sample extract bundle; `npm run ingest-fixture`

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
