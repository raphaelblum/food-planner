import { DatabaseSync } from "node:sqlite";
import { readFileSync, mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

// Als Home-Assistant-App liegt die Datenbank in /data, weil nur dieser Pfad
// die Add-on-Updates überlebt und in den HA-Backups landet (WF-001).
const dbPath =
  process.env.FOOD_PLANNER_DB ??
  (process.env.NODE_ENV === "production"
    ? "/data/food-planner.db"
    : join(here, "..", "data", "dev.db"));

/** Startliste der SPEC; die Reihenfolge steuert das Einheiten-Dropdown. */
const UNITS = [
  "g", "kg", "ml", "l", "Stück", "Dose",
  "Packung", "Glas", "Bund", "EL", "TL", "Prise",
];

/** Startwerte der SPEC, hier damit sie ohne Code-Änderung anpassbar sind. */
const SETTINGS: Record<string, string> = {
  active_quick_max: "25",
  active_medium_max: "45",
  total_quick_max: "30",
  total_medium_max: "60",
  rotation_lock_weeks: "2",
  rotation_weight_cap: "12",
  rotation_never_cooked_weeks: "4",
};

export function openDb(): DatabaseSync {
  mkdirSync(dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec(readFileSync(join(here, "schema.sql"), "utf8"));
  seed(db);
  return db;
}

/** Legt an, was fehlt, und lässt Bestehendes in Ruhe — läuft bei jedem Start. */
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
