// „Jede Woche": what is bought every week, whatever the plan. What is pinned
// here: every applied plan writes the items onto its list, unticked, counted
// with the recipes' lines; a tick goes with the plan; a change on the page
// reaches the list that stands right away and gives back exactly its share;
// and never bought still wins.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { openDb } from "./db.ts";
import { HttpError } from "./http.ts";
import { applyPlan } from "./plan.ts";
import { ensureIngredient } from "./recipes.ts";
import { setLineState, setNeverBuy, shoppingList, type ShoppingLine } from "./shopping.ts";
import { deleteUnit, listUnits } from "./units.ts";
import { addWeekly, listWeekly, removeWeekly, updateWeekly } from "./weekly.ts";

const NOW = new Date("2026-08-06T12:00:00Z");
const NEXT_WEEK = new Date("2026-08-13T12:00:00Z");

function unitId(db: DatabaseSync, name: string): number {
  return listUnits(db).find((unit) => unit.name === name)!.id;
}

/** A breakfast recipe with `1 Stück Joghurt` among its line items. */
function recipe(db: DatabaseSync): number {
  const res = db
    .prepare(
      `INSERT INTO recipes (name, type, servings, active_min, total_min)
       VALUES ('Müsli', 'breakfast', 2, 5, 5)`,
    )
    .run();
  const recipeId = Number(res.lastInsertRowid);
  // The weekly items may have brought the ingredient already.
  db.prepare(
    `INSERT INTO recipe_ingredients (recipe_id, ingredient_id, amount, unit_id)
     VALUES (?, ?, 1, ?)`,
  ).run(recipeId, ensureIngredient(db, "Joghurt"), unitId(db, "Stück"));
  return recipeId;
}

function apply(db: DatabaseSync, recipeId: number, now = NOW): void {
  applyPlan(db, [{ recipeId, slotType: "breakfast" }], now);
}

function weekly(db: DatabaseSync, name: string, amount: number, unit: string): void {
  addWeekly(db, { name, amount, unitId: unitId(db, unit) });
}

function weeklyId(db: DatabaseSync, name: string): number {
  return listWeekly(db).find((item) => item.name === name)!.id;
}

function lines(db: DatabaseSync): ShoppingLine[] {
  return shoppingList(db)!.groups.flatMap((group) => group.lines);
}

function line(db: DatabaseSync, name: string): ShoppingLine | undefined {
  return lines(db).find((l) => l.name === name);
}

function message(err: unknown): string {
  return ((err as HttpError).payload as { error: string }).error;
}

test("schreibt die Einträge beim Übernehmen auf die Liste, mit Herkunft", () => {
  const db = openDb(":memory:");
  weekly(db, "Bananen", 1, "Bund");
  apply(db, recipe(db));

  const bananen = line(db, "Bananen")!;
  assert.equal(bananen.amount, 1);
  assert.equal(bananen.unit, "Bund");
  assert.equal(bananen.count, 1);
  assert.equal(bananen.checked, false);
  assert.deepEqual(bananen.sources, ["Jede Woche"]);
});

test("stellt die Zeile unter die Kategorie ihrer Zutat", () => {
  const db = openDb(":memory:");
  weekly(db, "Bananen", 1, "Bund");
  db.prepare("UPDATE ingredients SET category = 'Obst & Gemüse' WHERE name = 'Bananen'").run();
  apply(db, recipe(db));

  const group = shoppingList(db)!.groups.find((g) => g.lines.some((l) => l.name === "Bananen"));
  assert.equal(group!.category, "Obst & Gemüse");
});

test("zählt eine gleiche Rezeptzeile mit und nennt beide Herkünfte", () => {
  const db = openDb(":memory:");
  weekly(db, "Joghurt", 1, "Stück");
  apply(db, recipe(db));

  const joghurt = lines(db).filter((l) => l.name === "Joghurt");
  assert.equal(joghurt.length, 1);
  assert.equal(joghurt[0]!.count, 2);
  assert.deepEqual(joghurt[0]!.sources, ["Müsli", "Jede Woche"]);
});

test("lässt eine andere Menge eine eigene Zeile bleiben", () => {
  const db = openDb(":memory:");
  weekly(db, "Joghurt", 4, "Stück");
  apply(db, recipe(db));

  assert.equal(lines(db).filter((l) => l.name === "Joghurt").length, 2);
});

test("bringt die Zeile mit dem nächsten Plan ungehakt wieder", () => {
  const db = openDb(":memory:");
  weekly(db, "Bananen", 1, "Bund");
  const recipeId = recipe(db);
  apply(db, recipeId);
  setLineState(db, line(db, "Bananen")!.id, { checked: true });

  apply(db, recipeId, NEXT_WEEK);

  const bananen = line(db, "Bananen")!;
  assert.equal(bananen.checked, false);
  assert.equal(bananen.count, 1);
});

test("schreibt sie auch beim Ersetzen in derselben Woche neu", () => {
  const db = openDb(":memory:");
  weekly(db, "Bananen", 1, "Bund");
  const recipeId = recipe(db);
  apply(db, recipeId);
  setLineState(db, line(db, "Bananen")!.id, { struck: true });

  apply(db, recipeId);

  assert.equal(line(db, "Bananen")!.struck, false);
});

test("bringt einen neuen Eintrag sofort auf die laufende Liste", () => {
  const db = openDb(":memory:");
  apply(db, recipe(db));
  weekly(db, "Bananen", 1, "Bund");

  assert.deepEqual(line(db, "Bananen")!.sources, ["Jede Woche"]);
});

test("speichert ohne Plan und bringt den Eintrag mit dem ersten Plan", () => {
  const db = openDb(":memory:");
  weekly(db, "Bananen", 1, "Bund");
  assert.equal(shoppingList(db), null);
  assert.equal(listWeekly(db).length, 1);

  apply(db, recipe(db));
  assert.ok(line(db, "Bananen"));
});

test("nimmt beim Entfernen genau seinen Anteil von der Liste", () => {
  const db = openDb(":memory:");
  weekly(db, "Joghurt", 1, "Stück");
  weekly(db, "Bananen", 1, "Bund");
  apply(db, recipe(db));

  removeWeekly(db, weeklyId(db, "Joghurt"));
  removeWeekly(db, weeklyId(db, "Bananen"));

  const joghurt = line(db, "Joghurt")!;
  assert.equal(joghurt.count, 1);
  assert.deepEqual(joghurt.sources, ["Müsli"]);
  assert.equal(line(db, "Bananen"), undefined);
  assert.deepEqual(listWeekly(db), []);
});

test("tauscht beim Ändern der Menge den alten Anteil gegen den neuen", () => {
  const db = openDb(":memory:");
  weekly(db, "Joghurt", 1, "Stück");
  apply(db, recipe(db));

  updateWeekly(db, weeklyId(db, "Joghurt"), { name: "Joghurt", amount: 4, unitId: unitId(db, "Stück") });

  const joghurt = lines(db).filter((l) => l.name === "Joghurt");
  assert.deepEqual(
    joghurt.map((l) => [l.count, l.amount, l.sources]),
    [
      [1, 1, ["Müsli"]],
      [1, 4, ["Jede Woche"]],
    ],
  );
  assert.equal(listWeekly(db)[0]!.amount, 4);
});

test("lässt die Liste samt Häkchen in Ruhe, wenn sich nichts ändert", () => {
  const db = openDb(":memory:");
  weekly(db, "Bananen", 1, "Bund");
  apply(db, recipe(db));
  setLineState(db, line(db, "Bananen")!.id, { checked: true });

  updateWeekly(db, weeklyId(db, "Bananen"), { name: "bananen", amount: 1, unitId: unitId(db, "Bund") });

  assert.equal(line(db, "Bananen")!.checked, true);
});

test("nimmt jede Zutat nur einmal", () => {
  const db = openDb(":memory:");
  weekly(db, "Bananen", 1, "Bund");
  weekly(db, "Joghurt", 1, "Stück");

  assert.throws(
    () => weekly(db, "bananen", 2, "Bund"),
    (err) => (err as HttpError).status === 409 && /Bananen/.test(message(err)),
  );
  assert.throws(
    () => updateWeekly(db, weeklyId(db, "Joghurt"), { name: "Bananen", amount: 1, unitId: unitId(db, "Bund") }),
    (err) => (err as HttpError).status === 409,
  );
  assert.equal(listWeekly(db).length, 2);
});

test("nimmt keine halbe Zeile an und legt dabei keine Zutat an", () => {
  const db = openDb(":memory:");
  for (const input of [
    { name: "", amount: 1, unitId: unitId(db, "Bund") },
    { name: "Bananen", amount: 0, unitId: unitId(db, "Bund") },
    { name: "Bananen", amount: 1, unitId: 9999 },
  ]) {
    assert.throws(() => addWeekly(db, input), (err) => (err as HttpError).status === 400);
  }
  assert.deepEqual(listWeekly(db), []);
  assert.equal(db.prepare("SELECT 1 FROM ingredients WHERE name = 'Bananen'").get(), undefined);
});

test("sortiert die Einträge nach Name", () => {
  const db = openDb(":memory:");
  weekly(db, "Joghurt", 1, "Stück");
  weekly(db, "Äpfel", 1, "kg");
  weekly(db, "Bananen", 1, "Bund");

  assert.deepEqual(
    listWeekly(db).map((item) => item.name),
    ["Äpfel", "Bananen", "Joghurt"],
  );
});

test("Nie kaufen gewinnt, und die Seite sagt es", () => {
  const db = openDb(":memory:");
  weekly(db, "Bananen", 1, "Bund");
  apply(db, recipe(db));
  const ingredientId = listWeekly(db)[0]!.ingredientId;

  setNeverBuy(db, ingredientId, true);
  assert.equal(line(db, "Bananen"), undefined);
  assert.equal(listWeekly(db)[0]!.neverBuy, true);

  setNeverBuy(db, ingredientId, false);
  assert.ok(line(db, "Bananen"));
});

test("hält eine Einheit, die ein Eintrag braucht", () => {
  const db = openDb(":memory:");
  weekly(db, "Bananen", 1, "Bund");

  assert.throws(
    () => deleteUnit(db, unitId(db, "Bund")),
    (err) => (err as HttpError).status === 409 && /Jede Woche/.test(message(err)),
  );
});
