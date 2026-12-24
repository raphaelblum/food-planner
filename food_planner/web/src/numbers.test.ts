import { strict as assert } from "node:assert";
import { test } from "node:test";
import { amountInput, cookedLabel, duration, formatAmount, parseAmount } from "./numbers.ts";

test("reads amounts with a comma, a point and as a fraction", () => {
  for (const [text, amount] of [
    ["200", 200], ["0,5", 0.5], ["0.5", 0.5], [" 1,25 ", 1.25], [",5", 0.5],
    ["½", 0.5], ["1½", 1.5], ["1 ½", 1.5], ["1/2", 0.5], ["1 1/2", 1.5], ["3 / 4", 0.75],
    ["1.000", 1000], ["1.500", 1500], ["12.500", 12500], ["1.000,5", 1000.5], ["0.500", 0.5],
    ["1.5", 1.5], ["⅛", 0.125], ["1⅛", 1.125],
  ] as const) {
    assert.equal(parseAmount(text), amount, text);
  }
});

test("takes anything else as no amount", () => {
  for (const text of ["", " ", "-1", "etwas", "1,2,3", "1.00.0", "1e3"]) {
    assert.ok(Number.isNaN(parseAmount(text)), text);
  }
  assert.ok(!Number.isFinite(parseAmount("1/0")));
});

test("writes amounts with a comma and without noise", () => {
  assert.equal(formatAmount(0.5), "0,5");
  assert.equal(formatAmount(1500), "1500");
  assert.equal(formatAmount(1 / 3), "0,333");
  assert.equal(formatAmount(0.125), "0,125");
  assert.equal(formatAmount(0.0001), "0,0001");
});

test("an amount survives being opened and saved untouched", () => {
  for (const amount of [200, 0.5, 1 / 3, 1.125]) assert.equal(parseAmount(amountInput(amount)), amount);
});

test("says when a recipe was last cooked", () => {
  assert.deepEqual([null, 0, 1, 5].map(cookedLabel), [
    "noch nie gekocht", "diese Woche im Plan", "letzte Woche gekocht", "vor 5 Wochen gekocht",
  ]);
});

test("says long times in hours", () => {
  assert.deepEqual([25, 90, 120, 150, 1440].map(duration), [
    "25 min", "90 min", "2 h", "2 h 30 min", "24 h",
  ]);
});
