import type {
  SceneDocumentV1,
  SceneGeometry,
  ScenePropertyBag,
} from '../../src/data/scene'
import { CATEGORY_COLORS } from '../db/seed'
import {
  getProject,
  listElementSceneRows,
  listMaterialsForProject,
  listParametersForProject,
  type ElementSceneRow,
} from '../db/queries'

/** Transform SQLite domain rows into scene JSON. No Three.js here. */
export function buildSceneDocument(projectId: string): SceneDocumentV1 | null {
  const project = getProject(projectId)
  if (!project) return null

  const rows = listElementSceneRows(projectId)
  const paramRows = listParametersForProject(projectId)
  const materialRows = listMaterialsForProject(projectId)

  const paramsByElement = new Map<string, ScenePropertyBag['parameters']>()
  for (const p of paramRows) {
    const list = paramsByElement.get(p.element_id) ?? []
    list.push({
      name: p.name,
      scope: p.scope,
      valueText: p.value_text,
      valueNumber: p.value_number,
      unit: p.unit,
      storageType: p.storage_type,
    })
    paramsByElement.set(p.element_id, list)
  }

  const materialsByElement = new Map<string, ScenePropertyBag['materials']>()
  for (const m of materialRows) {
    const list = materialsByElement.get(m.element_id) ?? []
    list.push({ id: m.id, name: m.name, role: m.role })
    materialsByElement.set(m.element_id, list)
  }

  const properties: Record<string, ScenePropertyBag> = {}
  const nodes = rows.map((row) => {
    properties[row.id] = {
      elementId: row.id,
      familyName: row.family_name,
      familyTypeName: row.family_type_name,
      revitUniqueId: row.revit_unique_id,
      parameters: paramsByElement.get(row.id) ?? [],
      materials: materialsByElement.get(row.id) ?? [],
    }

    return {
      id: row.id,
      name: row.name,
      categoryId: row.category_id,
      categoryName: row.category_name,
      categoryNameRu: row.category_name_ru,
      levelId: row.level_id,
      levelName: row.level_name,
      familyId: row.family_id,
      familyName: row.family_name,
      familyTypeId: row.family_type_id,
      familyTypeName: row.family_type_name,
      transform: {
        position: [row.pos_x, row.pos_y, row.pos_z] as [number, number, number],
        rotationEulerDeg: [row.rot_x, row.rot_y, row.rot_z] as [
          number,
          number,
          number,
        ],
        scale: [row.scale_x, row.scale_y, row.scale_z] as [
          number,
          number,
          number,
        ],
      },
      geometry: mapDomainGeometry(row),
      material: {
        color: CATEGORY_COLORS[row.category_id] ?? '#9aa3a7',
        roughness: 0.72,
        metalness: 0.08,
      },
      propertyRef: row.id,
    }
  })

  return {
    version: 1,
    project: {
      id: project.id,
      name: project.name,
      sourceRevit: project.source_revit,
      exportedAt: project.exported_at,
    },
    units: 'meters',
    upAxis: 'y',
    nodes,
    properties,
  }
}

function mapDomainGeometry(row: ElementSceneRow): SceneGeometry {
  if (row.geom_kind === 'mesh' && row.positions_json && row.indices_json) {
    return {
      kind: 'mesh',
      positions: JSON.parse(row.positions_json) as number[],
      indices: JSON.parse(row.indices_json) as number[],
      normals: row.normals_json
        ? (JSON.parse(row.normals_json) as number[])
        : undefined,
      uvs: row.uvs_json ? (JSON.parse(row.uvs_json) as number[]) : undefined,
    }
  }

  if (row.geom_kind === 'gltf' && row.external_ref) {
    return { kind: 'gltf', uri: row.external_ref }
  }

  return {
    kind: 'box',
    size: [row.size_x ?? 1, row.size_y ?? 1, row.size_z ?? 1],
  }
}
