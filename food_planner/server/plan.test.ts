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
import { applyPlan, currentPlan, planHistory, setDone, type PlanEntry } from "./plan.ts";
import { listRecipes, type RecipeType } from "./recipes.ts";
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

test("kennt vor der ersten Übernahme keinen Plan", () => {
  const db = emptyDb();
  addRecipe(db, "Chili");

  assert.equal(currentPlan(db), null);
});

test("der zuletzt übernommene Plan bleibt aktuell, auch über die Wochengrenze", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili");

  // Applied in a past week: before issue 09 this plan fell out of sight on
  // Monday; now it stays until the next handover.
  applyPlan(db, [entry(chili)], LAST_WEEK);

  assert.deepEqual(currentPlan(db)?.items.map((item) => item.recipe.name), ["Chili"]);
});

test("nennt den Plan nach seiner Übernahme", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili");

  const applied = applyPlan(db, [entry(chili)], NOW);

  assert.match(applied.appliedAt, /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/);
  assert.equal(currentPlan(db)?.appliedAt, applied.appliedAt);
});

test("holt den Plan der Woche nach einem Neustart aus der Datenbank", () => {
  const dir = mkdtempSync(join(tmpdir(), "food-planner-"));
  const path = join(dir, "restart.db");
  try {
    const before = openDb(path);
    applyPlan(before, [entry(addRecipe(before, "Chili"))], NOW);
    before.close();

    const after = openDb(path);
    const plan = currentPlan(after);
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
  assert.deepEqual(currentPlan(db)?.items.map((item) => item.recipe.name), ["Lasagne"]);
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

test("die Historie zeigt alle Pläne vor dem aktuellen, neueste zuerst", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili");
  const lasagne = addRecipe(db, "Lasagne");
  const pudding = addRecipe(db, "Chia-Pudding", "breakfast");
  db.prepare("UPDATE recipes SET link = ? WHERE id = ?").run("https://cookidoo.at/r/1", chili);

  applyPlan(db, [entry(chili), entry(pudding, "breakfast")], LAST_WEEK);
  applyPlan(db, [entry(lasagne)], NOW);

  const history = planHistory(db);
  assert.equal(history.length, 1);
  assert.deepEqual(
    history[0]!.items.map((item) => [item.slotType, item.name, item.link]),
    [
      ["main", "Chili", "https://cookidoo.at/r/1"],
      ["breakfast", "Chia-Pudding", null],
    ],
  );
});

test("die Historie ist leer, solange nur der aktuelle Plan existiert", () => {
  const db = emptyDb();
  applyPlan(db, [entry(addRecipe(db, "Chili"))], NOW);

  assert.deepEqual(planHistory(db), []);
});

test("übernimmt kein Rezept, das es nicht gibt", () => {
  const db = emptyDb();

  assert.equal(refusal(() => applyPlan(db, [entry(404)], NOW)), "Ein Rezept aus dem Entwurf gibt es nicht mehr.");
  assert.equal(currentPlan(db), null);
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

  const draft = drawDraft(db, [{ type: "main", active: null, total: null }], { now: NOW }).slots;
  assert.deepEqual(
    draft.map((slot) => slot.recipe.name).filter((name) => name === "Chili" || name === "Lasagne"),
    [],
  );
});

test("marks a dish of the current plan as eaten and takes it back", () => {
  const db = emptyDb();
  applyPlan(db, [entry(addRecipe(db, "Chili")), entry(addRecipe(db, "Curry"))], NOW);
  const id = currentPlan(db)!.items[0]!.id;

  setDone(db, "plan_items", id, true);
  assert.deepEqual(currentPlan(db)!.items.map((item) => item.done), [true, false]);

  setDone(db, "plan_items", id, false);
  assert.deepEqual(currentPlan(db)!.items.map((item) => item.done), [false, false]);
});

test("the eaten mark leaves the rotation alone", () => {
  const db = emptyDb();
  applyPlan(db, [entry(addRecipe(db, "Chili"))], NOW);
  setDone(db, "plan_items", currentPlan(db)!.items[0]!.id, true);
  assert.equal(countRows(db, "cook_events"), 1);
});

test("refuses the eaten mark on an earlier plan and on an unknown dish", () => {
  const db = emptyDb();
  const old = applyPlan(db, [entry(addRecipe(db, "Chili"))], LAST_WEEK).items[0]!.id;
  // Both applied within the same second of the test, so the order needs help.
  db.exec("UPDATE plans SET created_at = '2026-07-30 12:00:00'");
  applyPlan(db, [entry(addRecipe(db, "Curry"))], NOW);

  assert.match(refusal(() => setDone(db, "plan_items", old, true)), /früheren Plan/);
  assert.match(refusal(() => setDone(db, "plan_items", 999, true)), /nicht mehr im Plan/);
});

test("says whether applying again would replace the plan", () => {
  const db = emptyDb();
  const plan = applyPlan(db, [entry(addRecipe(db, "Chili"))], LAST_WEEK);
  assert.equal(plan.thisWeek, true);
  assert.equal(currentPlan(db, LAST_WEEK)!.thisWeek, true);
  assert.equal(currentPlan(db, NOW)!.thisWeek, false);
});

test("a recipe says how many weeks ago it was cooked", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili");
  addRecipe(db, "Curry");
  const since = () => listRecipes(db, NOW).map((r) => [r.name, r.weeksSinceCooked]);
  assert.deepEqual(since(), [["Chili", null], ["Curry", null]]);

  applyPlan(db, [entry(chili)], LAST_WEEK);
  assert.deepEqual(since(), [["Chili", 1], ["Curry", null]]);

  const applied = applyPlan(db, [entry(chili)], NOW);
  assert.deepEqual(since(), [["Chili", 0], ["Curry", null]]);
  assert.deepEqual(applied, currentPlan(db, NOW));
});

test("adds the eaten mark to a database from before it", () => {
  const dir = mkdtempSync(join(tmpdir(), "food-planner-"));
  const path = join(dir, "old.db");
  try {
    const old = openDb(path);
    applyPlan(old, [entry(addRecipe(old, "Chili"))], NOW);
    // The two tables as they stood before the mark.
    old.exec(`
      DROP TABLE plan_dish_ingredients;
      DROP TABLE plan_dishes;
      CREATE TABLE plan_dishes (
        id INTEGER PRIMARY KEY, plan_id INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
        name TEXT NOT NULL, link TEXT, position INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO plan_dishes (plan_id, name) SELECT id, 'Weißwurst' FROM plans;
      CREATE TABLE plan_items_old (
        id INTEGER PRIMARY KEY, plan_id INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
        recipe_id INTEGER NOT NULL REFERENCES recipes(id), slot_type TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0
      );
      INSERT INTO plan_items_old SELECT id, plan_id, recipe_id, slot_type, position FROM plan_items;
      DROP TABLE plan_items;
      ALTER TABLE plan_items_old RENAME TO plan_items;
    `);
    old.close();

    const db = openDb(path);
    const plan = currentPlan(db)!;
    assert.deepEqual([...plan.items, ...plan.dishes].map((dish) => dish.done), [false, false]);
    setDone(db, "plan_dishes", plan.dishes[0]!.id, true);
    assert.equal(currentPlan(db)!.dishes[0]!.done, true);
    db.close();
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("the ids of a replaced plan never come back", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili");
  const old = applyPlan(db, [entry(chili)], NOW).items[0]!.id;
  const next = applyPlan(db, [entry(addRecipe(db, "Lachs")), entry(chili)], NOW);

  assert.ok(next.items.every((item) => item.id !== old));
  assert.match(refusal(() => setDone(db, "plan_items", old, true)), /nicht mehr im Plan/);
  assert.ok(currentPlan(db)!.items.every((item) => !item.done));
});

test("refuses to replace a plan the asking phone has never seen", () => {
  const db = emptyDb();
  const [chili, curry] = [addRecipe(db, "Chili"), addRecipe(db, "Curry")];
  const seen = applyPlan(db, [entry(chili)], NOW, null).appliedAt;

  assert.match(refusal(() => applyPlan(db, [entry(curry)], NOW, null)), /anderer Plan/);
  assert.match(refusal(() => applyPlan(db, [entry(curry)], NOW, "2026-01-01 00:00:00")), /anderer Plan/);
  assert.deepEqual(currentPlan(db)!.items.map((item) => item.recipe.name), ["Chili"]);

  applyPlan(db, [entry(curry)], NOW, seen);
  assert.deepEqual(currentPlan(db)!.items.map((item) => item.recipe.name), ["Curry"]);
});
