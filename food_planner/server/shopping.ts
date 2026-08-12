// The shopping list of a week. It is written once, when the plan is applied,
// and read back unchanged from then on — the ticks and strikes of the shopping
// trip live on these rows, so recomputing the list on every read would throw
// them away.
import type { DatabaseSync } from "node:sqlite";
import { httpMessage } from "./http.ts";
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

/**
 * One line of the list: `count` is the multiplier, `2× 200 g Tomaten`. A
 * free-text entry has no ingredient behind it and therefore no amount either —
 * `Klopapier` is the whole line.
 */
export interface ShoppingLine {
  id: number;
  ingredientId: number | null;
  name: string;
  amount: number | null;
  unit: string | null;
  count: number;
  /** In the cart. */
  checked: boolean;
  /** Already at home, so it isn't bought — a different thing from `checked`. */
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

// ---- The shopping trip ----

/** What a line carries from the trip; both together, so one tap can set both. */
export interface LineState {
  checked?: boolean;
  struck?: boolean;
}

/**
 * Ticks or strikes one line. The state sits here rather than in the browser
 * because two phones split the same list in the store and have to see each
 * other's ticks (SPEC "auch arbeitsteilig auf zwei Handys sinnvoll").
 */
export function setLineState(db: DatabaseSync, id: number, state: LineState): void {
  // What the request doesn't mention arrives as null and keeps its stored value,
  // so ticking a line doesn't quietly un-strike it.
  const res = db
    .prepare(
      `UPDATE shopping_items
          SET checked = COALESCE(?, checked),
              struck  = COALESCE(?, struck)
        WHERE id = ?`,
    )
    .run(flag(state.checked), flag(state.struck), id);
  if (res.changes === 0) throw httpMessage(404, `unknown shopping item ${id}`);
}

function flag(value: boolean | undefined): number | null {
  return value === undefined ? null : value ? 1 : 0;
}

/**
 * Adds what stands in no recipe („Klopapier"). It goes to the end of the list:
 * without an ingredient it has no category to sort it into, so it shares the
 * heading of everything else uncategorized.
 */
export function addManualLine(db: DatabaseSync, text: string, now = new Date()): void {
  const clean = text.trim();
  if (!clean) throw httpMessage(400, "Ein Eintrag fehlt.");

  const planId = currentPlanId(db, now);
  if (planId === null) throw httpMessage(409, "Für diese Woche gibt es noch keinen Plan.");

  const { next } = db
    .prepare("SELECT COALESCE(MAX(position), -1) + 1 AS next FROM shopping_items WHERE plan_id = ?")
    .get(planId) as { next: number };
  db.prepare(
    "INSERT INTO shopping_items (plan_id, manual_text, position) VALUES (?, ?, ?)",
  ).run(planId, clean, next);
}

/**
 * Removes a free-text entry. A line from a dish stays: it would be gone from
 * the list without the plan changing, and striking already covers "we have it".
 */
export function removeManualLine(db: DatabaseSync, id: number): void {
  const row = db.prepare("SELECT manual_text AS text FROM shopping_items WHERE id = ?").get(id) as
    | { text: string | null }
    | undefined;
  if (!row) throw httpMessage(404, `unknown shopping item ${id}`);
  if (row.text === null) {
    throw httpMessage(409, "Die Zeile kommt aus einem Gericht — dafür ist das Streichen da.");
  }
  db.prepare("DELETE FROM shopping_items WHERE id = ?").run(id);
}

// ---- Reading ----

/** The list of the week `now` falls in, or null while no plan has been applied. */
export function shoppingList(db: DatabaseSync, now = new Date()): ShoppingList | null {
  const planId = currentPlanId(db, now);
  if (planId === null) return null;
  return { week: isoWeek(now), groups: group(readLines(db, planId)) };
}

/** The plan the list of the running week hangs off, or null while there is none. */
function currentPlanId(db: DatabaseSync, now: Date): number | null {
  const plan = db.prepare("SELECT id FROM plans WHERE week = ?").get(isoWeek(now)) as
    | { id: number }
    | undefined;
  return plan?.id ?? null;
}

/** A line with the category it is filed under; the category itself isn't shown. */
type LineRow = ShoppingLine & { category: string };

function readLines(db: DatabaseSync, planId: number): LineRow[] {
  const rows = db
    .prepare(
      `SELECT s.id,
              s.ingredient_id                AS ingredientId,
              COALESCE(i.name, s.manual_text) AS name,
              COALESCE(i.category, ?)         AS category,
              s.amount,
              u.name                          AS unit,
              s.count,
              s.checked,
              s.struck
         FROM shopping_items s
         LEFT JOIN ingredients i ON i.id = s.ingredient_id
         LEFT JOIN units u       ON u.id = s.unit_id
        WHERE s.plan_id = ?
        ORDER BY s.position, s.id`,
    )
    .all(REST, planId) as unknown as (Omit<LineRow, "checked" | "struck" | "sources"> & {
    checked: number;
    struck: number;
  })[];

  const sources = readSources(db, planId);
  return rows.map((row) => ({
    ...row,
    checked: row.checked === 1,
    struck: row.struck === 1,
    sources: sources.get(row.id) ?? [],
  }));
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
