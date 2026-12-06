// Handing the list over to Bring. Home Assistant is faked: what is pinned here
// is what goes — the lines still wanted, one item per name with the amounts as
// its specification — and that a second tap sends only what is new.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { DatabaseSync } from "node:sqlite";
import { sendToBring } from "./bring.ts";
import { openDb } from "./db.ts";
import { addDish } from "./dishes.ts";
import type { HomeAssistant } from "./homeassistant.ts";
import { HttpError } from "./http.ts";
import { applyPlan } from "./plan.ts";
import { createRecipe } from "./recipes.ts";
import {
  addManualLine,
  setLineState,
  setNeverBuy,
  shoppingList,
  type ShoppingLine,
} from "./shopping.ts";

const NOW = new Date("2026-08-06T12:00:00Z");
const LIST = "todo.zuhause";

/** One item as Bring got it: `Tomaten (2× 200 g)`. */
type Sent = string;

/** HA with one Bring list, keeping what arrives; `failAt` makes that item fail. */
function fakeHa(failAt?: string): HomeAssistant & { sent: Sent[] } {
  const sent: Sent[] = [];
  return {
    sent,
    bringLists: async () => [{ id: LIST, name: "Zuhause" }],
    addItem: async (listId, name, description) => {
      assert.equal(listId, LIST);
      if (name === failAt) throw new HttpError(502, { error: `Bring nimmt ${name} nicht.` });
      sent.push(description ? `${name} (${description})` : name);
    },
  };
}

function unitId(db: DatabaseSync, name: string): number {
  return (db.prepare("SELECT id FROM units WHERE name = ?").get(name) as { id: number }).id;
}

let recipeCount = 0;

/** A plan of recipes, each a list of `[ingredient, amount, unit]`. */
function planOf(db: DatabaseSync, ...recipes: [string, number, string][][]): void {
  const ids = recipes.map((ingredients) =>
    createRecipe(db, {
      name: `Rezept ${++recipeCount}`,
      type: "main",
      servings: 2,
      activeMin: 20,
      totalMin: 25,
      ingredients: ingredients.map(([name, amount, unit]) => ({
        name,
        amount,
        unitId: unitId(db, unit),
      })),
    }).id,
  );
  applyPlan(db, ids.map((recipeId) => ({ recipeId, slotType: "main" })), NOW);
}

function lines(db: DatabaseSync): ShoppingLine[] {
  return shoppingList(db)!.groups.flatMap((group) => group.lines);
}

function line(db: DatabaseSync, name: string): ShoppingLine {
  return lines(db).find((l) => l.name === name)!;
}

test("schickt jede Zeile mit ihrer Menge als Spezifikation", async () => {
  const db = openDb(":memory:");
  planOf(db, [["Tomaten", 200, "g"], ["Milch", 0.5, "l"]], [["Tomaten", 200, "g"]]);
  addManualLine(db, "Klopapier");
  const ha = fakeHa();

  const out = await sendToBring(db, ha, LIST);

  assert.deepEqual(ha.sent.sort(), ["Klopapier", "Milch (0,5 l)", "Tomaten (2× 200 g)"]);
  assert.equal(out.sent, 3);
  assert.ok(lines(db).every((l) => l.sent));
});

test("lässt weg, was daheim ist, im Wagen liegt oder nie gekauft wird", async () => {
  const db = openDb(":memory:");
  planOf(db, [["Tomaten", 200, "g"], ["Salz", 1, "Prise"], ["Reis", 1, "Packung"], ["Wasser", 1, "l"]]);
  setLineState(db, line(db, "Salz").id, { struck: true });
  setLineState(db, line(db, "Reis").id, { checked: true });
  setNeverBuy(db, line(db, "Wasser").ingredientId!, true);
  const ha = fakeHa();

  await sendToBring(db, ha, LIST);

  assert.deepEqual(ha.sent, ["Tomaten (200 g)"]);
});

test("fasst Zeilen gleichen Namens zu einem Bring-Artikel zusammen", async () => {
  const db = openDb(":memory:");
  // Bring kennt einen Namen nur einmal pro Liste — zwei Artikel „Tomaten"
  // würden sich gegenseitig überschreiben.
  planOf(db, [["Tomaten", 200, "g"]], [["Tomaten", 1, "Dose"]]);
  const ha = fakeHa();

  await sendToBring(db, ha, LIST);

  assert.deepEqual(ha.sent, ["Tomaten (1 Dose, 200 g)"]);
});

test("schickt beim zweiten Mal nur, was seither dazugekommen ist", async () => {
  const db = openDb(":memory:");
  planOf(db, [["Tomaten", 200, "g"], ["Milch", 1, "l"]]);
  await sendToBring(db, fakeHa(), LIST);

  addManualLine(db, "Klopapier");
  const ha = fakeHa();
  // The list was chosen the first time and is remembered.
  await sendToBring(db, ha);

  assert.deepEqual(ha.sent, ["Klopapier"]);
});

test("schickt eine Zeile nochmal, wenn ein eigenes Gericht ihre Menge erhöht", async () => {
  const db = openDb(":memory:");
  planOf(db, [["Tomaten", 200, "g"], ["Milch", 1, "l"]]);
  await sendToBring(db, fakeHa(), LIST);

  addDish(db, {
    name: "Shakshuka",
    ingredients: [{ name: "Tomaten", amount: 200, unitId: unitId(db, "g") }],
  });
  const ha = fakeHa();
  await sendToBring(db, ha);

  // Mit der ganzen Menge: der neue Artikel ersetzt den alten in Bring.
  assert.deepEqual(ha.sent, ["Tomaten (2× 200 g)"]);
});

test("nimmt bei einer neuen Zeile gleichen Namens die schon geschickte mit", async () => {
  const db = openDb(":memory:");
  planOf(db, [["Tomaten", 200, "g"]]);
  await sendToBring(db, fakeHa(), LIST);

  addDish(db, {
    name: "Suppe",
    ingredients: [{ name: "Tomaten", amount: 1, unitId: unitId(db, "Dose") }],
  });
  const ha = fakeHa();
  await sendToBring(db, ha);

  assert.deepEqual(ha.sent, ["Tomaten (1 Dose, 200 g)"]);
});

test("fragt nach der Liste, solange keine gewählt ist", async () => {
  const db = openDb(":memory:");
  planOf(db, [["Tomaten", 200, "g"]]);

  await assert.rejects(sendToBring(db, fakeHa()), (err: HttpError) => {
    assert.equal(err.status, 409);
    assert.deepEqual(err.payload, { error: "Wähle zuerst eine Bring-Liste.", needsList: true });
    return true;
  });
});

test("behält markiert, was vor einem Fehler schon in Bring ankam", async () => {
  const db = openDb(":memory:");
  planOf(db, [["Brot", 1, "Stück"], ["Milch", 1, "l"], ["Tomaten", 200, "g"]]);

  await assert.rejects(sendToBring(db, fakeHa("Milch"), LIST), (err: HttpError) => {
    assert.equal(err.status, 502);
    assert.deepEqual(err.payload, { error: "1 von 3 sind in Bring. Bring nimmt Milch nicht." });
    return true;
  });
  assert.equal(line(db, "Brot").sent, true);
  assert.equal(line(db, "Milch").sent, false);

  const ha = fakeHa();
  await sendToBring(db, ha);
  assert.deepEqual(ha.sent, ["Milch (1 l)", "Tomaten (200 g)"]);
});

test("räumt geschickte Einträge von Hand beim nächsten Plan weg", async () => {
  const db = openDb(":memory:");
  planOf(db, [["Tomaten", 200, "g"]]);
  addManualLine(db, "Klopapier");
  await sendToBring(db, fakeHa(), LIST);
  addManualLine(db, "Spülmittel");

  planOf(db, [["Milch", 1, "l"]]);

  assert.deepEqual(lines(db).map((l) => l.name), ["Milch", "Spülmittel"]);
});

test("lehnt eine Liste ab, die keine To-do-Entität ist", async () => {
  const db = openDb(":memory:");
  planOf(db, [["Tomaten", 200, "g"]]);

  await assert.rejects(sendToBring(db, fakeHa(), "light.kueche"), (err: HttpError) => {
    assert.equal(err.status, 400);
    return true;
  });
});
