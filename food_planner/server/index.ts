import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";
import { openDb, dbPath } from "./db.ts";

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

const server = createServer(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://localhost");

  if (url.pathname.startsWith("/api/")) {
    try {
      const body = handleApi(url.pathname);
      if (body === undefined) return send(res, 404, { error: "not found" });
      return send(res, 200, body);
    } catch (err) {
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

function handleApi(pathname: string): unknown {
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
          .map((r) => [r.key, r.value]),
      );
    case "/api/recipes":
      return db
        .prepare(
          `SELECT id, name, type, servings, active_min, total_min, link, notes, archived
             FROM recipes ORDER BY name`,
        )
        .all();
    default:
      return undefined;
  }
}

function send(res: import("node:http").ServerResponse, status: number, body: unknown): void {
  res.writeHead(status, { "content-type": MIME[".json"]! });
  res.end(JSON.stringify(body));
}

server.listen(port, () => {
  console.log(`Food Planner API auf http://localhost:${port} · DB ${dbPath}`);
});
