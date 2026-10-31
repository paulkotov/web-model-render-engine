import { memo, Suspense, use, type ReactNode } from 'react'
import type { ResolvedElement, ResolvedScene } from '../data/resolvedScene'
import type { PropertyParameter } from '../data/sceneV2'
import { ErrorBoundary } from './ErrorBoundary'
import { propertyBagsOf } from './propertyBags'

type Props = {
  scene: ResolvedScene
  element: ResolvedElement | null
  onClose: () => void
}

export const PropertiesPanel = memo(function PropertiesPanel({ scene, element, onClose }: Props) {
  if (!element) return null

  const category = scene.categories.get(element.categoryId)
  const level = element.levelId ? scene.levels.get(element.levelId) : undefined
  const familyType = element.familyTypeId ? scene.familyTypes.get(element.familyTypeId) : undefined

  return (
    <aside className="props-panel" aria-label="Element properties">
      <header className="props-header">
        <div>
          <p className="props-kicker">Свойства / Properties</p>
          <h2 className="props-title">{element.name}</h2>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
          ×
        </button>
      </header>

      <div className="props-body">
        <dl className="meta-grid">
          <Meta label="Category">
            {category
              ? [category.nameRu, category.name].filter(Boolean).join(' / ')
              : element.categoryId}
          </Meta>
          <Meta label="Level">{level?.name ?? element.levelId ?? '—'}</Meta>
          <Meta label="Family">{familyType?.familyName ?? '—'}</Meta>
          <Meta label="Type">{familyType?.typeName ?? '—'}</Meta>
          <Meta label="Element id" mono>
            {element.elementId !== undefined ? `${element.elementId} · ` : ''}
            {element.id}
          </Meta>
        </dl>

        {element.propertyRef ? (
          <ErrorBoundary
            key={element.id}
            fallback={(error, reset) => (
              <p className="props-error">
                {error.message}{' '}
                <button type="button" className="btn btn-ghost" onClick={reset}>
                  Retry
                </button>
              </p>
            )}
          >
            <Suspense fallback={<p className="props-muted">Reading characteristics…</p>}>
              <PropertyDetails scene={scene} propertyRef={element.propertyRef} />
            </Suspense>
          </ErrorBoundary>
        ) : (
          <p className="props-muted">No properties exported for this element.</p>
        )}
      </div>
    </aside>
  )
})

function PropertyDetails({ scene, propertyRef }: { scene: ResolvedScene; propertyRef: string }) {
  const source = propertyBagsOf(scene)
  const bags = source instanceof Promise ? use(source) : source
  const bag = bags?.[propertyRef]
  if (!bag) return <p className="props-muted">No properties for “{propertyRef}”.</p>

  const typeParams: PropertyParameter[] = []
  const instanceParams: PropertyParameter[] = []
  for (const param of bag.parameters) {
    ;(param.scope === 'type' ? typeParams : instanceParams).push(param)
  }

  return (
    <>
      {bag.revitUniqueId ? (
        <dl className="meta-grid props-gap">
          <Meta label="Revit UniqueId" mono>
            {bag.revitUniqueId}
          </Meta>
        </dl>
      ) : null}

      <h3 className="props-section">Type parameters</h3>
      <ParamList items={typeParams} />

      <h3 className="props-section">Instance parameters</h3>
      <ParamList items={instanceParams} />

      {bag.materials?.length ? (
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
    </>
  )
}

function Meta({ label, mono, children }: { label: string; mono?: boolean; children: ReactNode }) {
  return (
    <div>
      <dt>{label}</dt>
      <dd className={mono ? 'mono' : undefined}>{children}</dd>
    </div>
  )
}

function ParamList({ items }: { items: PropertyParameter[] }) {
  if (items.length === 0) return <p className="props-muted">None</p>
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
