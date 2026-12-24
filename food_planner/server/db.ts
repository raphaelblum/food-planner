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

/**
 * The Austrian open-field calendar from WF-009, as SPEC "Seed-Saisons" lists
 * it: name, first and last month. They arrive switched off — the switch is the
 * only truth about what applies, on the first day as on any other. Kraut is the
 * one range that crosses the turn of the year, and the one cut for the kitchen
 * rather than the field: as stored produce it is around almost all year, so it
 * earns its keep as autumn and winter cooking.
 */
const SEASONS: [name: string, from: number, to: number][] = [
  ["Bärlauchsaison", 3, 5],
  ["Spargelsaison", 4, 6],
  ["Erdbeersaison", 5, 7],
  ["Kirschensaison", 5, 7],
  ["Schwammerlsaison", 6, 10],
  ["Marillensaison", 7, 8],
  ["Zwetschkensaison", 7, 9],
  ["Paradeisersaison", 7, 10],
  ["Paprikasaison", 7, 10],
  ["Kürbissaison", 8, 11],
  ["Kraut- und Kohlsaison", 9, 2],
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
  // A seasonal recipe's weight is multiplied by this (WF-008); 1 turns the
  // boost off without a code change.
  rotation_season_boost: "2",
  // The one row that isn't a number: the way through the store (WF-005), which
  // `categories.ts` reads and the shopping list groups by.
  [CATEGORIES_KEY]: DEFAULT_CATEGORIES.join(SEPARATOR),
};

/** The database, schema applied and seeded. Tests pass `":memory:"`. */
export function openDb(path = dbPath): DatabaseSync {
  mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  // SQLite's own lower() stops at ASCII, so „Öl" and „öl" would be two
  // ingredients and neither would find the other's shelf.
  db.function("fold", { deterministic: true }, (text) =>
    typeof text === "string" ? text.toLowerCase() : text,
  );
  db.exec(readFileSync(join(here, "schema.sql"), "utf8"));
  migrate(db);
  seed(db);
  return db;
}

/** Brings a database written by an earlier version up to the schema. */
function migrate(db: DatabaseSync): void {
  migrateStandingManualLines(db);
  migrateDishLink(db);
  migrateSentToBring(db);
  migrateDone(db);
}

/** Adds `done` to the dishes of a plan, the mark of what has been eaten. */
function migrateDone(db: DatabaseSync): void {
  for (const table of ["plan_items", "plan_dishes"]) {
    const found = db
      .prepare("SELECT 1 FROM pragma_table_info(?) WHERE name = 'done'")
      .get(table);
    if (!found) {
      db.exec(
        `ALTER TABLE ${table} ADD COLUMN done INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))`,
      );
    }
  }
}

/** Adds shopping_items.sent, the mark of a line handed over to Bring. */
function migrateSentToBring(db: DatabaseSync): void {
  const found = db
    .prepare("SELECT 1 FROM pragma_table_info('shopping_items') WHERE name = 'sent'")
    .get();
  if (!found) {
    db.exec(
      "ALTER TABLE shopping_items ADD COLUMN sent INTEGER NOT NULL DEFAULT 0 CHECK (sent IN (0, 1))",
    );
  }
}

/**
 * Adds plan_dishes.link: `CREATE TABLE IF NOT EXISTS` leaves a table that is
 * already there alone, so a column added later has to be added here.
 */
function migrateDishLink(db: DatabaseSync): void {
  const found = db
    .prepare("SELECT 1 FROM pragma_table_info('plan_dishes') WHERE name = 'link'")
    .get();
  if (!found) db.exec("ALTER TABLE plan_dishes ADD COLUMN link TEXT");
}

/**
 * Rebuilds a shopping_items where plan_id is still NOT NULL — the shape before
 * issue 11 made manual lines standing. The manual lines of the current plan
 * become plan-less and carry on; those of earlier plans belonged to finished
 * shopping trips and go. A rebuild because SQLite can't drop a NOT NULL, with
 * foreign keys off because dropping the old table would otherwise cascade into
 * shopping_item_sources.
 */
function migrateStandingManualLines(db: DatabaseSync): void {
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

/** The last id given out; a burst of rows runs ahead of the clock. */
let lastFreshId = 0;

/**
 * An id that was never handed out before. SQLite gives the ids of deleted rows
 * out again, and replacing a plan deletes all of its rows: a phone that still
 * shows the old plan would then tick whatever dish took over the id. Counted
 * from the clock, an old id stays unknown for good.
 */
export function freshId(
  db: DatabaseSync,
  table: "plan_items" | "plan_dishes" | "shopping_items",
): number {
  const { last } = db.prepare(`SELECT COALESCE(MAX(id), 0) AS last FROM ${table}`).get() as {
    last: number;
  };
  lastFreshId = Math.max(last + 1, lastFreshId + 1, Date.now());
  return lastFreshId;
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

  // DO NOTHING and not an update: a season the user has switched on, or whose
  // months they have moved, must survive the next start.
  const season = db.prepare(
    `INSERT INTO seasons (name, month_from, month_to) VALUES (?, ?, ?)
     ON CONFLICT(name) DO NOTHING`,
  );
  for (const [name, from, to] of SEASONS) season.run(name, from, to);
}

export { dbPath };
