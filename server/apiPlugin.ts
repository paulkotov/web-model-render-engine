import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { getSqlitePath } from './db/client'
import { getElementPropertyBag, getProject, listProjects } from './db/queries'
import { SEED_PROJECT_ID } from './db/seed'
import { buildSceneDocument } from './scene/buildSceneDocument'

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.end(JSON.stringify(body))
}

export function sqlApiPlugin(): Plugin {
  return {
    name: 'sql-scene-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handleApi(req, res, next)
      })
    },
  }
}

async function handleApi(
  req: IncomingMessage,
  res: ServerResponse,
  next: (err?: unknown) => void,
): Promise<void> {
  const url = req.url ?? ''
  if (!url.startsWith('/api/')) {
    next()
    return
  }

  try {
    const path = url.split('?')[0] ?? url

    if (req.method === 'GET' && path === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        store: 'sqlite-file',
        sqlitePath: getSqlitePath(),
        mode: 'view-only',
      })
      return
    }

    if (req.method === 'GET' && path === '/api/projects') {
      sendJson(res, 200, { projects: listProjects() })
      return
    }

    if (req.method === 'GET' && path === '/api/demo/project') {
      const project = getProject(SEED_PROJECT_ID)
      if (!project) {
        sendJson(res, 404, { error: 'Demo project not found' })
        return
      }
      sendJson(res, 200, {
        project: {
          id: project.id,
          name: project.name,
          sourceRevit: project.source_revit,
          exportedAt: project.exported_at,
        },
      })
      return
    }

    const sceneMatch = path.match(/^\/api\/projects\/([^/]+)\/scene$/)
    if (req.method === 'GET' && sceneMatch) {
      const projectId = decodeURIComponent(sceneMatch[1] ?? '')
      const scene = buildSceneDocument(projectId)
      if (!scene) {
        sendJson(res, 404, { error: 'Project not found' })
        return
      }
      sendJson(res, 200, scene)
      return
    }

    const elementMatch = path.match(/^\/api\/elements\/([^/]+)$/)
    if (req.method === 'GET' && elementMatch) {
      const elementId = decodeURIComponent(elementMatch[1] ?? '')
      const bag = getElementPropertyBag(elementId)
      if (!bag) {
        sendJson(res, 404, { error: 'Element not found' })
        return
      }
      sendJson(res, 200, { properties: bag })
      return
    }

    sendJson(res, 404, { error: `No route for ${path}` })
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Internal server error'
    sendJson(res, 500, { error: message })
  }
}
