// Applying is the one step the SPEC calls irreversible, so what it writes is
// pinned here: the plan of the week, a cook event per dish, and a replacement
// that takes the old events with it. The last test closes the circle — after
// applying, the next draw must not offer the same recipes again.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { DatabaseSync } from "node:sqlite";
import { openDb } from "./db.ts";
import { drawDraft } from "./draw.ts";
import { HttpError } from "./http.ts";
import { applyPlan, currentPlan, type PlanEntry } from "./plan.ts";
import type { RecipeType } from "./recipes.ts";
import { isoWeek } from "./weeks.ts";

const NOW = new Date("2026-08-06T12:00:00Z");
const WEEK = isoWeek(NOW);
const LAST_WEEK = new Date("2026-07-30T12:00:00Z");

function emptyDb(): DatabaseSync {
  return openDb(":memory:");
}

function addRecipe(db: DatabaseSync, name: string, type: RecipeType = "main"): number {
  const res = db
    .prepare(
      `INSERT INTO recipes (name, type, servings, active_min, total_min)
       VALUES (?, ?, 4, 20, 25)`,
    )
    .run(name, type);
  return Number(res.lastInsertRowid);
}

/** The entries as the draft hands them over: recipe plus the slot it filled. */
function entry(recipeId: number, slotType: RecipeType = "main"): PlanEntry {
  return { recipeId, slotType };
}

/** What the API would answer with — an HttpError carries its text in the payload. */
function refusal(fn: () => unknown): string {
  try {
    fn();
  } catch (err) {
    if (err instanceof HttpError) return String((err.payload as { error?: string }).error);
    throw err;
  }
  throw new Error("kein Fehler geworfen");
}

function countRows(db: DatabaseSync, table: string, where = "", ...params: string[]): number {
  const row = db
    .prepare(`SELECT COUNT(*) AS n FROM ${table} ${where ? `WHERE ${where}` : ""}`)
    .get(...params) as { n: number };
  return row.n;
}

test("macht den Entwurf zum Plan der laufenden Woche", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili");
  const pudding = addRecipe(db, "Chia-Pudding", "breakfast");

  const plan = applyPlan(db, [entry(chili), entry(pudding, "breakfast")], NOW);

  assert.equal(plan.week, WEEK);
  assert.deepEqual(
    plan.items.map((item) => [item.slotType, item.recipe.name]),
    [
      ["main", "Chili"],
      ["breakfast", "Chia-Pudding"],
    ],
  );
});

test("schreibt pro Gericht ein Koch-Event auf diese Woche", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili");
  const lasagne = addRecipe(db, "Lasagne");

  applyPlan(db, [entry(chili), entry(lasagne)], NOW);

  const events = db
    .prepare("SELECT recipe_id AS recipeId, week FROM cook_events ORDER BY recipe_id")
    .all() as unknown as { recipeId: number; week: string }[];
  assert.deepEqual(
    events.map((event) => [event.recipeId, event.week]),
    [
      [chili, WEEK],
      [lasagne, WEEK],
    ],
  );
});

test("kennt für eine Woche ohne Plan keinen Plan", () => {
  const db = emptyDb();
  addRecipe(db, "Chili");

  assert.equal(currentPlan(db, NOW), null);
});

test("holt den Plan der Woche nach einem Neustart aus der Datenbank", () => {
  const dir = mkdtempSync(join(tmpdir(), "food-planner-"));
  const path = join(dir, "restart.db");
  try {
    const before = openDb(path);
    applyPlan(before, [entry(addRecipe(before, "Chili"))], NOW);
    before.close();

    const after = openDb(path);
    const plan = currentPlan(after, NOW);
    after.close();

    assert.equal(plan?.week, WEEK);
    assert.deepEqual(plan?.items.map((item) => item.recipe.name), ["Chili"]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("ersetzt beim zweiten Übernehmen den Plan der Woche samt Koch-Events", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili");
  const lasagne = addRecipe(db, "Lasagne");

  applyPlan(db, [entry(chili)], NOW);
  applyPlan(db, [entry(lasagne)], NOW);

  assert.equal(countRows(db, "plans"), 1);
  assert.equal(countRows(db, "plan_items"), 1);
  assert.deepEqual(currentPlan(db, NOW)?.items.map((item) => item.recipe.name), ["Lasagne"]);
  // Ohne das Zurücknehmen zählte eine Korrektur das Chili als gekocht mit.
  assert.equal(countRows(db, "cook_events"), 1);
  assert.equal(countRows(db, "cook_events", "recipe_id = ?", String(lasagne)), 1);
});

test("lässt Plan und Koch-Events früherer Wochen stehen", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili");
  const lasagne = addRecipe(db, "Lasagne");

  applyPlan(db, [entry(chili)], LAST_WEEK);
  applyPlan(db, [entry(lasagne)], NOW);

  assert.equal(countRows(db, "plans"), 2);
  assert.equal(countRows(db, "cook_events", "week = ?", isoWeek(LAST_WEEK)), 1);
  assert.equal(countRows(db, "cook_events", "week = ?", WEEK), 1);
});

test("übernimmt kein Rezept, das es nicht gibt", () => {
  const db = emptyDb();

  assert.equal(refusal(() => applyPlan(db, [entry(404)], NOW)), "unknown recipe 404");
  assert.equal(currentPlan(db, NOW), null);
});

test("lässt dasselbe Rezept nicht zweimal in einen Plan", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili");

  // Sonst zählte ein Gericht als zweimal gekocht und verschöbe die Rotation.
  assert.match(refusal(() => applyPlan(db, [entry(chili), entry(chili)], NOW)), /stands twice/);
  assert.equal(countRows(db, "cook_events"), 0);
});

test("sperrt die eben übernommenen Rezepte für den nächsten Entwurf", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili");
  const lasagne = addRecipe(db, "Lasagne");
  addRecipe(db, "Kürbisrisotto");
  addRecipe(db, "Ofengemüse");

  applyPlan(db, [entry(chili), entry(lasagne)], NOW);

  const draft = drawDraft(db, [{ type: "main", active: null, total: null }], { now: NOW });
  assert.deepEqual(
    draft.map((slot) => slot.recipe.name).filter((name) => name === "Chili" || name === "Lasagne"),
    [],
  );
});
