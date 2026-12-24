// Finding a recipe: by its name, or by what is in it — „was mach ich mit dem
// halben Kürbis?" is the question a fridge asks.
import type { Recipe } from "./api.ts";

/** Lower case and without the dots, so `knodel` finds the Knödel. */
function fold(text: string): string {
  return text
    .toLowerCase()
    .replaceAll("ß", "ss")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

export function matches(text: string, search: string): boolean {
  return fold(text).includes(fold(search.trim()));
}

export interface Found {
  recipe: Recipe;
  /** The ingredients that matched where the name didn't — the reason it is listed. */
  via: string[];
}

/**
 * The recipes every word of the search is found in, name or ingredient. An
 * empty search finds everything.
 */
export function searchRecipes(recipes: Recipe[], search: string): Found[] {
  const words = search.split(/\s+/).filter(Boolean);
  return recipes.flatMap((recipe) => {
    const via = new Set<string>();
    for (const word of words) {
      if (matches(recipe.name, word)) continue;
      const items = recipe.ingredients.filter((item) => matches(item.name, word));
      if (items.length === 0) return [];
      for (const item of items) via.add(item.name);
    }
    return [{ recipe, via: [...via] }];
  });
}

export const SORTS = ["name", "overdue", "quick"] as const;
export type Sort = (typeof SORTS)[number];

/** Never cooked is the longest wait there is. */
const wait = (recipe: Recipe) => recipe.weeksSinceCooked ?? Infinity;

const byName = (a: Recipe, b: Recipe) => a.name.localeCompare(b.name, "de");

const ORDER: Record<Sort, (a: Recipe, b: Recipe) => number> = {
  name: byName,
  overdue: (a, b) => (wait(a) === wait(b) ? byName(a, b) : wait(b) - wait(a)),
  quick: (a, b) => a.totalMin - b.totalMin || a.activeMin - b.activeMin || byName(a, b),
};

export function sortRecipes(recipes: Recipe[], sort: Sort): Recipe[] {
  return recipes.toSorted(ORDER[sort]);
}
