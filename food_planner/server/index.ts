import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { openDb, dbPath } from "./db.ts";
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

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = join(here, "..", "web", "dist");
const port = Number(process.env.PORT ?? 8099);

const db = openDb();

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

/**
 * Antwort mit Statuscode; 422 trägt die Feldfehler, die der Editor anzeigt.
 * Die Felder stehen ausgeschrieben da, weil Node TypeScript nur die Typen
 * entfernt und Parameter-Properties deshalb nicht übersetzen kann.
 */
class HttpError extends Error {
  status: number;
  payload: unknown;

  constructor(status: number, payload: unknown) {
    super(`HTTP ${status}`);
    this.status = status;
    this.payload = payload;
  }
}

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (url.pathname.startsWith("/api/")) {
    try {
      const body = await handleApi(req, url.pathname);
      if (body === undefined) return send(res, 404, { error: "not found" });
      return send(res, 200, body);
    } catch (err) {
      if (err instanceof HttpError) return send(res, err.status, err.payload);
      console.error(err);
      return send(res, 500, { error: String(err) });
    }
  }

  // Alles andere ist das gebaute Frontend. Unbekannte Pfade bekommen die
  // index.html, damit Client-Routing funktioniert.
  const rel = normalize(url.pathname).replace(/^(\.\.[/\\])+/, "");
  const file = join(webRoot, rel === "/" ? "index.html" : rel);
  try {
    const data = await readFile(file);
    res.writeHead(200, { "content-type": MIME[extname(file)] ?? "application/octet-stream" });
    res.end(data);
  } catch {
    try {
      const html = await readFile(join(webRoot, "index.html"));
      res.writeHead(200, { "content-type": MIME[".html"]! });
      res.end(html);
    } catch {
      send(res, 404, { error: "frontend not built — run `npm run build`" });
    }
  }
});

async function handleApi(req: IncomingMessage, pathname: string): Promise<unknown> {
  const method = req.method ?? "GET";

  if (method === "GET") {
    switch (pathname) {
      case "/api/health":
        return { ok: true, db: dbPath };
      case "/api/units":
        return db.prepare("SELECT id, name FROM units ORDER BY position").all();
      case "/api/settings":
        return Object.fromEntries(
          db
            .prepare("SELECT key, value FROM settings")
            .all()
            .map((r) => [r.key, Number(r.value)]),
        );
      case "/api/ingredients":
        return listIngredients(db);
      case "/api/recipes":
        return listRecipes(db);
    }
  }

  if (pathname === "/api/recipes" && method === "POST") {
    const input = await readJson<RecipeInput>(req);
    throwOnErrors(validate(db, input));
    return createRecipe(db, input);
  }

  const single = pathname.match(/^\/api\/recipes\/(\d+)$/);
  if (single) {
    const id = Number(single[1]);
    if (method === "PUT") {
      const input = await readJson<RecipeInput>(req);
      throwOnErrors(validate(db, input, id));
      return updateRecipe(db, id, input);
    }
    if (method === "DELETE") {
      const out = deleteRecipe(db, id);
      if (!out.ok) throw new HttpError(409, { error: out.reason });
      return { ok: true };
    }
  }

  const archive = pathname.match(/^\/api\/recipes\/(\d+)\/archive$/);
  if (archive && method === "POST") {
    const { archived } = await readJson<{ archived: boolean }>(req);
    const out = setArchived(db, Number(archive[1]), archived);
    if (!out) throw new HttpError(404, { error: "not found" });
    return out;
  }

  return undefined;
}

function throwOnErrors(errors: ReturnType<typeof validate>): void {
  if (errors.length > 0) throw new HttpError(422, { errors });
}

async function readJson<T>(req: IncomingMessage): Promise<T> {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as T;
  } catch {
    throw new HttpError(400, { error: "kein gültiges JSON" });
  }
}

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": MIME[".json"]! });
  res.end(JSON.stringify(body));
}

server.listen(port, () => {
  console.log(`Food Planner API auf http://localhost:${port} · DB ${dbPath}`);
});
