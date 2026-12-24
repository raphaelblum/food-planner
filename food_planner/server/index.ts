import { createServer, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { openDb, dbPath } from "./db.ts";
import { HttpError } from "./http.ts";
import { apiRouter } from "./routes.ts";

const here = dirname(fileURLToPath(import.meta.url));
const webRoot = join(here, "..", "web", "dist");
const port = Number(process.env.PORT ?? 8099);

const db = openDb();
const route = apiRouter(db);

const MIME: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".json": "application/json; charset=utf-8",
  ".ico": "image/x-icon",
  ".woff2": "font/woff2",
};

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (url.pathname.startsWith("/api/")) {
    const handle = route(req.method ?? "GET", url.pathname);
    if (!handle) return send(res, 404, { error: "not found" });
    try {
      return send(res, 200, await handle(req));
    } catch (err) {
      if (err instanceof HttpError) return send(res, err.status, err.payload);
      console.error(err);
      // The details are for the log; the page can only say that it went wrong.
      return send(res, 500, { error: "Am Server ist etwas schiefgegangen." });
    }
  }

  // Everything else is the built frontend. Unknown paths get index.html so
  // client-side routing works.
  const rel = normalize(url.pathname).replace(/^(\.\.[/\\])+/, "");
  const file = join(webRoot, rel === "/" ? "index.html" : rel);
  try {
    const data = await readFile(file);
    res.writeHead(200, {
      "content-type": MIME[extname(file)] ?? "application/octet-stream",
      // Vite puts a hash into every name under assets/, so those never change.
      // The page that names them has to be asked for each time.
      "cache-control": rel.includes("assets/") ? "max-age=31536000, immutable" : "no-cache",
    });
    res.end(data);
  } catch {
    try {
      const html = await readFile(join(webRoot, "index.html"));
      res.writeHead(200, { "content-type": MIME[".html"]!, "cache-control": "no-cache" });
      res.end(html);
    } catch {
      send(res, 404, { error: "frontend not built — run `npm run build`" });
    }
  }
});

function send(res: ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": MIME[".json"]! });
  res.end(JSON.stringify(body));
}

server.listen(port, () => {
  console.log(`Food Planner API at http://localhost:${port} · DB ${dbPath}`);
});
