import assert from "node:assert/strict";
import { test } from "node:test";
import { recipeUrl } from "./link.ts";

test("keeps a full http(s) link as it is", () => {
  assert.equal(
    recipeUrl("https://cookidoo.at/recipes/de-AT/r123"),
    "https://cookidoo.at/recipes/de-AT/r123",
  );
  assert.equal(recipeUrl("http://blog.example.at/kuerbis"), "http://blog.example.at/kuerbis");
});

test("completes a link pasted without its scheme", () => {
  // The editor stores the link as typed, and this is how it gets typed.
  // Without the scheme the browser would read it as a path inside the app.
  assert.equal(recipeUrl("cookidoo.at/recipes/r123"), "https://cookidoo.at/recipes/r123");
  assert.equal(recipeUrl("www.chefkoch.de/rezepte/1"), "https://www.chefkoch.de/rezepte/1");
});

test("trims before judging", () => {
  assert.equal(recipeUrl("  https://cookidoo.at/r  "), "https://cookidoo.at/r");
});

test("has nothing to open without a link", () => {
  assert.equal(recipeUrl(null), null);
  assert.equal(recipeUrl(undefined), null);
  assert.equal(recipeUrl(""), null);
  assert.equal(recipeUrl("   "), null);
});

test("refuses anything that isn't a web address", () => {
  // The link field is free text, so a note can end up in it.
  assert.equal(recipeUrl("steht im Kochbuch"), null);
  assert.equal(recipeUrl("Kochbuch, Seite 42"), null);
  assert.equal(recipeUrl("Kochbuch"), null);
});

test("refuses a scheme that isn't http(s)", () => {
  assert.equal(recipeUrl("javascript:alert(1)"), null);
  assert.equal(recipeUrl("mailto:koch@example.at"), null);
  assert.equal(recipeUrl("ftp://example.at/rezept"), null);
  assert.equal(recipeUrl("//cookidoo.at/r123"), null);
});
