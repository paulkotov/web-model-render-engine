import type { SceneNodeV1, ScenePropertyBag } from '../data/scene'

type Props = {
  node: SceneNodeV1 | null
  bag: ScenePropertyBag | null
  loading: boolean
  error: string | null
  onClose: () => void
}

export function PropertiesPanel({
  node,
  bag,
  loading,
  error,
  onClose,
}: Props) {
  if (!node && !loading && !error) return null

  const typeParams = bag?.parameters.filter((p) => p.scope === 'type') ?? []
  const instanceParams =
    bag?.parameters.filter((p) => p.scope === 'instance') ?? []

  return (
    <aside className="props-panel" aria-label="Element properties">
      <header className="props-header">
        <div>
          <p className="props-kicker">Свойства / Properties</p>
          <h2 className="props-title">{node?.name ?? (loading ? '…' : 'Element')}</h2>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={onClose}
          aria-label="Close"
        >
          ×
        </button>
      </header>

      {loading ? (
        <p className="props-muted">Reading characteristics…</p>
      ) : null}
      {error ? <p className="props-error">{error}</p> : null}

      {node ? (
        <div className="props-body">
          <dl className="meta-grid">
            <div>
              <dt>Category</dt>
              <dd>
                {node.categoryNameRu} / {node.categoryName}
              </dd>
            </div>
            <div>
              <dt>Level</dt>
              <dd>{node.levelName ?? '—'}</dd>
            </div>
            <div>
              <dt>Family</dt>
              <dd>{node.familyName}</dd>
            </div>
            <div>
              <dt>Type</dt>
              <dd>{node.familyTypeName}</dd>
            </div>
            <div>
              <dt>Revit UniqueId</dt>
              <dd className="mono">{bag?.revitUniqueId ?? '—'}</dd>
            </div>
          </dl>

          <h3 className="props-section">Type parameters</h3>
          <ParamList items={typeParams} />

          <h3 className="props-section">Instance parameters</h3>
          <ParamList items={instanceParams} />

          {bag?.materials?.length ? (
            <>
              <h3 className="props-section">Materials</h3>
              <ul className="param-list">
                {bag.materials.map((m) => (
                  <li key={`${m.id}-${m.role}`}>
                    <span>{m.role}</span>
                    <strong>{m.name}</strong>
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </div>
      ) : null}
    </aside>
  )
}

function ParamList({
  items,
}: {
  items: ScenePropertyBag['parameters']
}) {
  if (items.length === 0) {
    return <p className="props-muted">None</p>
  }
  return (
    <ul className="param-list">
      {items.map((param) => (
        <li key={`${param.scope}-${param.name}`}>
          <span>{param.name}</span>
          <strong>
            {param.valueText}
            {param.unit ? ` ${param.unit}` : ''}
          </strong>
        </li>
      ))}
    </ul>
  )
}
