import { memo, useRef, type ChangeEvent } from 'react'
import { SAMPLE_SCENES, sceneSourceLabel, type SceneSource } from './sceneSource'

type Props = {
  projectName: string | null
  elementCount: number
  skippedCount: number
  drawCalls: number | null
  warnings: readonly string[]
  source: SceneSource
  onSelectSample: (url: string) => void
  onOpenFile: (file: File) => void
  onReload: () => void
}

const CUSTOM = '__custom__'
const numberFormat = new Intl.NumberFormat()

export const Topbar = memo(function Topbar({
  projectName,
  elementCount,
  skippedCount,
  drawCalls,
  warnings,
  source,
  onSelectSample,
  onOpenFile,
  onReload,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const isSample =
    source.kind === 'url' && SAMPLE_SCENES.some((sample) => sample.url === source.url)

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (file) onOpenFile(file)
  }

  return (
    <header className="topbar">
      <div className="brand-block">
        <p className="brand">Three.js Engine</p>
        <p className="brand-sub">Scene document v2 → Three.js · view-only</p>
      </div>

      <div className="topbar-meta">
        <span className="pill">{projectName ?? '—'}</span>
        <span className="pill muted">
          {numberFormat.format(elementCount)} elements
          {drawCalls !== null ? ` · ${numberFormat.format(drawCalls)} draw calls` : ''}
        </span>
        {skippedCount > 0 || warnings.length > 0 ? (
          <details className="warnings">
            <summary className="pill pill-warn">
              {skippedCount > 0 ? `${numberFormat.format(skippedCount)} skipped · ` : ''}
              {numberFormat.format(warnings.length)} warnings
            </summary>
            <ul className="warnings-list">
              {warnings.map((warning, i) => (
                <li key={i}>{warning}</li>
              ))}
            </ul>
          </details>
        ) : null}

        <select
          className="select"
          aria-label="Scene source"
          value={isSample ? (source as { url: string }).url : CUSTOM}
          onChange={(event) => onSelectSample(event.target.value)}
        >
          {SAMPLE_SCENES.map((sample) => (
            <option key={sample.url} value={sample.url}>
              {sample.label}
            </option>
          ))}
          {isSample ? null : (
            <option value={CUSTOM} disabled>
              {sceneSourceLabel(source)}
            </option>
          )}
        </select>

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={handleFile}
        />
        <button type="button" className="btn btn-ghost" onClick={() => fileInputRef.current?.click()}>
          Open file…
        </button>
        <button type="button" className="btn btn-ghost" onClick={onReload}>
          Reload
        </button>
      </div>
    </header>
  )
})
