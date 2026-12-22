/// <reference types="vite/client" />

interface ImportMetaEnv {
  /** Default scene document URL when `?scene=` is not given. */
  readonly VITE_SCENE_URL?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
