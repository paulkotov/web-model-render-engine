import { getDb } from '../db/client'
import type { RevitExtractBundle } from './types'

const CATEGORY_RU: Record<string, string> = {
  OST_Floors: 'Перекрытия',
  OST_Walls: 'Стены',
  OST_Columns: 'Колонны',
  OST_Doors: 'Двери',
}

/**
 * Upsert a Revit extract bundle into the domain SQLite store.
 * Does not touch Three.js — scene JSON is built later by server/scene.
 */
export function upsertExtractBundle(
  projectId: string,
  bundle: RevitExtractBundle,
): { elementCount: number; familyTypeCount: number } {
  const db = getDb()
  const exportedAt = new Date().toISOString()

  const tx = db.transaction(() => {
    db.prepare(
      `
      INSERT INTO projects (id, name, source_revit, exported_at)
      VALUES (@id, @name, @source, @exported)
      ON CONFLICT(id) DO UPDATE SET
        name = excluded.name,
        source_revit = excluded.source_revit,
        exported_at = excluded.exported_at
      `,
    ).run({
      id: projectId,
      name: bundle.projectInfo.project.name,
      source: bundle.projectInfo.project.sourceRevit,
      exported: exportedAt,
    })

    for (const level of bundle.projectInfo.levels) {
      db.prepare(
        `
        INSERT INTO levels (id, project_id, name, elevation_m)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          elevation_m = excluded.elevation_m
        `,
      ).run(level.revitElementId, projectId, level.name, level.elevationM)
    }

    const familyKey = (familyName: string, categoryId: string) =>
      `fam:${projectId}:${categoryId}:${familyName}`

    for (const ft of bundle.familyTypes) {
      ensureCategory(db, ft.categoryId)
      const famId = familyKey(ft.familyName, ft.categoryId)
      db.prepare(
        `
        INSERT INTO families (id, project_id, category_id, name, revit_family_id)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          revit_family_id = excluded.revit_family_id
        `,
      ).run(
        famId,
        projectId,
        ft.categoryId,
        ft.familyName,
        ft.revitFamilyId ?? null,
      )

      db.prepare(
        `
        INSERT INTO family_types (id, family_id, name, revit_type_id)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          revit_type_id = excluded.revit_type_id
        `,
      ).run(ft.revitTypeId, famId, ft.typeName, ft.revitTypeId)
    }

    for (const mat of bundle.materials ?? []) {
      db.prepare(
        `
        INSERT INTO materials (id, project_id, name, material_class, color_hex)
        VALUES (?, ?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          material_class = excluded.material_class,
          color_hex = excluded.color_hex
        `,
      ).run(
        mat.revitElementId,
        projectId,
        mat.name,
        mat.materialClass ?? null,
        mat.colorHex ?? null,
      )
    }

    for (const el of bundle.elements) {
      ensureCategory(db, el.categoryId)
      const famId = familyKey(el.familyName, el.categoryId)
      db.prepare(
        `
        INSERT INTO families (id, project_id, category_id, name, revit_family_id)
        VALUES (?, ?, ?, ?, NULL)
        ON CONFLICT(id) DO NOTHING
        `,
      ).run(famId, projectId, el.categoryId, el.familyName)

      db.prepare(
        `
        INSERT INTO family_types (id, family_id, name, revit_type_id)
        VALUES (?, ?, ?, ?)
        ON CONFLICT(id) DO UPDATE SET name = excluded.name
        `,
      ).run(el.revitTypeId, famId, el.typeName, el.revitTypeId)

      const elementId = el.revitUniqueId
      db.prepare(
        `
        INSERT INTO elements (
          id, project_id, revit_unique_id, revit_element_id,
          category_id, level_id, family_id, family_type_id, name,
          pos_x, pos_y, pos_z, rot_x, rot_y, rot_z, scale_x, scale_y, scale_z
        ) VALUES (
          @id, @projectId, @uid, @eid,
          @cat, @level, @fam, @type, @name,
          @px, @py, @pz, @rx, @ry, @rz, @sx, @sy, @sz
        )
        ON CONFLICT(id) DO UPDATE SET
          name = excluded.name,
          category_id = excluded.category_id,
          level_id = excluded.level_id,
          family_id = excluded.family_id,
          family_type_id = excluded.family_type_id,
          pos_x = excluded.pos_x, pos_y = excluded.pos_y, pos_z = excluded.pos_z,
          rot_x = excluded.rot_x, rot_y = excluded.rot_y, rot_z = excluded.rot_z,
          scale_x = excluded.scale_x, scale_y = excluded.scale_y, scale_z = excluded.scale_z
        `,
      ).run({
        id: elementId,
        projectId,
        uid: el.revitUniqueId,
        eid: el.revitElementId,
        cat: el.categoryId,
        level: el.levelRevitId ?? null,
        fam: famId,
        type: el.revitTypeId,
        name: el.name,
        px: el.transform.positionM[0],
        py: el.transform.positionM[1],
        pz: el.transform.positionM[2],
        rx: el.transform.rotationEulerDeg[0],
        ry: el.transform.rotationEulerDeg[1],
        rz: el.transform.rotationEulerDeg[2],
        sx: el.transform.scale[0],
        sy: el.transform.scale[1],
        sz: el.transform.scale[2],
      })

      db.prepare(`DELETE FROM element_parameters WHERE element_id = ?`).run(
        elementId,
      )
      const params = bundle.parametersByUniqueId[el.revitUniqueId] ?? []
      const insertParam = db.prepare(
        `
        INSERT INTO element_parameters (
          id, element_id, name, scope, value_text, value_number, unit, storage_type, is_read_only
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `,
      )
      params.forEach((p, index) => {
        insertParam.run(
          `${elementId}:p:${index}`,
          elementId,
          p.name,
          p.scope,
          p.valueText,
          p.valueNumber ?? null,
          p.unit ?? null,
          p.storageType,
          p.isReadOnly ? 1 : 0,
        )
      })

      const geom = bundle.geometryByUniqueId[el.revitUniqueId]
      if (geom) {
        const assetId = `ga:${elementId}`
        if (geom.kind === 'box') {
          db.prepare(
            `
            INSERT INTO geometry_assets (
              id, project_id, kind, source, lod, unit, up_axis,
              bbox_min_x, bbox_min_y, bbox_min_z, bbox_max_x, bbox_max_y, bbox_max_z,
              size_x, size_y, size_z,
              positions_json, normals_json, indices_json, uvs_json, external_ref,
              vertex_count, triangle_count
            ) VALUES (
              ?, ?, 'box', ?, ?, 'meters', 'y',
              ?, ?, ?, ?, ?, ?,
              ?, ?, ?,
              NULL, NULL, NULL, NULL, NULL,
              NULL, NULL
            )
            ON CONFLICT(id) DO UPDATE SET
              source = excluded.source,
              size_x = excluded.size_x, size_y = excluded.size_y, size_z = excluded.size_z,
              bbox_min_x = excluded.bbox_min_x, bbox_min_y = excluded.bbox_min_y, bbox_min_z = excluded.bbox_min_z,
              bbox_max_x = excluded.bbox_max_x, bbox_max_y = excluded.bbox_max_y, bbox_max_z = excluded.bbox_max_z
            `,
          ).run(
            assetId,
            projectId,
            geom.source,
            geom.lod,
            geom.bboxMinM[0],
            geom.bboxMinM[1],
            geom.bboxMinM[2],
            geom.bboxMaxM[0],
            geom.bboxMaxM[1],
            geom.bboxMaxM[2],
            geom.sizeM[0],
            geom.sizeM[1],
            geom.sizeM[2],
          )
        } else {
          db.prepare(
            `
            INSERT INTO geometry_assets (
              id, project_id, kind, source, lod, unit, up_axis,
              bbox_min_x, bbox_min_y, bbox_min_z, bbox_max_x, bbox_max_y, bbox_max_z,
              size_x, size_y, size_z,
              positions_json, normals_json, indices_json, uvs_json, external_ref,
              vertex_count, triangle_count
            ) VALUES (
              ?, ?, 'mesh', ?, ?, 'meters', 'y',
              0, 0, 0, 0, 0, 0,
              NULL, NULL, NULL,
              ?, ?, ?, ?, NULL,
              ?, ?
            )
            ON CONFLICT(id) DO UPDATE SET
              positions_json = excluded.positions_json,
              normals_json = excluded.normals_json,
              indices_json = excluded.indices_json,
              vertex_count = excluded.vertex_count,
              triangle_count = excluded.triangle_count
            `,
          ).run(
            assetId,
            projectId,
            geom.source,
            geom.lod,
            JSON.stringify(geom.positions),
            geom.normals ? JSON.stringify(geom.normals) : null,
            JSON.stringify(geom.indices),
            geom.uvs ? JSON.stringify(geom.uvs) : null,
            geom.vertexCount,
            geom.triangleCount,
          )
        }

        db.prepare(
          `
          INSERT INTO element_geometry (element_id, geometry_asset_id)
          VALUES (?, ?)
          ON CONFLICT(element_id) DO UPDATE SET
            geometry_asset_id = excluded.geometry_asset_id
          `,
        ).run(elementId, assetId)
      }

      db.prepare(`DELETE FROM element_materials WHERE element_id = ?`).run(
        elementId,
      )
      for (const matId of el.materialRevitIds ?? []) {
        db.prepare(
          `
          INSERT OR IGNORE INTO element_materials (element_id, material_id, role)
          VALUES (?, ?, 'primary')
          `,
        ).run(elementId, matId)
      }
    }
  })

  tx()

  return {
    elementCount: bundle.elements.length,
    familyTypeCount: bundle.familyTypes.length,
  }
}

function ensureCategory(
  db: ReturnType<typeof getDb>,
  categoryId: string,
): void {
  const name = categoryId.replace(/^OST_/, '') || categoryId
  db.prepare(
    `
    INSERT INTO categories (id, name, name_ru)
    VALUES (?, ?, ?)
    ON CONFLICT(id) DO NOTHING
    `,
  ).run(categoryId, name, CATEGORY_RU[categoryId] ?? name)
}
