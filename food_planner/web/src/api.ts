// Alle Pfade sind relativ, ohne führenden Schrägstrich: hinter dem
// HA-Ingress liegt die App unter einem Präfix, das erst zur Laufzeit feststeht.

export type RecipeType = "hauptgericht" | "fruehstueck";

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

export interface Settings {
  active_quick_max: number;
  active_medium_max: number;
  total_quick_max: number;
  total_medium_max: number;
}

/** Trägt die Feldfehler aus einer 422-Antwort weiter an den Editor. */
export class ValidationError extends Error {
  errors: FieldError[];

  constructor(errors: FieldError[]) {
    super("Validierung fehlgeschlagen");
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
};

export type TimeCategory = "schnell" | "mittel" | "lang";

export function activeCategory(min: number, s: Settings): TimeCategory {
  return min <= s.active_quick_max ? "schnell" : min <= s.active_medium_max ? "mittel" : "lang";
}

export function totalCategory(min: number, s: Settings): TimeCategory {
  return min <= s.total_quick_max ? "schnell" : min <= s.total_medium_max ? "mittel" : "lang";
}
