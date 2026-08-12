// The categories are what makes the headings of the shopping list worth
// having, so they are pinned from the list's side: setting one moves the line
// under the right heading at once, and it stays that way for the next week.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { listCategories, setIngredientCategory } from "./categories.ts";
import { openDb } from "./db.ts";
import { HttpError } from "./http.ts";
import { applyPlan } from "./plan.ts";
import { createRecipe, listIngredients } from "./recipes.ts";
import { shoppingList } from "./shopping.ts";

const NOW = new Date("2026-08-06T12:00:00Z");

function emptyDb(): DatabaseSync {
  return openDb(":memory:");
}

function unitId(db: DatabaseSync, name: string): number {
  return (db.prepare("SELECT id FROM units WHERE name = ?").get(name) as { id: number }).id;
}

/** A plan of one dish with the named ingredients, and its shopping list. */
function listWith(db: DatabaseSync, ...names: string[]): void {
  const recipe = createRecipe(db, {
    name: "Chili",
    type: "main",
    servings: 4,
    activeMin: 20,
    totalMin: 25,
    ingredients: names.map((name) => ({ name, amount: 200, unitId: unitId(db, "g") })),
  });
  applyPlan(db, [{ recipeId: recipe.id, slotType: "main" }], NOW);
}

function ingredientId(db: DatabaseSync, name: string): number {
  return listIngredients(db).find((i) => i.name === name)!.id;
}

/** The headings of the list with the lines under them. */
function headings(db: DatabaseSync): [string, string[]][] {
  return shoppingList(db, NOW)!.groups.map((group) => [
    group.category,
    group.lines.map((line) => line.name),
  ]);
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

test("kennt die Kategorien des Prototyps in der Reihenfolge des Wegs durch den Laden", () => {
  const db = emptyDb();

  assert.deepEqual(listCategories(db), ["Obst & Gemüse", "Kühlregal", "Vorrat", "Sonstiges"]);
});

test("setzt die Kategorie einer Zutat und stellt die Zeile unter die richtige Überschrift", () => {
  const db = emptyDb();
  listWith(db, "Tomaten", "Reis");

  setIngredientCategory(db, ingredientId(db, "Tomaten"), "Obst & Gemüse");

  assert.deepEqual(headings(db), [
    ["Obst & Gemüse", ["Tomaten"]],
    ["Sonstiges", ["Reis"]],
  ]);
});

test("behält die Kategorie für die Einkaufsliste der nächsten Woche", () => {
  const db = emptyDb();
  listWith(db, "Tomaten");
  setIngredientCategory(db, ingredientId(db, "Tomaten"), "Obst & Gemüse");

  // Die Kategorie hängt an der Zutat, nicht an der Zeile der Liste.
  const next = new Date("2026-08-13T12:00:00Z");
  applyPlan(db, [{ recipeId: 1, slotType: "main" }], next);

  assert.deepEqual(
    shoppingList(db, next)!.groups.map((group) => group.category),
    ["Obst & Gemüse"],
  );
});

test("nimmt keine Kategorie an, die der Weg durch den Laden nicht kennt", () => {
  const db = emptyDb();
  listWith(db, "Tomaten");

  assert.match(
    refusal(() => setIngredientCategory(db, ingredientId(db, "Tomaten"), "Tiefkühl")),
    /Tiefkühl/,
  );
  assert.deepEqual(headings(db), [["Sonstiges", ["Tomaten"]]]);
});

test("kennt keine Zutat, die es nicht gibt", () => {
  const db = emptyDb();

  assert.match(refusal(() => setIngredientCategory(db, 404, "Vorrat")), /404/);
});
