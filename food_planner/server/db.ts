import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

// As a Home Assistant app, the database lives in /data because only that
// path survives add-on updates and ends up in HA backups (WF-001).
const dbPath =
  process.env.FOOD_PLANNER_DB ??
  (process.env.NODE_ENV === "production"
    ? "/data/food-planner.db"
    : join(here, "..", "data", "dev.db"));

/** Starting list from the SPEC; the order drives the unit dropdown. */
const UNITS = [
  "g", "kg", "ml", "l", "Stück", "Dose",
  "Packung", "Glas", "Bund", "EL", "TL", "Prise",
];

/** Starting values from the SPEC, kept here so they're adjustable without a code change. */
const SETTINGS: Record<string, string> = {
  active_quick_max: "25",
  active_medium_max: "45",
  total_quick_max: "30",
  total_medium_max: "60",
  rotation_lock_weeks: "2",
  rotation_weight_cap: "12",
  rotation_never_cooked_weeks: "4",
};

export interface Unit {
  id: number;
  name: string;
}

export function listUnits(db: DatabaseSync): Unit[] {
  return db
    .prepare("SELECT id, name FROM units ORDER BY position")
    .all() as unknown as Unit[];
}

/**
 * Looks up the unit or appends it to the list. The list is a maintained
 * selection (SPEC), so this is deliberately the only way it grows: an import
 * that meets "Stängel" adds it once instead of dropping the amount.
 */
export function ensureUnit(db: DatabaseSync, name: string): number {
  const clean = name.trim();
  const found = db.prepare("SELECT id FROM units WHERE lower(name) = lower(?)").get(clean) as
    | { id: number }
    | undefined;
  if (found) return found.id;

  const { next } = db
    .prepare("SELECT COALESCE(MAX(position), 0) + 1 AS next FROM units")
    .get() as { next: number };
  const res = db.prepare("INSERT INTO units (name, position) VALUES (?, ?)").run(clean, next);
  return Number(res.lastInsertRowid);
}

/** The database, schema applied and seeded. Tests pass `":memory:"`. */
export function openDb(path = dbPath): DatabaseSync {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(readFileSync(join(here, "schema.sql"), "utf8"));
  seed(db);
  return db;
}

/** All or nothing: a write that spans several tables leaves none half-written. */
export function inTransaction<T>(db: DatabaseSync, fn: () => T): T {
  db.exec("BEGIN");
  try {
    const out = fn();
    db.exec("COMMIT");
    return out;
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

/** The thresholds and rotation numbers, as numbers rather than stored strings. */
export function readSettings(db: DatabaseSync): Record<string, number> {
  return Object.fromEntries(
    db
      .prepare("SELECT key, value FROM settings")
      .all()
      .map((row) => [row.key, Number(row.value)]),
  );
}

/** Creates what's missing and leaves existing rows alone — runs on every start. */
function seed(db: DatabaseSync): void {
  const unit = db.prepare(
    "INSERT INTO units (name, position) VALUES (?, ?) ON CONFLICT(name) DO NOTHING",
  );
  UNITS.forEach((name, i) => unit.run(name, i));

  const setting = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO NOTHING",
  );
  for (const [key, value] of Object.entries(SETTINGS)) setting.run(key, value);
}

export { dbPath };
