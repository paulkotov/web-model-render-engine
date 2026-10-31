import { describe, expect, it } from 'vitest'
import { Vector3 } from 'three'
import { documentToEngineMatrix } from './coordinateSystem'

const convert = (m: ReturnType<typeof documentToEngineMatrix>, v: [number, number, number]) =>
  new Vector3(...v).applyMatrix4(m).toArray().map((n) => Math.round(n * 1e6) / 1e6 + 0)

describe('documentToEngineMatrix', () => {
  it('is identity for meters, Y-up', () => {
    expect(convert(documentToEngineMatrix({ units: 'meters', upAxis: 'y' }), [1, 2, 3])).toEqual([1, 2, 3])
  })

  it('scales millimeters', () => {
    expect(convert(documentToEngineMatrix({ units: 'millimeters', upAxis: 'y' }), [1000, 0, 0])).toEqual([1, 0, 0])
  })

  it('maps Revit feet, Z-up to meters, Y-up keeping handedness', () => {
    const m = documentToEngineMatrix({ units: 'feet', upAxis: 'z' })
    expect(convert(m, [1, 0, 0])).toEqual([0.3048, 0, 0])
    expect(convert(m, [0, 0, 1])).toEqual([0, 0.3048, 0])
    expect(convert(m, [0, 1, 0])).toEqual([0, 0, -0.3048])
    expect(m.determinant()).toBeGreaterThan(0)
  })
})
