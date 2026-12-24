// The shopping list of the current plan. It is written once, when the plan is
// applied, and read back unchanged from then on — the ticks and strikes of the
// shopping trip live on these rows, so recomputing the list on every read would
// throw them away. When the next plan takes over, its list takes over with it;
// the old one stays in the database but is shown nowhere (issue 09). Manual
// lines are the exception: they belong to no plan and stay on the list until
// they are bought or struck (issue 11). A one-off dish added to the plan later
// adds its lines to the stored list rather than rewriting it, and so does a
// change to „Jede Woche", whose items every applied plan writes afresh.
import type { DatabaseSync } from "node:sqlite";
import { listCategories, UNSORTED } from "./categories.ts";
import { freshId } from "./db.ts";
import { httpMessage } from "./http.ts";
import type { PlanItem } from "./plan.ts";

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
  /** Handed over to Bring, where the shopping goes on (`bring.ts`). */
  sent: boolean;
  /** The dishes this line comes from; several, once lines were counted together. */
  sources: string[];
}

export interface ShoppingGroup {
  category: string;
  lines: ShoppingLine[];
}

export interface ShoppingList {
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
export function writeShoppingList(db: DatabaseSync, planId: number, items: Pick<PlanItem, "recipe">[]): void {
  const item = db.prepare(
    `INSERT INTO shopping_items (id, plan_id, ingredient_id, amount, unit_id, count, position)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  );
  const source = db.prepare(
    "INSERT INTO shopping_item_sources (shopping_item_id, recipe_id) VALUES (?, ?)",
  );

  aggregate(items).forEach((line, i) => {
    const itemId = freshId(db, "shopping_items");
    item.run(itemId, planId, line.ingredientId, line.amount, line.unitId, line.count, i);
    for (const recipeId of line.sources) source.run(itemId, recipeId);
  });
}

/**
 * The aggregation of the SPEC: identical line items — same ingredient, same
 * amount, same unit — become one line with a multiplier. Amounts are never
 * summed and units never converted, so `200 g` and `1 Dose` of the same
 * ingredient stay two lines.
 */
function aggregate(items: Pick<PlanItem, "recipe">[]): CountedLine[] {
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
  return [...lines.values()].sort(lineOrder);
}

/** The order of lines inside a category: by name, then amount, then unit. */
function lineOrder(
  a: { name: string; amount: number; unitId: number },
  b: { name: string; amount: number; unitId: number },
): number {
  return a.name.localeCompare(b.name, "de") || a.amount - b.amount || a.unitId - b.unitId;
}

// ---- One-off dishes ----

/**
 * Puts a one-off dish's line items onto the plan's list. They are counted like
 * a recipe's: a line that is already there takes one more, a new one goes in.
 * A tick or strike on the line stays — whoever ticked `Breze` will see the
 * count go up. A line already in Bring is due there again: the count it has
 * there is the old one.
 */
export function addDishLines(db: DatabaseSync, planId: number, dishId: number): void {
  const source = db.prepare(
    `INSERT INTO shopping_item_dish_sources (shopping_item_id, dish_id) VALUES (?, ?)
     ON CONFLICT DO NOTHING`,
  );
  for (const item of dishItems(db, dishId)) source.run(putLine(db, planId, item), dishId);
  sortPlanLines(db, planId);
}

/**
 * Takes a dish's share off the list again: one count per line item, and the
 * line goes once nothing is left of it. The source rows go with the dish.
 */
export function removeDishLines(db: DatabaseSync, planId: number, dishId: number): void {
  for (const item of dishItems(db, dishId)) {
    const found = findLine(db, planId, item);
    if (found) takeLine(db, found);
  }
}

/**
 * One more of a line item on the plan's list: the line with the same key takes
 * one more, otherwise a new one goes in. Answers with the line's id. A line
 * already in Bring is due there again: the count it has there is the old one.
 */
function putLine(db: DatabaseSync, planId: number, item: LineKey): number {
  const found = findLine(db, planId, item);
  if (found) {
    db.prepare("UPDATE shopping_items SET count = count + 1, sent = 0 WHERE id = ?").run(found.id);
    return found.id;
  }
  const id = freshId(db, "shopping_items");
  db.prepare(
    `INSERT INTO shopping_items (id, plan_id, ingredient_id, amount, unit_id, count)
     VALUES (?, ?, ?, ?, ?, 1)`,
  ).run(id, planId, item.ingredientId, item.amount, item.unitId);
  return id;
}

/**
 * One less of a line: it goes once nothing is left of it. A line in Bring that
 * keeps a count is due there again, with the smaller one.
 */
function takeLine(db: DatabaseSync, line: { id: number; count: number }): void {
  if (line.count > 1) {
    db.prepare("UPDATE shopping_items SET count = count - 1, sent = 0 WHERE id = ?").run(line.id);
  } else {
    db.prepare("DELETE FROM shopping_items WHERE id = ?").run(line.id);
  }
}

// ---- Jede Woche ----

/** The origin a weekly item's line names, „aus: Jede Woche". */
export const WEEKLY = "Jede Woche";

/**
 * Puts every weekly item onto a freshly applied plan's list. Runs inside
 * `applyPlan`'s transaction, after the dishes' lines: an item the same as a
 * recipe's line item is counted with it, like a second dish would be.
 */
export function writeWeeklyLines(db: DatabaseSync, planId: number): void {
  const ids = db.prepare("SELECT id FROM weekly_items").all() as unknown as { id: number }[];
  for (const { id } of ids) putWeeklyLine(db, planId, id);
  sortPlanLines(db, planId);
}

/** Puts one weekly item onto the plan's list — the one just added or changed. */
export function addWeeklyLine(db: DatabaseSync, planId: number, weeklyId: number): void {
  putWeeklyLine(db, planId, weeklyId);
  sortPlanLines(db, planId);
}

function putWeeklyLine(db: DatabaseSync, planId: number, weeklyId: number): void {
  const item = db
    .prepare(
      `SELECT ingredient_id AS ingredientId, amount, unit_id AS unitId
         FROM weekly_items WHERE id = ?`,
    )
    .get(weeklyId) as unknown as LineKey;
  db.prepare(
    `INSERT INTO shopping_item_weekly_sources (shopping_item_id, weekly_item_id) VALUES (?, ?)
     ON CONFLICT DO NOTHING`,
  ).run(putLine(db, planId, item), weeklyId);
}

/**
 * Takes a weekly item's share off the plan's list. Found by its source row and
 * not by its key: when the amount has just changed, the key on the list is the
 * old one.
 */
export function removeWeeklyLine(db: DatabaseSync, planId: number, weeklyId: number): void {
  const line = db
    .prepare(
      `SELECT s.id, s.count
         FROM shopping_items s
         JOIN shopping_item_weekly_sources ws ON ws.shopping_item_id = s.id
        WHERE ws.weekly_item_id = ? AND s.plan_id = ?`,
    )
    .get(weeklyId, planId) as { id: number; count: number } | undefined;
  if (!line) return;
  db.prepare(
    "DELETE FROM shopping_item_weekly_sources WHERE shopping_item_id = ? AND weekly_item_id = ?",
  ).run(line.id, weeklyId);
  takeLine(db, line);
}

interface LineKey {
  ingredientId: number;
  amount: number;
  unitId: number;
}

function dishItems(db: DatabaseSync, dishId: number): LineKey[] {
  return db
    .prepare(
      `SELECT ingredient_id AS ingredientId, amount, unit_id AS unitId
         FROM plan_dish_ingredients
        WHERE dish_id = ?
        ORDER BY position, id`,
    )
    .all(dishId) as unknown as LineKey[];
}

/** The plan's line with the same key `aggregate` counts by. */
function findLine(
  db: DatabaseSync,
  planId: number,
  key: LineKey,
): { id: number; count: number } | undefined {
  return db
    .prepare(
      `SELECT id, count FROM shopping_items
        WHERE plan_id = ? AND ingredient_id = ? AND amount = ? AND unit_id = ?`,
    )
    .get(planId, key.ingredientId, key.amount, key.unitId) as
    | { id: number; count: number }
    | undefined;
}

/**
 * Numbers the plan's lines again in the order `aggregate` gives them, so a line
 * added later stands where it would have stood from the start rather than at
 * the end of its category.
 */
function sortPlanLines(db: DatabaseSync, planId: number): void {
  const rows = db
    .prepare(
      `SELECT s.id, i.name, s.amount, s.unit_id AS unitId
         FROM shopping_items s
         JOIN ingredients i ON i.id = s.ingredient_id
        WHERE s.plan_id = ?`,
    )
    .all(planId) as unknown as { id: number; name: string; amount: number; unitId: number }[];
  rows.sort(lineOrder);
  const update = db.prepare("UPDATE shopping_items SET position = ? WHERE id = ?");
  rows.forEach((row, i) => update.run(i, row.id));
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
  if (res.changes === 0) throw httpMessage(404, "Die Zeile steht nicht mehr auf der Liste.");
}

function flag(value: boolean | undefined): number | null {
  return value === undefined ? null : value ? 1 : 0;
}

/**
 * Adds what stands in no recipe („Klopapier"). It belongs to no plan: an open
 * errand survives handover, replacement and every week boundary (issue 11).
 * It goes to the end of its heading. Which one that is, `readLines` decides: a
 * text that names a known ingredient („Milch") stands on that one's shelf, and
 * everything else shares the heading of the uncategorized.
 */
export function addManualLine(db: DatabaseSync, text: string): void {
  const clean = text.trim();
  if (!clean) throw httpMessage(400, "Ein Eintrag fehlt.");

  // Without a plan there is no list to see the entry on, so it is refused
  // rather than stored invisibly.
  if (currentPlanId(db) === null) throw httpMessage(409, "Es gibt noch keinen Plan.");

  const { next } = db
    .prepare(
      "SELECT COALESCE(MAX(position), -1) + 1 AS next FROM shopping_items WHERE plan_id IS NULL",
    )
    .get() as { next: number };
  db.prepare("INSERT INTO shopping_items (id, manual_text, position) VALUES (?, ?, ?)").run(
    freshId(db, "shopping_items"),
    clean,
    next,
  );
}

/**
 * Removes a free-text entry. A line from a dish stays: it would be gone from
 * the list without the plan changing, and striking already covers "we have it".
 */
export function removeManualLine(db: DatabaseSync, id: number): void {
  const row = db.prepare("SELECT manual_text AS text FROM shopping_items WHERE id = ?").get(id) as
    | { text: string | null }
    | undefined;
  if (!row) throw httpMessage(404, "Die Zeile steht nicht mehr auf der Liste.");
  if (row.text === null) {
    throw httpMessage(409, "Die Zeile kommt aus einem Gericht — dafür ist das Streichen da.");
  }
  db.prepare("DELETE FROM shopping_items WHERE id = ?").run(id);
}

/**
 * Clears the bought, the struck and the sent manual lines. Runs inside
 * `applyPlan`'s transaction — the handover is the moment the list starts over:
 * what is done goes with the old shopping trip, what is still open stays (issue
 * 11). A line in Bring is done here; Bring has it.
 */
export function sweepDoneManualLines(db: DatabaseSync): void {
  db.prepare(
    "DELETE FROM shopping_items WHERE plan_id IS NULL AND (checked = 1 OR struck = 1 OR sent = 1)",
  ).run();
}

// ---- Never bought ----

/**
 * Marks an ingredient as never bought, or takes that back. It sticks to the
 * ingredient, so it holds for every recipe and every week after; the recipes
 * keep it. The list hides it on reading, which is why this changes no line.
 */
export function setNeverBuy(db: DatabaseSync, ingredientId: number, never: boolean): void {
  const known = db.prepare("SELECT 1 FROM ingredients WHERE id = ?").get(ingredientId);
  if (!known) throw httpMessage(404, `unknown ingredient ${ingredientId}`);

  if (never) {
    db.prepare(
      "INSERT INTO ingredient_never_buy (ingredient_id) VALUES (?) ON CONFLICT DO NOTHING",
    ).run(ingredientId);
  } else {
    db.prepare("DELETE FROM ingredient_never_buy WHERE ingredient_id = ?").run(ingredientId);
  }
}

// ---- Reading ----

/** The list of the current plan, or null while no plan has been applied. */
export function shoppingList(db: DatabaseSync): ShoppingList | null {
  const planId = currentPlanId(db);
  if (planId === null) return null;
  return { groups: group(readLines(db, planId), listCategories(db)) };
}

/**
 * The plan the list hangs off — the last applied one, like `currentPlan` in
 * `plan.ts` (repeated here because a runtime import would close a cycle:
 * `plan.ts` already imports `writeShoppingList` from this file).
 */
export function currentPlanId(db: DatabaseSync): number | null {
  const plan = db
    .prepare("SELECT id FROM plans ORDER BY created_at DESC, id DESC LIMIT 1")
    .get() as { id: number } | undefined;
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
              COALESCE(i.category,
                       (SELECT known.category FROM ingredients known
                         WHERE fold(known.name) = fold(s.manual_text)
                         LIMIT 1),
                       ?)                     AS category,
              s.amount,
              u.name                          AS unit,
              s.count,
              s.checked,
              s.struck,
              s.sent
         FROM shopping_items s
         LEFT JOIN ingredients i ON i.id = s.ingredient_id
         LEFT JOIN units u       ON u.id = s.unit_id
        WHERE (s.plan_id = ? OR s.plan_id IS NULL)
          -- Never bought: hidden here rather than left out when the list is
          -- written, so taking the ingredient back restores its lines as they
          -- were. A free-text line has no ingredient and always shows.
          AND (s.ingredient_id IS NULL
               OR s.ingredient_id NOT IN (SELECT ingredient_id FROM ingredient_never_buy))
        -- Manual lines carry a position sequence of their own, so they sort
        -- behind the plan's lines instead of interleaving with them.
        ORDER BY (s.plan_id IS NULL), s.position, s.id`,
    )
    .all(UNSORTED, planId) as unknown as (Omit<
    LineRow,
    "checked" | "struck" | "sent" | "sources"
  > & {
    checked: number;
    struck: number;
    sent: number;
  })[];

  const sources = readSources(db, planId);
  return rows.map((row) => ({
    ...row,
    checked: row.checked === 1,
    struck: row.struck === 1,
    sent: row.sent === 1,
    sources: sources.get(row.id) ?? [],
  }));
}

/**
 * The dish names per line, in the order the dishes were written — the recipes
 * of the plan first, then the one-off dishes in the order they were added, and
 * „Jede Woche" last.
 */
function readSources(db: DatabaseSync, planId: number): Map<number, string[]> {
  const rows = db
    .prepare(
      `SELECT itemId, name FROM (
         SELECT src.shopping_item_id AS itemId, r.name AS name, 0 AS kind, src.id AS rank
           FROM shopping_item_sources src
           JOIN shopping_items s ON s.id = src.shopping_item_id
           JOIN recipes r        ON r.id = src.recipe_id
          WHERE s.plan_id = ?
         UNION ALL
         SELECT ds.shopping_item_id, d.name, 1, d.position
           FROM shopping_item_dish_sources ds
           JOIN shopping_items s ON s.id = ds.shopping_item_id
           JOIN plan_dishes d    ON d.id = ds.dish_id
          WHERE s.plan_id = ?
         UNION ALL
         SELECT ws.shopping_item_id, ?, 2, 0
           FROM shopping_item_weekly_sources ws
           JOIN shopping_items s ON s.id = ws.shopping_item_id
          WHERE s.plan_id = ?
       )
       ORDER BY kind, rank`,
    )
    .all(planId, planId, WEEKLY, planId) as unknown as { itemId: number; name: string }[];

  const byItem = new Map<number, string[]>();
  for (const row of rows) append(byItem, row.itemId, row.name);
  return byItem;
}

/** The lines under their headings, in store order. Empty categories are left out. */
function group(lines: LineRow[], order: string[]): ShoppingGroup[] {
  const groups = new Map<string, ShoppingLine[]>();
  for (const { category, ...line } of lines) append(groups, category, line);

  return [...groups.entries()]
    .sort(([a], [b]) => rank(a, order) - rank(b, order) || a.localeCompare(b, "de"))
    .map(([category, lines]) => ({ category, lines }));
}

function append<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const found = map.get(key);
  if (found) found.push(value);
  else map.set(key, [value]);
}

/**
 * The place of a heading in the store order. Counted in double steps so that a
 * category the order doesn't know has a place of its own: it goes just ahead of
 * `Sonstiges`, the heading of everything nobody has sorted in — and behind it
 * when the order doesn't name that either.
 */
function rank(category: string, order: string[]): number {
  const found = order.indexOf(category);
  if (found !== -1) return found * 2;
  const unsorted = order.indexOf(UNSORTED);
  return unsorted === -1 ? order.length * 2 : unsorted * 2 - 1;
}
