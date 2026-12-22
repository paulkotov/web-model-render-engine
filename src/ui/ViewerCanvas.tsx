import { memo, useEffect, useEffectEvent, useRef } from 'react'
import type { ResolvedScene } from '../data/resolvedScene'
import { Engine, type RenderReport } from '../engine/Engine'

type Props = {
  scene: ResolvedScene
  selectedId: string | null
  onPick: (elementId: string | null) => void
  onReport: (scene: ResolvedScene, report: RenderReport) => void
}

/** Owns one Engine (one WebGL context) for its lifetime; scenes are swapped in place. */
export const ViewerCanvas = memo(function ViewerCanvas({
  scene,
  selectedId,
  onPick,
  onReport,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null)
  const engineRef = useRef<Engine | null>(null)
  const emitPick = useEffectEvent((elementId: string | null) => onPick(elementId))
  const emitReport = useEffectEvent((loaded: ResolvedScene, report: RenderReport) =>
    onReport(loaded, report),
  )

  useEffect(() => {
    const engine = new Engine(hostRef.current!, { onPick: (id) => emitPick(id) })
    engineRef.current = engine
    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    const engine = engineRef.current
    if (!engine) return
    let active = true
    engine.loadScene(scene).then(
      (report) => {
        if (active && report) emitReport(scene, report)
      },
      (error: unknown) => {
        if (!active) return
        const reason = error instanceof Error ? error.message : String(error)
        emitReport(scene, { drawCalls: 0, warnings: [`Render failed: ${reason}`] })
      },
    )
    return () => {
      active = false
    }
  }, [scene])

  useEffect(() => {
    engineRef.current?.setSelection(selectedId)
  }, [selectedId])

  return <div className="canvas-host" ref={hostRef} />
})
