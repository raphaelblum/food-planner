-- Schema for the Food Planner. Implements SPEC.md; the comments here only
-- state what the column alone doesn't reveal.

PRAGMA foreign_keys = ON;

-- Centrally defined, adjustable values: time thresholds (SPEC "time
-- categories") and the rotation knobs (WF-004).
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

-- Fixed selection list, extendable via a management view.
CREATE TABLE IF NOT EXISTS units (
  id       INTEGER PRIMARY KEY,
  name     TEXT NOT NULL UNIQUE,
  position INTEGER NOT NULL DEFAULT 0
);

-- Ingredients are entities so "Tomate" is the same one across all recipes.
-- category is the supermarket category and sorts the shopping list.
CREATE TABLE IF NOT EXISTS ingredients (
  id       INTEGER PRIMARY KEY,
  name     TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL DEFAULT 'Sonstiges'
);

-- Ingredients that never go on the shopping list: always at home (Wasser) or
-- never eaten (Koriander). They stay in the recipes; only the list leaves them
-- out, and it does so when it is read, so taking one back brings its lines
-- back with their ticks. A table of its own rather than a column, like
-- ingredient_seasons — an existing database gets it without a migration.
CREATE TABLE IF NOT EXISTS ingredient_never_buy (
  ingredient_id INTEGER PRIMARY KEY REFERENCES ingredients(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS recipes (
  id         INTEGER PRIMARY KEY,
  name       TEXT NOT NULL UNIQUE,
  type       TEXT NOT NULL CHECK (type IN ('main', 'breakfast')),
  -- fixed per recipe, it is never scaled
  servings   INTEGER NOT NULL CHECK (servings >= 1),
  active_min INTEGER NOT NULL CHECK (active_min > 0),
  total_min  INTEGER NOT NULL CHECK (total_min >= active_min),
  link       TEXT,
  notes      TEXT,
  -- archived = out of rotation and the list, but still referenceable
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

-- One plan per calendar week. Re-applying replaces it, and because
-- plan_items, cook_events, and shopping_items hang off it, deleting it
-- automatically reverts the cook events of that same week.
CREATE TABLE IF NOT EXISTS plans (
  id         INTEGER PRIMARY KEY,
  week       TEXT NOT NULL UNIQUE, -- ISO week, e.g. '2026-W32'
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS plan_items (
  id        INTEGER PRIMARY KEY,
  plan_id   INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id),
  slot_type TEXT NOT NULL CHECK (slot_type IN ('main', 'breakfast')),
  position  INTEGER NOT NULL DEFAULT 0,
  -- Already on the table this week. A note for whoever opens the fridge next;
  -- the rotation counts the dish as cooked since the plan was applied, ticked
  -- or not. Added after the table, so `migrate` adds it to older databases.
  done      INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
);

-- Basis of the rotation: weight = (weeks since last cooked)².
CREATE TABLE IF NOT EXISTS cook_events (
  id        INTEGER PRIMARY KEY,
  recipe_id INTEGER NOT NULL REFERENCES recipes(id),
  week      TEXT NOT NULL,
  plan_id   INTEGER REFERENCES plans(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_cook_events_recipe ON cook_events(recipe_id, week);

-- One row per line item. count is the multiplier from counting identical
-- line items — amounts are never summed or converted.
-- Either ingredient_id (from a recipe) or manual_text ("Klopapier"). A manual
-- line belongs to no plan: it is a standing errand that survives handover and
-- replacement until it is bought or struck (issue 11) — the second CHECK is
-- that rule.
CREATE TABLE IF NOT EXISTS shopping_items (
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
  -- Handed over to Bring (bring.ts). Added after the table, so `migrate` adds
  -- it to databases that predate it.
  sent          INTEGER NOT NULL DEFAULT 0 CHECK (sent IN (0, 1)),
  CHECK ((ingredient_id IS NULL) <> (manual_text IS NULL)),
  CHECK ((manual_text IS NULL) = (plan_id IS NOT NULL))
);

CREATE INDEX IF NOT EXISTS idx_shopping_items_plan ON shopping_items(plan_id);

-- Origin of a line item ("from: Kürbisrisotto"), expandable behind the ⋯ menu.
CREATE TABLE IF NOT EXISTS shopping_item_sources (
  id               INTEGER PRIMARY KEY,
  shopping_item_id INTEGER NOT NULL REFERENCES shopping_items(id) ON DELETE CASCADE,
  recipe_id        INTEGER NOT NULL REFERENCES recipes(id)
);

CREATE INDEX IF NOT EXISTS idx_shopping_item_sources_item
  ON shopping_item_sources(shopping_item_id);

-- ---- Saison (SPEC "Saison") ----

-- A named, hand-thrown switch. The months are a suggestion only: they colour
-- the year view and decide when the app asks, they never switch anything.
-- month_from > month_to means the range crosses the turn of the year
-- (Kraut, September-February); the season year is then the year it begins in.
-- declined_year carries a year rather than a flag, so that "not this year"
-- doesn't mean "never again".
CREATE TABLE IF NOT EXISTS seasons (
  id            INTEGER PRIMARY KEY,
  name          TEXT NOT NULL UNIQUE,
  active        INTEGER NOT NULL DEFAULT 0 CHECK (active IN (0, 1)),
  month_from    INTEGER CHECK (month_from BETWEEN 1 AND 12),
  month_to      INTEGER CHECK (month_to BETWEEN 1 AND 12),
  declined_year INTEGER,
  -- Half a range would suggest at a month nobody named.
  CHECK ((month_from IS NULL) = (month_to IS NULL))
);

-- Seasonality hangs on the ingredient, and on at most one season per
-- ingredient — which is what the primary key says.
CREATE TABLE IF NOT EXISTS ingredient_seasons (
  ingredient_id INTEGER PRIMARY KEY REFERENCES ingredients(id) ON DELETE CASCADE,
  season_id     INTEGER NOT NULL REFERENCES seasons(id) ON DELETE CASCADE
);

-- Where a recipe departs from what its ingredients bring: 'remove' drops an
-- inherited season (canned pumpkin is a year-round thing), 'add' brings one no
-- ingredient carries (Raclette belongs to winter). One row per recipe and
-- season, so it can't be both.
CREATE TABLE IF NOT EXISTS recipe_season_overrides (
  recipe_id INTEGER NOT NULL REFERENCES recipes(id) ON DELETE CASCADE,
  season_id INTEGER NOT NULL REFERENCES seasons(id) ON DELETE CASCADE,
  mode      TEXT NOT NULL CHECK (mode IN ('remove', 'add')),
  PRIMARY KEY (recipe_id, season_id)
);

-- ---- Eigene Gerichte ----

-- A dish of the plan that is no recipe ("Weißwurst", a frozen pizza): eaten
-- once, so it stays out of the recipe list and leaves no cook event — the
-- rotation never hears of it. It hangs off the plan and goes when the plan is
-- replaced, like everything else of that plan.
CREATE TABLE IF NOT EXISTS plan_dishes (
  id       INTEGER PRIMARY KEY,
  plan_id  INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
  name     TEXT NOT NULL,
  -- Where it is cooked from, when it came from a pasted Cookidoo link. Added
  -- after the table, so `migrate` adds it to databases that predate it.
  link     TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  -- Like plan_items.done, and added later like it.
  done     INTEGER NOT NULL DEFAULT 0 CHECK (done IN (0, 1))
);

-- What to buy for it, as structured as a recipe's line items: the shopping
-- list counts them together with the recipes' lines and files them by the
-- ingredient's category.
CREATE TABLE IF NOT EXISTS plan_dish_ingredients (
  id            INTEGER PRIMARY KEY,
  dish_id       INTEGER NOT NULL REFERENCES plan_dishes(id) ON DELETE CASCADE,
  ingredient_id INTEGER NOT NULL REFERENCES ingredients(id),
  amount        REAL NOT NULL CHECK (amount > 0),
  unit_id       INTEGER NOT NULL REFERENCES units(id),
  position      INTEGER NOT NULL DEFAULT 0
);

-- The "from: Weißwurst" of a line. A table of its own because
-- shopping_item_sources requires a recipe.
CREATE TABLE IF NOT EXISTS shopping_item_dish_sources (
  shopping_item_id INTEGER NOT NULL REFERENCES shopping_items(id) ON DELETE CASCADE,
  dish_id          INTEGER NOT NULL REFERENCES plan_dishes(id) ON DELETE CASCADE,
  PRIMARY KEY (shopping_item_id, dish_id)
);

-- ---- Jede Woche ----

-- What is bought every week whatever the plan says (Bananen, Joghurt). Every
-- applied plan writes these onto its own list as ordinary plan lines, so a
-- tick goes with the plan and the next one brings them back unticked. One row
-- per ingredient — more of it is a bigger amount, not a second row.
CREATE TABLE IF NOT EXISTS weekly_items (
  id            INTEGER PRIMARY KEY,
  ingredient_id INTEGER NOT NULL UNIQUE REFERENCES ingredients(id) ON DELETE CASCADE,
  amount        REAL NOT NULL CHECK (amount > 0),
  unit_id       INTEGER NOT NULL REFERENCES units(id)
);

-- The "from: Jede Woche" of a line, and the share a weekly item has in it:
-- taking the item off subtracts exactly this, even after its amount changed.
CREATE TABLE IF NOT EXISTS shopping_item_weekly_sources (
  shopping_item_id INTEGER NOT NULL REFERENCES shopping_items(id) ON DELETE CASCADE,
  weekly_item_id   INTEGER NOT NULL REFERENCES weekly_items(id) ON DELETE CASCADE,
  PRIMARY KEY (shopping_item_id, weekly_item_id)
);
