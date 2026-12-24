// The draft on its way through the browser's storage, and the search over the
// recipes: both work on whole recipes, so they share one way of making them.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { Draft, Recipe } from "./api.ts";
import { packDraft, unpackDraft, withRecipes } from "./draft.ts";
import { searchRecipes, sortRecipes } from "./search.ts";

function recipe(id: number, name: string, items: string[] = [], more: Partial<Recipe> = {}): Recipe {
  return {
    id,
    name,
    type: "main",
    servings: 4,
    activeMin: 20,
    totalMin: 40,
    link: null,
    notes: null,
    archived: false,
    ingredients: items.map((item, i) => ({
      ingredientId: i, name: item, amount: 1, unitId: 1, unit: "Stück",
    })),
    seasons: [],
    weeksSinceCooked: null,
    ...more,
  };
}

const chili = recipe(1, "Chili");
const curry = recipe(2, "Curry");
const draft: Draft = {
  slots: [chili, curry].map((r) => ({ type: "main", active: "quick", total: null, recipe: r })),
  missing: 1,
  outOfSeason: 2,
  seen: [1, 2, 3],
};
const PLAN = "2026-08-14 18:00:00";
const stored = (now?: number) => JSON.parse(JSON.stringify(packDraft(draft, PLAN, now)));

test("a stored draft comes back as it was", () => {
  assert.deepEqual(unpackDraft(stored(), [chili, curry], PLAN), draft);
});

test("a stored draft takes today's recipes and drops what is gone", () => {
  const renamed = { ...chili, name: "Chili sin Carne" };
  const back = unpackDraft(stored(), [renamed], PLAN)!;
  assert.deepEqual(back.slots.map((slot) => slot.recipe.name), ["Chili sin Carne"]);
  assert.equal(unpackDraft(stored(), [], PLAN), null);
});

test("an archived recipe and one of the other pool leave the draft", () => {
  const left = withRecipes(draft, [{ ...chili, archived: true }, curry])!;
  assert.deepEqual(left.slots.map((slot) => slot.recipe.id), [2]);
  assert.equal(withRecipes(draft, [{ ...chili, archived: true }, { ...curry, type: "breakfast" }]), null);
});

test("an old draft and rubbish in the storage are no draft", () => {
  const now = Date.now();
  assert.equal(unpackDraft(stored(now - 8 * 86_400_000), [chili, curry], PLAN, now), null);
  for (const raw of [null, 4, "x", {}, { slots: [] }, { ...stored(), slots: [null] }]) assert.equal(unpackDraft(raw, [chili], PLAN), null);
});

test("a plan applied since the draft was drawn replaces it", () => {
  assert.equal(unpackDraft(stored(), [chili, curry], "2026-08-14 18:03:12"), null);
  assert.equal(unpackDraft(stored(), [chili, curry], null), null);
});

const risotto = recipe(3, "Kürbisrisotto", ["Hokkaidokürbis", "Reis"], { totalMin: 45, weeksSinceCooked: 2 });
const soup = recipe(4, "Suppe", ["Hokkaidokürbis", "Zwiebel"], { totalMin: 30, weeksSinceCooked: 9 });
const dumplings = recipe(5, "Knödel", ["Weißbrot"], { totalMin: 60 });
const all = [risotto, soup, dumplings];
const names = (search: string) => searchRecipes(all, search).map((found) => found.recipe.name);

test("finds a recipe by name and by ingredient, and says by which", () => {
  assert.deepEqual(searchRecipes(all, "kürbis").map((f) => [f.recipe.name, f.via]), [
    ["Kürbisrisotto", []],
    ["Suppe", ["Hokkaidokürbis"]],
  ]);
});

test("every word has to be found, umlauts or not", () => {
  assert.deepEqual(names("kurbis zwiebel"), ["Suppe"]);
  assert.deepEqual(names(" knodel "), ["Knödel"]);
  assert.deepEqual(names("weissbrot"), ["Knödel"]);
  assert.deepEqual(names("kürbis ananas"), []);
  assert.equal(names("").length, 3);
});

test("sorts by name, by the longest wait and by the quickest", () => {
  const order = (sort: "name" | "overdue" | "quick") => sortRecipes(all, sort).map((r) => r.id);
  assert.deepEqual(order("name"), [5, 3, 4]);
  assert.deepEqual(order("overdue"), [5, 4, 3]);
  assert.deepEqual(order("quick"), [4, 3, 5]);
});
