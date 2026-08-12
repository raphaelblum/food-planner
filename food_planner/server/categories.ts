// The supermarket categories: the way through the store, and with it the order
// of the shopping list's headings (WF-005). They live in the settings table
// like the time thresholds and the rotation numbers, so the way through a
// different store is one edited row rather than a release.
import type { DatabaseSync } from "node:sqlite";
import { httpMessage } from "./http.ts";

/** The settings row that holds them. */
export const CATEGORIES_KEY = "shopping_categories";

/** What separates them inside that row. */
export const SEPARATOR = "|";

/** The categories of the prototype, in store order — the seed and the fallback. */
export const DEFAULT_CATEGORIES = ["Obst & Gemüse", "Kühlregal", "Vorrat", "Sonstiges"];

/** The category the schema gives an ingredient nobody has sorted into the store. */
export const UNSORTED = "Sonstiges";

export function listCategories(db: DatabaseSync): string[] {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(CATEGORIES_KEY) as
    | { value: string }
    | undefined;
  const stored = (row?.value ?? "")
    .split(SEPARATOR)
    .map((name) => name.trim())
    .filter(Boolean);
  return stored.length > 0 ? stored : DEFAULT_CATEGORIES;
}

/**
 * Files an ingredient into a category of the store. It is set from the ⋯ menu
 * of the shopping list, where the wrong shelf is noticed, and it sticks to the
 * ingredient — so the next week's list is sorted right without asking again.
 */
export function setIngredientCategory(db: DatabaseSync, id: number, category: string): void {
  if (!listCategories(db).includes(category)) {
    throw httpMessage(400, `unknown category ${category}`);
  }

  const res = db.prepare("UPDATE ingredients SET category = ? WHERE id = ?").run(category, id);
  if (res.changes === 0) throw httpMessage(404, `unknown ingredient ${id}`);
}
