// The unit list is what the recipes point at, so what is pinned here is what
// the management view may do to it without a recipe noticing: renaming carries
// through everywhere, and a unit still in use doesn't go away.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { openDb } from "./db.ts";
import { HttpError } from "./http.ts";
import { applyPlan } from "./plan.ts";
import { createRecipe, listRecipes, updateRecipe } from "./recipes.ts";
import { deleteUnit, ensureUnit, listUnits, renameUnit, reorderUnits } from "./units.ts";

function emptyDb(): DatabaseSync {
  return openDb(":memory:");
}

function unitId(db: DatabaseSync, name: string): number {
  return (db.prepare("SELECT id FROM units WHERE name = ?").get(name) as { id: number }).id;
}

/** A recipe with a single ingredient line — enough to hold on to a unit. */
function addRecipe(db: DatabaseSync, name: string, amount: number, unit: string): void {
  createRecipe(db, {
    name,
    type: "main",
    servings: 4,
    activeMin: 20,
    totalMin: 25,
    ingredients: [{ name: "Öl", amount, unitId: unitId(db, unit) }],
  });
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

test("benennt eine Einheit in allen Rezepten um, ohne Mengen zu verlieren", () => {
  const db = emptyDb();
  addRecipe(db, "Salat", 2, "EL");

  renameUnit(db, unitId(db, "EL"), "Esslöffel");

  const [line] = listRecipes(db)[0]!.ingredients;
  assert.equal(line?.unit, "Esslöffel");
  assert.equal(line?.amount, 2);
  assert.equal(
    listUnits(db).some((unit) => unit.name === "EL"),
    false,
  );
});

test("nimmt für eine Einheit keinen leeren Namen an", () => {
  const db = emptyDb();

  assert.match(refusal(() => renameUnit(db, unitId(db, "EL"), "  ")), /Name fehlt/);
  assert.equal(listUnits(db).some((unit) => unit.name === "EL"), true);
});

test("legt keine zweite Einheit mit demselben Namen an", () => {
  const db = emptyDb();

  // Sonst hängen zwei „TL" in der Auswahlliste und die Rezepte teilen sich auf.
  assert.match(refusal(() => renameUnit(db, unitId(db, "EL"), "tl")), /gibt es schon/);
  assert.deepEqual(
    listUnits(db).filter((unit) => unit.name.toLowerCase() === "tl").length,
    1,
  );
});

test("lässt eine Einheit auf ihren eigenen Namen umbenennen", () => {
  const db = emptyDb();
  const id = unitId(db, "EL");

  // Groß-/Kleinschreibung korrigieren ist kein Namenskonflikt mit sich selbst.
  renameUnit(db, id, "el");

  assert.equal(listUnits(db).find((unit) => unit.id === id)?.name, "el");
});

test("löscht eine Einheit, die kein Rezept benutzt", () => {
  const db = emptyDb();

  deleteUnit(db, unitId(db, "Prise"));

  assert.equal(listUnits(db).some((unit) => unit.name === "Prise"), false);
});

test("löscht keine Einheit, die eine Zutatenzeile benutzt, und sagt warum", () => {
  const db = emptyDb();
  addRecipe(db, "Salat", 2, "EL");
  addRecipe(db, "Suppe", 1, "EL");

  // Sonst stünde die Menge in einem Rezept ohne Einheit da.
  const said = refusal(() => deleteUnit(db, unitId(db, "EL")));
  assert.match(said, /EL/);
  assert.match(said, /2 Zutatenzeilen/);
  assert.equal(listUnits(db).some((unit) => unit.name === "EL"), true);
});

test("löscht keine Einheit, die noch auf der Einkaufsliste steht", () => {
  const db = emptyDb();
  addRecipe(db, "Salat", 2, "EL");
  applyPlan(db, [{ recipeId: listRecipes(db)[0]!.id, slotType: "main" }], new Date());
  // Das Rezept nimmt eine andere Einheit; die Liste der Woche behält die alte.
  const salat = listRecipes(db)[0]!;
  updateRecipe(db, salat.id, {
    ...salat,
    ingredients: [{ name: "Öl", amount: 2, unitId: unitId(db, "TL") }],
  });

  const said = refusal(() => deleteUnit(db, unitId(db, "EL")));
  assert.match(said, /Einkaufsliste/);
  assert.equal(listUnits(db).some((unit) => unit.name === "EL"), true);
});

test("sortiert die Einheiten in die übergebene Reihenfolge", () => {
  const db = emptyDb();
  const names = listUnits(db).map((unit) => unit.name);
  const moved = [names.at(-1)!, ...names.slice(0, -1)];

  reorderUnits(db, moved.map((name) => unitId(db, name)));

  // Die Reihenfolge ist die des Auswahlfelds im Rezept-Editor.
  assert.deepEqual(listUnits(db).map((unit) => unit.name), moved);
});

test("behält eine Einheit, die die übergebene Reihenfolge nicht kennt", () => {
  const db = emptyDb();
  const known = listUnits(db).map((unit) => unit.id);
  // Ein Import hat „Stängel" angehängt, während die Verwaltungsansicht offen
  // war: die schickt ihre Reihenfolge ohne die neue Einheit.
  ensureUnit(db, "Stängel");

  reorderUnits(db, known);

  assert.equal(listUnits(db).at(-1)?.name, "Stängel");
  assert.equal(listUnits(db).length, known.length + 1);
});
