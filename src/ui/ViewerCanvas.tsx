import { useEffect, useRef } from 'react'
import type { SceneDocumentV1 } from '../data/scene'
import { Engine } from '../engine/Engine'

type Props = {
  scene: SceneDocumentV1
  onSelect: (elementId: string | null) => void
}

export function ViewerCanvas({ scene, onSelect }: Props) {
  const hostRef = useRef<HTMLDivElement | null>(null)
  const engineRef = useRef<Engine | null>(null)
  const onSelectRef = useRef(onSelect)
  onSelectRef.current = onSelect

  useEffect(() => {
    const host = hostRef.current
    if (!host) return

    const engine = new Engine(host, {
      onSelect: (id) => onSelectRef.current(id),
    })
    engineRef.current = engine

    return () => {
      engine.dispose()
      engineRef.current = null
    }
  }, [])

  useEffect(() => {
    engineRef.current?.loadScene(scene)
  }, [scene])

  return <div className="canvas-host" ref={hostRef} />
}
