// What the schema and the seed promise about seasons: the eleven Austrian
// seasons arrive switched off, a hand-thrown switch survives the next start, and
// the shapes that would quietly break the rules (two seasons on one ingredient,
// half a month range) are refused by the database rather than by whoever writes
// the next query.
//
// Then the two rules that count in months and sets rather than in pixels, and
// that everything after this leans on: the effective season set of a recipe —
// inherited from its ingredients, minus what it drops, plus what it adds — and
// what the months ask for, in both directions and across the turn of the year.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { openDb, readSettings } from "./db.ts";
import { HttpError } from "./http.ts";
import { createRecipe, listIngredients, listRecipes } from "./recipes.ts";
import {
  clearIngredientSeason,
  clearRecipeSeason,
  declineSeason,
  effectiveSeasons,
  listSeasons,
  setIngredientSeason,
  setRecipeSeason,
  setSeasonActive,
  type Season,
} from "./seasons.ts";

// A month inside the asparagus season, the two that open and follow the apricot
// and Kraut ones, and the January that still belongs to the Kraut season of the
// year before.
const MAY = new Date("2026-05-15T10:00:00Z");
const SEPTEMBER = new Date("2026-09-15T10:00:00Z");
const OCTOBER = new Date("2026-10-15T10:00:00Z");
const JANUARY = new Date("2027-01-15T10:00:00Z");

function emptyDb(): DatabaseSync {
  return openDb(":memory:");
}

function seasonId(db: DatabaseSync, name: string): number {
  return (db.prepare("SELECT id FROM seasons WHERE name = ?").get(name) as { id: number }).id;
}

/** One season, read back the way the API hands it out. */
function season(db: DatabaseSync, name: string, now: Date): Season {
  return listSeasons(db, now).find((row) => row.name === name)!;
}

/** "Heuer nicht", which no route sets yet — that is issue 06. */
function decline(db: DatabaseSync, name: string, year: number): void {
  db.prepare("UPDATE seasons SET declined_year = ? WHERE name = ?").run(year, name);
}

/** What the API would answer with — an `HttpError` carries its text in the payload. */
function refusal(fn: () => unknown): string {
  try {
    fn();
  } catch (err) {
    if (err instanceof HttpError) return String((err.payload as { error?: string }).error);
    throw err;
  }
  throw new Error("kein Fehler geworfen");
}

/** The season an ingredient carries, as the assignment table reads it back. */
function assignedSeason(db: DatabaseSync, name: string): number | null {
  return listIngredients(db).find((row) => row.name === name)!.seasonId;
}

/** The effective season set of a recipe, by name. */
function seasonsOf(db: DatabaseSync, recipeId: number): string[] {
  return (effectiveSeasons(db).get(recipeId) ?? []).map((season) => season.name);
}

/** A recipe whose ingredients are all that matter here — a piece of each. */
function addRecipe(db: DatabaseSync, name: string, ingredients: string[]): number {
  const unitId = (db.prepare("SELECT id FROM units WHERE name = 'Stück'").get() as { id: number }).id;
  return createRecipe(db, {
    name,
    type: "main",
    servings: 4,
    activeMin: 20,
    totalMin: 25,
    ingredients: ingredients.map((ingredient) => ({ name: ingredient, amount: 1, unitId })),
  }).id;
}

function ingredientId(db: DatabaseSync, name: string): number {
  db.prepare("INSERT INTO ingredients (name) VALUES (?) ON CONFLICT(name) DO NOTHING").run(name);
  return (db.prepare("SELECT id FROM ingredients WHERE name = ?").get(name) as { id: number }).id;
}

test("seeds the eleven Austrian seasons, all switched off", () => {
  const db = emptyDb();
  const rows = db
    .prepare("SELECT name, active, month_from AS from_, month_to AS to_ FROM seasons ORDER BY name")
    .all() as unknown as { name: string; active: number; from_: number; to_: number }[];

  assert.equal(rows.length, 11);
  assert.ok(rows.every((row) => row.active === 0));
  // Every seed season carries its months; a range is what makes a suggestion
  // possible at all.
  assert.ok(rows.every((row) => row.from_ !== null && row.to_ !== null));
  assert.deepEqual(
    rows.map((row) => row.name).slice(0, 3),
    ["Bärlauchsaison", "Erdbeersaison", "Kirschensaison"],
  );
});

test("seeds Kraut as the one season that crosses the turn of the year", () => {
  const db = emptyDb();
  const kraut = db
    .prepare("SELECT month_from AS from_, month_to AS to_ FROM seasons WHERE name = ?")
    .get("Kraut- und Kohlsaison") as { from_: number; to_: number };
  // Field by field: node:sqlite hands back rows without a prototype, which a
  // deep-equal against a plain object trips over.
  assert.equal(kraut.from_, 9);
  assert.equal(kraut.to_, 2);

  const wrapping = db
    .prepare("SELECT COUNT(*) AS n FROM seasons WHERE month_from > month_to")
    .get() as { n: number };
  assert.equal(wrapping.n, 1);
});

test("brings the boost as an adjustable number, defaulting to 2", () => {
  const db = emptyDb();
  assert.equal(readSettings(db).rotation_season_boost, 2);
});

test("a second start neither duplicates a season nor undoes a thrown switch", () => {
  // A real file, not ":memory:" — every in-memory database is a fresh one, so
  // it could not tell a restart from a first start.
  const path = join(mkdtempSync(join(tmpdir(), "food-planner-seasons-")), "db.sqlite");
  const first = openDb(path);
  first.prepare("UPDATE seasons SET active = 1 WHERE name = ?").run("Spargelsaison");
  first.close();

  // Seeding is what a restart does; the same database has to survive it.
  const second = openDb(path);
  const count = second.prepare("SELECT COUNT(*) AS n FROM seasons").get() as { n: number };
  assert.equal(count.n, 11);
  const spargel = second
    .prepare("SELECT active FROM seasons WHERE name = ?")
    .get("Spargelsaison") as { active: number };
  assert.equal(spargel.active, 1, "the seed must not throw the switch back");
  second.close();
  rmSync(dirname(path), { recursive: true, force: true });
});

test("an ingredient cannot carry two seasons", () => {
  const db = emptyDb();
  const spargel = ingredientId(db, "Spargel");
  db.prepare("INSERT INTO ingredient_seasons (ingredient_id, season_id) VALUES (?, ?)").run(
    spargel,
    seasonId(db, "Spargelsaison"),
  );
  assert.throws(() =>
    db.prepare("INSERT INTO ingredient_seasons (ingredient_id, season_id) VALUES (?, ?)").run(
      spargel,
      seasonId(db, "Kürbissaison"),
    ),
  );
});

test("a month range is set on both ends or on neither", () => {
  const db = emptyDb();
  // No range at all: a hand switch that never suggests anything.
  db.prepare("INSERT INTO seasons (name) VALUES (?)").run("Winterküche");
  assert.throws(() =>
    db.prepare("INSERT INTO seasons (name, month_from) VALUES (?, ?)").run("Halb", 4),
  );
  assert.throws(() =>
    db.prepare("INSERT INTO seasons (name, month_from, month_to) VALUES (?, ?, ?)").run("Nullter", 0, 4),
  );
});

test("a recipe cannot both drop and add the same season", () => {
  const db = emptyDb();
  db.prepare(
    `INSERT INTO recipes (name, type, servings, active_min, total_min)
     VALUES ('Kürbissuppe', 'main', 4, 20, 30)`,
  ).run();
  const recipe = (db.prepare("SELECT id FROM recipes WHERE name = ?").get("Kürbissuppe") as { id: number }).id;
  const kuerbis = seasonId(db, "Kürbissaison");

  const override = db.prepare(
    "INSERT INTO recipe_season_overrides (recipe_id, season_id, mode) VALUES (?, ?, ?)",
  );
  override.run(recipe, kuerbis, "remove");
  assert.throws(() => override.run(recipe, kuerbis, "add"));
  assert.throws(() => override.run(recipe, kuerbis, "sometimes"));
});

test("dropping a season takes its assignments with it", () => {
  const db = emptyDb();
  const spargel = ingredientId(db, "Spargel");
  const season = seasonId(db, "Spargelsaison");
  db.prepare("INSERT INTO ingredient_seasons (ingredient_id, season_id) VALUES (?, ?)").run(
    spargel,
    season,
  );
  db.prepare("DELETE FROM seasons WHERE id = ?").run(season);

  const left = db.prepare("SELECT COUNT(*) AS n FROM ingredient_seasons").get() as { n: number };
  assert.equal(left.n, 0);
});

// ---- Reading and switching ----

test("reads every season with its months, its switch and its declined year", () => {
  const db = emptyDb();
  setSeasonActive(db, seasonId(db, "Spargelsaison"), true, MAY);
  decline(db, "Spargelsaison", 2025);

  const seasons = listSeasons(db, MAY);
  const spargel = seasons.find((season) => season.name === "Spargelsaison")!;
  assert.equal(spargel.active, true);
  assert.equal(spargel.monthFrom, 4);
  assert.equal(spargel.monthTo, 6);
  assert.equal(spargel.declinedYear, 2025);
  // The year view is read like a calendar, so the earliest period comes first.
  assert.deepEqual(seasons.map((season) => season.name).slice(0, 3), [
    "Bärlauchsaison",
    "Spargelsaison",
    "Erdbeersaison",
  ]);
});

test("throws the switch by hand, and switching on drops the declined year", () => {
  const db = emptyDb();
  const spargel = seasonId(db, "Spargelsaison");
  decline(db, "Spargelsaison", 2026);

  setSeasonActive(db, spargel, true, MAY);
  assert.equal(season(db, "Spargelsaison", MAY).active, true);
  // "Einschalten hebt das Kennzeichen auf" — next year the app asks again.
  assert.equal(season(db, "Spargelsaison", MAY).declinedYear, null);

  setSeasonActive(db, spargel, false, MAY);
  assert.equal(season(db, "Spargelsaison", MAY).active, false);
});

test("refuses to switch a season that isn't there", () => {
  assert.match(refusal(() => setSeasonActive(emptyDb(), 999, true, MAY)), /unknown season/);
});

// ---- The assignment at the ingredient ----

test("assigns a season to an ingredient and takes it away again", () => {
  const db = emptyDb();
  const spargel = ingredientId(db, "Spargel");

  setIngredientSeason(db, spargel, seasonId(db, "Spargelsaison"));
  assert.equal(assignedSeason(db, "Spargel"), seasonId(db, "Spargelsaison"));

  // "keine" in the dropdown: the ingredient is around all year again.
  clearIngredientSeason(db, spargel);
  assert.equal(assignedSeason(db, "Spargel"), null);
});

test("a second season replaces the first instead of joining it", () => {
  const db = emptyDb();
  const kuerbis = ingredientId(db, "Kürbis");
  setIngredientSeason(db, kuerbis, seasonId(db, "Kraut- und Kohlsaison"));
  setIngredientSeason(db, kuerbis, seasonId(db, "Kürbissaison"));
  assert.equal(assignedSeason(db, "Kürbis"), seasonId(db, "Kürbissaison"));
});

test("refuses an assignment naming an ingredient or a season that isn't there", () => {
  const db = emptyDb();
  assert.match(
    refusal(() => setIngredientSeason(db, 999, seasonId(db, "Spargelsaison"))),
    /unknown ingredient/,
  );
  assert.match(
    refusal(() => setIngredientSeason(db, ingredientId(db, "Spargel"), 999)),
    /unknown season/,
  );
  assert.match(refusal(() => clearIngredientSeason(db, 999)), /unknown ingredient/);
});

// ---- The effective season set of a recipe ----

test("a recipe inherits the seasons of its ingredients, each of them once", () => {
  const db = emptyDb();
  const risotto = addRecipe(db, "Spargelrisotto", ["Spargel", "Spargelspitzen", "Reis"]);
  setIngredientSeason(db, ingredientId(db, "Spargel"), seasonId(db, "Spargelsaison"));
  setIngredientSeason(db, ingredientId(db, "Spargelspitzen"), seasonId(db, "Spargelsaison"));

  assert.deepEqual(seasonsOf(db, risotto), ["Spargelsaison"]);
});

test("a recipe without a seasonal ingredient has an empty set", () => {
  const db = emptyDb();
  const pesto = addRecipe(db, "Nudeln mit Pesto", ["Nudeln", "Pesto"]);
  assert.deepEqual(seasonsOf(db, pesto), []);
});

test("two seasonal ingredients bring a recipe both of their seasons", () => {
  const db = emptyDb();
  const salat = addRecipe(db, "Erdbeer-Spargel-Salat", ["Spargel", "Erdbeeren"]);
  setIngredientSeason(db, ingredientId(db, "Spargel"), seasonId(db, "Spargelsaison"));
  setIngredientSeason(db, ingredientId(db, "Erdbeeren"), seasonId(db, "Erdbeersaison"));

  // In the order of the year, the same one the season list has.
  assert.deepEqual(seasonsOf(db, salat), ["Spargelsaison", "Erdbeersaison"]);
});

test("dropping an inherited season takes it out of the effective set", () => {
  const db = emptyDb();
  const suppe = addRecipe(db, "Kürbissuppe", ["Kürbis", "Sahne"]);
  setIngredientSeason(db, ingredientId(db, "Kürbis"), seasonId(db, "Kürbissaison"));

  // Canned pumpkin is to be had all year, so the soup is not an autumn dish.
  setRecipeSeason(db, suppe, seasonId(db, "Kürbissaison"), "remove");
  assert.deepEqual(seasonsOf(db, suppe), []);

  clearRecipeSeason(db, suppe, seasonId(db, "Kürbissaison"));
  assert.deepEqual(seasonsOf(db, suppe), ["Kürbissaison"]);
});

test("adding a season gives a recipe one that no ingredient brings", () => {
  const db = emptyDb();
  const raclette = addRecipe(db, "Raclette", ["Raclettekäse", "Erdäpfel"]);

  setRecipeSeason(db, raclette, seasonId(db, "Kraut- und Kohlsaison"), "add");
  assert.deepEqual(seasonsOf(db, raclette), ["Kraut- und Kohlsaison"]);

  clearRecipeSeason(db, raclette, seasonId(db, "Kraut- und Kohlsaison"));
  assert.deepEqual(seasonsOf(db, raclette), []);
});

test("a drop stays a drop once the ingredient loses its season", () => {
  const db = emptyDb();
  const suppe = addRecipe(db, "Kürbissuppe", ["Kürbis", "Sahne"]);
  const kuerbis = ingredientId(db, "Kürbis");
  setIngredientSeason(db, kuerbis, seasonId(db, "Kürbissaison"));
  setRecipeSeason(db, suppe, seasonId(db, "Kürbissaison"), "remove");

  // Nothing inherits it any more, so the drop has nothing to work on — it must
  // not turn into an addition (issue 07).
  clearIngredientSeason(db, kuerbis);
  assert.deepEqual(seasonsOf(db, suppe), []);
});

test("refuses an override naming a recipe, a season or a direction that isn't there", () => {
  const db = emptyDb();
  const suppe = addRecipe(db, "Kürbissuppe", ["Kürbis"]);
  const kuerbis = seasonId(db, "Kürbissaison");
  assert.match(refusal(() => setRecipeSeason(db, 999, kuerbis, "add")), /unknown recipe/);
  assert.match(refusal(() => setRecipeSeason(db, suppe, 999, "add")), /unknown season/);
  assert.match(refusal(() => clearRecipeSeason(db, 999, kuerbis)), /unknown recipe/);
  assert.match(refusal(() => clearRecipeSeason(db, suppe, 999)), /unknown season/);
});

// ---- What is due ----

test("asks to switch on a season whose month has come", () => {
  const db = emptyDb();
  assert.equal(season(db, "Spargelsaison", MAY).due, "on");
  // Already on is nothing to ask about.
  setSeasonActive(db, seasonId(db, "Spargelsaison"), true, MAY);
  assert.equal(season(db, "Spargelsaison", MAY).due, null);
});

test("asks to switch off a season whose months are over", () => {
  const db = emptyDb();
  setSeasonActive(db, seasonId(db, "Marillensaison"), true, MAY);
  // Without this direction it would stay on until next July.
  assert.equal(season(db, "Marillensaison", OCTOBER).due, "off");
});

test("asks nothing about a season that is off outside its months", () => {
  const db = emptyDb();
  assert.equal(season(db, "Marillensaison", OCTOBER).due, null);
});

test("stays quiet about a season that was declined for this season year", () => {
  const db = emptyDb();
  decline(db, "Spargelsaison", 2026);
  assert.equal(season(db, "Spargelsaison", MAY).due, null);
});

test("asks again once the next season year has come", () => {
  const db = emptyDb();
  decline(db, "Spargelsaison", 2025);
  assert.equal(season(db, "Spargelsaison", MAY).due, "on");
});

test("the season year of a period across the turn of the year is the year it begins in", () => {
  const db = emptyDb();
  const kraut = "Kraut- und Kohlsaison";

  // September 2026 opens the season; declining it is a word about 2026.
  decline(db, kraut, 2026);
  assert.equal(season(db, kraut, SEPTEMBER).due, null);
  // January 2027 still belongs to it, so the same word still holds.
  assert.equal(season(db, kraut, JANUARY).due, null);

  // 2027 is the season that begins next September, and says nothing about this
  // January.
  decline(db, kraut, 2027);
  assert.equal(season(db, kraut, JANUARY).due, "on");
});

test("a season without months never asks anything", () => {
  const db = emptyDb();
  db.prepare("INSERT INTO seasons (name) VALUES (?)").run("Winterküche");
  assert.equal(season(db, "Winterküche", MAY).due, null);

  setSeasonActive(db, seasonId(db, "Winterküche"), true, MAY);
  assert.equal(season(db, "Winterküche", OCTOBER).due, null);
});

// ---- What the recipe answer carries ----

test("a recipe carries its effective set, so a list needn't ask row by row", () => {
  const db = emptyDb();
  addRecipe(db, "Spargelrisotto", ["Spargel", "Reis"]);
  addRecipe(db, "Nudeln mit Pesto", ["Nudeln", "Pesto"]);
  setIngredientSeason(db, ingredientId(db, "Spargel"), seasonId(db, "Spargelsaison"));
  setSeasonActive(db, seasonId(db, "Spargelsaison"), true, MAY);

  const recipes = listRecipes(db);
  // The switch travels with the name: an inactive season is shown dimmed, and
  // that decision needs no second request (issue 05).
  assert.deepEqual(recipes.find((recipe) => recipe.name === "Spargelrisotto")!.seasons, [
    { id: seasonId(db, "Spargelsaison"), name: "Spargelsaison", active: true },
  ]);
  assert.deepEqual(recipes.find((recipe) => recipe.name === "Nudeln mit Pesto")!.seasons, []);
});

// ---- The three gestures of the suggestion (issue 06) ----

test("switching a season off inside its period counts as declining it", () => {
  const db = emptyDb();
  const spargel = seasonId(db, "Spargelsaison");
  setSeasonActive(db, spargel, true, MAY);

  // Both gestures say "not this year" (SPEC "Aktivierung und Vorschlag") — to
  // be asked again next week after switching off on purpose would be the app
  // contradicting whoever threw the switch.
  setSeasonActive(db, spargel, false, MAY);
  assert.equal(season(db, "Spargelsaison", MAY).declinedYear, 2026);
  assert.equal(season(db, "Spargelsaison", MAY).due, null);
});

test("switching off outside the period follows the suggestion instead of declining", () => {
  const db = emptyDb();
  const marillen = seasonId(db, "Marillensaison");
  setSeasonActive(db, marillen, true, MAY);

  // October is past the apricots: this is the "ausschalten" card being obeyed,
  // and next July the app asks again.
  setSeasonActive(db, marillen, false, OCTOBER);
  assert.equal(season(db, "Marillensaison", OCTOBER).declinedYear, null);
  assert.equal(season(db, "Marillensaison", OCTOBER).due, null);
});

test("'Heuer nicht' lets the question rest without switching the season on", () => {
  const db = emptyDb();
  const spargel = seasonId(db, "Spargelsaison");
  assert.equal(season(db, "Spargelsaison", MAY).due, "on");

  declineSeason(db, spargel, MAY);
  const declined = season(db, "Spargelsaison", MAY);
  assert.equal(declined.active, false);
  assert.equal(declined.declinedYear, 2026);
  assert.equal(declined.due, null);
});

test("asks again in the next season year after a decline", () => {
  const db = emptyDb();
  declineSeason(db, seasonId(db, "Spargelsaison"), MAY);

  assert.equal(season(db, "Spargelsaison", new Date("2027-05-15T10:00:00Z")).due, "on");
});

test("declining a period across the turn of the year names the year it begins in", () => {
  const db = emptyDb();
  const kraut = seasonId(db, "Kraut- und Kohlsaison");

  // January 2027 belongs to the season that began in September 2026, so that is
  // the year the decline is about.
  declineSeason(db, kraut, JANUARY);
  assert.equal(season(db, "Kraut- und Kohlsaison", JANUARY).declinedYear, 2026);
  assert.equal(season(db, "Kraut- und Kohlsaison", JANUARY).due, null);
});

test("switching on after a decline makes the app ask again next year", () => {
  const db = emptyDb();
  const spargel = seasonId(db, "Spargelsaison");
  declineSeason(db, spargel, MAY);

  setSeasonActive(db, spargel, true, MAY);
  assert.equal(season(db, "Spargelsaison", MAY).declinedYear, null);
});

test("refuses to decline a season that is asking nothing", () => {
  const db = emptyDb();
  db.prepare("INSERT INTO seasons (name) VALUES (?)").run("Winterküche");

  // A season without months is a pure hand switch, so there is no question to
  // silence and no season year to silence it for.
  assert.match(
    refusal(() => declineSeason(db, seasonId(db, "Winterküche"), MAY)),
    /not asking to be switched on/,
  );
  // Nor is a season whose month has not come, or one that is already on.
  assert.match(
    refusal(() => declineSeason(db, seasonId(db, "Marillensaison"), MAY)),
    /not asking to be switched on/,
  );
  setSeasonActive(db, seasonId(db, "Spargelsaison"), true, MAY);
  assert.match(
    refusal(() => declineSeason(db, seasonId(db, "Spargelsaison"), MAY)),
    /not asking to be switched on/,
  );
});

test("refuses to decline a season that isn't there", () => {
  assert.match(refusal(() => declineSeason(emptyDb(), 999, MAY)), /unknown season/);
});
