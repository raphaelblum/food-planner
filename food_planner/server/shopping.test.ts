// The shopping list is what applying a plan leaves behind, so what is pinned
// here is mostly the aggregation the SPEC insists on: identical line items are
// counted, never summed, and never converted. The last tests guard the two
// things a list has to survive — a reload and a replaced plan.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { openDb } from "./db.ts";
import { applyPlan, type PlanEntry } from "./plan.ts";
import { createRecipe, type RecipeType } from "./recipes.ts";
import { shoppingList, type ShoppingLine } from "./shopping.ts";
import { isoWeek } from "./weeks.ts";

const NOW = new Date("2026-08-06T12:00:00Z");
const WEEK = isoWeek(NOW);

/** One ingredient line of a recipe: name, amount, unit. */
type Line = [string, number, string];

function emptyDb(): DatabaseSync {
  return openDb(":memory:");
}

function unitId(db: DatabaseSync, name: string): number {
  return (db.prepare("SELECT id FROM units WHERE name = ?").get(name) as { id: number }).id;
}

function addRecipe(
  db: DatabaseSync,
  name: string,
  ingredients: Line[],
  type: RecipeType = "main",
): number {
  return createRecipe(db, {
    name,
    type,
    servings: 4,
    activeMin: 20,
    totalMin: 25,
    ingredients: ingredients.map(([ingredient, amount, unit]) => ({
      name: ingredient,
      amount,
      unitId: unitId(db, unit),
    })),
  }).id;
}

function entry(recipeId: number, slotType: RecipeType = "main"): PlanEntry {
  return { recipeId, slotType };
}

function categorize(db: DatabaseSync, ingredient: string, category: string): void {
  db.prepare("UPDATE ingredients SET category = ? WHERE name = ?").run(category, ingredient);
}

/** Every line of the list, headings dropped — for tests about the lines alone. */
function lines(db: DatabaseSync): ShoppingLine[] {
  return shoppingList(db, NOW)!.groups.flatMap((group) => group.lines);
}

/** A line the way it is read in the supermarket: „2× 200 g Tomaten". */
function shown(line: ShoppingLine): string {
  return `${line.count}× ${line.amount} ${line.unit} ${line.name}`;
}

test("legt beim Übernehmen die Liste aus den Zutaten aller Gerichte an", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [
    ["Tomaten", 200, "g"],
    ["Bohnen", 1, "Dose"],
  ]);
  const pudding = addRecipe(db, "Chia-Pudding", [["Milch", 300, "ml"]], "breakfast");

  applyPlan(db, [entry(chili), entry(pudding, "breakfast")], NOW);

  const list = shoppingList(db, NOW);
  assert.equal(list?.week, WEEK);
  assert.deepEqual(lines(db).map(shown).sort(), [
    "1× 1 Dose Bohnen",
    "1× 200 g Tomaten",
    "1× 300 ml Milch",
  ]);
});

test("zählt identische Positionen zu einer Zeile mit Multiplikator", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [["Tomaten", 200, "g"]]);

  applyPlan(db, [entry(chili), entry(sugo)], NOW);

  assert.deepEqual(lines(db).map(shown), ["2× 200 g Tomaten"]);
});

test("trennt Zeilen, sobald Menge oder Einheit sich unterscheiden", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [["Tomaten", 400, "g"]]);
  const suppe = addRecipe(db, "Suppe", [["Tomaten", 1, "Dose"]]);

  applyPlan(db, [entry(chili), entry(sugo), entry(suppe)], NOW);

  // Aus der SPEC: „2× 200 g Tomaten" und „1× 1 Dose Tomaten" sind zwei Zeilen.
  assert.deepEqual(lines(db).map(shown), [
    "1× 1 Dose Tomaten",
    "1× 200 g Tomaten",
    "1× 400 g Tomaten",
  ]);
});

test("summiert keine Mengen und rechnet keine Einheiten um", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [["Tomaten", 200, "g"]]);
  const auflauf = addRecipe(db, "Auflauf", [["Tomaten", 600, "g"]]);

  applyPlan(db, [entry(chili), entry(sugo), entry(auflauf)], NOW);

  const amounts = lines(db).map((line) => [line.amount, line.unit, line.count]);
  assert.deepEqual(amounts, [
    [200, "g", 2],
    [600, "g", 1],
  ]);
  // Eine Summierung hätte hier 1000 g oder 1 kg stehen lassen.
  assert.equal(
    amounts.some(([amount]) => amount === 1000 || amount === 1),
    false,
  );
});

test("schreibt zu jeder Zeile mit, aus welchen Gerichten sie stammt", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [
    ["Tomaten", 200, "g"],
    ["Basilikum", 1, "Bund"],
  ]);

  applyPlan(db, [entry(chili), entry(sugo)], NOW);

  const sources = new Map(lines(db).map((line) => [line.name, line.sources]));
  assert.deepEqual(sources.get("Tomaten"), ["Chili", "Sugo"]);
  assert.deepEqual(sources.get("Basilikum"), ["Sugo"]);
});

test("nennt ein Gericht nur einmal als Herkunft, auch wenn es die Zutat doppelt führt", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [
    ["Tomaten", 200, "g"],
    ["Tomaten", 200, "g"],
  ]);

  applyPlan(db, [entry(chili)], NOW);

  const [line] = lines(db);
  assert.equal(line?.count, 2);
  assert.deepEqual(line?.sources, ["Chili"]);
});

test("gruppiert nach Kategorie in der Reihenfolge des Wegs durch den Laden", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [
    ["Tomaten", 200, "g"],
    ["Backpulver", 1, "Packung"],
    ["Sahne", 200, "ml"],
    ["Reis", 250, "g"],
    ["Erbsen", 500, "g"],
  ]);
  categorize(db, "Tomaten", "Obst & Gemüse");
  categorize(db, "Sahne", "Kühlregal");
  categorize(db, "Reis", "Vorrat");
  // Eine Kategorie, die der Weg durch den Laden noch nicht kennt (Ticket 07).
  categorize(db, "Erbsen", "Tiefkühl");

  applyPlan(db, [entry(chili)], NOW);

  // Nicht alphabetisch: „Sonstiges" stünde sonst vor „Vorrat" — und es steht
  // am Ende, auch hinter einer Kategorie, die hier niemand kennt.
  assert.deepEqual(
    shoppingList(db, NOW)?.groups.map((group) => [group.category, group.lines.length]),
    [
      ["Obst & Gemüse", 1],
      ["Kühlregal", 1],
      ["Vorrat", 1],
      ["Tiefkühl", 1],
      ["Sonstiges", 1],
    ],
  );
});

test("kennt ohne Plan für die Woche keine Liste", () => {
  const db = emptyDb();
  addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);

  assert.equal(shoppingList(db, NOW), null);
});

test("liest die gespeicherte Liste und berechnet sie nicht bei jedem Aufruf neu", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  applyPlan(db, [entry(chili)], NOW);

  // Das Rezept ändert sich nach dem Übernehmen. Würde die Liste bei jedem
  // Aufruf neu entstehen, stünde hier 500 g — und das Abhaken aus Ticket 06
  // wäre bei jedem Blick wieder weg.
  db.prepare("UPDATE recipe_ingredients SET amount = 500").run();

  assert.deepEqual(lines(db).map(shown), ["1× 200 g Tomaten"]);
});

test("ersetzt mit dem Plan auch dessen Einkaufsliste", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [["Basilikum", 1, "Bund"]]);

  applyPlan(db, [entry(chili)], NOW);
  applyPlan(db, [entry(sugo)], NOW);

  assert.deepEqual(lines(db).map((line) => line.name), ["Basilikum"]);
  const rows = db.prepare("SELECT COUNT(*) AS n FROM shopping_items").get() as { n: number };
  assert.equal(rows.n, 1);
  const sources = db.prepare("SELECT COUNT(*) AS n FROM shopping_item_sources").get() as {
    n: number;
  };
  assert.equal(sources.n, 1);
});
