import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import type { PerspectiveCamera } from 'three'

export type OrbitHandle = {
  target: OrbitControls['target']
  update: () => void
  dispose: () => void
}

export function attachOrbitControls(
  camera: PerspectiveCamera,
  domElement: HTMLElement,
): OrbitHandle {
  const controls = new OrbitControls(camera, domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.06
  controls.minDistance = 2
  controls.maxDistance = 80
  controls.maxPolarAngle = Math.PI * 0.49
  controls.target.set(0, 1.5, 0)
  return controls
}
