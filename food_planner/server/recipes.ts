import type { DatabaseSync } from "node:sqlite";
import { inTransaction } from "./db.ts";
import { effectiveSeasons, type RecipeSeason } from "./seasons.ts";
import { weeksSince } from "./weeks.ts";

export type RecipeType = "main" | "breakfast";

/** An ingredient of the pool, as the autocomplete and the assignment table read it. */
export interface Ingredient {
  id: number;
  name: string;
  category: string;
  usage: number;
  /** null when it is to be had all year. */
  seasonId: number | null;
  /** Never goes on the shopping list (Wasser, Koriander). */
  neverBuy: boolean;
}

export interface IngredientInput {
  name: string;
  amount: number;
  unitId: number;
}

export interface RecipeInput {
  name: string;
  type: RecipeType;
  servings: number;
  activeMin: number;
  totalMin: number;
  link?: string | null;
  notes?: string | null;
  ingredients: IngredientInput[];
}

export interface FieldError {
  field: "name" | "type" | "servings" | "activeMin" | "totalMin" | "ingredients";
  message: string;
}

/** A recipe with everything the list and the editor need. */
export interface Recipe {
  id: number;
  name: string;
  type: RecipeType;
  servings: number;
  activeMin: number;
  totalMin: number;
  link: string | null;
  notes: string | null;
  archived: boolean;
  ingredients: {
    ingredientId: number;
    name: string;
    amount: number;
    unitId: number;
    unit: string;
  }[];
  /**
   * The effective season set (`seasons.ts`), carried along so the list, the
   * draft card and the plan card can name the seasons without asking per row.
   */
  seasons: RecipeSeason[];
  /**
   * Whole weeks since it was last in a plan, 0 for this week, null for never.
   * What the rotation judges by, shown so that a free choice can judge by it too.
   */
  weeksSinceCooked: number | null;
}

// ---- Reading ----

const RECIPE_COLUMNS = `
  id, name, type, servings, active_min AS activeMin, total_min AS totalMin,
  link, notes, archived
`;

export function listRecipes(db: DatabaseSync, now = new Date()): Recipe[] {
  const rows = db.prepare(`SELECT ${RECIPE_COLUMNS} FROM recipes ORDER BY name`).all();
  const ingredientRows = db
    .prepare(
      `SELECT ri.recipe_id  AS recipeId,
              ri.ingredient_id AS ingredientId,
              i.name        AS name,
              ri.amount     AS amount,
              ri.unit_id    AS unitId,
              u.name        AS unit
         FROM recipe_ingredients ri
         JOIN ingredients i ON i.id = ri.ingredient_id
         JOIN units u       ON u.id = ri.unit_id
        ORDER BY ri.recipe_id, ri.position, ri.id`,
    )
    .all();

  const byRecipe = new Map<number, Recipe["ingredients"]>();
  for (const row of ingredientRows as unknown as ({ recipeId: number } & Recipe["ingredients"][number])[]) {
    const { recipeId, ...rest } = row;
    const list = byRecipe.get(recipeId) ?? [];
    list.push(rest);
    byRecipe.set(recipeId, list);
  }

  const seasons = effectiveSeasons(db);
  const cooked = lastCookedWeeks(db, now);
  return (
    rows as unknown as (Omit<Recipe, "ingredients" | "archived" | "seasons" | "weeksSinceCooked"> & {
      archived: number;
    })[]
  ).map((r) => ({
    ...r,
    archived: r.archived === 1,
    ingredients: byRecipe.get(r.id) ?? [],
    seasons: seasons.get(r.id) ?? [],
    weeksSinceCooked: cooked.get(r.id) ?? null,
  }));
}

/** Per recipe the most recent cook event, as a distance in weeks from now. */
function lastCookedWeeks(db: DatabaseSync, now: Date): Map<number, number> {
  const rows = db
    .prepare("SELECT recipe_id AS recipeId, week FROM cook_events")
    .all() as unknown as { recipeId: number; week: string }[];

  const weeks = new Map<number, number>();
  for (const row of rows) {
    const since = weeksSince(row.week, now);
    if (since === null) continue;
    const known = weeks.get(row.recipeId);
    if (known === undefined || since < known) weeks.set(row.recipeId, since);
  }
  return weeks;
}

export function getRecipe(db: DatabaseSync, id: number): Recipe | undefined {
  return listRecipes(db).find((r) => r.id === id);
}

/**
 * Ingredients with usage count — sorts the suggestions in the autocomplete. The
 * season comes along because the assignment is made from the ingredient (SPEC
 * "Zugeordnet wird von der Zutat aus"), and that table is this list.
 */
export function listIngredients(db: DatabaseSync): Ingredient[] {
  const rows = db
    .prepare(
      `SELECT i.id, i.name, i.category, COUNT(ri.id) AS usage,
              (SELECT season_id FROM ingredient_seasons WHERE ingredient_id = i.id) AS seasonId,
              EXISTS (SELECT 1 FROM ingredient_never_buy WHERE ingredient_id = i.id) AS neverBuy
         FROM ingredients i
         LEFT JOIN recipe_ingredients ri ON ri.ingredient_id = i.id
        GROUP BY i.id
        ORDER BY usage DESC, i.name`,
    )
    .all() as unknown as (Omit<Ingredient, "neverBuy"> & { neverBuy: number })[];
  return rows.map((row) => ({ ...row, neverBuy: row.neverBuy === 1 }));
}

// ---- Validating ----

/**
 * The same rules the editor shows. They live here because the server is the
 * final authority — the UI only validates to complain earlier.
 */
export function validate(
  db: DatabaseSync,
  input: RecipeInput,
  ignoreId?: number,
): FieldError[] {
  const errors: FieldError[] = [];
  const name = input.name?.trim() ?? "";

  if (!name) {
    errors.push({ field: "name", message: "Ein Name fehlt." });
  } else {
    const clash = db
      .prepare("SELECT id FROM recipes WHERE fold(name) = fold(?) AND id IS NOT ?")
      .get(name, ignoreId ?? null);
    if (clash) errors.push({ field: "name", message: `„${name}“ gibt es schon.` });
  }

  if (input.type !== "main" && input.type !== "breakfast") {
    errors.push({ field: "type", message: "Typ fehlt." });
  }
  if (!Number.isInteger(input.servings) || input.servings < 1) {
    errors.push({ field: "servings", message: "Portionen müssen mindestens 1 sein." });
  }
  if (!input.activeMin) {
    errors.push({ field: "activeMin", message: "Arbeitszeit fehlt." });
  } else if (!isMinutes(input.activeMin)) {
    errors.push({ field: "activeMin", message: "Die Arbeitszeit braucht ganze Minuten." });
  }
  if (!input.totalMin) {
    errors.push({ field: "totalMin", message: "Gesamtzeit fehlt." });
  } else if (!isMinutes(input.totalMin)) {
    errors.push({ field: "totalMin", message: "Die Gesamtzeit braucht ganze Minuten." });
  }
  if (input.activeMin && input.totalMin && input.activeMin > input.totalMin) {
    errors.push({
      field: "totalMin",
      message: "Die Gesamtzeit ist kürzer als die Arbeitszeit.",
    });
  }

  const ingredients = input.ingredients ?? [];
  if (ingredients.length === 0) {
    errors.push({ field: "ingredients", message: "Mindestens eine Zutat." });
  } else if (ingredients.some((i) => !i.name?.trim() || !(i.amount > 0) || !i.unitId)) {
    errors.push({ field: "ingredients", message: "Eine Zutatenzeile ist unvollständig." });
  }

  return errors;
}

function isMinutes(value: unknown): boolean {
  return Number.isInteger(value) && (value as number) > 0;
}

// ---- Writing ----

/**
 * Looks up the ingredient or creates it. The editor doesn't ask for a
 * category, so new ingredients land in "Sonstiges" and get sorted in
 * wherever the shopping list needs them.
 */
export function ensureIngredient(db: DatabaseSync, name: string): number {
  const clean = name.trim();
  const found = db
    // The exact spelling first: a database from before `fold` may hold both.
    .prepare("SELECT id FROM ingredients WHERE fold(name) = fold(?1) ORDER BY name <> ?1, id")
    .get(clean) as { id: number } | undefined;
  if (found) return found.id;
  const res = db.prepare("INSERT INTO ingredients (name) VALUES (?)").run(clean);
  return Number(res.lastInsertRowid);
}

function writeIngredients(db: DatabaseSync, recipeId: number, ingredients: IngredientInput[]): void {
  db.prepare("DELETE FROM recipe_ingredients WHERE recipe_id = ?").run(recipeId);
  const insert = db.prepare(
    `INSERT INTO recipe_ingredients (recipe_id, ingredient_id, amount, unit_id, position)
     VALUES (?, ?, ?, ?, ?)`,
  );
  ingredients.forEach((ingredient, i) => {
    insert.run(recipeId, ensureIngredient(db, ingredient.name), ingredient.amount, ingredient.unitId, i);
  });
}

export function createRecipe(db: DatabaseSync, input: RecipeInput): Recipe {
  return inTransaction(db, () => {
    const res = db
      .prepare(
        `INSERT INTO recipes (name, type, servings, active_min, total_min, link, notes)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.name.trim(),
        input.type,
        input.servings,
        input.activeMin,
        input.totalMin,
        input.link?.trim() || null,
        input.notes?.trim() || null,
      );
    const id = Number(res.lastInsertRowid);
    writeIngredients(db, id, input.ingredients);
    return getRecipe(db, id)!;
  });
}

export function updateRecipe(db: DatabaseSync, id: number, input: RecipeInput): Recipe {
  return inTransaction(db, () => {
    db.prepare(
      `UPDATE recipes
          SET name = ?, type = ?, servings = ?, active_min = ?, total_min = ?,
              link = ?, notes = ?
        WHERE id = ?`,
    ).run(
      input.name.trim(),
      input.type,
      input.servings,
      input.activeMin,
      input.totalMin,
      input.link?.trim() || null,
      input.notes?.trim() || null,
      id,
    );
    writeIngredients(db, id, input.ingredients);
    return getRecipe(db, id)!;
  });
}

export function setArchived(db: DatabaseSync, id: number, archived: boolean): Recipe | undefined {
  db.prepare("UPDATE recipes SET archived = ? WHERE id = ?").run(archived ? 1 : 0, id);
  return getRecipe(db, id);
}

/**
 * Hard deletion is only allowed for mis-entries per the SPEC, i.e. recipes
 * that have never been in a plan. Everything else gets archived.
 */
export function deleteRecipe(db: DatabaseSync, id: number): { ok: boolean; reason?: string } {
  const used = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM plan_items  WHERE recipe_id = ?)
            + (SELECT COUNT(*) FROM cook_events WHERE recipe_id = ?) AS n`,
    )
    .get(id, id) as { n: number };
  if (used.n > 0) {
    return { ok: false, reason: "Das Rezept stand schon in einem Plan — bitte archivieren." };
  }
  db.prepare("DELETE FROM recipes WHERE id = ?").run(id);
  return { ok: true };
}
