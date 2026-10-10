import * as THREE from 'three'
import type { SceneDocumentV1 } from '../data/scene'
import { attachOrbitControls, type OrbitHandle } from './Controls'
import { buildSceneFromDocument } from './SceneBuilder'
import { SelectionController } from './Selection'

export type EngineEvents = {
  onSelect: (elementId: string | null) => void
}

/**
 * Three.js runtime. Consumes SceneDocumentV1 only — never SQL / domain rows.
 */
export class Engine {
  readonly scene: THREE.Scene
  readonly camera: THREE.PerspectiveCamera
  readonly renderer: THREE.WebGLRenderer
  readonly root: THREE.Group
  readonly selection: SelectionController

  private readonly host: HTMLElement
  private readonly events: EngineEvents
  private readonly controls: OrbitHandle
  private readonly clock = new THREE.Clock()
  private raf = 0
  private disposed = false
  private resizeObserver: ResizeObserver | null = null

  constructor(host: HTMLElement, events: EngineEvents) {
    this.host = host
    this.events = events

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color('#d8e0e4')
    this.scene.fog = new THREE.Fog('#d8e0e4', 28, 70)

    const w = host.clientWidth
    const h = host.clientHeight
    this.camera = new THREE.PerspectiveCamera(45, w / Math.max(h, 1), 0.1, 200)
    this.camera.position.set(14, 12, 16)

    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(w, h)
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap
    host.appendChild(this.renderer.domElement)

    this.root = new THREE.Group()
    this.root.name = 'model-root'
    this.scene.add(this.root)

    this.addEnvironment()
    this.controls = attachOrbitControls(this.camera, this.renderer.domElement)
    this.selection = new SelectionController(this.camera, this.root, (id) => {
      this.events.onSelect(id)
    })
    this.selection.bind(this.renderer.domElement)

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(host)

    this.loop()
  }

  /** Draw path entry: scene JSON → meshes. */
  loadScene(document: SceneDocumentV1): void {
    this.selection.clear()
    while (this.root.children.length > 0) {
      const child = this.root.children[0]!
      this.root.remove(child)
      disposeObject(child)
    }
    buildSceneFromDocument(this.root, document)
    this.frameModel()
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    cancelAnimationFrame(this.raf)
    this.resizeObserver?.disconnect()
    this.selection.unbind(this.renderer.domElement)
    this.controls.dispose()
    this.renderer.dispose()
    this.host.replaceChildren()
  }

  private addEnvironment(): void {
    const hemi = new THREE.HemisphereLight('#f4f7f8', '#6d7a80', 0.85)
    this.scene.add(hemi)

    const key = new THREE.DirectionalLight('#ffffff', 1.15)
    key.position.set(10, 18, 8)
    key.castShadow = true
    key.shadow.mapSize.set(2048, 2048)
    key.shadow.camera.near = 1
    key.shadow.camera.far = 60
    key.shadow.camera.left = -20
    key.shadow.camera.right = 20
    key.shadow.camera.top = 20
    key.shadow.camera.bottom = -20
    this.scene.add(key)

    const grid = new THREE.GridHelper(40, 40, '#9aa7ad', '#c5ced1')
    this.scene.add(grid)

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(80, 80),
      new THREE.MeshStandardMaterial({
        color: '#cfd8dc',
        roughness: 0.95,
        metalness: 0.02,
      }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.position.y = -0.01
    ground.receiveShadow = true
    this.scene.add(ground)
  }

  private frameModel(): void {
    const box = new THREE.Box3().setFromObject(this.root)
    if (box.isEmpty()) return
    const size = box.getSize(new THREE.Vector3())
    const center = box.getCenter(new THREE.Vector3())
    const maxDim = Math.max(size.x, size.y, size.z, 1)
    const dist = maxDim * 1.6
    this.controls.target.copy(center)
    this.camera.position.set(
      center.x + dist,
      center.y + dist * 0.7,
      center.z + dist,
    )
    this.camera.near = Math.max(dist / 100, 0.05)
    this.camera.far = dist * 20
    this.camera.updateProjectionMatrix()
    this.controls.update()
  }

  private resize(): void {
    const w = this.host.clientWidth
    const h = Math.max(this.host.clientHeight, 1)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(w, h)
  }

  private loop = (): void => {
    if (this.disposed) return
    this.raf = requestAnimationFrame(this.loop)
    const t = this.clock.getElapsedTime()
    this.selection.tick(t)
    this.controls.update()
    this.renderer.render(this.scene, this.camera)
  }
}

function disposeObject(object: THREE.Object3D): void {
  object.traverse((child) => {
    const mesh = child as THREE.Mesh
    if (mesh.geometry) mesh.geometry.dispose()
    const material = mesh.material
    if (!material) return
    if (Array.isArray(material)) material.forEach((m) => m.dispose())
    else material.dispose()
  })
}
