import fs from 'node:fs'
import path from 'node:path'
import { upsertExtractBundle } from '../server/ingest/upsertExtract'
import { buildSceneDocument } from '../server/scene/buildSceneDocument'
import type { RevitExtractBundle } from '../server/ingest/types'

const projectId = process.argv[2] ?? 'proj-extract-fixture'
const fixturePath =
  process.argv[3] ??
  path.join(process.cwd(), 'fixtures/revit-extract/demo-wall.bundle.json')

const bundle = JSON.parse(
  fs.readFileSync(fixturePath, 'utf8'),
) as RevitExtractBundle

const result = upsertExtractBundle(projectId, bundle)
const scene = buildSceneDocument(projectId)

console.log(
  JSON.stringify(
    {
      projectId,
      upserted: result,
      sceneNodes: scene?.nodes.length ?? 0,
      sceneGeometryKinds: scene?.nodes.map((n) => n.geometry.kind) ?? [],
    },
    null,
    2,
  ),
)
