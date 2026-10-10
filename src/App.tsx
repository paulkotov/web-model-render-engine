import { useEffect, useMemo, useState } from 'react'
import { fetchDemoProject, fetchSceneDocument } from './api/client'
import type { SceneDocumentV1, ScenePropertyBag } from './data/scene'
import { PropertiesPanel } from './ui/PropertiesPanel'
import { StatusOverlay } from './ui/StatusOverlay'
import { ViewerCanvas } from './ui/ViewerCanvas'

type LoadState = 'loading' | 'ready' | 'empty' | 'error'

export default function App() {
  const [loadState, setLoadState] = useState<LoadState>('loading')
  const [error, setError] = useState<string | null>(null)
  const [scene, setScene] = useState<SceneDocumentV1 | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [reloadKey, setReloadKey] = useState(0)

  useEffect(() => {
    let cancelled = false

    async function load() {
      setLoadState('loading')
      setError(null)
      setSelectedId(null)
      setScene(null)

      try {
        const demo = await fetchDemoProject()
        const document = await fetchSceneDocument(demo.id)
        if (cancelled) return
        setScene(document)
        setLoadState(document.nodes.length === 0 ? 'empty' : 'ready')
      } catch (err) {
        if (cancelled) return
        setError(err instanceof Error ? err.message : 'Failed to load scene')
        setLoadState('error')
      }
    }

    void load()
    return () => {
      cancelled = true
    }
  }, [reloadKey])

  const selectedNode = useMemo(() => {
    if (!scene || !selectedId) return null
    return scene.nodes.find((n) => n.id === selectedId) ?? null
  }, [scene, selectedId])

  const selectedBag: ScenePropertyBag | null = useMemo(() => {
    if (!scene || !selectedNode) return null
    return scene.properties[selectedNode.propertyRef] ?? null
  }, [scene, selectedNode])

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand-block">
          <p className="brand">Kotov Engine</p>
          <p className="brand-sub">SQLite → Scene JSON → Three.js</p>
        </div>
        <div className="topbar-meta">
          <span className="pill">{scene?.project.name ?? 'Demo Tower'}</span>
          <span className="pill muted">
            {scene?.nodes.length ?? 0} nodes · view-only
          </span>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => setReloadKey((k) => k + 1)}
          >
            Reload
          </button>
        </div>
      </header>

      <main className="stage">
        {loadState === 'ready' && scene ? (
          <ViewerCanvas scene={scene} onSelect={setSelectedId} />
        ) : (
          <div className="canvas-host canvas-host-idle" />
        )}

        {loadState !== 'ready' ? (
          <StatusOverlay
            state={loadState === 'loading' ? 'loading' : loadState}
            message={error ?? undefined}
            onRetry={() => setReloadKey((k) => k + 1)}
          />
        ) : null}

        <PropertiesPanel
          node={selectedNode}
          bag={selectedBag}
          loading={false}
          error={null}
          onClose={() => setSelectedId(null)}
        />

        <p className="hint">
          Orbit: drag · Pan: right-drag · Select: click · Properties from scene
          JSON
        </p>
      </main>
    </div>
  )
}
