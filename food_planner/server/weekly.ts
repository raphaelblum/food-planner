// „Jede Woche": what is bought every week whatever the plan says — Bananen,
// Joghurt, the snacks of the week. Every applied plan writes these items onto
// its own list (`writeWeeklyLines`), where they are ticked and struck like any
// recipe's line and go with the plan; the next plan brings them back unticked.
// A change here reaches the list that stands right away, the way a one-off
// dish brings its lines and takes them again.
import type { DatabaseSync } from "node:sqlite";
import { inTransaction } from "./db.ts";
import { httpMessage } from "./http.ts";
import { ensureIngredient, type IngredientInput } from "./recipes.ts";
import { addWeeklyLine, currentPlanId, removeWeeklyLine } from "./shopping.ts";

/** A weekly item as its page shows it. */
export interface WeeklyItem {
  id: number;
  ingredientId: number;
  name: string;
  amount: number;
  unitId: number;
  unit: string;
  /**
   * Never bought wins, so the list hides the line; the page says so, or the
   * item would seem to be missing for no reason.
   */
  neverBuy: boolean;
}

/** The weekly items, by name. */
export function listWeekly(db: DatabaseSync): WeeklyItem[] {
  const rows = db
    .prepare(
      `SELECT w.id, w.ingredient_id AS ingredientId, i.name, w.amount,
              w.unit_id AS unitId, u.name AS unit,
              EXISTS (SELECT 1 FROM ingredient_never_buy WHERE ingredient_id = i.id) AS neverBuy
         FROM weekly_items w
         JOIN ingredients i ON i.id = w.ingredient_id
         JOIN units u       ON u.id = w.unit_id`,
    )
    .all() as unknown as (Omit<WeeklyItem, "neverBuy"> & { neverBuy: number })[];
  return rows
    .map((row) => ({ ...row, neverBuy: row.neverBuy === 1 }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
}

/**
 * Adds a weekly item. Without a plan it is only stored — the page shows it,
 * and the first plan puts it on the list.
 */
export function addWeekly(db: DatabaseSync, input: IngredientInput): void {
  check(db, input);
  inTransaction(db, () => {
    const ingredientId = ingredientOnce(db, input.name);
    const res = db
      .prepare("INSERT INTO weekly_items (ingredient_id, amount, unit_id) VALUES (?, ?, ?)")
      .run(ingredientId, input.amount, input.unitId);
    const planId = currentPlanId(db);
    if (planId !== null) addWeeklyLine(db, planId, Number(res.lastInsertRowid));
  });
}

/**
 * Changes a weekly item: its old share leaves the list and the new one goes on.
 * A tick on the old line may get lost that way — a change mid-week is rare,
 * and the line it lands on may be another one altogether. Saving it unchanged
 * leaves the list alone.
 */
export function updateWeekly(db: DatabaseSync, id: number, input: IngredientInput): void {
  const old = readItem(db, id);
  check(db, input);
  inTransaction(db, () => {
    const ingredientId = ingredientOnce(db, input.name, id);
    if (
      ingredientId === old.ingredientId &&
      input.amount === old.amount &&
      input.unitId === old.unitId
    ) {
      return;
    }
    const planId = currentPlanId(db);
    if (planId !== null) removeWeeklyLine(db, planId, id);
    db.prepare("UPDATE weekly_items SET ingredient_id = ?, amount = ?, unit_id = ? WHERE id = ?").run(
      ingredientId,
      input.amount,
      input.unitId,
      id,
    );
    if (planId !== null) addWeeklyLine(db, planId, id);
  });
}

/** Takes a weekly item off, and its share off the list that stands. */
export function removeWeekly(db: DatabaseSync, id: number): void {
  readItem(db, id);
  inTransaction(db, () => {
    const planId = currentPlanId(db);
    if (planId !== null) removeWeeklyLine(db, planId, id);
    db.prepare("DELETE FROM weekly_items WHERE id = ?").run(id);
  });
}

function readItem(
  db: DatabaseSync,
  id: number,
): { ingredientId: number; amount: number; unitId: number } {
  const row = db
    .prepare(
      `SELECT ingredient_id AS ingredientId, amount, unit_id AS unitId
         FROM weekly_items WHERE id = ?`,
    )
    .get(id) as { ingredientId: number; amount: number; unitId: number } | undefined;
  if (!row) throw httpMessage(404, "Das steht nicht mehr in „Jede Woche“.");
  return row;
}

/** A line as complete as a recipe's, with a unit that exists. */
function check(db: DatabaseSync, input: IngredientInput): void {
  if (!input.name?.trim() || !(input.amount > 0) || !Number.isInteger(input.unitId)) {
    throw httpMessage(400, "Die Zeile ist unvollständig.");
  }
  if (!db.prepare("SELECT 1 FROM units WHERE id = ?").get(input.unitId)) {
    throw httpMessage(400, "Die Einheit gibt es nicht mehr.");
  }
}

/**
 * The ingredient behind the name, created if new — refused when another weekly
 * item already has it: more of it is a bigger amount, not a second line.
 */
function ingredientOnce(db: DatabaseSync, name: string, ignoreId?: number): number {
  const ingredientId = ensureIngredient(db, name);
  const clash = db
    .prepare(
      `SELECT i.name FROM weekly_items w JOIN ingredients i ON i.id = w.ingredient_id
        WHERE w.ingredient_id = ? AND w.id IS NOT ?`,
    )
    .get(ingredientId, ignoreId ?? null) as { name: string } | undefined;
  if (clash) throw httpMessage(409, `„${clash.name}“ steht schon in „Jede Woche“.`);
  return ingredientId;
}
