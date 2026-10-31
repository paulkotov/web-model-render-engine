/**
 * Convert a scene v1 document to v2.
 * Usage: npm run convert-v1 -- <input.v1.json> [output.json]
 */
import { readFile, writeFile } from 'node:fs/promises'
import { adaptV1, isSceneDocumentV1 } from '../src/data/adaptV1.ts'
import { resolveScene } from '../src/data/resolveScene.ts'

const [input, output = input] = process.argv.slice(2)
if (!input) {
  console.error('Usage: npm run convert-v1 -- <input.v1.json> [output.json]')
  process.exit(1)
}

const json: unknown = JSON.parse(await readFile(input, 'utf8'))
if (!isSceneDocumentV1(json)) {
  console.error(`${input} is not a scene v1 document`)
  process.exit(1)
}

const doc = adaptV1(json)
const { warnings, skippedElements } = await resolveScene(doc)
await writeFile(output!, `${JSON.stringify(doc, null, 2)}\n`)
console.log(
  `${output}: ${doc.elements.length} elements, ${doc.geometries.length} geometries, ` +
    `${doc.materials.length} materials, ${skippedElements} skipped, ${warnings.length} warnings`,
)
