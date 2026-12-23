import { useEffect, useReducer } from 'react'
import { loadSceneFromFile, loadSceneFromUrl } from '../data/loadScene'
import type { SceneLoadResult } from '../data/resolvedScene'
import type { SceneSource } from './sceneSource'

export type SceneLoadState = {
  status: 'loading' | 'ready' | 'error'
  /** Last successful load; kept while a new source loads so the canvas stays mounted. */
  result: SceneLoadResult | null
  error: string | null
}

type Action =
  | { type: 'start' }
  | { type: 'success'; result: SceneLoadResult }
  | { type: 'failure'; error: string }

const initialState: SceneLoadState = { status: 'loading', result: null, error: null }

function reducer(state: SceneLoadState, action: Action): SceneLoadState {
  switch (action.type) {
    case 'start':
      return state.status === 'loading' && state.error === null
        ? state
        : { ...state, status: 'loading', error: null }
    case 'success':
      return { status: 'ready', result: action.result, error: null }
    case 'failure':
      return { ...state, status: 'error', error: action.error }
  }
}

export function useSceneLoader(source: SceneSource): [SceneLoadState, () => void] {
  const [state, dispatch] = useReducer(reducer, initialState)
  const [attempt, retry] = useReducer((n: number) => n + 1, 0)

  useEffect(() => {
    const controller = new AbortController()
    dispatch({ type: 'start' })
    const pending =
      source.kind === 'url'
        ? loadSceneFromUrl(source.url, controller.signal)
        : loadSceneFromFile(source.file)

    pending.then(
      (result) => {
        if (controller.signal.aborted) return
        if (result.warnings.length > 0) {
          console.warn(`[scene] ${result.warnings.length} warnings`, result.warnings)
        }
        dispatch({ type: 'success', result })
      },
      (error: unknown) => {
        if (controller.signal.aborted) return
        dispatch({
          type: 'failure',
          error: error instanceof Error ? error.message : 'Failed to load scene',
        })
      },
    )
    return () => controller.abort()
  }, [source, attempt])

  return [state, retry]
}
