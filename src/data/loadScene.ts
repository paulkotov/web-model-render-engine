import { adaptV1, isSceneDocumentV1 } from './adaptV1'
import type { SceneLoadResult } from './resolvedScene'
import { resolveScene, SceneValidationError, type ResolveOptions } from './resolveScene'
import type { PropertyBag } from './sceneV2'

/** Parse any supported document version and resolve it for the engine. */
export async function parseSceneDocument(
  input: unknown,
  options: ResolveOptions = {},
): Promise<SceneLoadResult> {
  if (isSceneDocumentV1(input)) {
    const result = await resolveScene(adaptV1(input), options)
    result.warnings.unshift(
      'Scene v1 document was converted to v2 on load; update the exporter to v2',
    )
    return result
  }
  return resolveScene(input, options)
}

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
  return parseSceneDocument(json, { baseUrl, signal })
}

/** Local files have no base URL: buffers must be inline or `data:` URIs. */
export async function loadSceneFromFile(file: File): Promise<SceneLoadResult> {
  let json: unknown
  try {
    json = JSON.parse(await file.text())
  } catch {
    throw new SceneValidationError(`${file.name} is not valid JSON`)
  }
  return parseSceneDocument(json)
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
