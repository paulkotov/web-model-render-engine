import type { SceneLoadResult } from './resolvedScene'
import { resolveScene, SceneValidationError } from './resolveScene'
import type { PropertyBag } from './sceneV2'

/**
 * Scene documents come from the separate data service (Revit extraction and
 * conversion). The engine only fetches, validates and renders them.
 */
export async function loadSceneFromUrl(
  url: string,
  signal?: AbortSignal,
): Promise<SceneLoadResult> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Scene request failed: HTTP ${response.status} (${url})`)
  if (response.headers.get('content-type')?.includes('text/html')) {
    throw new SceneValidationError(
      `${url} returned an HTML page, not a scene document — check the URL`,
    )
  }
  const json = await readJson(response, url)
  const baseUrl = response.url || new URL(url, globalThis.location?.href).href
  return resolveScene(json, { baseUrl, signal })
}

/** Local files have no base URL: buffers must be inline or `data:` URIs. */
export async function loadSceneFromFile(file: File): Promise<SceneLoadResult> {
  let json: unknown
  try {
    json = JSON.parse(await file.text())
  } catch {
    throw new SceneValidationError(`${file.name} is not valid JSON`)
  }
  return resolveScene(json)
}

export async function loadPropertyBags(
  url: string,
  signal?: AbortSignal,
): Promise<Record<string, PropertyBag>> {
  const response = await fetch(url, { signal })
  if (!response.ok) throw new Error(`Properties request failed: HTTP ${response.status}`)
  return (await readJson(response, url)) as Record<string, PropertyBag>
}

async function readJson(response: Response, url: string): Promise<unknown> {
  try {
    return await response.json()
  } catch {
    throw new SceneValidationError(`${url} did not return valid JSON`)
  }
}
