-- Kotov Engine — fuller Revit-oriented SQLite domain schema (view-only consumer)
-- Lightweight local file DB; NOT a materials-only store.
--
-- Covers:
--   projects, levels, categories
--   families / family_types / element instances
--   parameters (instance + type)
--   materials + element_materials
--   geometry_assets (domain payloads) + element_geometry
--
-- Hard pipeline: domain SQLite → scene JSON → Three.js
-- No Three.js types are stored here.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS projects (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  source_revit TEXT NOT NULL,
  exported_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS levels (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  name TEXT NOT NULL,
  elevation_m REAL NOT NULL
);

CREATE TABLE IF NOT EXISTS categories (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_ru TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS families (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  category_id TEXT NOT NULL REFERENCES categories(id),
  name TEXT NOT NULL,
  revit_family_id TEXT
);

CREATE TABLE IF NOT EXISTS family_types (
  id TEXT PRIMARY KEY,
  family_id TEXT NOT NULL REFERENCES families(id),
  name TEXT NOT NULL,
  revit_type_id TEXT
);

-- Placed instances (Revit elements)
CREATE TABLE IF NOT EXISTS elements (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  revit_unique_id TEXT NOT NULL UNIQUE,
  revit_element_id TEXT,
  category_id TEXT NOT NULL REFERENCES categories(id),
  level_id TEXT REFERENCES levels(id),
  family_id TEXT NOT NULL REFERENCES families(id),
  family_type_id TEXT NOT NULL REFERENCES family_types(id),
  name TEXT NOT NULL,
  -- Instance transform in meters, Y-up (exporter converts from Revit)
  pos_x REAL NOT NULL,
  pos_y REAL NOT NULL,
  pos_z REAL NOT NULL,
  rot_x REAL NOT NULL DEFAULT 0,
  rot_y REAL NOT NULL DEFAULT 0,
  rot_z REAL NOT NULL DEFAULT 0,
  scale_x REAL NOT NULL DEFAULT 1,
  scale_y REAL NOT NULL DEFAULT 1,
  scale_z REAL NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS element_parameters (
  id TEXT PRIMARY KEY,
  element_id TEXT NOT NULL REFERENCES elements(id),
  name TEXT NOT NULL,
  scope TEXT NOT NULL CHECK (scope IN ('instance', 'type')),
  value_text TEXT NOT NULL,
  value_number REAL,
  unit TEXT,
  storage_type TEXT NOT NULL DEFAULT 'string',
  is_read_only INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS materials (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  name TEXT NOT NULL,
  material_class TEXT,
  color_hex TEXT
);

CREATE TABLE IF NOT EXISTS element_materials (
  element_id TEXT NOT NULL REFERENCES elements(id),
  material_id TEXT NOT NULL REFERENCES materials(id),
  role TEXT NOT NULL DEFAULT 'primary',
  PRIMARY KEY (element_id, material_id, role)
);

-- Domain geometry payloads (NOT Three.js meshes).
-- kind=box: bbox/size proxy (valid contract subset; MVP seed uses heavily)
-- kind=mesh: tessellated positions/indices/normals in local meters
-- kind=gltf: external_ref to a glTF asset (future)
CREATE TABLE IF NOT EXISTS geometry_assets (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL REFERENCES projects(id),
  kind TEXT NOT NULL CHECK (kind IN ('box', 'mesh', 'gltf')),
  source TEXT NOT NULL DEFAULT 'seed',
  lod TEXT NOT NULL DEFAULT 'medium',
  unit TEXT NOT NULL DEFAULT 'meters',
  up_axis TEXT NOT NULL DEFAULT 'y',
  bbox_min_x REAL NOT NULL DEFAULT 0,
  bbox_min_y REAL NOT NULL DEFAULT 0,
  bbox_min_z REAL NOT NULL DEFAULT 0,
  bbox_max_x REAL NOT NULL DEFAULT 0,
  bbox_max_y REAL NOT NULL DEFAULT 0,
  bbox_max_z REAL NOT NULL DEFAULT 0,
  size_x REAL,
  size_y REAL,
  size_z REAL,
  positions_json TEXT,
  normals_json TEXT,
  indices_json TEXT,
  uvs_json TEXT,
  external_ref TEXT,
  vertex_count INTEGER,
  triangle_count INTEGER
);

CREATE TABLE IF NOT EXISTS element_geometry (
  element_id TEXT PRIMARY KEY REFERENCES elements(id),
  geometry_asset_id TEXT NOT NULL REFERENCES geometry_assets(id)
);

CREATE INDEX IF NOT EXISTS idx_elements_project ON elements(project_id);
CREATE INDEX IF NOT EXISTS idx_elements_family ON elements(family_id);
CREATE INDEX IF NOT EXISTS idx_elements_type ON elements(family_type_id);
CREATE INDEX IF NOT EXISTS idx_elements_level ON elements(level_id);
CREATE INDEX IF NOT EXISTS idx_families_project ON families(project_id);
CREATE INDEX IF NOT EXISTS idx_family_types_family ON family_types(family_id);
CREATE INDEX IF NOT EXISTS idx_params_element ON element_parameters(element_id);
CREATE INDEX IF NOT EXISTS idx_params_scope ON element_parameters(element_id, scope);
CREATE INDEX IF NOT EXISTS idx_geom_project ON geometry_assets(project_id);
CREATE INDEX IF NOT EXISTS idx_element_geom_asset ON element_geometry(geometry_asset_id);
