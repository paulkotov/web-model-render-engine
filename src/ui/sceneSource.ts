export type SceneSource =
  | { kind: 'url'; url: string }
  | { kind: 'file'; file: File }

const base = import.meta.env.BASE_URL

export const SAMPLE_SCENES = [
  { url: `${base}scenes/demo-tower.scene.json`, label: 'Demo Tower · m, Y-up' },
  { url: `${base}scenes/sample-block.scene.json`, label: 'Sample block · ft, Z-up' },
] as const

/** `?scene=` → `VITE_SCENE_URL` → first bundled sample. */
export function initialSceneSource(): SceneSource {
  const fromQuery = new URLSearchParams(window.location.search).get('scene')
  return {
    kind: 'url',
    url: fromQuery || import.meta.env.VITE_SCENE_URL || SAMPLE_SCENES[0].url,
  }
}

export function sceneSourceLabel(source: SceneSource): string {
  if (source.kind === 'file') return source.file.name
  return SAMPLE_SCENES.find((s) => s.url === source.url)?.label ?? source.url
}

/** Keep `?scene=` shareable; local files cannot be linked, so the param is dropped. */
export function writeSceneSourceToUrl(source: SceneSource): void {
  const url = new URL(window.location.href)
  if (source.kind === 'url') url.searchParams.set('scene', source.url)
  else url.searchParams.delete('scene')
  window.history.replaceState(null, '', url)
}
