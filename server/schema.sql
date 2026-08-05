-- Schema für den Food Planner. Umsetzung von SPEC.md; die Kommentare hier
-- nennen nur, was die Spalte allein nicht verrät.

PRAGMA foreign_keys = ON;

-- Zentral definierte, änderbare Werte: Zeit-Schwellwerte (SPEC „Zeit-Kategorien")
-- und die Stellschrauben der Rotation (WF-004).
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Feste Auswahlliste, erweiterbar über eine Verwaltungsansicht.
CREATE TABLE IF NOT EXISTS units (
  id       INTEGER PRIMARY KEY,
  name     TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL DEFAULT 0
);

-- Zutaten sind Entitäten, damit „Tomate" über alle Rezepte dieselbe ist.
-- category ist die Supermarkt-Kategorie und sortiert die Einkaufsliste.
CREATE TABLE IF NOT EXISTS ingredients (
  id       INTEGER PRIMARY KEY,
  name     TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'Sonstiges'
);

CREATE TABLE IF NOT EXISTS recipes (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  type       TEXT NOT NULL CHECK (type IN ('hauptgericht', 'fruehstueck')),
  -- fix pro Rezept, es wird nie skaliert
  servings   INTEGER NOT NULL CHECK (servings >= 1),
  active_min INTEGER NOT NULL CHECK (active_min > 0),
  total_min  INTEGER NOT NULL CHECK (total_min >= active_min),
  link       TEXT,
  notes      TEXT,
  -- archiviert = raus aus Rotation und Liste, aber weiter referenzierbar
  archived   INTEGER NOT NULL DEFAULT 0 CHECK (archived IN (0, 1)),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS recipe_ingredients (
  id            INTEGER PRIMARY KEY,
  recipe_id     INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
  amount        REAL NOT NULL CHECK (amount > 0),
  unit_id       INTEGER NOT NULL REFERENCES units(id),
  position      INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_recipe_ingredients_recipe
  ON recipe_ingredients(recipe_id);

-- Ein Plan je Kalenderwoche. Erneutes Übernehmen ersetzt ihn, und weil
-- plan_items, cook_events und shopping_items daran hängen, nimmt das Löschen
-- die Koch-Events derselben Woche automatisch zurück.
CREATE TABLE IF NOT EXISTS plans (
  id         INTEGER PRIMARY KEY,
  week       TEXT NOT NULL UNIQUE, -- ISO-Woche, z. B. '2026-W32'
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plan_items (
  id        INTEGER PRIMARY KEY,
  plan_id   INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id),
  slot_type TEXT NOT NULL CHECK (slot_type IN ('hauptgericht', 'fruehstueck')),
  position  INTEGER NOT NULL DEFAULT 0
);

-- Grundlage der Rotation: Gewicht = (Wochen seit letztem Kochen)².
CREATE TABLE IF NOT EXISTS cook_events (
  id        INTEGER PRIMARY KEY,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id),
  week      TEXT NOT NULL,
  plan_id   INTEGER REFERENCES plans(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cook_events_recipe ON cook_events(recipe_id, week);

-- Eine Zeile je Position. count ist der Multiplikator aus dem Zählen
-- identischer Positionen — Mengen werden nie summiert oder umgerechnet.
-- Entweder ingredient_id (aus einem Rezept) oder manual_text („Klopapier").
CREATE TABLE IF NOT EXISTS shopping_items (
  id            INTEGER PRIMARY KEY,
  plan_id       INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  ingredient_id INTEGER REFERENCES ingredients(id),
  manual_text   TEXT,
  amount        REAL,
  unit_id       INTEGER REFERENCES units(id),
  count         INTEGER NOT NULL DEFAULT 1,
  checked       INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0, 1)),
  struck        INTEGER NOT NULL DEFAULT 0 CHECK (struck IN (0, 1)),
  position      INTEGER NOT NULL DEFAULT 0,
  CHECK ((ingredient_id IS NULL) <> (manual_text IS NULL))
);

CREATE INDEX IF NOT EXISTS idx_shopping_items_plan ON shopping_items(plan_id);

-- Herkunft einer Position („aus: Kürbisrisotto"), aufklappbar hinter dem ⋯-Menü.
CREATE TABLE IF NOT EXISTS shopping_item_sources (
  id               INTEGER PRIMARY KEY,
  shopping_item_id INTEGER NOT NULL REFERENCES shopping_items(id) ON DELETE CASCADE,
  recipe_id        INTEGER NOT NULL REFERENCES recipes(id)
);

CREATE INDEX IF NOT EXISTS idx_shopping_item_sources_item
  ON shopping_item_sources(shopping_item_id);
