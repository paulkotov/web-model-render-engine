import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ResolvedScene } from './data/resolvedScene'
import type { RenderReport } from './engine/Engine'
import { PropertiesPanel } from './ui/PropertiesPanel'
import {
  initialSceneSource,
  writeSceneSourceToUrl,
  type SceneSource,
} from './ui/sceneSource'
import { StatusOverlay } from './ui/StatusOverlay'
import { Topbar } from './ui/Topbar'
import { useSceneLoader } from './ui/useSceneLoader'
import { ViewerCanvas } from './ui/ViewerCanvas'

/** State tied to the scene it was produced for; stale entries read as null. */
type ForScene<T> = { scene: ResolvedScene; value: T } | null

const EMPTY: readonly string[] = []

export default function App() {
  const [source, setSource] = useState<SceneSource>(initialSceneSource)
  const [load, reload] = useSceneLoader(source)
  const result = load.result
  const scene = result?.scene ?? null

  const [selection, setSelection] = useState<ForScene<string>>(null)
  const [render, setRender] = useState<ForScene<RenderReport>>(null)
  const selectedId = selection?.scene === scene ? selection.value : null
  const renderReport = render?.scene === scene ? render.value : null

  const handlePick = useCallback(
    (elementId: string | null) =>
      setSelection(elementId && scene ? { scene, value: elementId } : null),
    [scene],
  )
  const clearSelection = useCallback(() => setSelection(null), [])
  const handleReport = useCallback(
    (loaded: ResolvedScene, report: RenderReport) => setRender({ scene: loaded, value: report }),
    [],
  )
  const changeSource = useCallback((next: SceneSource) => {
    writeSceneSourceToUrl(next)
    setSource(next)
  }, [])
  const selectSample = useCallback((url: string) => changeSource({ kind: 'url', url }), [changeSource])
  const openFile = useCallback((file: File) => changeSource({ kind: 'file', file }), [changeSource])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setSelection(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const warnings = useMemo(() => {
    const fromLoad = result?.warnings ?? EMPTY
    const fromRender = renderReport?.warnings ?? EMPTY
    return fromRender.length === 0 ? fromLoad : [...fromLoad, ...fromRender]
  }, [result, renderReport])

  const selectedElement = selectedId ? (scene?.elementsById.get(selectedId) ?? null) : null
  const isEmpty = load.status === 'ready' && scene?.elements.length === 0

  return (
    <div className="app-shell">
      <Topbar
        projectName={scene?.project.name ?? null}
        elementCount={scene?.elements.length ?? 0}
        skippedCount={result?.skippedElements ?? 0}
        drawCalls={renderReport?.drawCalls ?? null}
        warnings={warnings}
        source={source}
        onSelectSample={selectSample}
        onOpenFile={openFile}
        onReload={reload}
      />

      <main className="stage">
        {scene ? (
          <ViewerCanvas
            scene={scene}
            selectedId={selectedId}
            onPick={handlePick}
            onReport={handleReport}
          />
        ) : (
          <div className="canvas-host canvas-host-idle" />
        )}

        {load.status === 'loading' ? <StatusOverlay state="loading" /> : null}
        {load.status === 'error' ? (
          <StatusOverlay state="error" message={load.error} onRetry={reload} />
        ) : null}
        {isEmpty ? (
          <StatusOverlay
            state="empty"
            message={
              result && result.skippedElements > 0
                ? `All ${result.skippedElements} elements were skipped; see the warnings.`
                : null
            }
          />
        ) : null}

        {scene ? (
          <PropertiesPanel scene={scene} element={selectedElement} onClose={clearSelection} />
        ) : null}

        <p className="hint">
          Orbit: drag · Pan: right-drag · Zoom: wheel · Select: click · Esc: clear
        </p>
      </main>
    </div>
  )
}
