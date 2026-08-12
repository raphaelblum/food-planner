// The plan of a week, once the draft has been applied. Unlike the draft this
// is what lasts: it survives a restart, and its cook events are what the draw
// in `draw.ts` reads back as the rotation's history.
import type { DatabaseSync } from "node:sqlite";
import { inTransaction } from "./db.ts";
import { httpMessage } from "./http.ts";
import { listRecipes, type Recipe, type RecipeType } from "./recipes.ts";
import { writeShoppingList } from "./shopping.ts";
import { isoWeek } from "./weeks.ts";

/** A dish of the draft, as it is handed over for applying. */
export interface PlanEntry {
  recipeId: number;
  slotType: RecipeType;
}

/** A dish of a stored plan, with the recipe read back for the plan view. */
export interface PlanItem {
  slotType: RecipeType;
  recipe: Recipe;
}

export interface WeekPlan {
  /** ISO week, e.g. `'2026-W32'`. */
  week: string;
  items: PlanItem[];
}

/**
 * Makes the draft the plan of the week `now` falls in and counts every dish as
 * cooked (SPEC "Entwurf → Übernahme"). Applying twice in the same week doesn't
 * add a second plan, it replaces the first one — that way a correction doesn't
 * count the same week's dishes twice in the rotation.
 */
export function applyPlan(db: DatabaseSync, entries: PlanEntry[], now = new Date()): WeekPlan {
  const week = isoWeek(now);
  const items = readItems(db, entries);
  return inTransaction(db, () => {
    // Deleting the plan is enough: plan items, cook events and the shopping
    // list hang off it and go with it (schema.sql). Earlier weeks aren't
    // touched, they carry the twelve weeks the rotation looks back over.
    db.prepare("DELETE FROM plans WHERE week = ?").run(week);
    const res = db.prepare("INSERT INTO plans (week) VALUES (?)").run(week);
    const planId = Number(res.lastInsertRowid);

    const item = db.prepare(
      `INSERT INTO plan_items (plan_id, recipe_id, slot_type, position)
       VALUES (?, ?, ?, ?)`,
    );
    const event = db.prepare("INSERT INTO cook_events (recipe_id, week, plan_id) VALUES (?, ?, ?)");
    entries.forEach((entry, i) => {
      item.run(planId, entry.recipeId, entry.slotType, i);
      event.run(entry.recipeId, week, planId);
    });

    // The list belongs to the same step (SPEC "Plan übernehmen … erzeugt die
    // Einkaufsliste"), so it is written here and not on the first look into the
    // shopping area.
    writeShoppingList(db, planId, items);

    return { week, items };
  });
}

/**
 * The dishes behind the ids. A recipe standing twice would also be cooked
 * twice (SPEC "ein Rezept höchstens einmal pro Plan"), which is the very
 * double count the replacing exists to avoid — so it is refused here rather
 * than written and later wondered about.
 */
function readItems(db: DatabaseSync, entries: PlanEntry[]): PlanItem[] {
  const recipes = new Map(listRecipes(db).map((recipe) => [recipe.id, recipe]));
  const seen = new Set<number>();
  return entries.map((entry) => {
    const recipe = recipes.get(entry.recipeId);
    if (!recipe) throw httpMessage(400, `unknown recipe ${entry.recipeId}`);
    if (seen.has(entry.recipeId)) throw httpMessage(400, `recipe ${entry.recipeId} stands twice`);
    seen.add(entry.recipeId);
    return { slotType: entry.slotType, recipe };
  });
}

/** The plan of the week `now` falls in, or null while none has been applied. */
export function currentPlan(db: DatabaseSync, now = new Date()): WeekPlan | null {
  return readPlan(db, isoWeek(now));
}

function readPlan(db: DatabaseSync, week: string): WeekPlan | null {
  const plan = db.prepare("SELECT id FROM plans WHERE week = ?").get(week) as
    | { id: number }
    | undefined;
  if (!plan) return null;

  const rows = db
    .prepare(
      `SELECT recipe_id AS recipeId, slot_type AS slotType
         FROM plan_items
        WHERE plan_id = ?
        ORDER BY position, id`,
    )
    .all(plan.id) as unknown as { recipeId: number; slotType: RecipeType }[];

  // The whole recipe, ingredients included: the plan view shows the times, and
  // the shopping list is built from the same rows.
  const byId = new Map(listRecipes(db).map((recipe) => [recipe.id, recipe]));
  return {
    week,
    items: rows.map((row) => ({ slotType: row.slotType, recipe: byId.get(row.recipeId)! })),
  };
}
