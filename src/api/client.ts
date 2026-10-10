import type { SceneDocumentV1, ScenePropertyBag } from '../data/scene'

async function parseJson<T>(response: Response): Promise<T> {
  if (!response.ok) {
    let message = `HTTP ${response.status}`
    try {
      const body = (await response.json()) as { error?: string }
      if (body.error) message = body.error
    } catch {
      /* ignore */
    }
    throw new Error(message)
  }
  return response.json() as Promise<T>
}

export type DemoProject = {
  id: string
  name: string
  sourceRevit: string
  exportedAt: string
}

export async function fetchDemoProject(): Promise<DemoProject> {
  const data = await parseJson<{ project: DemoProject }>(
    await fetch('/api/demo/project'),
  )
  return data.project
}

/** Primary draw input: scene JSON built server-side from SQLite. */
export async function fetchSceneDocument(
  projectId: string,
): Promise<SceneDocumentV1> {
  return parseJson(
    await fetch(`/api/projects/${encodeURIComponent(projectId)}/scene`),
  )
}

/** Optional UI refresh of properties from domain SQL (not used by engine). */
export async function fetchElementProperties(
  elementId: string,
): Promise<ScenePropertyBag> {
  const data = await parseJson<{ properties: ScenePropertyBag }>(
    await fetch(`/api/elements/${encodeURIComponent(elementId)}`),
  )
  return data.properties
}
