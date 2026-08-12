// Every endpoint of the API in one table. A new endpoint is one more entry.
import type { DatabaseSync } from "node:sqlite";
import { dbPath, listUnits, readSettings } from "./db.ts";
import { importCookidoo } from "./cookidoo.ts";
import { HttpError, readJson } from "./http.ts";
import { drawDraft, type SlotRequest, type TimeCategory } from "./draw.ts";
import { applyPlan, currentPlan, type PlanEntry } from "./plan.ts";
import { createRouter, type Router } from "./router.ts";
import {
  addManualLine,
  removeManualLine,
  setLineState,
  shoppingList,
  type LineState,
} from "./shopping.ts";
import {
  createRecipe,
  deleteRecipe,
  listIngredients,
  listRecipes,
  setArchived,
  updateRecipe,
  validate,
  type RecipeInput,
  type RecipeType,
} from "./recipes.ts";

export function apiRouter(db: DatabaseSync): Router {
  return createRouter({
    "GET /api/health": () => ({ ok: true, db: dbPath }),
    "GET /api/units": () => listUnits(db),
    "GET /api/settings": () => readSettings(db),
    "GET /api/ingredients": () => listIngredients(db),
    "GET /api/recipes": () => listRecipes(db),

    "POST /api/recipes": async (req) => {
      const input = await readJson<RecipeInput>(req);
      throwOnErrors(validate(db, input));
      return createRecipe(db, input);
    },

    "PUT /api/recipes/:id": async (req, { id }) => {
      const input = await readJson<RecipeInput>(req);
      throwOnErrors(validate(db, input, id));
      return updateRecipe(db, id, input);
    },

    "DELETE /api/recipes/:id": (_req, { id }) => {
      const out = deleteRecipe(db, id);
      if (!out.ok) throw new HttpError(409, { error: out.reason });
      return { ok: true };
    },

    "POST /api/recipes/:id/archive": async (req, { id }) => {
      const { archived } = await readJson<{ archived: boolean }>(req);
      const out = setArchived(db, id, archived);
      if (!out) throw new HttpError(404, { error: "not found" });
      return out;
    },

    "POST /api/import/cookidoo": async (req) => {
      const { url } = await readJson<{ url: string }>(req);
      return importCookidoo(db, url ?? "");
    },

    // A draft is nothing lasting: it is drawn here and then lives in the
    // browser until the plan is applied.
    "POST /api/plan/draft": async (req) => {
      const body = await readJson<{ slots?: unknown }>(req);
      const wanted = readSlots(body.slots);
      const slots = drawDraft(db, wanted);
      // A pool smaller than the plan yields fewer cards; the draft says so
      // rather than leaving a gap unexplained.
      return { slots, missing: wanted.length - slots.length };
    },

    // The plan of the running week — null until a draft has been applied.
    "GET /api/plan": () => currentPlan(db),

    // Answers with the shopping list as well: applying leads straight into the
    // shopping area, and one round trip can't land in a week the plan didn't.
    "POST /api/plan": async (req) => {
      const body = await readJson<{ items?: unknown }>(req);
      const now = new Date();
      const plan = applyPlan(db, readEntries(body.items), now);
      return { plan, shopping: shoppingList(db, now) };
    },

    // The list of the running week, written when the plan was applied — null
    // as long as there is no plan to shop for.
    "GET /api/shopping": () => shoppingList(db),

    // The three writes of the shopping trip all answer with the whole list:
    // it is short, and the phone shopping along gets the other one's ticks
    // with its own next tap instead of a state of its own.
    "PATCH /api/shopping/:id": async (req, { id }) => {
      const body = await readJson<LineState>(req);
      setLineState(db, id, { checked: readFlag(body.checked), struck: readFlag(body.struck) });
      return shoppingList(db);
    },

    "POST /api/shopping": async (req) => {
      const { text } = await readJson<{ text?: string }>(req);
      addManualLine(db, text ?? "");
      return shoppingList(db);
    },

    "DELETE /api/shopping/:id": (_req, { id }) => {
      removeManualLine(db, id);
      return shoppingList(db);
    },
  });
}

/** The dishes of the draft. Whether the recipes exist is `applyPlan`'s word. */
function readEntries(raw: unknown): PlanEntry[] {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new HttpError(400, { error: "items missing" });
  }
  return raw.map((item: { recipeId?: unknown; slotType?: unknown }) => {
    if (!Number.isInteger(item?.recipeId)) {
      throw new HttpError(400, { error: `unknown recipe ${String(item?.recipeId)}` });
    }
    return { recipeId: item.recipeId as number, slotType: readSlotType(item?.slotType) };
  });
}

/**
 * The slots of the settings step. An unknown type or category is a bug in the
 * client rather than something the user typed, so it is a 400 and not a field
 * error.
 */
function readSlots(raw: unknown): SlotRequest[] {
  if (!Array.isArray(raw)) throw new HttpError(400, { error: "slots missing" });
  return raw.map((slot: { type?: unknown; active?: unknown; total?: unknown }) => ({
    type: readSlotType(slot?.type),
    active: readCategory(slot?.active),
    total: readCategory(slot?.total),
  }));
}

/** Which pool a slot draws from, in the draft as in the applied plan. */
function readSlotType(raw: unknown): RecipeType {
  if (raw === "main" || raw === "breakfast") return raw;
  throw new HttpError(400, { error: `unknown slot type ${String(raw)}` });
}

/** A flag of the shopping trip, left alone when the request doesn't mention it. */
function readFlag(raw: unknown): boolean | undefined {
  if (raw === undefined) return undefined;
  if (typeof raw === "boolean") return raw;
  throw new HttpError(400, { error: `not a flag: ${String(raw)}` });
}

/** A filter chip, where "egal" arrives as null. */
function readCategory(raw: unknown): TimeCategory | null {
  if (raw === null || raw === undefined) return null;
  if (raw === "quick" || raw === "medium" || raw === "long") return raw;
  throw new HttpError(400, { error: `unknown time category ${String(raw)}` });
}

function throwOnErrors(errors: ReturnType<typeof validate>): void {
  if (errors.length > 0) throw new HttpError(422, { errors });
}
