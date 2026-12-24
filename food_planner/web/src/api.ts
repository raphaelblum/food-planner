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
  /** The season it carries, null when it is to be had all year. */
  seasonId: number | null;
  /** Never goes on the shopping list (Wasser, Koriander); the recipes keep it. */
  neverBuy: boolean;
}

/** A season as it stands at a recipe — dimmed where it is not active. */
export interface RecipeSeason {
  id: number;
  name: string;
  active: boolean;
}

/** Which way the months ask of a season, or null when they ask nothing. */
export type Due = "on" | "off" | null;

/** A season as the year view shows it: the switch, the period, the suggestion. */
export interface Season {
  id: number;
  name: string;
  active: boolean;
  /** Both null: a pure hand switch with no bar to fill and nothing to suggest. */
  monthFrom: number | null;
  monthTo: number | null;
  /** The season year for which "Heuer nicht" was said, or null. */
  declinedYear: number | null;
  due: Due;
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
  /** Inherited from the ingredients, minus what the recipe drops, plus what it adds. */
  seasons: RecipeSeason[];
  /** Whole weeks since it was last in a plan: 0 for this week, null for never. */
  weeksSinceCooked: number | null;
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
  /** Picked by hand, so the filter has no say in it. */
  byHand?: boolean;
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
  /**
   * Main courses the draw left out because a season of theirs is off. The hint
   * under an unfilled card names this number rather than blaming the pool size
   * alone (SPEC "Leere Karten erklären sich").
   */
  outOfSeason: number;
  /**
   * Every recipe this draft has shown, the cards it dropped along the way
   * included. Re-rolling a single card sends it along so a rejected suggestion
   * doesn't come back one card later.
   */
  seen: number[];
}

/** A dish of the draft, as it is handed over for applying. */
export interface PlanEntry {
  recipeId: number;
  slotType: RecipeType;
}

export interface PlanItem {
  id: number;
  slotType: RecipeType;
  recipe: Recipe;
  /** Already eaten — a note for the household, the rotation doesn't read it. */
  done: boolean;
}

/**
 * The plan, as it is stored. Unlike the draft this outlives the browser —
 * applying counts its dishes as cooked and can't be taken back. It stays
 * current until the next one is applied, not until Monday.
 */
export interface WeekPlan {
  /** ISO week, e.g. `'2026-W32'` — rotation metadata, never shown. */
  week: string;
  /** Applying another plan now would replace this one, list and all. */
  thisWeek: boolean;
  /** When the plan was applied, UTC, `'2026-08-14 18:03:12'` — its name in the UI. */
  appliedAt: string;
  items: PlanItem[];
  /** One-off dishes added to the plan after applying — no recipe, no rotation. */
  dishes: PlanDish[];
}

/** A one-off dish of the plan ("Weißwurst") and what to buy for it. */
export interface PlanDish {
  id: number;
  name: string;
  /** Set when it came from a pasted Cookidoo link. */
  link: string | null;
  done: boolean;
  ingredients: { ingredientId: number; name: string; amount: number; unitId: number; unit: string }[];
}

export interface DishInput {
  name: string;
  link?: string | null;
  ingredients: { name: string; amount: number; unitId: number }[];
}

/** A plan before the current one, as the history shows it. */
export interface HistoryEntry {
  appliedAt: string;
  /** slotType is null for a one-off dish; its link is set when it came from Cookidoo. */
  items: { slotType: RecipeType | null; name: string; link: string | null }[];
}

/** One line of the shopping list: `count` is the multiplier, `2× 200 g Tomaten`. */
export interface ShoppingLine {
  id: number;
  /** null for a free-text entry, which has no ingredient and no amount. */
  ingredientId: number | null;
  name: string;
  amount: number | null;
  unit: string | null;
  count: number;
  /** In the cart. */
  checked: boolean;
  /** Already at home, so it isn't bought — a different thing from `checked`. */
  struck: boolean;
  /** Handed over to Bring, where the shopping goes on. */
  sent: boolean;
  /** The dishes this line comes from. */
  sources: string[];
}

/** What a line carries from the shopping trip; what is left out keeps its value. */
export interface LineState {
  checked?: boolean;
  struck?: boolean;
}

/** The lines under one heading. The order of the groups is the way through the store. */
export interface ShoppingGroup {
  category: string;
  lines: ShoppingLine[];
}

/** The list of the current plan, as the server stored it when it was applied. */
export interface ShoppingList {
  groups: ShoppingGroup[];
}

/** What applying leaves behind: the plan of the week and the list to shop for it. */
export interface Applied {
  plan: WeekPlan;
  shopping: ShoppingList | null;
}

/** A Bring list of Home Assistant, by its entity id. */
export interface BringList {
  id: string;
  name: string;
}

/** What a tap on "Nach Bring" leaves behind: the list with the sent lines marked. */
export interface BringSent {
  shopping: ShoppingList | null;
  /** How many Bring items went. */
  sent: number;
}

/** No Bring list is chosen yet — the page asks for one and taps again. */
export class BringListMissing extends Error {}

/** Carries the field errors from a 422 response on to the editor. */
export class ValidationError extends Error {
  errors: FieldError[];

  constructor(errors: FieldError[]) {
    super("validation failed");
    this.errors = errors;
  }
}

/** What is bought every week whatever the plan says (`server/weekly.ts`). */
export interface WeeklyItem {
  id: number;
  ingredientId: number;
  name: string;
  amount: number;
  unitId: number;
  unit: string;
  /** Never bought wins: the list hides the line, the page says why. */
  neverBuy: boolean;
}

export interface WeeklyLine {
  name: string;
  amount: number;
  unitId: number;
}

/** Past this a request counts as lost: in a store it would hang there for minutes. */
const TIMEOUT_MS = 12_000;
/** The server itself has to ask someone else first — Cookidoo or Home Assistant. */
const SLOW_MS = 45_000;

async function request<T>(path: string, init?: RequestInit, timeout = TIMEOUT_MS): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      signal: AbortSignal.timeout(timeout),
      headers: init?.body ? { "content-type": "application/json" } : undefined,
    });
  } catch {
    // The browser's own words are English and say nothing more than this.
    throw new Error("Keine Verbindung zum Server.");
  }
  if (!res.ok) {
    const body = (await res.json().catch(() => ({}))) as {
      error?: string;
      errors?: FieldError[];
      needsList?: boolean;
    };
    if (body.errors) throw new ValidationError(body.errors);
    if (body.needsList) throw new BringListMissing(body.error);
    throw new Error(body.error ?? `Der Server meldet einen Fehler (${res.status}).`);
  }
  return (await res.json()) as T;
}

export const api = {
  units: () => request<Unit[]>("api/units"),
  // The three writes of the units view answer with the whole list, so the view
  // never shows an order or a name the server doesn't have.
  renameUnit: (id: number, name: string) =>
    request<Unit[]>(`api/units/${id}`, { method: "PATCH", body: JSON.stringify({ name }) }),
  deleteUnit: (id: number) => request<Unit[]>(`api/units/${id}`, { method: "DELETE" }),
  reorderUnits: (ids: number[]) =>
    request<Unit[]>("api/units/order", { method: "PUT", body: JSON.stringify({ ids }) }),
  settings: () => request<Settings>("api/settings"),
  /** The way through the store, which is the order of the shopping list's headings. */
  categories: () => request<string[]>("api/categories"),
  ingredients: () => request<Ingredient[]>("api/ingredients"),
  /** The seasons with what their months ask for — the server counts, this shows. */
  seasons: () => request<Season[]>("api/seasons"),
  // The bar of the year view is the switch, and it answers with the whole list:
  // switching on takes back a "Heuer nicht", so another season's card can
  // disappear with the same tap.
  setSeasonActive: (id: number, active: boolean) =>
    request<Season[]>(`api/seasons/${id}/active`, {
      method: "POST",
      body: JSON.stringify({ active }),
    }),
  // Assigned from the ingredient, so the answer is the ingredient list — the
  // table that shows the assignment.
  setIngredientSeason: (id: number, seasonId: number) =>
    request<Ingredient[]>(`api/ingredients/${id}/season`, {
      method: "PUT",
      body: JSON.stringify({ seasonId }),
    }),
  /**
   * Never bought, or bought again. The mark lives on the ingredient, so the
   * answer is the ingredient list; the shopping list hides it when it is read.
   */
  setNeverBuy: (id: number, never: boolean) =>
    request<Ingredient[]>(`api/ingredients/${id}/never-buy`, {
      method: never ? "PUT" : "DELETE",
    }),
  /** The "keine" of the dropdown: to be had all year again. */
  clearIngredientSeason: (id: number) =>
    request<Ingredient[]>(`api/ingredients/${id}/season`, { method: "DELETE" }),
  /**
   * "Heuer nicht": the question rests for this season year without the season
   * being switched on. The whole list comes back, so the card is gone with it.
   */
  declineSeason: (id: number) =>
    request<Season[]>(`api/seasons/${id}/decline`, { method: "POST" }),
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
  /** Only for a recipe that never stood in a plan; the server refuses the rest. */
  deleteRecipe: (id: number) => request<unknown>(`api/recipes/${id}`, { method: "DELETE" }),
  importCookidoo: (url: string) =>
    request<CookidooImport>(
      "api/import/cookidoo",
      { method: "POST", body: JSON.stringify({ url }) },
      SLOW_MS,
    ),
  // What has been shown is the browser's business, not the server's: the draft
  // is never stored there, so the list of seen recipes starts here and travels
  // back with every re-roll.
  draft: async (slots: SlotRequest[]): Promise<Draft> => {
    const drawn = await request<Omit<Draft, "seen">>("api/plan/draft", {
      method: "POST",
      body: JSON.stringify({ slots }),
    });
    return { ...drawn, seen: drawn.slots.map((slot) => slot.recipe.id) };
  },
  /** One card again, with its own filter. null = nothing left to offer. */
  rerollSlot: (slot: SlotRequest, exclude: number[]) =>
    request<{ recipe: Recipe | null }>("api/plan/draft/slot", {
      method: "POST",
      body: JSON.stringify({ slot, exclude }),
    }),
  plan: () => request<WeekPlan | null>("api/plan"),
  /** The plans before the current one, newest first. */
  planHistory: () => request<HistoryEntry[]>("api/plan/history"),
  /** `knownPlan`: the `appliedAt` on the screen, so that no unseen plan is replaced. */
  apply: (items: PlanEntry[], knownPlan: string | null) =>
    request<Applied>("api/plan", { method: "POST", body: JSON.stringify({ items, knownPlan }) }),
  // Both answer like applying: the dish stands on the plan, its line items on
  // the list.
  addDish: (input: DishInput) =>
    request<Applied>("api/plan/dishes", { method: "POST", body: JSON.stringify(input) }),
  // Eaten or still to come. Answers with the plan alone, the list isn't touched.
  setItemDone: (id: number, done: boolean) =>
    request<WeekPlan>(`api/plan/items/${id}`, { method: "PATCH", body: JSON.stringify({ done }) }),
  setDishDone: (id: number, done: boolean) =>
    request<WeekPlan>(`api/plan/dishes/${id}`, { method: "PATCH", body: JSON.stringify({ done }) }),
  removeDish: (id: number) => request<Applied>(`api/plan/dishes/${id}`, { method: "DELETE" }),
  shopping: () => request<ShoppingList | null>("api/shopping"),
  // Every write answers with the whole list, so the screen never shows a state
  // the server doesn't have.
  setLine: (id: number, state: LineState) =>
    request<ShoppingList>(`api/shopping/${id}`, {
      method: "PATCH",
      body: JSON.stringify(state),
    }),
  addLine: (text: string) =>
    request<ShoppingList>("api/shopping", { method: "POST", body: JSON.stringify({ text }) }),
  removeLine: (id: number) => request<ShoppingList>(`api/shopping/${id}`, { method: "DELETE" }),
  // „Jede Woche". Every write answers with all items; the shopping list they
  // reach is read again when the page closes.
  weekly: () => request<WeeklyItem[]>("api/weekly"),
  addWeekly: (line: WeeklyLine) =>
    request<WeeklyItem[]>("api/weekly", { method: "POST", body: JSON.stringify(line) }),
  updateWeekly: (id: number, line: WeeklyLine) =>
    request<WeeklyItem[]>(`api/weekly/${id}`, { method: "PUT", body: JSON.stringify(line) }),
  removeWeekly: (id: number) => request<WeeklyItem[]>(`api/weekly/${id}`, { method: "DELETE" }),
  /** The Bring lists Home Assistant knows, and the one chosen so far. */
  bringLists: () => request<{ lists: BringList[]; selected: string | null }>("api/bring/lists", undefined, SLOW_MS),
  /** Sends what isn't in Bring yet; `listId` chooses the list and is remembered. */
  sendToBring: (listId?: string) =>
    request<BringSent>(
      "api/bring/send",
      { method: "POST", body: JSON.stringify({ listId }) },
      SLOW_MS,
    ),
  // Filing an ingredient into a category answers with the list as well: it is
  // set from the ⋯ menu, and the line is under its new heading right after.
  setCategory: (ingredientId: number, category: string) =>
    request<ShoppingList>(`api/ingredients/${ingredientId}`, {
      method: "PATCH",
      body: JSON.stringify({ category }),
    }),
};

/** An error as a page can put it in front of the user. */
export function message(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/**
 * The name of a plan: the day it was applied, which is the shopping day —
 * `"ab Fr., 14.08."`. The stored timestamp is UTC without a zone marker, so
 * the `Z` goes back on before the browser turns it into local time.
 */
export function appliedFrom(appliedAt: string): string {
  const date = new Date(appliedAt.replace(" ", "T") + "Z");
  const day = new Intl.DateTimeFormat("de-AT", {
    weekday: "short",
    day: "2-digit",
    month: "2-digit",
  }).format(date);
  return `ab ${day}`;
}

/**
 * Why the draft has fewer cards than the plan asked for, or null while it has
 * them all. Two counts meet here: `missing` is how many cards stayed empty,
 * `outOfSeason` how many main courses the draw shut out because a season of
 * theirs is off.
 *
 * Once the season shut something out, it is named instead of the pool size
 * (SPEC "Leere Karten erklären sich"): the recipes are there, and blaming the
 * pool would send whoever reads this to write a new recipe rather than to throw
 * a switch.
 */
export function draftHint(missing: number, outOfSeason: number): string | null {
  if (missing <= 0) return null;
  const dishes = missing === 1 ? "Für ein Gericht" : `Für ${missing} Gerichte`;
  const because =
    outOfSeason <= 0
      ? "der Pool ist kleiner als der Plan."
      : outOfSeason === 1
        ? "1 Rezept ist außer Saison."
        : `${outOfSeason} Rezepte sind außer Saison.`;
  return `${dishes} gab es kein Rezept mehr — ${because}`;
}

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

export const CATEGORY_LABELS: Record<TimeCategory, string> = {
  quick: "schnell",
  medium: "mittel",
  long: "lang",
};

export function activeCategory(min: number, s: Settings): TimeCategory {
  return min <= s.active_quick_max ? "quick" : min <= s.active_medium_max ? "medium" : "long";
}

export function totalCategory(min: number, s: Settings): TimeCategory {
  return min <= s.total_quick_max ? "quick" : min <= s.total_medium_max ? "medium" : "long";
}
