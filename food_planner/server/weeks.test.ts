// The turn of the year is where week arithmetic goes wrong, so that's what the
// examples here are: a week 53, a January that belongs to the year before.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { isoWeek, weeksSince } from "./weeks.ts";

test("benennt die Woche eines Datums", () => {
  assert.equal(isoWeek(new Date("2026-08-06T12:00:00Z")), "2026-W32");
  assert.equal(isoWeek(new Date("2026-08-03T00:00:00Z")), "2026-W32"); // Montag
  assert.equal(isoWeek(new Date("2026-08-09T23:00:00Z")), "2026-W32"); // Sonntag
});

test("zählt eine Woche mit führender Null", () => {
  assert.equal(isoWeek(new Date("2026-01-01T00:00:00Z")), "2026-W01");
});

test("schlägt den Jahreswechsel der Woche zu, die den Donnerstag hat", () => {
  assert.equal(isoWeek(new Date("2026-12-31T00:00:00Z")), "2026-W53");
  assert.equal(isoWeek(new Date("2027-01-01T00:00:00Z")), "2026-W53");
  assert.equal(isoWeek(new Date("2027-01-04T00:00:00Z")), "2027-W01");
});

test("zählt die Wochen zwischen zwei Wochen", () => {
  const now = new Date("2026-08-06T12:00:00Z"); // 2026-W32
  assert.equal(weeksSince("2026-W32", now), 0);
  assert.equal(weeksSince("2026-W31", now), 1);
  assert.equal(weeksSince("2026-W20", now), 12);
});

test("zählt über den Jahreswechsel weiter", () => {
  assert.equal(weeksSince("2026-W53", new Date("2027-01-04T00:00:00Z")), 1);
  assert.equal(weeksSince("2025-W52", new Date("2026-01-15T00:00:00Z")), 3);
});

test("kennt keine Woche, die keine ist", () => {
  assert.equal(weeksSince("irgendwann", new Date()), null);
  assert.equal(weeksSince("2026-32", new Date()), null);
});
