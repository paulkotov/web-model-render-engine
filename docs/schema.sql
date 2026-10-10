-- Kotov Engine — Revit-oriented SQLite schema (view-only consumer)
-- Aligned with revit-mcp-server extraction priorities:
--   families / family types, instance + type parameters, optional materials.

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

CREATE TABLE IF NOT EXISTS meshes (
  id TEXT PRIMARY KEY,
  element_id TEXT NOT NULL UNIQUE REFERENCES elements(id),
  size_x REAL NOT NULL,
  size_y REAL NOT NULL,
  size_z REAL NOT NULL,
  payload_kind TEXT NOT NULL DEFAULT 'box',
  payload_ref TEXT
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

CREATE INDEX IF NOT EXISTS idx_elements_project ON elements(project_id);
CREATE INDEX IF NOT EXISTS idx_families_project ON families(project_id);
CREATE INDEX IF NOT EXISTS idx_params_element ON element_parameters(element_id);
CREATE INDEX IF NOT EXISTS idx_params_scope ON element_parameters(element_id, scope);
