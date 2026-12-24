// A one-off dish is added to a plan that stands. What is pinned here: it lands
// on the plan and its line items on the list, counted with the recipes' lines;
// it stays out of the recipes and the rotation; and taking it off again gives
// back exactly its share of the list.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { openDb } from "./db.ts";
import { addDish, removeDish } from "./dishes.ts";
import { HttpError } from "./http.ts";
import { applyPlan, currentPlan, planHistory } from "./plan.ts";
import { listRecipes } from "./recipes.ts";
import { setLineState, shoppingList, type ShoppingLine } from "./shopping.ts";
import { deleteUnit, listUnits } from "./units.ts";

const NOW = new Date("2026-08-06T12:00:00Z");
const NEXT_WEEK = new Date("2026-08-13T12:00:00Z");

function unitId(db: DatabaseSync, name: string): number {
  return listUnits(db).find((unit) => unit.name === name)!.id;
}

/** A recipe with `2 Stück Breze` among its line items, applied as the plan. */
function planWithRecipe(db: DatabaseSync, now = NOW): void {
  const res = db
    .prepare(
      `INSERT INTO recipes (name, type, servings, active_min, total_min)
       VALUES ('Leberkäse', 'main', 2, 10, 20)`,
    )
    .run();
  const recipeId = Number(res.lastInsertRowid);
  const ingredient = db.prepare("INSERT INTO ingredients (name) VALUES ('Breze')").run();
  db.prepare(
    `INSERT INTO recipe_ingredients (recipe_id, ingredient_id, amount, unit_id)
     VALUES (?, ?, 2, ?)`,
  ).run(recipeId, Number(ingredient.lastInsertRowid), unitId(db, "Stück"));
  applyPlan(db, [{ recipeId, slotType: "main" }], now);
}

function weisswurst(db: DatabaseSync) {
  const stueck = unitId(db, "Stück");
  return {
    name: "Weißwurst",
    ingredients: [
      { name: "Weißwurst", amount: 4, unitId: stueck },
      { name: "Breze", amount: 2, unitId: stueck },
    ],
  };
}

function lines(db: DatabaseSync): ShoppingLine[] {
  return shoppingList(db)!.groups.flatMap((group) => group.lines);
}

function line(db: DatabaseSync, name: string): ShoppingLine | undefined {
  return lines(db).find((l) => l.name === name);
}

function refusal(fn: () => unknown): string {
  try {
    fn();
  } catch (err) {
    if (err instanceof HttpError) return String((err.payload as { error?: string }).error);
    throw err;
  }
  throw new Error("kein Fehler geworfen");
}

test("stellt das Gericht mit seinen Zutaten in den Plan", () => {
  const db = openDb(":memory:");
  planWithRecipe(db);
  addDish(db, weisswurst(db));

  const dishes = currentPlan(db)!.dishes;
  assert.equal(dishes.length, 1);
  assert.equal(dishes[0]!.name, "Weißwurst");
  assert.deepEqual(
    dishes[0]!.ingredients.map((i) => `${i.amount} ${i.unit} ${i.name}`),
    ["4 Stück Weißwurst", "2 Stück Breze"],
  );
});

test("bringt die Zutaten auf die Liste und zählt sie mit denen der Rezepte", () => {
  const db = openDb(":memory:");
  planWithRecipe(db);
  addDish(db, weisswurst(db));

  const wurst = line(db, "Weißwurst")!;
  assert.equal(wurst.count, 1);
  assert.equal(wurst.amount, 4);
  assert.deepEqual(wurst.sources, ["Weißwurst"]);

  const breze = line(db, "Breze")!;
  assert.equal(breze.count, 2);
  assert.deepEqual(breze.sources, ["Leberkäse", "Weißwurst"]);
});

test("sortiert eine neue Zeile ein, statt sie ans Ende zu hängen", () => {
  const db = openDb(":memory:");
  planWithRecipe(db);
  addDish(db, { name: "Apfel", ingredients: [{ name: "Apfel", amount: 1, unitId: unitId(db, "Stück") }] });

  assert.deepEqual(
    lines(db).map((l) => l.name),
    ["Apfel", "Breze"],
  );
});

test("wird kein Rezept und zählt nicht als gekocht", () => {
  const db = openDb(":memory:");
  planWithRecipe(db);
  addDish(db, weisswurst(db));

  assert.deepEqual(
    listRecipes(db).map((r) => r.name),
    ["Leberkäse"],
  );
  const { n } = db.prepare("SELECT COUNT(*) AS n FROM cook_events").get() as { n: number };
  assert.equal(n, 1);
});

test("nimmt ein Gericht ohne Zutaten an", () => {
  const db = openDb(":memory:");
  planWithRecipe(db);
  addDish(db, { name: "Pizza bestellen", ingredients: [] });

  assert.equal(currentPlan(db)!.dishes[0]!.name, "Pizza bestellen");
  assert.equal(lines(db).length, 1);
});

test("nimmt ohne Plan kein Gericht an", () => {
  const db = openDb(":memory:");
  assert.equal(refusal(() => addDish(db, weisswurst(db))), "Es gibt noch keinen Plan.");
});

test("nimmt kein Gericht ohne Namen und keine halbe Zutatenzeile an", () => {
  const db = openDb(":memory:");
  planWithRecipe(db);
  assert.equal(refusal(() => addDish(db, { name: " ", ingredients: [] })), "Ein Name fehlt.");
  assert.equal(
    refusal(() =>
      addDish(db, { name: "Weißwurst", ingredients: [{ name: "Weißwurst", amount: 0, unitId: 1 }] }),
    ),
    "Eine Zutatenzeile ist unvollständig.",
  );
  assert.equal(currentPlan(db)!.dishes.length, 0);
});

test("nimmt beim Entfernen genau seinen Anteil von der Liste", () => {
  const db = openDb(":memory:");
  planWithRecipe(db);
  addDish(db, weisswurst(db));
  const id = currentPlan(db)!.dishes[0]!.id;
  removeDish(db, id);

  assert.equal(currentPlan(db)!.dishes.length, 0);
  assert.equal(line(db, "Weißwurst"), undefined);
  const breze = line(db, "Breze")!;
  assert.equal(breze.count, 1);
  assert.deepEqual(breze.sources, ["Leberkäse"]);
});

test("lässt Häkchen auf einer Zeile stehen, zu der das Gericht dazukommt", () => {
  const db = openDb(":memory:");
  planWithRecipe(db);
  setLineState(db, line(db, "Breze")!.id, { checked: true });
  addDish(db, weisswurst(db));

  assert.equal(line(db, "Breze")!.checked, true);
});

test("merkt sich den Cookidoo-Link, aus dem das Gericht kam", () => {
  const db = openDb(":memory:");
  planWithRecipe(db);
  addDish(db, { ...weisswurst(db), link: "  https://cookidoo.at/recipes/recipe/de-AT/r1  " });
  addDish(db, { ...weisswurst(db), name: "Pizza", link: "" });

  assert.deepEqual(
    currentPlan(db)!.dishes.map((dish) => [dish.name, dish.link]),
    [
      ["Weißwurst", "https://cookidoo.at/recipes/recipe/de-AT/r1"],
      ["Pizza", null],
    ],
  );

  // Kochen tut man daraus auch nach der Ablöse noch — die Historie trägt ihn.
  applyPlan(db, [{ recipeId: listRecipes(db)[0]!.id, slotType: "main" }], NEXT_WEEK);
  assert.equal(planHistory(db)[0]!.items[1]!.link, "https://cookidoo.at/recipes/recipe/de-AT/r1");
});

test("die Migration gibt einem alten plan_dishes die Link-Spalte", () => {
  const dir = mkdtempSync(join(tmpdir(), "food-planner-"));
  const path = join(dir, "before-dish-link.db");
  try {
    const before = new DatabaseSync(path, { enableForeignKeyConstraints: false });
    before.exec(`
      CREATE TABLE plan_dishes (
        id       INTEGER PRIMARY KEY,
        plan_id  INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
        name     TEXT NOT NULL,
        position INTEGER NOT NULL DEFAULT 0
      );
    `);
    before.close();

    const after = openDb(path);
    planWithRecipe(after);
    addDish(after, { ...weisswurst(after), link: "https://cookidoo.at/r/2" });
    assert.equal(currentPlan(after)!.dishes[0]!.link, "https://cookidoo.at/r/2");
    after.close();
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("geht mit dem ersetzten Plan und bleibt in der Historie des abgelösten", () => {
  const db = openDb(":memory:");
  planWithRecipe(db);
  addDish(db, weisswurst(db));
  const id = currentPlan(db)!.dishes[0]!.id;

  // The plan of the next week takes over; this week's dish is history now.
  const recipeId = listRecipes(db)[0]!.id;
  applyPlan(db, [{ recipeId, slotType: "main" }], NEXT_WEEK);

  assert.equal(currentPlan(db)!.dishes.length, 0);
  assert.deepEqual(
    planHistory(db)[0]!.items.map((item) => [item.name, item.slotType]),
    [
      ["Leberkäse", "main"],
      ["Weißwurst", null],
    ],
  );
  assert.equal(refusal(() => removeDish(db, id)), "Das Gericht gehört zu einem früheren Plan.");
});

test("hält eine Einheit, die ein eigenes Gericht braucht", () => {
  const db = openDb(":memory:");
  planWithRecipe(db);
  const packung = unitId(db, "Packung");
  addDish(db, { name: "Pizza", ingredients: [{ name: "Tiefkühlpizza", amount: 1, unitId: packung }] });

  assert.match(refusal(() => deleteUnit(db, packung)), /bei einem eigenen Gericht/);
});

test("a unit deleted meanwhile is refused in words", () => {
  const db = openDb(":memory:");
  planWithRecipe(db);
  const dish = { name: "Suppe", ingredients: [{ name: "Petersilie", amount: 1, unitId: 999 }] };
  assert.match(refusal(() => addDish(db, dish)), /Einheiten gibt es nicht mehr/);
  assert.equal(currentPlan(db)!.dishes.length, 0);
});
