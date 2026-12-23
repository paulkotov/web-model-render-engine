import { Matrix4 } from 'three'
import type { LengthUnit, UpAxis } from '../data/sceneV2'

export const METERS_PER_UNIT: Record<LengthUnit, number> = {
  meters: 1,
  millimeters: 0.001,
  feet: 0.3048,
}

/**
 * Document space → engine space (meters, Y-up). Applied once on the model
 * root so producers can send Revit-native coordinates (feet, Z-up).
 */
export function documentToEngineMatrix(cs: {
  units: LengthUnit
  upAxis: UpAxis
}): Matrix4 {
  const scale = new Matrix4().makeScale(
    METERS_PER_UNIT[cs.units],
    METERS_PER_UNIT[cs.units],
    METERS_PER_UNIT[cs.units],
  )
  if (cs.upAxis === 'y') return scale
  // Z-up → Y-up keeps handedness: (x, y, z) → (x, z, -y).
  return new Matrix4().makeRotationX(-Math.PI / 2).multiply(scale)
}
