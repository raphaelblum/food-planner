// Every endpoint of the API in one table. A new endpoint is one more entry.
import type { DatabaseSync } from "node:sqlite";
import { dbPath, listUnits } from "./db.ts";
import { importCookidoo } from "./cookidoo.ts";
import { HttpError, readJson } from "./http.ts";
import { createRouter, type Router } from "./router.ts";
import {
  createRecipe,
  deleteRecipe,
  listIngredients,
  listRecipes,
  setArchived,
  updateRecipe,
  validate,
  type RecipeInput,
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
  });
}

/** The thresholds and rotation numbers, as numbers rather than stored strings. */
function readSettings(db: DatabaseSync): Record<string, number> {
  return Object.fromEntries(
    db
      .prepare("SELECT key, value FROM settings")
      .all()
      .map((row) => [row.key, Number(row.value)]),
  );
}

function throwOnErrors(errors: ReturnType<typeof validate>): void {
  if (errors.length > 0) throw new HttpError(422, { errors });
}
