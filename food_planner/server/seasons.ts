// Seasons: named switches that are thrown by hand and steer the draw
// (SPEC "Saison"). Everything the rest of the app asks about them lives here —
// above all which seasons a recipe carries, because that is one rule reading
// three tables and it has to read the same everywhere.
import type { DatabaseSync } from "node:sqlite";
import { httpMessage } from "./http.ts";

/** A season as the year view shows it, months and all. */
export interface Season {
  id: number;
  name: string;
  active: boolean;
  /** Both null: a pure hand switch that never suggests anything. */
  monthFrom: number | null;
  monthTo: number | null;
  /** The season year for which "not this year" was said, or null. */
  declinedYear: number | null;
  /** What the months ask for right now — the app never switches by itself. */
  due: Due;
}

/** Which way the months ask, or null when they have nothing to ask. */
export type Due = "on" | "off" | null;

/** A season as it stands at a recipe: enough to name it and to dim it when off. */
export interface RecipeSeason {
  id: number;
  name: string;
  active: boolean;
}

/** The two directions in which a recipe may depart from its ingredients. */
export type OverrideMode = "remove" | "add";

/** The stored row, where the switch is a 0 or a 1. */
interface SeasonRow extends Omit<Season, "active" | "due"> {
  active: number;
}

/** A season as stored: everything but what its months ask for right now. */
type Stored = Omit<Season, "due">;

// ---- Reading ----

/**
 * Every season with what its months ask for. `now` comes in rather than being
 * read here, so that what is due is testable — same as in `draw.ts` and
 * `plan.ts`.
 */
export function listSeasons(db: DatabaseSync, now: Date): Season[] {
  return readSeasons(db).map((season) => ({ ...season, due: dueOf(season, now) }));
}

/**
 * The effective season set of every recipe that has one: inherited from its
 * ingredients, minus what the recipe drops, plus what it adds (SPEC "wirksame
 * Saison-Menge"). This is the one place that rule stands — the draw and the
 * display ask here instead of reading the three tables again, which is the only
 * way they can agree. A recipe with an empty set is not in the map.
 */
export function effectiveSeasons(db: DatabaseSync): Map<number, RecipeSeason[]> {
  const overrides = readOverrides(db);
  const sets = new Map<number, Set<number>>();
  const setOf = (recipeId: number): Set<number> => {
    const set = sets.get(recipeId) ?? new Set<number>();
    sets.set(recipeId, set);
    return set;
  };

  for (const pair of inheritedPairs(db)) setOf(pair.recipeId).add(pair.seasonId);
  // Dropping what nothing brought is nothing, not an addition: the recipe keeps
  // its "not this one" even after the ingredient has lost its season (issue 07).
  for (const dropped of overrides.filter((override) => override.mode === "remove")) {
    sets.get(dropped.recipeId)?.delete(dropped.seasonId);
  }
  for (const added of overrides.filter((override) => override.mode === "add")) {
    setOf(added.recipeId).add(added.seasonId);
  }

  // Named through the season list, so a recipe names its seasons in the order of
  // the year — the same one the year view shows.
  const seasons = readSeasons(db);
  const carried = new Map<number, RecipeSeason[]>();
  for (const [recipeId, ids] of sets) {
    const named = seasons
      .filter((season) => ids.has(season.id))
      .map(({ id, name, active }) => ({ id, name, active }));
    if (named.length > 0) carried.set(recipeId, named);
  }
  return carried;
}

/**
 * The seasons as stored, earliest period first — the year view is read like a
 * calendar, and a season without months has no bar to sort into, so it goes
 * last.
 */
function readSeasons(db: DatabaseSync): Stored[] {
  const rows = db
    .prepare(
      `SELECT id, name, active,
              month_from    AS monthFrom,
              month_to      AS monthTo,
              declined_year AS declinedYear
         FROM seasons
        ORDER BY month_from IS NULL, month_from, month_to, name`,
    )
    .all() as unknown as SeasonRow[];
  return rows.map((row) => ({ ...row, active: row.active === 1 }));
}

/** What the ingredients bring in: one pair per recipe and seasonal ingredient. */
function inheritedPairs(db: DatabaseSync): { recipeId: number; seasonId: number }[] {
  return db
    .prepare(
      `SELECT ri.recipe_id AS recipeId, ins.season_id AS seasonId
         FROM recipe_ingredients ri
         JOIN ingredient_seasons ins ON ins.ingredient_id = ri.ingredient_id`,
    )
    .all() as unknown as { recipeId: number; seasonId: number }[];
}

function readOverrides(
  db: DatabaseSync,
): { recipeId: number; seasonId: number; mode: OverrideMode }[] {
  return db
    .prepare(
      `SELECT recipe_id AS recipeId, season_id AS seasonId, mode FROM recipe_season_overrides`,
    )
    .all() as unknown as { recipeId: number; seasonId: number; mode: OverrideMode }[];
}

// ---- What is due ----

/**
 * What the months ask of a season right now (SPEC "Aktivierung und
 * Vorschlag"): to be switched on while the month is inside the period, and to
 * be switched off while it is outside — without that second direction the
 * apricot season would stay on until next July. A season without months asks
 * nothing; it is a pure hand switch.
 */
function dueOf(season: Stored, now: Date): Due {
  // A season without months is a pure hand switch and asks nothing, which is a
  // different thing from a month lying outside a period.
  if (season.monthFrom === null || season.monthTo === null) return null;
  const year = openSeasonYear(season, now);
  if (season.active) return year === null ? "off" : null;
  // "Heuer nicht" holds for one season year, not forever.
  return year !== null && season.declinedYear !== year ? "on" : null;
}

/**
 * The season year the running month belongs to, or null when it lies outside
 * the period — and for a season without months, which has no season year at
 * all. This is the one question three things ask: what is due, what a decline
 * is a word about, and whether switching off is one.
 */
function openSeasonYear(season: Stored, now: Date): number | null {
  const { monthFrom, monthTo } = season;
  if (monthFrom === null || monthTo === null) return null;
  if (!covers(monthFrom, monthTo, month(now))) return null;
  return seasonYear(monthFrom, monthTo, now);
}

/**
 * The year of the season this month belongs to: the calendar year the period
 * begins in (SPEC "Als Saison-Jahr gilt dann das Kalenderjahr, in dem der
 * Zeitraum beginnt"). Only a period across the turn of the year makes that
 * anything other than the current year — in January, Kraut belongs to the
 * season that began last September.
 */
function seasonYear(from: number, to: number, now: Date): number {
  const wrapping = from > to;
  return wrapping && month(now) <= to ? now.getUTCFullYear() - 1 : now.getUTCFullYear();
}

/**
 * Whether the month lies inside the period. `from > to` is a period across the
 * turn of the year (Kraut, September to February), which then runs out of the
 * year rather than through it.
 */
function covers(from: number, to: number, month: number): boolean {
  return from <= to ? month >= from && month <= to : month >= from || month <= to;
}

/** The month as the seasons count it: 1 to 12, and UTC as everywhere else. */
function month(now: Date): number {
  return now.getUTCMonth() + 1;
}

// ---- Writing ----

/**
 * Throws the switch — the only thing that decides what applies, on the first
 * day of April as on any other (SPEC "Geschaltet wird ausschließlich von
 * Hand").
 *
 * Switching on drops the declined year: whoever says yes this year has taken
 * the "not this year" back, and next year the app asks again. Switching off
 * **inside** the period sets it, because that is the same word as "Heuer
 * nicht" — being asked again next week after switching off on purpose would be
 * the app contradicting whoever threw the switch. Switching off **outside** the
 * period is something else entirely: it is the "ausschalten" suggestion being
 * obeyed, and it says nothing about next year.
 */
export function setSeasonActive(
  db: DatabaseSync,
  id: number,
  active: boolean,
  now: Date,
): void {
  const season = needSeason(db, id);
  if (active) {
    db.prepare("UPDATE seasons SET active = 1, declined_year = NULL WHERE id = ?").run(id);
    return;
  }
  // COALESCE rather than a plain write: outside the period there is nothing to
  // set, and a decline already standing is not to be cleared either.
  db.prepare(
    "UPDATE seasons SET active = 0, declined_year = COALESCE(?, declined_year) WHERE id = ?",
  ).run(openSeasonYear(season, now), id);
}

/**
 * "Heuer nicht": the question rests for this season year without the season
 * being switched on (SPEC "Ablehnen gilt für ein Saison-Jahr"). Only an open
 * question can be answered — a season that is already on, one whose month has
 * not come, and one without months at all are asking nothing.
 */
export function declineSeason(db: DatabaseSync, id: number, now: Date): void {
  const season = needSeason(db, id);
  const year = openSeasonYear(season, now);
  if (year === null || season.active) {
    throw httpMessage(409, `season ${id} is not asking to be switched on`);
  }
  db.prepare("UPDATE seasons SET declined_year = ? WHERE id = ?").run(year, id);
}

/**
 * Files an ingredient under its season (SPEC "Saisonalität hängt an der
 * Zutat"). At most one, so a second season replaces the first — which is what
 * the dropdown of the assignment table does anyway.
 */
export function setIngredientSeason(
  db: DatabaseSync,
  ingredientId: number,
  seasonId: number,
): void {
  needIngredient(db, ingredientId);
  needSeason(db, seasonId);
  db.prepare(
    `INSERT INTO ingredient_seasons (ingredient_id, season_id) VALUES (?, ?)
     ON CONFLICT(ingredient_id) DO UPDATE SET season_id = excluded.season_id`,
  ).run(ingredientId, seasonId);
}

/** "keine" in the dropdown: the ingredient is to be had all year again. */
export function clearIngredientSeason(db: DatabaseSync, ingredientId: number): void {
  needIngredient(db, ingredientId);
  db.prepare("DELETE FROM ingredient_seasons WHERE ingredient_id = ?").run(ingredientId);
}

/**
 * Where a recipe departs from what its ingredients bring: `remove` drops an
 * inherited season, `add` brings one that no ingredient carries. One direction
 * per recipe and season, so setting the other one replaces it.
 */
export function setRecipeSeason(
  db: DatabaseSync,
  recipeId: number,
  seasonId: number,
  mode: OverrideMode,
): void {
  needRecipe(db, recipeId);
  needSeason(db, seasonId);
  db.prepare(
    `INSERT INTO recipe_season_overrides (recipe_id, season_id, mode) VALUES (?, ?, ?)
     ON CONFLICT(recipe_id, season_id) DO UPDATE SET mode = excluded.mode`,
  ).run(recipeId, seasonId, mode);
}

/** Back to plain inheriting: the recipe departs from its ingredients no more. */
export function clearRecipeSeason(db: DatabaseSync, recipeId: number, seasonId: number): void {
  needRecipe(db, recipeId);
  needSeason(db, seasonId);
  db.prepare("DELETE FROM recipe_season_overrides WHERE recipe_id = ? AND season_id = ?").run(
    recipeId,
    seasonId,
  );
}

/** The stored season, or a 404 — its months are what the writers judge by. */
function needSeason(db: DatabaseSync, id: number): Stored {
  const row = db
    .prepare(
      `SELECT id, name, active,
              month_from    AS monthFrom,
              month_to      AS monthTo,
              declined_year AS declinedYear
         FROM seasons WHERE id = ?`,
    )
    .get(id) as unknown as SeasonRow | undefined;
  if (!row) throw httpMessage(404, `unknown season ${id}`);
  return { ...row, active: row.active === 1 };
}

function needIngredient(db: DatabaseSync, id: number): void {
  if (!db.prepare("SELECT id FROM ingredients WHERE id = ?").get(id)) {
    throw httpMessage(404, `unknown ingredient ${id}`);
  }
}

function needRecipe(db: DatabaseSync, id: number): void {
  if (!db.prepare("SELECT id FROM recipes WHERE id = ?").get(id)) {
    throw httpMessage(404, `unknown recipe ${id}`);
  }
}
