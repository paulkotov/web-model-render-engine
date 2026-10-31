import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { describe, expect, it } from 'vitest'
import { parseSceneDocument } from './loadScene'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const readLocal = async (url: string) => {
  const data = await readFile(fileURLToPath(url))
  return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength) as ArrayBuffer
}

describe.each([
  'public/scenes/demo-tower.scene.json',
  'public/scenes/sample-block.scene.json',
  'docs/scene.example.json',
])('%s', (file) => {
  it('is a valid v2 document without warnings', async () => {
    const absolute = path.join(root, file)
    const json: unknown = JSON.parse(await readFile(absolute, 'utf8'))
    const { scene, warnings, skippedElements } = await parseSceneDocument(json, {
      baseUrl: pathToFileURL(absolute).href,
      fetchBuffer: readLocal,
    })
    expect(warnings).toEqual([])
    expect(skippedElements).toBe(0)
    expect(scene.elements.length).toBeGreaterThan(0)
  })
})
