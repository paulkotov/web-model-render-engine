import * as THREE from 'three'

const BACKGROUND = '#d8e0e4'

/** Lights, ground, grid and fog, refitted to each model's bounds. */
export class Environment {
  private readonly scene: THREE.Scene
  private readonly fog = new THREE.Fog(BACKGROUND, 1, 2)
  private readonly key = new THREE.DirectionalLight('#ffffff', 1.15)
  private readonly hemi = new THREE.HemisphereLight('#f4f7f8', '#6d7a80', 0.85)
  private readonly ground: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshStandardMaterial>
  private grid: THREE.GridHelper | null = null

  constructor(scene: THREE.Scene) {
    this.scene = scene
    scene.background = new THREE.Color(BACKGROUND)
    scene.fog = this.fog

    this.key.castShadow = true
    this.key.shadow.mapSize.set(2048, 2048)
    this.key.shadow.bias = -0.0005

    this.ground = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshStandardMaterial({ color: '#cfd8dc', roughness: 0.95, metalness: 0.02 }),
    )
    this.ground.rotation.x = -Math.PI / 2
    this.ground.receiveShadow = true

    scene.add(this.hemi, this.key, this.key.target, this.ground)
    this.fit(new THREE.Box3(new THREE.Vector3(-10, 0, -10), new THREE.Vector3(10, 10, 10)))
  }

  fit(box: THREE.Box3): void {
    const center = box.getCenter(new THREE.Vector3())
    const radius = Math.max(box.getBoundingSphere(new THREE.Sphere()).radius, 1)

    this.fog.near = radius * 4
    this.fog.far = radius * 12

    this.key.position.copy(center).add(new THREE.Vector3(0.6, 1, 0.45).multiplyScalar(radius * 2))
    this.key.target.position.copy(center)
    const cam = this.key.shadow.camera
    cam.left = cam.bottom = -radius * 1.2
    cam.right = cam.top = radius * 1.2
    cam.near = radius * 0.1
    cam.far = radius * 5
    cam.updateProjectionMatrix()
    this.key.shadow.normalBias = radius * 0.001

    const groundY = box.min.y - radius * 0.001
    this.ground.scale.setScalar(radius * 24)
    this.ground.position.set(center.x, groundY, center.z)

    this.grid?.geometry.dispose()
    ;(this.grid?.material as THREE.Material | undefined)?.dispose()
    if (this.grid) this.scene.remove(this.grid)
    const step = niceStep(radius / 5)
    const divisions = Math.ceil((radius * 4) / step)
    this.grid = new THREE.GridHelper(divisions * step, divisions, '#9aa7ad', '#c5ced1')
    this.grid.position.set(snap(center.x, step), groundY + radius * 0.0005, snap(center.z, step))
    this.scene.add(this.grid)
  }

  dispose(): void {
    this.ground.geometry.dispose()
    this.ground.material.dispose()
    this.grid?.geometry.dispose()
    ;(this.grid?.material as THREE.Material | undefined)?.dispose()
    this.key.dispose()
    this.hemi.dispose()
  }
}

/** 1, 2 or 5 × 10^n meters — a readable grid spacing. */
function niceStep(value: number): number {
  const exponent = Math.floor(Math.log10(value))
  const base = 10 ** exponent
  const fraction = value / base
  return (fraction < 1.5 ? 1 : fraction < 3.5 ? 2 : fraction < 7.5 ? 5 : 10) * base
}

const snap = (value: number, step: number) => Math.round(value / step) * step
