// Every endpoint of the API in one table. A new endpoint is one more entry.
import type { DatabaseSync } from "node:sqlite";
import { dbPath, readSettings } from "./db.ts";
import { listCategories, setIngredientCategory } from "./categories.ts";
import { deleteUnit, listUnits, renameUnit, reorderUnits, requireUnits } from "./units.ts";
import { importCookidoo } from "./cookidoo.ts";
import { bringLists, sendToBring } from "./bring.ts";
import { homeAssistant, type HomeAssistant } from "./homeassistant.ts";
import { HttpError, httpMessage, readJson } from "./http.ts";
import { drawDraft, drawSlot, type SlotRequest, type TimeCategory } from "./draw.ts";
import { addDish, removeDish, type DishInput } from "./dishes.ts";
import { applyPlan, currentPlan, planHistory, setDone, type PlanEntry } from "./plan.ts";
import { createRouter, type Router } from "./router.ts";
import { addWeekly, listWeekly, removeWeekly, updateWeekly } from "./weekly.ts";
import {
  addManualLine,
  removeManualLine,
  setLineState,
  setNeverBuy,
  shoppingList,
  type LineState,
} from "./shopping.ts";
import {
  createRecipe,
  deleteRecipe,
  getRecipe,
  listIngredients,
  listRecipes,
  setArchived,
  updateRecipe,
  validate,
  type IngredientInput,
  type RecipeInput,
  type RecipeType,
} from "./recipes.ts";
import {
  clearIngredientSeason,
  clearRecipeSeason,
  declineSeason,
  listSeasons,
  setIngredientSeason,
  setRecipeSeason,
  setSeasonActive,
  type OverrideMode,
} from "./seasons.ts";

export function apiRouter(db: DatabaseSync, ha: HomeAssistant = homeAssistant): Router {
  return createRouter({
    "GET /api/health": () => ({ ok: true, db: dbPath }),
    "GET /api/units": () => listUnits(db),
    "GET /api/settings": () => readSettings(db),
    "GET /api/categories": () => listCategories(db),
    "GET /api/ingredients": () => listIngredients(db),
    "GET /api/recipes": () => listRecipes(db),

    // Carries what the months suggest along with each season: whether a season
    // is due is counted in months, so the server says it and the year view only
    // shows it (SPEC "Aktivierung und Vorschlag").
    "GET /api/seasons": () => listSeasons(db, new Date()),

    // The three writes of the management view answer with the whole list; it is
    // a dozen rows, and the view never shows an order the database doesn't have.
    "PATCH /api/units/:id": async (req, { id }) => {
      const { name } = await readJson<{ name?: string }>(req);
      renameUnit(db, id, name ?? "");
      return listUnits(db);
    },

    "DELETE /api/units/:id": (_req, { id }) => {
      deleteUnit(db, id);
      return listUnits(db);
    },

    // The whole order rather than one moved unit: the view knows where every
    // row ended up, and a half-known order would leave the rest to chance.
    "PUT /api/units/order": async (req) => {
      const { ids } = await readJson<{ ids?: unknown }>(req);
      reorderUnits(db, readIds(ids));
      return listUnits(db);
    },

    // Set from the ⋯ menu of the shopping list, where the wrong shelf is
    // noticed — so the answer is the regrouped list, and the line has already
    // moved under its heading when the menu closes.
    "PATCH /api/ingredients/:id": async (req, { id }) => {
      const { category } = await readJson<{ category?: string }>(req);
      setIngredientCategory(db, id, category ?? "");
      return shoppingList(db);
    },

    "POST /api/recipes": async (req) => {
      const input = await readJson<RecipeInput>(req);
      throwOnErrors(validate(db, input));
      requireUnits(db, input.ingredients);
      return createRecipe(db, input);
    },

    "PUT /api/recipes/:id": async (req, { id }) => {
      const input = await readJson<RecipeInput>(req);
      if (!getRecipe(db, id)) throw httpMessage(404, "Das Rezept gibt es nicht mehr.");
      throwOnErrors(validate(db, input, id));
      requireUnits(db, input.ingredients);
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
      if (!out) throw new HttpError(404, { error: "Das Rezept gibt es nicht mehr." });
      return out;
    },

    // ---- Seasons ----

    // The bar in the year view is the switch, and the answer is the whole list:
    // switching on takes back a "not this year", so a second season's card can
    // disappear with the same tap.
    "POST /api/seasons/:id/active": async (req, { id }) => {
      const { active } = await readJson<{ active?: unknown }>(req);
      // The date goes in because switching off inside the period is itself a
      // "not this year" — which month it is decides that (`seasons.ts`).
      setSeasonActive(db, id, readSwitch(active, "active"), new Date());
      return listSeasons(db, new Date());
    },

    // "Heuer nicht": the third gesture of the suggestion card, and the only one
    // that changes nothing about what applies.
    "POST /api/seasons/:id/decline": (_req, { id }) => {
      declineSeason(db, id, new Date());
      return listSeasons(db, new Date());
    },

    // Assigned from the ingredient (SPEC "Zugeordnet wird von der Zutat aus"),
    // and that table is the ingredient list — so that is what comes back.
    // Deleting is the "keine" of the dropdown.
    "PUT /api/ingredients/:id/season": async (req, { id }) => {
      const { seasonId } = await readJson<{ seasonId?: unknown }>(req);
      setIngredientSeason(db, id, readId(seasonId));
      return listIngredients(db);
    },

    "DELETE /api/ingredients/:id/season": (_req, { id }) => {
      clearIngredientSeason(db, id);
      return listIngredients(db);
    },

    // Never bought (Wasser, Koriander). Set from the ⋯ menu of the shopping
    // list and from the list of everything never bought; the answer is the
    // ingredient list, which is where the mark lives — the shopping list is
    // read again by whoever is looking at it.
    "PUT /api/ingredients/:id/never-buy": (_req, { id }) => {
      setNeverBuy(db, id, true);
      return listIngredients(db);
    },

    "DELETE /api/ingredients/:id/never-buy": (_req, { id }) => {
      setNeverBuy(db, id, false);
      return listIngredients(db);
    },

    // Where a recipe departs from its ingredients. The answer is the recipe,
    // whose effective set has just moved — the editor shows it at the
    // ingredient line that brought the season in.
    "PUT /api/recipes/:id/seasons/:seasonId": async (req, { id, seasonId }) => {
      const { mode } = await readJson<{ mode?: unknown }>(req);
      setRecipeSeason(db, id, seasonId, readMode(mode));
      return getRecipe(db, id);
    },

    "DELETE /api/recipes/:id/seasons/:seasonId": (_req, { id, seasonId }) => {
      clearRecipeSeason(db, id, seasonId);
      return getRecipe(db, id);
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
      const { slots, outOfSeason } = drawDraft(db, wanted);
      // A pool smaller than the plan yields fewer cards; the draft says so
      // rather than leaving a gap unexplained — and names the seasonal share of
      // it, which is the half the pool size can't explain (SPEC "Leere Karten
      // erklären sich").
      return { slots, missing: wanted.length - slots.length, outOfSeason };
    },

    // One card of the draft, drawn again. The client sends the filter back with
    // it, so the server needs no memory of a draft it never stored — and with
    // it everything the draft has already shown, which stays out.
    "POST /api/plan/draft/slot": async (req) => {
      const body = await readJson<{ slot?: unknown; exclude?: unknown }>(req);
      const recipe = drawSlot(db, readSlot(body.slot), readIds(body.exclude ?? []));
      // null rather than a 404: the card keeps its recipe and says why.
      return { recipe: recipe ?? null };
    },

    // The last applied plan, current until the next handover — null until a
    // draft has been applied.
    "GET /api/plan": () => currentPlan(db),

    // The plans before the current one, newest first — the weeks still being
    // cooked from, and everything before them.
    "GET /api/plan/history": () => planHistory(db),

    // Answers with the shopping list as well: applying leads straight into the
    // shopping area, and one round trip can't answer with a list the plan
    // didn't write.
    "POST /api/plan": async (req) => {
      const body = await readJson<{ items?: unknown; knownPlan?: unknown }>(req);
      const plan = applyPlan(
        db,
        readEntries(body.items),
        new Date(),
        typeof body.knownPlan === "string" || body.knownPlan === null ? body.knownPlan : undefined,
      );
      return { plan, shopping: shoppingList(db) };
    },

    // A one-off dish ("Weißwurst") on the plan that stands. Both writes answer
    // like applying does, with the plan and the list: the dish shows on the one
    // and its line items on the other.
    "POST /api/plan/dishes": async (req) => {
      const input = await readJson<DishInput>(req);
      addDish(db, {
        name: input.name ?? "",
        // Only a string is a link; anything else is a dish without one.
        link: typeof input.link === "string" ? input.link : null,
        ingredients: readDishIngredients(input.ingredients),
      });
      return { plan: currentPlan(db), shopping: shoppingList(db) };
    },

    "DELETE /api/plan/dishes/:id": (_req, { id }) => {
      removeDish(db, id);
      return { plan: currentPlan(db), shopping: shoppingList(db) };
    },

    // What has been eaten, for a drawn dish and a one-off one. Both answer with
    // the plan; the shopping list has nothing to do with it.
    "PATCH /api/plan/items/:id": async (req, { id }) => {
      const body = await readJson<{ done?: unknown }>(req);
      setDone(db, "plan_items", id, readSwitch(body.done, "done"));
      return currentPlan(db);
    },

    "PATCH /api/plan/dishes/:id": async (req, { id }) => {
      const body = await readJson<{ done?: unknown }>(req);
      setDone(db, "plan_dishes", id, readSwitch(body.done, "done"));
      return currentPlan(db);
    },

    // The list of the current plan, written when it was applied — null as long
    // as there is no plan to shop for.
    "GET /api/shopping": () => shoppingList(db),

    // The three writes of the shopping trip all answer with the whole list: it
    // is short, and whoever ticks sees the other phone's ticks along with it.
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

    // ---- Jede Woche ----

    // What is bought every week (Bananen, Joghurt). The writes answer with the
    // weekly items, the page they are made on; they reach the list that stands
    // as well, and the list is read again by whoever goes back to it.
    "GET /api/weekly": () => listWeekly(db),

    "POST /api/weekly": async (req) => {
      addWeekly(db, readLine(await readJson<unknown>(req)));
      return listWeekly(db);
    },

    "PUT /api/weekly/:id": async (req, { id }) => {
      updateWeekly(db, id, readLine(await readJson<unknown>(req)));
      return listWeekly(db);
    },

    "DELETE /api/weekly/:id": (_req, { id }) => {
      removeWeekly(db, id);
      return listWeekly(db);
    },

    // ---- Bring ----

    // The Bring lists HA knows, for choosing where the list goes.
    "GET /api/bring/lists": () => bringLists(db, ha),

    // Sends what isn't in Bring yet. A list id comes along when the tap chose
    // the list; without one the list chosen before is used. The answer is the
    // list with the sent lines marked, and how many items went.
    "POST /api/bring/send": async (req) => {
      const { listId } = await readJson<{ listId?: unknown }>(req);
      if (listId !== undefined && typeof listId !== "string") {
        throw new HttpError(400, { error: "listId missing" });
      }
      return sendToBring(db, ha, listId);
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
 * The line items of a one-off dish. Whether they are complete is `addDish`'s
 * word; this only refuses what isn't a list.
 */
function readDishIngredients(raw: unknown): DishInput["ingredients"] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) throw new HttpError(400, { error: "ingredients missing" });
  return raw as DishInput["ingredients"];
}

/**
 * One weekly item: name, amount, unit. Whether it is complete is the writer's
 * word; this only refuses what isn't an object.
 */
function readLine(raw: unknown): IngredientInput {
  if (!raw || typeof raw !== "object") throw new HttpError(400, { error: "line missing" });
  const line = raw as Partial<IngredientInput>;
  return {
    name: typeof line.name === "string" ? line.name : "",
    amount: line.amount as number,
    unitId: line.unitId as number,
  };
}

/**
 * The slots of the settings step. An unknown type or category is a bug in the
 * client rather than something the user typed, so it is a 400 and not a field
 * error.
 */
function readSlots(raw: unknown): SlotRequest[] {
  if (!Array.isArray(raw)) throw new HttpError(400, { error: "slots missing" });
  return raw.map(readSlot);
}

/** One slot: which pool it draws from, and how the filter chips narrow it. */
function readSlot(raw: unknown): SlotRequest {
  const slot = raw as { type?: unknown; active?: unknown; total?: unknown } | null;
  if (!slot || typeof slot !== "object") throw new HttpError(400, { error: "slot missing" });
  return {
    type: readSlotType(slot.type),
    active: readCategory(slot.active),
    total: readCategory(slot.total),
  };
}

/** Which pool a slot draws from, in the draft as in the applied plan. */
function readSlotType(raw: unknown): RecipeType {
  if (raw === "main" || raw === "breakfast") return raw;
  throw new HttpError(400, { error: `unknown slot type ${String(raw)}` });
}

/** The ids of an order. Which of them exist is `reorderUnits`' word. */
function readIds(raw: unknown): number[] {
  if (!Array.isArray(raw) || !raw.every((id) => Number.isInteger(id))) {
    throw new HttpError(400, { error: "ids missing" });
  }
  return raw as number[];
}

/** A switch, which unlike a shopping flag has to say which way. */
function readSwitch(raw: unknown, name: string): boolean {
  const flag = readFlag(raw);
  if (flag === undefined) throw new HttpError(400, { error: `${name} missing` });
  return flag;
}

/** An id out of a request body. Whether it exists is the writer's word. */
function readId(raw: unknown): number {
  if (Number.isInteger(raw)) return raw as number;
  throw new HttpError(400, { error: `not an id: ${String(raw)}` });
}

/** Which way a recipe departs from its ingredients. */
function readMode(raw: unknown): OverrideMode {
  if (raw === "remove" || raw === "add") return raw;
  throw new HttpError(400, { error: `unknown override mode ${String(raw)}` });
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
