// The shopping list of a week. It is written once, when the plan is applied,
// and read back unchanged from then on — the ticks and strikes of the shopping
// trip live on these rows, so recomputing the list on every read would throw
// them away.
import type { DatabaseSync } from "node:sqlite";
import type { PlanItem } from "./plan.ts";
import { isoWeek } from "./weeks.ts";

/**
 * The way through the store, which is the order of the headings (WF-005).
 * `Sonstiges` closes the list and is left out here: it is where the schema puts
 * every ingredient no one has categorized, so it ranks behind anything named.
 */
const CATEGORY_ORDER = ["Obst & Gemüse", "Kühlregal", "Vorrat"];

/** The category the schema gives an ingredient nobody has sorted into the store. */
const REST = "Sonstiges";

/** One line of the list: `count` is the multiplier, `2× 200 g Tomaten`. */
export interface ShoppingLine {
  id: number;
  ingredientId: number;
  name: string;
  amount: number;
  unit: string;
  count: number;
  checked: boolean;
  struck: boolean;
  /** The dishes this line comes from; several, once lines were counted together. */
  sources: string[];
}

export interface ShoppingGroup {
  category: string;
  lines: ShoppingLine[];
}

export interface ShoppingList {
  /** ISO week, e.g. `'2026-W32'`. */
  week: string;
  groups: ShoppingGroup[];
}

/** A line before it is written: the same line item of several dishes, counted. */
interface CountedLine {
  ingredientId: number;
  name: string;
  amount: number;
  unitId: number;
  count: number;
  /** Recipe ids, in the order the dishes stand in the plan. */
  sources: number[];
}

/**
 * Writes the list of the dishes just applied. Runs inside `applyPlan`'s
 * transaction: a plan without its list would send the user shopping with
 * nothing to buy.
 */
export function writeShoppingList(db: DatabaseSync, planId: number, items: PlanItem[]): void {
  const item = db.prepare(
    `INSERT INTO shopping_items (plan_id, ingredient_id, amount, unit_id, count, position)
     VALUES (?, ?, ?, ?, ?, ?)`,
  );
  const source = db.prepare(
    "INSERT INTO shopping_item_sources (shopping_item_id, recipe_id) VALUES (?, ?)",
  );

  aggregate(items).forEach((line, i) => {
    const res = item.run(planId, line.ingredientId, line.amount, line.unitId, line.count, i);
    const itemId = Number(res.lastInsertRowid);
    for (const recipeId of line.sources) source.run(itemId, recipeId);
  });
}

/**
 * The aggregation of the SPEC: identical line items — same ingredient, same
 * amount, same unit — become one line with a multiplier. Amounts are never
 * summed and units never converted, so `200 g` and `1 Dose` of the same
 * ingredient stay two lines.
 */
function aggregate(items: PlanItem[]): CountedLine[] {
  const lines = new Map<string, CountedLine>();
  for (const { recipe } of items) {
    for (const ingredient of recipe.ingredients) {
      const key = `${ingredient.ingredientId}|${ingredient.amount}|${ingredient.unitId}`;
      const found = lines.get(key);
      if (found) {
        found.count += 1;
        // A dish that lists the ingredient twice counts twice but is one origin.
        if (!found.sources.includes(recipe.id)) found.sources.push(recipe.id);
        continue;
      }
      lines.set(key, {
        ingredientId: ingredient.ingredientId,
        name: ingredient.name,
        amount: ingredient.amount,
        unitId: ingredient.unitId,
        count: 1,
        sources: [recipe.id],
      });
    }
  }

  // The order inside a category. Sorted here so the stored positions already
  // carry it and a read doesn't have to sort again.
  return [...lines.values()].sort(
    (a, b) => a.name.localeCompare(b.name, "de") || a.amount - b.amount || a.unitId - b.unitId,
  );
}

/** The list of the week `now` falls in, or null while no plan has been applied. */
export function shoppingList(db: DatabaseSync, now = new Date()): ShoppingList | null {
  const week = isoWeek(now);
  const plan = db.prepare("SELECT id FROM plans WHERE week = ?").get(week) as
    | { id: number }
    | undefined;
  if (!plan) return null;
  return { week, groups: group(readLines(db, plan.id)) };
}

/** A line with the category it is filed under; the category itself isn't shown. */
type LineRow = ShoppingLine & { category: string };

function readLines(db: DatabaseSync, planId: number): LineRow[] {
  const rows = db
    .prepare(
      `SELECT s.id,
              s.ingredient_id AS ingredientId,
              i.name          AS name,
              i.category      AS category,
              s.amount,
              u.name          AS unit,
              s.count
         FROM shopping_items s
         JOIN ingredients i ON i.id = s.ingredient_id
         JOIN units u       ON u.id = s.unit_id
        WHERE s.plan_id = ?
        ORDER BY s.position, s.id`,
    )
    .all(planId) as unknown as Omit<LineRow, "sources">[];

  const sources = readSources(db, planId);
  return rows.map((row) => ({ ...row, sources: sources.get(row.id) ?? [] }));
}

/** The dish names per line, in the order the dishes were written. */
function readSources(db: DatabaseSync, planId: number): Map<number, string[]> {
  const rows = db
    .prepare(
      `SELECT src.shopping_item_id AS itemId, r.name AS name
         FROM shopping_item_sources src
         JOIN shopping_items s ON s.id = src.shopping_item_id
         JOIN recipes r        ON r.id = src.recipe_id
        WHERE s.plan_id = ?
        ORDER BY src.id`,
    )
    .all(planId) as unknown as { itemId: number; name: string }[];

  const byItem = new Map<number, string[]>();
  for (const row of rows) append(byItem, row.itemId, row.name);
  return byItem;
}

/** The lines under their headings, in store order. Empty categories are left out. */
function group(lines: LineRow[]): ShoppingGroup[] {
  const groups = new Map<string, ShoppingLine[]>();
  for (const { category, ...line } of lines) append(groups, category, line);

  return [...groups.entries()]
    .sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b, "de"))
    .map(([category, lines]) => ({ category, lines }));
}

function append<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const found = map.get(key);
  if (found) found.push(value);
  else map.set(key, [value]);
}

/** A category no one here knows sorts in before `Sonstiges`, which stays last. */
function rank(category: string): number {
  if (category === REST) return CATEGORY_ORDER.length + 1;
  const found = CATEGORY_ORDER.indexOf(category);
  return found === -1 ? CATEGORY_ORDER.length : found;
}
