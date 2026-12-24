// The plan, once the draft has been applied. Unlike the draft this is what
// lasts: it survives a restart, and its cook events are what the draw in
// `draw.ts` reads back as the rotation's history. A plan stays current until
// the next one is applied (issue 09) — the real rhythm is the shopping cycle,
// not the calendar week, so the ISO week is rotation metadata and nothing else.
import type { DatabaseSync } from "node:sqlite";
import { freshId, inTransaction } from "./db.ts";
import { listDishes, type PlanDish } from "./dishes.ts";
import { httpMessage } from "./http.ts";
import { listRecipes, type Recipe, type RecipeType } from "./recipes.ts";
import {
  currentPlanId,
  sweepDoneManualLines,
  writeShoppingList,
  writeWeeklyLines,
} from "./shopping.ts";
import { isoWeek } from "./weeks.ts";

/** A dish of the draft, as it is handed over for applying. */
export interface PlanEntry {
  recipeId: number;
  slotType: RecipeType;
}

/** A dish of a stored plan, with the recipe read back for the plan view. */
export interface PlanItem {
  id: number;
  slotType: RecipeType;
  recipe: Recipe;
  /** Already eaten. A note for the household, the rotation doesn't read it. */
  done: boolean;
}

export interface WeekPlan {
  /** ISO week, e.g. `'2026-W32'`. Feeds the rotation; the UI shows `appliedAt`. */
  week: string;
  /**
   * Whether applying another plan now would replace this one instead of
   * following it — its list, ticks and one-off dishes would go with it.
   */
  thisWeek: boolean;
  /** When the plan was applied, UTC, `'2026-08-14 18:03:12'` — its name in the UI. */
  appliedAt: string;
  items: PlanItem[];
  /** The one-off dishes added to the plan after it was applied (`dishes.ts`). */
  dishes: PlanDish[];
}

/**
 * A plan as the history shows it: its name, and the dishes with their links.
 * A one-off dish has no slot type, and a link only when it came from Cookidoo.
 */
export interface HistoryEntry {
  appliedAt: string;
  items: { slotType: RecipeType | null; name: string; link: string | null }[];
}

/**
 * Makes the draft the plan of the week `now` falls in and counts every dish as
 * cooked (SPEC "Entwurf → Übernahme"). Applying twice in the same week doesn't
 * add a second plan, it replaces the first one — that way a correction doesn't
 * count the same week's dishes twice in the rotation.
 *
 * `knownPlan` is the `appliedAt` of the plan the asking phone has on its screen,
 * null for none. If another one stands by now, nothing is replaced: whoever is
 * asking has never seen it.
 */
export function applyPlan(
  db: DatabaseSync,
  entries: PlanEntry[],
  now = new Date(),
  knownPlan?: string | null,
): WeekPlan {
  const week = isoWeek(now);
  if (knownPlan !== undefined && knownPlan !== (currentPlan(db, now)?.appliedAt ?? null)) {
    throw httpMessage(409, "Inzwischen wurde ein anderer Plan übernommen.");
  }
  const dishes = readEntries(db, entries, now);
  return inTransaction(db, () => {
    // Deleting the plan is enough: plan items, cook events and the shopping
    // list hang off it and go with it (schema.sql). Earlier weeks aren't
    // touched, they carry the twelve weeks the rotation looks back over.
    db.prepare("DELETE FROM plans WHERE week = ?").run(week);
    const res = db.prepare("INSERT INTO plans (week) VALUES (?)").run(week);
    const planId = Number(res.lastInsertRowid);
    const { appliedAt } = db
      .prepare("SELECT created_at AS appliedAt FROM plans WHERE id = ?")
      .get(planId) as { appliedAt: string };

    const item = db.prepare(
      `INSERT INTO plan_items (id, plan_id, recipe_id, slot_type, position)
       VALUES (?, ?, ?, ?, ?)`,
    );
    const event = db.prepare("INSERT INTO cook_events (recipe_id, week, plan_id) VALUES (?, ?, ?)");
    const items = dishes.map(({ recipe, slotType }, i): PlanItem => {
      const id = freshId(db, "plan_items");
      item.run(id, planId, recipe.id, slotType, i);
      event.run(recipe.id, week, planId);
      return {
        id,
        slotType,
        // Read before the cook event above was written, which made it this week's.
        recipe: { ...recipe, weeksSinceCooked: 0 },
        done: false,
      };
    });

    // The list belongs to the same step (SPEC "Plan übernehmen … erzeugt die
    // Einkaufsliste"), so it is written here and not on the first look into the
    // shopping area.
    writeShoppingList(db, planId, items);
    // What is bought every week comes back with every plan, unticked.
    writeWeeklyLines(db, planId);
    // The handover also starts the list over: bought and struck manual lines
    // go, the still-open errands stay on the fresh list (issue 11).
    sweepDoneManualLines(db);

    return { week, thisWeek: true, appliedAt, items, dishes: [] };
  });
}

/**
 * The dishes behind the ids. A recipe standing twice would also be cooked
 * twice (SPEC "ein Rezept höchstens einmal pro Plan"), which is the very
 * double count the replacing exists to avoid — so it is refused here rather
 * than written and later wondered about.
 */
function readEntries(
  db: DatabaseSync,
  entries: PlanEntry[],
  now: Date,
): { slotType: RecipeType; recipe: Recipe }[] {
  const recipes = new Map(listRecipes(db, now).map((recipe) => [recipe.id, recipe]));
  const seen = new Set<number>();
  return entries.map((entry) => {
    const recipe = recipes.get(entry.recipeId);
    if (!recipe) throw httpMessage(400, "Ein Rezept aus dem Entwurf gibt es nicht mehr.");
    if (seen.has(entry.recipeId)) throw httpMessage(400, `recipe ${entry.recipeId} stands twice`);
    seen.add(entry.recipeId);
    return { slotType: entry.slotType, recipe };
  });
}

/**
 * The last applied plan, or null while none has been applied. It stays current
 * across week boundaries: the dishes are cooked until the next plan takes over,
 * not until Monday (issue 09).
 */
export function currentPlan(db: DatabaseSync, now = new Date()): WeekPlan | null {
  const plan = db
    .prepare(
      `SELECT id, week, created_at AS appliedAt
         FROM plans
        ORDER BY created_at DESC, id DESC
        LIMIT 1`,
    )
    .get() as { id: number; week: string; appliedAt: string } | undefined;
  if (!plan) return null;

  const rows = db
    .prepare(
      `SELECT id, recipe_id AS recipeId, slot_type AS slotType, done
         FROM plan_items
        WHERE plan_id = ?
        ORDER BY position, id`,
    )
    .all(plan.id) as unknown as {
    id: number;
    recipeId: number;
    slotType: RecipeType;
    done: number;
  }[];

  // The whole recipe, ingredients included: the plan view shows the times, and
  // the shopping list is built from the same rows.
  const byId = new Map(listRecipes(db, now).map((recipe) => [recipe.id, recipe]));
  return {
    week: plan.week,
    thisWeek: plan.week === isoWeek(now),
    appliedAt: plan.appliedAt,
    items: rows.map((row) => ({
      id: row.id,
      slotType: row.slotType,
      recipe: byId.get(row.recipeId)!,
      done: row.done === 1,
    })),
    dishes: listDishes(db, plan.id),
  };
}

/**
 * Marks a dish of the current plan as eaten, or as still to come. Stored rather
 * than kept in the browser for the same reason as the ticks of the shopping
 * list: two people cook from one plan. An earlier plan is history and isn't
 * ticked any more.
 */
export function setDone(
  db: DatabaseSync,
  table: "plan_items" | "plan_dishes",
  id: number,
  done: boolean,
): void {
  const row = db.prepare(`SELECT plan_id AS planId FROM ${table} WHERE id = ?`).get(id) as
    | { planId: number }
    | undefined;
  if (!row) throw httpMessage(404, "Das Gericht steht nicht mehr im Plan.");
  if (row.planId !== currentPlanId(db)) {
    throw httpMessage(409, "Das Gericht gehört zu einem früheren Plan.");
  }
  db.prepare(`UPDATE ${table} SET done = ? WHERE id = ?`).run(done ? 1 : 0, id);
}

/**
 * Every plan before the current one, newest first. The top entry is the week
 * still being cooked from right after a handover, so the dishes carry their
 * links — nothing else: the history shows what was planned, it isn't a plan.
 */
export function planHistory(db: DatabaseSync): HistoryEntry[] {
  const rows = db
    .prepare(
      `WITH earlier AS (
         SELECT id, created_at FROM plans
          WHERE id <> (SELECT id FROM plans ORDER BY created_at DESC, id DESC LIMIT 1)
       )
       SELECT planId, appliedAt, name, link, slotType FROM (
         SELECT p.id AS planId, p.created_at AS appliedAt, r.name, r.link,
                i.slot_type AS slotType, 0 AS oneOff, i.position, i.id AS rowId
           FROM earlier p
           JOIN plan_items i ON i.plan_id = p.id
           JOIN recipes r    ON r.id = i.recipe_id
         -- The one-off dishes after the drawn ones, as the plan view shows them.
         UNION ALL
         SELECT p.id, p.created_at, d.name, d.link, NULL, 1, d.position, d.id
           FROM earlier p
           JOIN plan_dishes d ON d.plan_id = p.id
       )
       ORDER BY appliedAt DESC, planId DESC, oneOff, position, rowId`,
    )
    .all() as unknown as {
    planId: number;
    appliedAt: string;
    name: string;
    link: string | null;
    slotType: RecipeType | null;
  }[];

  const entries: HistoryEntry[] = [];
  let last: number | null = null;
  for (const row of rows) {
    if (row.planId !== last) {
      entries.push({ appliedAt: row.appliedAt, items: [] });
      last = row.planId;
    }
    entries[entries.length - 1]!.items.push({
      slotType: row.slotType,
      name: row.name,
      link: row.link,
    });
  }
  return entries;
}
