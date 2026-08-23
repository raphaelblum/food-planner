// The wording the draft uses to explain a card it couldn't fill. It is pinned
// here because the SPEC quotes it ("… gab es kein Rezept mehr — 5 Rezepte sind
// außer Saison") and because the two counts it reads are easy to mix up: how
// many cards stayed empty, and how many recipes the season shut out.
import assert from "node:assert/strict";
import { test } from "node:test";
import { draftHint } from "./api.ts";

test("says nothing while every card is filled", () => {
  assert.equal(draftHint(0, 0), null);
  // Recipes out of season are no reason to complain as long as the plan is full.
  assert.equal(draftHint(0, 5), null);
});

test("blames the pool size while no recipe was out of season", () => {
  assert.equal(
    draftHint(1, 0),
    "Für ein Gericht gab es kein Rezept mehr — der Pool ist kleiner als der Plan.",
  );
  assert.equal(
    draftHint(3, 0),
    "Für 3 Gerichte gab es kein Rezept mehr — der Pool ist kleiner als der Plan.",
  );
});

test("names the season once recipes were shut out by it", () => {
  // The pool size alone would be the wrong culprit: the recipes are there, the
  // season isn't on.
  assert.equal(
    draftHint(1, 5),
    "Für ein Gericht gab es kein Rezept mehr — 5 Rezepte sind außer Saison.",
  );
  assert.equal(
    draftHint(2, 1),
    "Für 2 Gerichte gab es kein Rezept mehr — 1 Rezept ist außer Saison.",
  );
});
