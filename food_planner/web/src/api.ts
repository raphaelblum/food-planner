// All paths are relative, without a leading slash: behind the HA ingress
// the app lives under a prefix that's only known at runtime.

export type RecipeType = "main" | "breakfast";

export interface Unit {
  id: number;
  name: string;
}

export interface Ingredient {
  id: number;
  name: string;
  category: string;
  usage: number;
}

export interface RecipeIngredient {
  ingredientId: number;
  name: string;
  amount: number;
  unitId: number;
  unit: string;
}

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
  ingredients: RecipeIngredient[];
}

export interface RecipeInput {
  name: string;
  type: RecipeType;
  servings: number;
  activeMin: number;
  totalMin: number;
  link?: string | null;
  notes?: string | null;
  ingredients: { name: string; amount: number; unitId: number }[];
}

export interface FieldError {
  field: string;
  message: string;
}

/** A recipe read off a Cookidoo page — everything the editor can prefill. */
export interface ImportedRecipe {
  name: string;
  servings: number | null;
  activeMin: number | null;
  totalMin: number | null;
  ingredients: { name: string; amount: number | null; unitId: number; unit: string }[];
}

export interface CookidooImport {
  recipe: ImportedRecipe;
  /** The unit list after the import, which may have added units of its own. */
  units: Unit[];
}

export interface Settings {
  active_quick_max: number;
  active_medium_max: number;
  total_quick_max: number;
  total_medium_max: number;
}

/** One slot of the generator: which pool it draws from, and how narrowed. */
export interface SlotRequest {
  type: RecipeType;
  /** null = "egal", the first position of a filter chip. */
  active: TimeCategory | null;
  total: TimeCategory | null;
}

/** A filled slot. The filter stays with it so a single card can be re-rolled. */
export interface DraftSlot extends SlotRequest {
  recipe: Recipe;
}

/**
 * The draft, as it comes from the draw. It lives in the browser until the plan
 * is applied.
 */
export interface Draft {
  slots: DraftSlot[];
  /**
   * Slots that stayed empty because the pool ran out. A recipe stands at most
   * once in a plan, so a small pool means fewer cards.
   */
  missing: number;
}

/** A dish of the draft, as it is handed over for applying. */
export interface PlanEntry {
  recipeId: number;
  slotType: RecipeType;
}

export interface PlanItem {
  slotType: RecipeType;
  recipe: Recipe;
}

/**
 * The plan of a week, as it is stored. Unlike the draft this outlives the
 * browser — applying counts its dishes as cooked and can't be taken back.
 */
export interface WeekPlan {
  /** ISO week, e.g. `'2026-W32'`. */
  week: string;
  items: PlanItem[];
}

/** One line of the shopping list: `count` is the multiplier, `2× 200 g Tomaten`. */
export interface ShoppingLine {
  id: number;
  ingredientId: number;
  name: string;
  amount: number;
  unit: string;
  count: number;
  /** The dishes this line comes from; visible from ticket 06 on. */
  sources: string[];
}

/** The lines under one heading. The order of the groups is the way through the store. */
export interface ShoppingGroup {
  category: string;
  lines: ShoppingLine[];
}

/** The list of a week, as the server stored it when the plan was applied. */
export interface ShoppingList {
  /** ISO week, e.g. `'2026-W32'`. */
  week: string;
  groups: ShoppingGroup[];
}

/** What applying leaves behind: the plan of the week and the list to shop for it. */
export interface Applied {
  plan: WeekPlan;
  shopping: ShoppingList | null;
}

/** Carries the field errors from a 422 response on to the editor. */
export class ValidationError extends Error {
  errors: FieldError[];

  constructor(errors: FieldError[]) {
    super("validation failed");
    this.errors = errors;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(path, {
    ...init,
    headers: init?.body ? { "content-type": "application/json" } : undefined,
  });
  if (res.status === 422) {
    throw new ValidationError(((await res.json()) as { errors: FieldError[] }).errors);
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as { error?: string };
    throw new Error(body.error ?? `HTTP ${res.status}`);
  }
  return (await res.json()) as T;
}

export const api = {
  units: () => request<Unit[]>("api/units"),
  settings: () => request<Settings>("api/settings"),
  ingredients: () => request<Ingredient[]>("api/ingredients"),
  recipes: () => request<Recipe[]>("api/recipes"),
  create: (input: RecipeInput) =>
    request<Recipe>("api/recipes", { method: "POST", body: JSON.stringify(input) }),
  update: (id: number, input: RecipeInput) =>
    request<Recipe>(`api/recipes/${id}`, { method: "PUT", body: JSON.stringify(input) }),
  archive: (id: number, archived: boolean) =>
    request<Recipe>(`api/recipes/${id}/archive`, {
      method: "POST",
      body: JSON.stringify({ archived }),
    }),
  importCookidoo: (url: string) =>
    request<CookidooImport>("api/import/cookidoo", {
      method: "POST",
      body: JSON.stringify({ url }),
    }),
  draft: (slots: SlotRequest[]) =>
    request<Draft>("api/plan/draft", { method: "POST", body: JSON.stringify({ slots }) }),
  plan: () => request<WeekPlan | null>("api/plan"),
  apply: (items: PlanEntry[]) =>
    request<Applied>("api/plan", { method: "POST", body: JSON.stringify({ items }) }),
  shopping: () => request<ShoppingList | null>("api/shopping"),
};

/**
 * Whether pasting this link is worth a fetch. The server checks the host again
 * — this is only here so the editor doesn't call the API for a blog link.
 */
export function isCookidooLink(raw: string): boolean {
  try {
    const url = new URL(raw.trim());
    return /^(?:www\.)?cookidoo\.(?:international|[a-z]{2,3}(?:\.[a-z]{2,3})?)$/.test(url.hostname);
  } catch {
    return false;
  }
}

export type TimeCategory = "quick" | "medium" | "long";

export function activeCategory(min: number, s: Settings): TimeCategory {
  return min <= s.active_quick_max ? "quick" : min <= s.active_medium_max ? "medium" : "long";
}

export function totalCategory(min: number, s: Settings): TimeCategory {
  return min <= s.total_quick_max ? "quick" : min <= s.total_medium_max ? "medium" : "long";
}
