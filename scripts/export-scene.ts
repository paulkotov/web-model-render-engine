import fs from 'node:fs'
import path from 'node:path'
import { buildSceneDocument } from '../server/scene/buildSceneDocument'
import { SEED_PROJECT_ID } from '../server/db/seed'

const root = process.cwd()
const scene = buildSceneDocument(SEED_PROJECT_ID)
if (!scene) {
  console.error('Failed to build scene for', SEED_PROJECT_ID)
  process.exit(1)
}

const outDir = path.join(root, 'public/scenes')
fs.mkdirSync(outDir, { recursive: true })
const outPath = path.join(outDir, 'demo-tower.scene.json')
fs.writeFileSync(outPath, `${JSON.stringify(scene, null, 2)}\n`)
console.log(`Wrote ${outPath} (${scene.nodes.length} nodes)`)
