import { memo } from 'react'

type Props = {
  state: 'loading' | 'empty' | 'error'
  message?: string | null
  onRetry?: () => void
}

export const StatusOverlay = memo(function StatusOverlay({ state, message, onRetry }: Props) {
  if (state === 'loading') {
    return (
      <div className="overlay" role="status" aria-live="polite">
        <div className="overlay-card">
          <div className="spinner" aria-hidden />
          <p className="overlay-title">Загрузка сцены…</p>
          <p className="overlay-copy">Loading and validating the scene document</p>
        </div>
      </div>
    )
  }

  if (state === 'empty') {
    return (
      <div className="overlay" role="status">
        <div className="overlay-card">
          <p className="overlay-title">Нет элементов</p>
          <p className="overlay-copy">
            {message ?? 'The scene document has no drawable elements.'}
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="overlay" role="alert">
      <div className="overlay-card overlay-card-error">
        <p className="overlay-title">Не удалось загрузить сцену</p>
        <p className="overlay-copy">{message ?? 'Unknown error'}</p>
        {onRetry ? (
          <button type="button" className="btn" onClick={onRetry}>
            Повторить / Retry
          </button>
        ) : null}
      </div>
    </div>
  )
})
