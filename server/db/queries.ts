import type { ScenePropertyBag } from '../../src/data/scene'
import { getDb } from './client'

export type ProjectRow = {
  id: string
  name: string
  source_revit: string
  exported_at: string
}

export type ElementSceneRow = {
  id: string
  name: string
  revit_unique_id: string
  category_id: string
  category_name: string
  category_name_ru: string
  level_id: string | null
  level_name: string | null
  family_id: string
  family_name: string
  family_type_id: string
  family_type_name: string
  pos_x: number
  pos_y: number
  pos_z: number
  rot_x: number
  rot_y: number
  rot_z: number
  scale_x: number
  scale_y: number
  scale_z: number
  geom_kind: 'box' | 'mesh' | 'gltf'
  size_x: number | null
  size_y: number | null
  size_z: number | null
  positions_json: string | null
  normals_json: string | null
  indices_json: string | null
  uvs_json: string | null
  external_ref: string | null
}

export type ParameterRow = {
  element_id: string
  name: string
  scope: 'instance' | 'type'
  value_text: string
  value_number: number | null
  unit: string | null
  storage_type: string
}

export type MaterialLinkRow = {
  element_id: string
  id: string
  name: string
  role: string
}

export function listProjects(): ProjectRow[] {
  return getDb()
    .prepare(`SELECT id, name, source_revit, exported_at FROM projects ORDER BY name`)
    .all() as ProjectRow[]
}

export function getProject(projectId: string): ProjectRow | undefined {
  return getDb()
    .prepare(`SELECT id, name, source_revit, exported_at FROM projects WHERE id = ?`)
    .get(projectId) as ProjectRow | undefined
}

export function listElementSceneRows(projectId: string): ElementSceneRow[] {
  return getDb()
    .prepare(
      `
      SELECT
        e.id, e.name, e.revit_unique_id,
        e.category_id, c.name AS category_name, c.name_ru AS category_name_ru,
        e.level_id, l.name AS level_name,
        e.family_id, f.name AS family_name,
        e.family_type_id, ft.name AS family_type_name,
        e.pos_x, e.pos_y, e.pos_z,
        e.rot_x, e.rot_y, e.rot_z,
        e.scale_x, e.scale_y, e.scale_z,
        g.kind AS geom_kind,
        g.size_x, g.size_y, g.size_z,
        g.positions_json, g.normals_json, g.indices_json, g.uvs_json,
        g.external_ref
      FROM elements e
      JOIN categories c ON c.id = e.category_id
      JOIN families f ON f.id = e.family_id
      JOIN family_types ft ON ft.id = e.family_type_id
      LEFT JOIN levels l ON l.id = e.level_id
      JOIN element_geometry eg ON eg.element_id = e.id
      JOIN geometry_assets g ON g.id = eg.geometry_asset_id
      WHERE e.project_id = ?
      ORDER BY e.category_id, e.name
      `,
    )
    .all(projectId) as ElementSceneRow[]
}

export function listParametersForProject(projectId: string): ParameterRow[] {
  return getDb()
    .prepare(
      `
      SELECT p.element_id, p.name, p.scope, p.value_text, p.value_number, p.unit, p.storage_type
      FROM element_parameters p
      JOIN elements e ON e.id = p.element_id
      WHERE e.project_id = ?
      ORDER BY p.scope, p.name
      `,
    )
    .all(projectId) as ParameterRow[]
}

export function listMaterialsForProject(projectId: string): MaterialLinkRow[] {
  return getDb()
    .prepare(
      `
      SELECT em.element_id, m.id, m.name, em.role
      FROM element_materials em
      JOIN materials m ON m.id = em.material_id
      JOIN elements e ON e.id = em.element_id
      WHERE e.project_id = ?
      `,
    )
    .all(projectId) as MaterialLinkRow[]
}

export function getElementPropertyBag(elementId: string): ScenePropertyBag | undefined {
  const element = getDb()
    .prepare(
      `
      SELECT e.id, e.revit_unique_id, f.name AS family_name, ft.name AS family_type_name
      FROM elements e
      JOIN families f ON f.id = e.family_id
      JOIN family_types ft ON ft.id = e.family_type_id
      WHERE e.id = ?
      `,
    )
    .get(elementId) as
    | {
        id: string
        revit_unique_id: string
        family_name: string
        family_type_name: string
      }
    | undefined

  if (!element) return undefined

  const parameters = getDb()
    .prepare(
      `
      SELECT name, scope, value_text, value_number, unit, storage_type
      FROM element_parameters
      WHERE element_id = ?
      ORDER BY scope, name
      `,
    )
    .all(elementId) as Array<{
    name: string
    scope: 'instance' | 'type'
    value_text: string
    value_number: number | null
    unit: string | null
    storage_type: string
  }>

  const materials = getDb()
    .prepare(
      `
      SELECT m.id, m.name, em.role
      FROM element_materials em
      JOIN materials m ON m.id = em.material_id
      WHERE em.element_id = ?
      `,
    )
    .all(elementId) as Array<{ id: string; name: string; role: string }>

  return {
    elementId: element.id,
    familyName: element.family_name,
    familyTypeName: element.family_type_name,
    revitUniqueId: element.revit_unique_id,
    parameters: parameters.map((p) => ({
      name: p.name,
      scope: p.scope,
      valueText: p.value_text,
      valueNumber: p.value_number,
      unit: p.unit,
      storageType: p.storage_type,
    })),
    materials,
  }
}
