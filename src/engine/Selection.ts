import * as THREE from 'three'
import type { Object3D, PerspectiveCamera } from 'three'

type SelectHandler = (elementId: string | null) => void

export class SelectionController {
  private readonly raycaster = new THREE.Raycaster()
  private readonly pointer = new THREE.Vector2()
  private readonly camera: PerspectiveCamera
  private readonly root: Object3D
  private readonly onSelect: SelectHandler
  private readonly onPointerDown: (event: PointerEvent) => void
  private selected: THREE.Mesh | null = null
  private baseEmissive = new THREE.Color('#000000')

  constructor(
    camera: PerspectiveCamera,
    root: Object3D,
    onSelect: SelectHandler,
  ) {
    this.camera = camera
    this.root = root
    this.onSelect = onSelect
    this.onPointerDown = (event) => this.handlePointerDown(event)
  }

  bind(domElement: HTMLElement): void {
    domElement.addEventListener('pointerdown', this.onPointerDown)
  }

  unbind(domElement: HTMLElement): void {
    domElement.removeEventListener('pointerdown', this.onPointerDown)
  }

  clear(): void {
    this.applyHighlight(null)
    this.onSelect(null)
  }

  tick(time: number): void {
    if (!this.selected) return
    const material = this.selected.material as THREE.MeshStandardMaterial
    const pulse = 0.18 + Math.sin(time * 3.2) * 0.1
    material.emissive.setRGB(pulse * 0.15, pulse * 0.45, pulse * 0.4)
  }

  private handlePointerDown(event: PointerEvent): void {
    if (event.button !== 0) return
    const canvas = event.currentTarget as HTMLElement
    const rect = canvas.getBoundingClientRect()
    this.pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1
    this.pointer.y = -((event.clientY - rect.top) / rect.height) * 2 + 1
    this.raycaster.setFromCamera(this.pointer, this.camera)
    const hits = this.raycaster.intersectObjects(this.root.children, true)
    const hit = hits.find((h) => Boolean(h.object.userData.elementId))
    if (!hit) {
      this.applyHighlight(null)
      this.onSelect(null)
      return
    }
    const mesh = hit.object as THREE.Mesh
    this.applyHighlight(mesh)
    this.onSelect(String(mesh.userData.elementId))
  }

  private applyHighlight(mesh: THREE.Mesh | null): void {
    if (this.selected) {
      const prev = this.selected.material as THREE.MeshStandardMaterial
      prev.emissive.copy(this.baseEmissive)
      prev.emissiveIntensity = 1
    }
    this.selected = mesh
    if (mesh) {
      const material = mesh.material as THREE.MeshStandardMaterial
      this.baseEmissive.copy(material.emissive)
      material.emissive.set('#1f6f68')
      material.emissiveIntensity = 0.55
    }
  }
}
