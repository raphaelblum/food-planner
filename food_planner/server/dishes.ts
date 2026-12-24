// One-off dishes of the current plan: "Weißwurst" with 4 Stück Weißwurst and
// 2 Stück Breze. Nobody wants them as a recipe — no times, no servings, no
// rotation — they are eaten once and then only remembered by the history. They
// are added to a plan that already stands, so their lines go onto the list the
// plan wrote when it was applied.
import type { DatabaseSync } from "node:sqlite";
import { freshId, inTransaction } from "./db.ts";
import { httpMessage } from "./http.ts";
import { ensureIngredient, type IngredientInput } from "./recipes.ts";
import { requireUnits } from "./units.ts";
import { addDishLines, currentPlanId, removeDishLines } from "./shopping.ts";

export interface DishInput {
  name: string;
  /** The Cookidoo page it was filled from, so the plan card can open it. */
  link?: string | null;
  ingredients: IngredientInput[];
}

/** A one-off dish as the plan view shows it. */
export interface PlanDish {
  id: number;
  name: string;
  link: string | null;
  /** Already eaten, like `PlanItem.done`. */
  done: boolean;
  ingredients: { ingredientId: number; name: string; amount: number; unitId: number; unit: string }[];
}

/**
 * Adds a dish to the current plan and its line items to the shopping list. A
 * dish without anything to buy is allowed: going out for pizza is a dish of
 * the week as well.
 */
export function addDish(db: DatabaseSync, input: DishInput): void {
  const name = input.name?.trim() ?? "";
  if (!name) throw httpMessage(400, "Ein Name fehlt.");
  const ingredients = input.ingredients ?? [];
  if (ingredients.some((i) => !i.name?.trim() || !(i.amount > 0) || !Number.isInteger(i.unitId))) {
    throw httpMessage(400, "Eine Zutatenzeile ist unvollständig.");
  }

  requireUnits(db, ingredients);

  // Without a plan there is no list for the line items to go on.
  const planId = currentPlanId(db);
  if (planId === null) throw httpMessage(409, "Es gibt noch keinen Plan.");

  inTransaction(db, () => {
    const { next } = db
      .prepare("SELECT COALESCE(MAX(position), -1) + 1 AS next FROM plan_dishes WHERE plan_id = ?")
      .get(planId) as { next: number };
    // Stored as typed, like a recipe's link: the web side's `recipeUrl` makes
    // an address of it or nothing.
    const link = input.link?.trim() || null;
    const dishId = freshId(db, "plan_dishes");
    db.prepare(
      "INSERT INTO plan_dishes (id, plan_id, name, link, position) VALUES (?, ?, ?, ?, ?)",
    ).run(dishId, planId, name, link, next);

    const insert = db.prepare(
      `INSERT INTO plan_dish_ingredients (dish_id, ingredient_id, amount, unit_id, position)
       VALUES (?, ?, ?, ?, ?)`,
    );
    ingredients.forEach((ingredient, i) => {
      insert.run(dishId, ensureIngredient(db, ingredient.name), ingredient.amount, ingredient.unitId, i);
    });

    addDishLines(db, planId, dishId);
  });
}

/**
 * Takes a dish off the current plan, and its share off the list. Only the
 * current plan's dishes can go: an earlier plan is history, and its list is
 * shown nowhere any more.
 */
export function removeDish(db: DatabaseSync, id: number): void {
  const dish = db.prepare("SELECT plan_id AS planId FROM plan_dishes WHERE id = ?").get(id) as
    | { planId: number }
    | undefined;
  if (!dish) throw httpMessage(404, "Das Gericht steht nicht mehr im Plan.");
  if (dish.planId !== currentPlanId(db)) {
    throw httpMessage(409, "Das Gericht gehört zu einem früheren Plan.");
  }

  inTransaction(db, () => {
    removeDishLines(db, dish.planId, id);
    db.prepare("DELETE FROM plan_dishes WHERE id = ?").run(id);
  });
}

/** The one-off dishes of a plan, in the order they were added. */
export function listDishes(db: DatabaseSync, planId: number): PlanDish[] {
  const dishes = db
    .prepare("SELECT id, name, link, done FROM plan_dishes WHERE plan_id = ? ORDER BY position, id")
    .all(planId) as unknown as { id: number; name: string; link: string | null; done: number }[];
  const rows = db
    .prepare(
      `SELECT di.dish_id AS dishId, di.ingredient_id AS ingredientId, i.name,
              di.amount, di.unit_id AS unitId, u.name AS unit
         FROM plan_dish_ingredients di
         JOIN plan_dishes d ON d.id = di.dish_id
         JOIN ingredients i ON i.id = di.ingredient_id
         JOIN units u       ON u.id = di.unit_id
        WHERE d.plan_id = ?
        ORDER BY di.position, di.id`,
    )
    .all(planId) as unknown as ({ dishId: number } & PlanDish["ingredients"][number])[];

  return dishes.map((dish) => ({
    ...dish,
    done: dish.done === 1,
    ingredients: rows
      .filter((row) => row.dishId === dish.id)
      .map(({ dishId: _, ...ingredient }) => ingredient),
  }));
}
