// The one piece of the year view that is arithmetic rather than markup: which
// of the twelve month cells a season's period fills. A period across the turn
// of the year is the reason this exists — it has to read as two pieces at the
// edges instead of one bar running backwards (issue 03).
import assert from "node:assert/strict";
import { test } from "node:test";
import { coveredMonths } from "./year.ts";

test("a period inside the year fills its months", () => {
  // Spargelsaison, April to June.
  assert.deepEqual(coveredMonths(4, 6), [4, 5, 6]);
});

test("a single month fills one cell", () => {
  assert.deepEqual(coveredMonths(8, 8), [8]);
});

test("the whole year fills all twelve", () => {
  assert.deepEqual(coveredMonths(1, 12), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12]);
});

test("a period across the turn of the year fills both edges, not the middle", () => {
  // Kraut- und Kohlsaison, September to February: the far end of the year and
  // the near one. March to August stay empty — a bar spanning from September
  // back to February would fill exactly the six months that are out of season.
  assert.deepEqual(coveredMonths(9, 2), [1, 2, 9, 10, 11, 12]);
});

test("a season without months fills nothing", () => {
  // A pure hand switch (SPEC "Saison"): the bar is still the switch, there is
  // just no period to show in it.
  assert.deepEqual(coveredMonths(null, null), []);
  assert.deepEqual(coveredMonths(4, null), []);
  assert.deepEqual(coveredMonths(null, 6), []);
});
