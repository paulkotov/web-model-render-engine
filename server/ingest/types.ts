/**
 * Proposed revit-mcp-server extract result shapes (paulkotov/revit-mcp-server).
 * These are the contracts we will normalize into SQLite — not live wire formats yet
 * (upstream currently only exposes ping / getVersion).
 *
 * @see /cursor/stores/self/docs/revit-mcp-mapping.md
 */

export type ExtractProjectInfo = {
  project: {
    name: string
    sourceRevit: string
    revitVersion: string
  }
  levels: Array<{
    revitElementId: string
    name: string
    elevationM: number
  }>
}

export type ExtractFamilyType = {
  revitTypeId: string
  familyName: string
  typeName: string
  categoryId: string
  revitFamilyId?: string
}

export type ExtractElement = {
  revitUniqueId: string
  revitElementId: string
  name: string
  categoryId: string
  levelRevitId?: string
  familyName: string
  typeName: string
  revitTypeId: string
  transform: {
    positionM: [number, number, number]
    rotationEulerDeg: [number, number, number]
    scale: [number, number, number]
  }
  materialRevitIds?: string[]
}

export type ExtractParameter = {
  name: string
  scope: 'instance' | 'type'
  valueText: string
  valueNumber?: number | null
  unit?: string | null
  storageType: string
  isReadOnly: boolean
}

export type ExtractGeometryBox = {
  kind: 'box'
  sizeM: [number, number, number]
  bboxMinM: [number, number, number]
  bboxMaxM: [number, number, number]
  source: 'revit_bbox'
  lod: 'coarse' | 'medium' | 'fine'
}

export type ExtractGeometryMesh = {
  kind: 'mesh'
  positions: number[]
  normals?: number[]
  indices: number[]
  uvs?: number[]
  source: 'revit_tessellation'
  lod: 'coarse' | 'medium' | 'fine'
  vertexCount: number
  triangleCount: number
}

export type ExtractGeometry = ExtractGeometryBox | ExtractGeometryMesh

/** Bundle written by a future export job / fixture for upsert into SQLite. */
export type RevitExtractBundle = {
  projectInfo: ExtractProjectInfo
  familyTypes: ExtractFamilyType[]
  elements: ExtractElement[]
  parametersByUniqueId: Record<string, ExtractParameter[]>
  geometryByUniqueId: Record<string, ExtractGeometry>
  materials?: Array<{
    revitElementId: string
    name: string
    materialClass?: string
    colorHex?: string
  }>
}
