// The draft between two looks at it. It lives in the browser until it is
// applied, and a phone drops a page in the background at will — so it is stored
// there too, with ids in place of the recipes: those may have been edited,
// archived or deleted by the time the draft is opened again.
import type { Draft, Recipe, SlotRequest } from "./api.ts";

/** Past this a forgotten draft is only in the way: the week it was for is over. */
const MAX_AGE = 7 * 86_400_000;

export interface PackedDraft extends Omit<Draft, "slots"> {
  slots: (SlotRequest & { recipeId: number })[];
  savedAt: number;
  /** The plan that stood when it was drawn, by its `appliedAt`; null for none. */
  basedOn: string | null;
}

export function packDraft(draft: Draft, basedOn: string | null, savedAt = Date.now()): PackedDraft {
  return {
    ...draft,
    slots: draft.slots.map(({ recipe, ...slot }) => ({ ...slot, recipeId: recipe.id })),
    savedAt,
    basedOn,
  };
}

function isPacked(raw: unknown): raw is PackedDraft {
  const draft = raw as Partial<PackedDraft> | null;
  return (
    typeof draft === "object" &&
    draft !== null &&
    Array.isArray(draft.slots) &&
    draft.slots.every((slot) => Number.isInteger((slot as { recipeId?: unknown } | null)?.recipeId)) &&
    Array.isArray(draft.seen) &&
    typeof draft.missing === "number" &&
    typeof draft.outOfSeason === "number" &&
    typeof draft.savedAt === "number" &&
    draft.basedOn !== undefined
  );
}

/**
 * The stored draft with today's recipes, or null when nothing usable is left of
 * it. A plan applied since — on the other phone — has answered the question the
 * draft was asking.
 */
export function unpackDraft(
  raw: unknown,
  recipes: Recipe[],
  plan: string | null,
  now = Date.now(),
): Draft | null {
  if (!isPacked(raw) || now - raw.savedAt > MAX_AGE) return null;
  if (raw.basedOn !== plan) return null;
  const { savedAt: _saved, basedOn: _plan, slots, ...rest } = raw;
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const filled = slots.flatMap(({ recipeId, ...slot }) => {
    const recipe = byId.get(recipeId);
    return recipe ? [{ ...slot, recipe }] : [];
  });
  return withRecipes({ ...rest, slots: filled }, recipes);
}

/**
 * The draft with its cards read again, for after a recipe was edited. A card
 * whose recipe was archived, or has moved to the other pool, goes; a draft
 * without cards is none.
 */
export function withRecipes(draft: Draft, recipes: Recipe[]): Draft | null {
  const byId = new Map(recipes.map((recipe) => [recipe.id, recipe]));
  const slots = draft.slots.flatMap((slot) => {
    const recipe = byId.get(slot.recipe.id);
    return recipe && !recipe.archived && recipe.type === slot.type ? [{ ...slot, recipe }] : [];
  });
  return slots.length > 0 ? { ...draft, slots } : null;
}
