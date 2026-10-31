import * as THREE from 'three'
import type { ElementPartInstance } from './SceneBuilder'

const CLICK_TOLERANCE_PX = 5
const ACCENT = '#1f6f68'

/**
 * Click (not drag) → raycast against pickables. Orbit drags never select.
 */
export class Picker {
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointer = new THREE.Vector2()
  private readonly camera: THREE.Camera
  private readonly dom: HTMLElement
  private readonly onPick: (hit: THREE.Intersection | null) => void
  private pickables: THREE.Object3D[] = []
  private down: { x: number; y: number; id: number } | null = null

  constructor(
    camera: THREE.Camera,
    dom: HTMLElement,
    onPick: (hit: THREE.Intersection | null) => void,
  ) {
    this.camera = camera
    this.dom = dom
    this.onPick = onPick
    dom.addEventListener('pointerdown', this.handleDown)
    dom.addEventListener('pointerup', this.handleUp)
  }

  setPickables(objects: THREE.Object3D[]): void {
    this.pickables = objects
  }

  dispose(): void {
    this.dom.removeEventListener('pointerdown', this.handleDown)
    this.dom.removeEventListener('pointerup', this.handleUp)
    this.pickables = []
  }

  private handleDown = (event: PointerEvent): void => {
    this.down =
      event.button === 0 ? { x: event.clientX, y: event.clientY, id: event.pointerId } : null
  }

  private handleUp = (event: PointerEvent): void => {
    const down = this.down
    this.down = null
    if (!down || down.id !== event.pointerId) return
    if (Math.hypot(event.clientX - down.x, event.clientY - down.y) > CLICK_TOLERANCE_PX) return

    const rect = this.dom.getBoundingClientRect()
    this.pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const [hit] = this.raycaster.intersectObjects(this.pickables, false)
    this.onPick(hit ?? null)
  }
}

/**
 * Draws the selected element as a translucent overlay with edges on top of
 * the model. Model materials are shared between elements, so they are never
 * modified.
 */
export class Highlight {
  readonly group = new THREE.Group()
  private readonly fill = new THREE.MeshBasicMaterial({
    color: ACCENT,
    transparent: true,
    opacity: 0.35,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
    side: THREE.DoubleSide,
  })
  private readonly edges = new THREE.LineBasicMaterial({ color: ACCENT })
  private edgeGeometries: THREE.EdgesGeometry[] = []

  constructor() {
    this.group.name = 'selection-overlay'
    this.group.renderOrder = 10
  }

  show(parts: ElementPartInstance[]): void {
    this.clear()
    for (const { geometry, matrix } of parts) {
      const fill = new THREE.Mesh(geometry, this.fill)
      const edgeGeometry = new THREE.EdgesGeometry(geometry, 30)
      this.edgeGeometries.push(edgeGeometry)
      const lines = new THREE.LineSegments(edgeGeometry, this.edges)
      for (const object of [fill, lines]) {
        object.matrixAutoUpdate = false
        object.matrix.copy(matrix)
        object.renderOrder = 10
        this.group.add(object)
      }
    }
  }

  clear(): void {
    this.group.clear()
    this.edgeGeometries.forEach((g) => g.dispose())
    this.edgeGeometries = []
  }

  dispose(): void {
    this.clear()
    this.fill.dispose()
    this.edges.dispose()
  }
}
