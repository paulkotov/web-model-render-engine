import * as THREE from 'three'
import type { ResolvedScene } from '../data/resolvedScene'
import { createOrbitControls, fitControls } from './Controls'
import { Environment } from './Environment'
import { buildModel, elementIndexOf, type BuiltModel, type LoadGltf } from './SceneBuilder'
import { Highlight, Picker } from './Selection'

export type EngineEvents = {
  /** Clicked element id, or null for empty space. Selection itself is set via `setSelection`. */
  onPick: (elementId: string | null) => void
}

export type RenderReport = {
  drawCalls: number
  warnings: string[]
}

const loadGltfOnDemand: LoadGltf = async (uri) => {
  const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js')
  return (await new GLTFLoader().loadAsync(uri)).scene
}

/**
 * Three.js runtime. Consumes a resolved scene only — never SQL or Revit data.
 * Renders on demand: frames are drawn only after camera, scene or size changes.
 */
export class Engine {
  private readonly host: HTMLElement
  private readonly events: EngineEvents
  private readonly loadGltf: LoadGltf
  private readonly scene = new THREE.Scene()
  private readonly camera: THREE.PerspectiveCamera
  private readonly renderer: THREE.WebGLRenderer
  private readonly controls: ReturnType<typeof createOrbitControls>
  private readonly environment: Environment
  private readonly picker: Picker
  private readonly highlight = new Highlight()
  private readonly resizeObserver: ResizeObserver

  private model: BuiltModel | null = null
  private elements: ResolvedScene['elements'] = []
  private indexById = new Map<string, number>()
  private selectedId: string | null = null
  private loadToken = 0
  private frame = 0
  private disposed = false

  constructor(host: HTMLElement, events: EngineEvents, options: { loadGltf?: LoadGltf } = {}) {
    this.host = host
    this.events = events
    this.loadGltf = options.loadGltf ?? loadGltfOnDemand

    this.camera = new THREE.PerspectiveCamera(45, 1, 0.1, 1000)
    this.camera.position.set(14, 12, 16)

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    host.appendChild(this.renderer.domElement)

    this.environment = new Environment(this.scene)
    this.controls = createOrbitControls(this.camera, this.renderer.domElement)
    this.controls.addEventListener('change', this.requestRender)
    this.picker = new Picker(this.camera, this.renderer.domElement, (hit) => {
      const index = hit ? elementIndexOf(hit) : null
      this.events.onPick(index === null ? null : (this.elements[index]?.id ?? null))
    })

    this.resizeObserver = new ResizeObserver(this.resize)
    this.resizeObserver.observe(host)
    this.resize()
  }

  /** Resolves to null when superseded by a newer load or disposal. */
  async loadScene(scene: ResolvedScene): Promise<RenderReport | null> {
    const token = ++this.loadToken
    const model = await buildModel(scene, { loadGltf: this.loadGltf })
    if (this.disposed || token !== this.loadToken) {
      model.dispose()
      return null
    }

    this.unloadModel()
    this.model = model
    this.elements = scene.elements
    this.indexById = new Map(scene.elements.map((element, index) => [element.id, index]))
    this.scene.add(model.root)
    model.root.add(this.highlight.group)
    this.picker.setPickables(model.pickables)

    const box = new THREE.Box3().setFromObject(model.root)
    if (box.isEmpty()) box.setFromCenterAndSize(new THREE.Vector3(), new THREE.Vector3(10, 10, 10))
    this.environment.fit(box)
    this.frameBox(box)
    this.applySelection()
    this.requestRender()

    return { drawCalls: model.drawCalls, warnings: model.warnings }
  }

  setSelection(elementId: string | null): void {
    if (elementId === this.selectedId) return
    this.selectedId = elementId
    this.applySelection()
    this.requestRender()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.frame)
    this.resizeObserver.disconnect()
    this.controls.removeEventListener('change', this.requestRender)
    this.controls.dispose()
    this.picker.dispose()
    this.unloadModel()
    this.highlight.dispose()
    this.environment.dispose()
    this.renderer.dispose()
    this.renderer.forceContextLoss()
    this.renderer.domElement.remove()
  }

  private applySelection(): void {
    if (!this.model) return
    const index = this.selectedId === null ? undefined : this.indexById.get(this.selectedId)
    if (index === undefined) this.highlight.clear()
    else this.highlight.show(this.model.partsOf(index))
  }

  private unloadModel(): void {
    if (!this.model) return
    this.highlight.clear()
    this.picker.setPickables([])
    this.scene.remove(this.model.root)
    this.model.dispose()
    this.model = null
  }

  private frameBox(box: THREE.Box3): void {
    const center = box.getCenter(new THREE.Vector3())
    const radius = Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 0.5)
    const halfFov = THREE.MathUtils.degToRad(this.camera.fov / 2)
    const distance = (radius / Math.sin(halfFov)) * 1.05
    const direction = new THREE.Vector3(1, 0.65, 1).normalize()

    this.camera.position.copy(center).addScaledVector(direction, distance)
    this.camera.near = radius * 0.002
    this.camera.far = radius * 40
    this.camera.updateProjectionMatrix()
    this.controls.target.copy(center)
    fitControls(this.controls, radius)
    this.controls.update()
  }

  private requestRender = (): void => {
    if (this.frame || this.disposed) return
    this.frame = requestAnimationFrame(this.renderFrame)
  }

  private renderFrame = (): void => {
    this.frame = 0
    // With damping, update() keeps emitting "change" until motion settles.
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }

  private resize = (): void => {
    const width = Math.max(this.host.clientWidth, 1)
    const height = Math.max(this.host.clientHeight, 1)
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height, false)
    // Resizing clears the canvas; draw now to avoid a blank frame.
    cancelAnimationFrame(this.frame)
    this.renderFrame()
  }
}
