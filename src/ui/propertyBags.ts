import { loadPropertyBags } from '../data/loadScene'
import type { ResolvedScene } from '../data/resolvedScene'
import type { PropertyBag } from '../data/sceneV2'

type Bags = Record<string, PropertyBag>

const pending = new WeakMap<ResolvedScene, Promise<Bags>>()

/**
 * One stable promise per scene for React `use()`. Failed requests are evicted
 * so an error-boundary reset retries.
 */
export function propertyBagsOf(scene: ResolvedScene): Promise<Bags> | Bags | null {
  if (scene.properties) return scene.properties
  if (!scene.propertiesUri) return null
  let promise = pending.get(scene)
  if (!promise) {
    promise = loadPropertyBags(scene.propertiesUri)
    promise.catch(() => pending.delete(scene))
    pending.set(scene, promise)
  }
  return promise
}
