/** Helpers to build domain mesh payloads for the seed (local meters, Y-up). */

export function boxMeshBuffers(sizeX: number, sizeY: number, sizeZ: number) {
  const hx = sizeX / 2
  const hy = sizeY / 2
  const hz = sizeZ / 2

  // 24 vertices (4 per face) with matching normals — classic box mesh
  const positions = [
    // +X
    hx, -hy, -hz, hx, hy, -hz, hx, hy, hz, hx, -hy, hz,
    // -X
    -hx, -hy, hz, -hx, hy, hz, -hx, hy, -hz, -hx, -hy, -hz,
    // +Y
    -hx, hy, -hz, -hx, hy, hz, hx, hy, hz, hx, hy, -hz,
    // -Y
    -hx, -hy, hz, -hx, -hy, -hz, hx, -hy, -hz, hx, -hy, hz,
    // +Z
    -hx, -hy, hz, hx, -hy, hz, hx, hy, hz, -hx, hy, hz,
    // -Z
    hx, -hy, -hz, -hx, -hy, -hz, -hx, hy, -hz, hx, hy, -hz,
  ]

  const normals = [
    1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0,
    -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0,
    0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0,
    0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1, 0,
    0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1,
    0, 0, -1, 0, 0, -1, 0, 0, -1, 0, 0, -1,
  ]

  const indices: number[] = []
  for (let face = 0; face < 6; face++) {
    const o = face * 4
    indices.push(o, o + 1, o + 2, o, o + 2, o + 3)
  }

  return {
    positions,
    normals,
    indices,
    bboxMin: [-hx, -hy, -hz] as const,
    bboxMax: [hx, hy, hz] as const,
    size: [sizeX, sizeY, sizeZ] as const,
    vertexCount: positions.length / 3,
    triangleCount: indices.length / 3,
  }
}

export function sqlJson(value: unknown): string {
  return JSON.stringify(value).replace(/'/g, "''")
}
