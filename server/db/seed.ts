/** Seed rows shaped like a Revit export focused on families + parameters. */

export const SEED_PROJECT_ID = 'proj-demo-tower'
export const SQLITE_RELATIVE_PATH = 'data/kotov-engine.sqlite'

export const CATEGORY_COLORS: Record<string, string> = {
  OST_Floors: '#8a8478',
  OST_Walls: '#c4b8a8',
  OST_Columns: '#5c6b73',
  OST_Doors: '#2f6f6a',
}

export const seedSql = `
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

DELETE FROM element_materials;
DELETE FROM materials;
DELETE FROM element_parameters;
DELETE FROM meshes;
DELETE FROM elements;
DELETE FROM family_types;
DELETE FROM families;
DELETE FROM levels;
DELETE FROM categories;
DELETE FROM projects;

INSERT INTO projects (id, name, source_revit, exported_at) VALUES
  ('${SEED_PROJECT_ID}', 'Demo Tower / Демо-башня', 'DemoTower.rvt', '2026-10-10T12:00:00Z');

INSERT INTO levels (id, project_id, name, elevation_m) VALUES
  ('lvl-0', '${SEED_PROJECT_ID}', 'Level 0 / Уровень 0', 0),
  ('lvl-1', '${SEED_PROJECT_ID}', 'Level 1 / Уровень 1', 3.5);

INSERT INTO categories (id, name, name_ru) VALUES
  ('OST_Floors', 'Floors', 'Перекрытия'),
  ('OST_Walls', 'Walls', 'Стены'),
  ('OST_Columns', 'Columns', 'Колонны'),
  ('OST_Doors', 'Doors', 'Двери');

INSERT INTO families (id, project_id, category_id, name, revit_family_id) VALUES
  ('fam-floor', '${SEED_PROJECT_ID}', 'OST_Floors', 'Floor', 'RF-FLOOR'),
  ('fam-wall', '${SEED_PROJECT_ID}', 'OST_Walls', 'Basic Wall', 'RF-WALL'),
  ('fam-col', '${SEED_PROJECT_ID}', 'OST_Columns', 'Rectangular Column', 'RF-COL'),
  ('fam-door', '${SEED_PROJECT_ID}', 'OST_Doors', 'Single-Flush', 'RF-DOOR');

INSERT INTO family_types (id, family_id, name, revit_type_id) VALUES
  ('ft-floor-300', 'fam-floor', 'Generic 300mm', 'RT-FLOOR-300'),
  ('ft-wall-200', 'fam-wall', 'Generic - 200mm', 'RT-WALL-200'),
  ('ft-col-400', 'fam-col', '400×400', 'RT-COL-400'),
  ('ft-door-0915', 'fam-door', '0915 × 2134 mm', 'RT-DOOR-0915');

INSERT INTO materials (id, project_id, name, material_class, color_hex) VALUES
  ('mat-conc', '${SEED_PROJECT_ID}', 'Concrete C30/37', 'Concrete', '#8a8478'),
  ('mat-gypsum', '${SEED_PROJECT_ID}', 'Gypsum Wall Board', 'Gypsum', '#c4b8a8'),
  ('mat-wood', '${SEED_PROJECT_ID}', 'Oak', 'Wood', '#2f6f6a');

INSERT INTO elements VALUES
  ('el-floor-0', '${SEED_PROJECT_ID}', 'uid-floor-0', '100101',
   'OST_Floors', 'lvl-0', 'fam-floor', 'ft-floor-300', 'Floor 0',
   0, 0.15, 0, 0, 0, 0, 1, 1, 1),
  ('el-wall-n', '${SEED_PROJECT_ID}', 'uid-wall-n', '100201',
   'OST_Walls', 'lvl-0', 'fam-wall', 'ft-wall-200', 'Wall North',
   0, 1.75, -5.9, 0, 0, 0, 1, 1, 1),
  ('el-wall-s', '${SEED_PROJECT_ID}', 'uid-wall-s', '100202',
   'OST_Walls', 'lvl-0', 'fam-wall', 'ft-wall-200', 'Wall South',
   0, 1.75, 5.9, 0, 0, 0, 1, 1, 1),
  ('el-wall-e', '${SEED_PROJECT_ID}', 'uid-wall-e', '100203',
   'OST_Walls', 'lvl-0', 'fam-wall', 'ft-wall-200', 'Wall East',
   5.9, 1.75, 0, 0, 90, 0, 1, 1, 1),
  ('el-wall-w', '${SEED_PROJECT_ID}', 'uid-wall-w', '100204',
   'OST_Walls', 'lvl-0', 'fam-wall', 'ft-wall-200', 'Wall West',
   -5.9, 1.75, 0, 0, 90, 0, 1, 1, 1),
  ('el-col-a', '${SEED_PROJECT_ID}', 'uid-col-a', '100301',
   'OST_Columns', 'lvl-0', 'fam-col', 'ft-col-400', 'C1',
   -3, 1.75, -3, 0, 0, 0, 1, 1, 1),
  ('el-col-b', '${SEED_PROJECT_ID}', 'uid-col-b', '100302',
   'OST_Columns', 'lvl-0', 'fam-col', 'ft-col-400', 'C2',
   3, 1.75, 3, 0, 0, 0, 1, 1, 1),
  ('el-door-1', '${SEED_PROJECT_ID}', 'uid-door-1', '100401',
   'OST_Doors', 'lvl-0', 'fam-door', 'ft-door-0915', 'Door 1',
   0, 1.067, 5.85, 0, 0, 0, 1, 1, 1);

INSERT INTO meshes VALUES
  ('mesh-floor-0', 'el-floor-0', 12, 0.3, 12, 'box', NULL),
  ('mesh-wall-n', 'el-wall-n', 12, 3.2, 0.2, 'box', NULL),
  ('mesh-wall-s', 'el-wall-s', 12, 3.2, 0.2, 'box', NULL),
  ('mesh-wall-e', 'el-wall-e', 12, 3.2, 0.2, 'box', NULL),
  ('mesh-wall-w', 'el-wall-w', 12, 3.2, 0.2, 'box', NULL),
  ('mesh-col-a', 'el-col-a', 0.4, 3.2, 0.4, 'box', NULL),
  ('mesh-col-b', 'el-col-b', 0.4, 3.2, 0.4, 'box', NULL),
  ('mesh-door-1', 'el-door-1', 0.915, 2.134, 0.08, 'box', NULL);

-- Type parameters (shared across instances of the same family type)
INSERT INTO element_parameters VALUES
  ('p-floor-t1', 'el-floor-0', 'Default Thickness', 'type', '300', 300, 'mm', 'double', 1),
  ('p-floor-t2', 'el-floor-0', 'Function', 'type', 'Interior', NULL, NULL, 'string', 1),
  ('p-wall-t1', 'el-wall-n', 'Width', 'type', '200', 200, 'mm', 'double', 1),
  ('p-wall-t2', 'el-wall-n', 'Fire Rating', 'type', 'REI 60', NULL, NULL, 'string', 1),
  ('p-wall-t3', 'el-wall-s', 'Width', 'type', '200', 200, 'mm', 'double', 1),
  ('p-wall-t4', 'el-wall-s', 'Fire Rating', 'type', 'REI 60', NULL, NULL, 'string', 1),
  ('p-wall-t5', 'el-wall-e', 'Width', 'type', '200', 200, 'mm', 'double', 1),
  ('p-wall-t6', 'el-wall-e', 'Fire Rating', 'type', 'REI 60', NULL, NULL, 'string', 1),
  ('p-wall-t7', 'el-wall-w', 'Width', 'type', '200', 200, 'mm', 'double', 1),
  ('p-wall-t8', 'el-wall-w', 'Fire Rating', 'type', 'REI 60', NULL, NULL, 'string', 1),
  ('p-col-t1', 'el-col-a', 'b', 'type', '400', 400, 'mm', 'double', 1),
  ('p-col-t2', 'el-col-a', 'h', 'type', '400', 400, 'mm', 'double', 1),
  ('p-col-t3', 'el-col-b', 'b', 'type', '400', 400, 'mm', 'double', 1),
  ('p-col-t4', 'el-col-b', 'h', 'type', '400', 400, 'mm', 'double', 1),
  ('p-door-t1', 'el-door-1', 'Width', 'type', '915', 915, 'mm', 'double', 1),
  ('p-door-t2', 'el-door-1', 'Height', 'type', '2134', 2134, 'mm', 'double', 1),
  ('p-door-t3', 'el-door-1', 'Fire Rating', 'type', 'EI 30', NULL, NULL, 'string', 1),
  -- Instance parameters
  ('p-floor-i1', 'el-floor-0', 'Area', 'instance', '144', 144, 'm²', 'double', 1),
  ('p-floor-i2', 'el-floor-0', 'Perimeter', 'instance', '48', 48, 'm', 'double', 1),
  ('p-wall-i1', 'el-wall-n', 'Unconnected Height', 'instance', '3200', 3200, 'mm', 'double', 1),
  ('p-wall-i2', 'el-wall-n', 'Length', 'instance', '12000', 12000, 'mm', 'double', 1),
  ('p-wall-i3', 'el-wall-s', 'Unconnected Height', 'instance', '3200', 3200, 'mm', 'double', 1),
  ('p-wall-i4', 'el-wall-s', 'Length', 'instance', '12000', 12000, 'mm', 'double', 1),
  ('p-wall-i5', 'el-wall-e', 'Unconnected Height', 'instance', '3200', 3200, 'mm', 'double', 1),
  ('p-wall-i6', 'el-wall-w', 'Unconnected Height', 'instance', '3200', 3200, 'mm', 'double', 1),
  ('p-col-i1', 'el-col-a', 'Mark', 'instance', 'C1', NULL, NULL, 'string', 0),
  ('p-col-i2', 'el-col-b', 'Mark', 'instance', 'C2', NULL, NULL, 'string', 0),
  ('p-door-i1', 'el-door-1', 'Mark', 'instance', 'D-01', NULL, NULL, 'string', 0),
  ('p-door-i2', 'el-door-1', 'Head Height', 'instance', '2134', 2134, 'mm', 'double', 1);

INSERT INTO element_materials VALUES
  ('el-floor-0', 'mat-conc', 'structure'),
  ('el-wall-n', 'mat-gypsum', 'finish'),
  ('el-wall-s', 'mat-gypsum', 'finish'),
  ('el-wall-e', 'mat-gypsum', 'finish'),
  ('el-wall-w', 'mat-gypsum', 'finish'),
  ('el-col-a', 'mat-conc', 'structure'),
  ('el-col-b', 'mat-conc', 'structure'),
  ('el-door-1', 'mat-wood', 'finish');
`
