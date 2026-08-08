// The table is only worth it if a path lands on exactly one handler with the
// right ids, so that's what's tested — the handlers here stand in for the API.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { createRouter } from "./router.ts";

const find = createRouter({
  "GET /api/recipes": () => "list",
  "POST /api/recipes": () => "create",
  // Doubles the id, so a match proves it arrives as a number.
  "PUT /api/recipes/:id": (_req, { id }) => id * 2,
  "POST /api/recipes/:id/archive": (_req, { id }) => `archive ${id}`,
  "GET /api/plans/:year/:week": (_req, { year, week }) => `${year}-${week}`,
});

/** Runs the matched route, or undefined if the path leads nowhere. */
function call(method: string, pathname: string): unknown {
  return find(method, pathname)?.(null as never);
}

test("findet den Handler zu Methode und Pfad", () => {
  assert.equal(call("GET", "/api/recipes"), "list");
  assert.equal(call("POST", "/api/recipes"), "create");
});

test("unterscheidet Routen mit gleichem Pfad nach Methode", () => {
  assert.equal(find("DELETE", "/api/recipes"), undefined);
});

test("kennt unbekannte Pfade nicht", () => {
  assert.equal(find("GET", "/api/nope"), undefined);
  assert.equal(find("GET", "/api/recipes/1/nope"), undefined);
});

test("reicht Pfad-Parameter als Zahl an den Handler", () => {
  assert.equal(call("PUT", "/api/recipes/42"), 84);
});

test("liest mehrere Parameter aus einem Pfad", () => {
  assert.equal(call("GET", "/api/plans/2026/32"), "2026-32");
});

test("nimmt für einen Parameter nur Ziffern", () => {
  assert.equal(find("PUT", "/api/recipes/abc"), undefined);
  assert.equal(find("PUT", "/api/recipes/1.5"), undefined);
  assert.equal(find("PUT", "/api/recipes/"), undefined);
});

test("weist einen Tabellen-Eintrag zurück, der nicht Methode und Pfad ist", () => {
  assert.throws(() => createRouter({ "/api/recipes": () => "list" }), /is not/);
  assert.throws(() => createRouter({ "GET /api/recipes now": () => "list" }), /is not/);
});

test("hält einen Parameter innerhalb seines Pfad-Segments", () => {
  assert.equal(find("PUT", "/api/recipes/1/2"), undefined);
  assert.equal(call("POST", "/api/recipes/7/archive"), "archive 7");
});
