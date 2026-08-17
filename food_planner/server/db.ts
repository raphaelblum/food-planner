import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { CATEGORIES_KEY, DEFAULT_CATEGORIES, SEPARATOR } from "./categories.ts";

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
  // The one row that isn't a number: the way through the store (WF-005), which
  // `categories.ts` reads and the shopping list groups by.
  [CATEGORIES_KEY]: DEFAULT_CATEGORIES.join(SEPARATOR),
};

/** The database, schema applied and seeded. Tests pass `":memory:"`. */
export function openDb(path = dbPath): DatabaseSync {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(readFileSync(join(here, "schema.sql"), "utf8"));
  migrate(db);
  seed(db);
  return db;
}

/**
 * Rebuilds a shopping_items where plan_id is still NOT NULL — the shape before
 * issue 11 made manual lines standing. The manual lines of the current plan
 * become plan-less and carry on; those of earlier plans belonged to finished
 * shopping trips and go. A rebuild because SQLite can't drop a NOT NULL, with
 * foreign keys off because dropping the old table would otherwise cascade into
 * shopping_item_sources.
 */
function migrate(db: DatabaseSync): void {
  // NOTNULL is an SQLite keyword, so the pragma column needs its quotes and
  // the alias a name of its own.
  const planId = db
    .prepare(`SELECT "notnull" AS required FROM pragma_table_info('shopping_items') WHERE name = 'plan_id'`)
    .get() as { required: number } | undefined;
  if (!planId || planId.required === 0) return;

  db.exec("PRAGMA foreign_keys = OFF");
  db.exec(`
    BEGIN;
    DELETE FROM shopping_items
     WHERE manual_text IS NOT NULL
       AND plan_id <> (SELECT id FROM plans ORDER BY created_at DESC, id DESC LIMIT 1);
    CREATE TABLE shopping_items_next (
      id            INTEGER PRIMARY KEY,
      plan_id       INTEGER REFERENCES plans(id) ON DELETE CASCADE,
      ingredient_id INTEGER REFERENCES ingredients(id),
      manual_text   TEXT,
      amount        REAL,
      unit_id       INTEGER REFERENCES units(id),
      count         INTEGER NOT NULL DEFAULT 1,
      checked       INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0, 1)),
      struck        INTEGER NOT NULL DEFAULT 0 CHECK (struck IN (0, 1)),
      position      INTEGER NOT NULL DEFAULT 0,
      CHECK ((ingredient_id IS NULL) <> (manual_text IS NULL)),
      CHECK ((manual_text IS NULL) = (plan_id IS NOT NULL))
    );
    INSERT INTO shopping_items_next
    SELECT id,
           CASE WHEN manual_text IS NULL THEN plan_id END,
           ingredient_id, manual_text, amount, unit_id, "count",
           checked, struck, position
      FROM shopping_items;
    DROP TABLE shopping_items;
    ALTER TABLE shopping_items_next RENAME TO shopping_items;
    CREATE INDEX IF NOT EXISTS idx_shopping_items_plan ON shopping_items(plan_id);
    COMMIT;
  `);
  db.exec("PRAGMA foreign_keys = ON");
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

/**
 * The thresholds and rotation numbers, as numbers rather than stored strings.
 * Rows that aren't numbers belong to a reader of their own — the store order to
 * `listCategories` — so they are left out instead of arriving as `NaN`.
 */
export function readSettings(db: DatabaseSync): Record<string, number> {
  return Object.fromEntries(
    db
      .prepare("SELECT key, value FROM settings")
      .all()
      .map((row) => [row.key, Number(row.value)])
      .filter(([, value]) => Number.isFinite(value)),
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
