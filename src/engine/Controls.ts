import type { PerspectiveCamera } from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'

export function createOrbitControls(
  camera: PerspectiveCamera,
  domElement: HTMLElement,
): OrbitControls {
  const controls = new OrbitControls(camera, domElement)
  controls.enableDamping = true
  controls.dampingFactor = 0.08
  controls.maxPolarAngle = Math.PI * 0.49
  return controls
}

/** Distance limits scale with the model so tiny and campus-size scenes both orbit well. */
export function fitControls(controls: OrbitControls, radius: number): void {
  controls.minDistance = radius * 0.02
  controls.maxDistance = radius * 8
}
