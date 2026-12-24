// The shopping list is what applying a plan leaves behind, so what is pinned
// here is first the aggregation the SPEC insists on: identical line items are
// counted, never summed, and never converted. Then what a list has to survive —
// a reload and a replaced plan — and last the shopping trip itself: ticking,
// striking and the free-text entries, all of which live on the server so two
// phones in the same store agree.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { CATEGORIES_KEY } from "./categories.ts";
import { openDb } from "./db.ts";
import { HttpError } from "./http.ts";
import { applyPlan, type PlanEntry } from "./plan.ts";
import { createRecipe, listIngredients, listRecipes, type RecipeType } from "./recipes.ts";
import {
  addManualLine,
  removeManualLine,
  setLineState,
  setNeverBuy,
  shoppingList,
  type ShoppingLine,
} from "./shopping.ts";

const NOW = new Date("2026-08-06T12:00:00Z");

/** One ingredient line of a recipe: name, amount, unit. */
type Line = [string, number, string];

function emptyDb(): DatabaseSync {
  return openDb(":memory:");
}

function unitId(db: DatabaseSync, name: string): number {
  return (db.prepare("SELECT id FROM units WHERE name = ?").get(name) as { id: number }).id;
}

function addRecipe(
  db: DatabaseSync,
  name: string,
  ingredients: Line[],
  type: RecipeType = "main",
): number {
  return createRecipe(db, {
    name,
    type,
    servings: 4,
    activeMin: 20,
    totalMin: 25,
    ingredients: ingredients.map(([ingredient, amount, unit]) => ({
      name: ingredient,
      amount,
      unitId: unitId(db, unit),
    })),
  }).id;
}

function entry(recipeId: number, slotType: RecipeType = "main"): PlanEntry {
  return { recipeId, slotType };
}

function categorize(db: DatabaseSync, ingredient: string, category: string): void {
  db.prepare("UPDATE ingredients SET category = ? WHERE name = ?").run(category, ingredient);
}

/** Every line of the list, headings dropped — for tests about the lines alone. */
function lines(db: DatabaseSync): ShoppingLine[] {
  return shoppingList(db)!.groups.flatMap((group) => group.lines);
}

/** A line the way it is read in the supermarket: „2× 200 g Tomaten". */
function shown(line: ShoppingLine): string {
  return `${line.count}× ${line.amount} ${line.unit} ${line.name}`;
}

test("legt beim Übernehmen die Liste aus den Zutaten aller Gerichte an", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [
    ["Tomaten", 200, "g"],
    ["Bohnen", 1, "Dose"],
  ]);
  const pudding = addRecipe(db, "Chia-Pudding", [["Milch", 300, "ml"]], "breakfast");

  applyPlan(db, [entry(chili), entry(pudding, "breakfast")], NOW);

  assert.deepEqual(lines(db).map(shown).sort(), [
    "1× 1 Dose Bohnen",
    "1× 200 g Tomaten",
    "1× 300 ml Milch",
  ]);
});

test("zählt identische Positionen zu einer Zeile mit Multiplikator", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [["Tomaten", 200, "g"]]);

  applyPlan(db, [entry(chili), entry(sugo)], NOW);

  assert.deepEqual(lines(db).map(shown), ["2× 200 g Tomaten"]);
});

test("trennt Zeilen, sobald Menge oder Einheit sich unterscheiden", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [["Tomaten", 400, "g"]]);
  const suppe = addRecipe(db, "Suppe", [["Tomaten", 1, "Dose"]]);

  applyPlan(db, [entry(chili), entry(sugo), entry(suppe)], NOW);

  // Aus der SPEC: „2× 200 g Tomaten" und „1× 1 Dose Tomaten" sind zwei Zeilen.
  assert.deepEqual(lines(db).map(shown), [
    "1× 1 Dose Tomaten",
    "1× 200 g Tomaten",
    "1× 400 g Tomaten",
  ]);
});

test("summiert keine Mengen und rechnet keine Einheiten um", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [["Tomaten", 200, "g"]]);
  const auflauf = addRecipe(db, "Auflauf", [["Tomaten", 600, "g"]]);

  applyPlan(db, [entry(chili), entry(sugo), entry(auflauf)], NOW);

  const amounts = lines(db).map((line) => [line.amount, line.unit, line.count]);
  assert.deepEqual(amounts, [
    [200, "g", 2],
    [600, "g", 1],
  ]);
  // Eine Summierung hätte hier 1000 g oder 1 kg stehen lassen.
  assert.equal(
    amounts.some(([amount]) => amount === 1000 || amount === 1),
    false,
  );
});

test("schreibt zu jeder Zeile mit, aus welchen Gerichten sie stammt", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [
    ["Tomaten", 200, "g"],
    ["Basilikum", 1, "Bund"],
  ]);

  applyPlan(db, [entry(chili), entry(sugo)], NOW);

  const sources = new Map(lines(db).map((line) => [line.name, line.sources]));
  assert.deepEqual(sources.get("Tomaten"), ["Chili", "Sugo"]);
  assert.deepEqual(sources.get("Basilikum"), ["Sugo"]);
});

test("nennt ein Gericht nur einmal als Herkunft, auch wenn es die Zutat doppelt führt", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [
    ["Tomaten", 200, "g"],
    ["Tomaten", 200, "g"],
  ]);

  applyPlan(db, [entry(chili)], NOW);

  const [line] = lines(db);
  assert.equal(line?.count, 2);
  assert.deepEqual(line?.sources, ["Chili"]);
});

test("gruppiert nach Kategorie in der Reihenfolge des Wegs durch den Laden", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [
    ["Tomaten", 200, "g"],
    ["Backpulver", 1, "Packung"],
    ["Sahne", 200, "ml"],
    ["Reis", 250, "g"],
    ["Erbsen", 500, "g"],
  ]);
  categorize(db, "Tomaten", "Obst & Gemüse");
  categorize(db, "Sahne", "Kühlregal");
  categorize(db, "Reis", "Vorrat");
  // Eine Kategorie, die der Weg durch den Laden noch nicht kennt (Ticket 07).
  categorize(db, "Erbsen", "Tiefkühl");

  applyPlan(db, [entry(chili)], NOW);

  // Nicht alphabetisch: „Sonstiges" stünde sonst vor „Vorrat" — und es steht
  // am Ende, auch hinter einer Kategorie, die hier niemand kennt.
  assert.deepEqual(
    shoppingList(db)?.groups.map((group) => [group.category, group.lines.length]),
    [
      ["Obst & Gemüse", 1],
      ["Kühlregal", 1],
      ["Vorrat", 1],
      ["Tiefkühl", 1],
      ["Sonstiges", 1],
    ],
  );
});

test("nimmt den Weg durch den Laden aus den Einstellungen", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [
    ["Erbsen", 500, "g"],
    ["Reis", 250, "g"],
  ]);
  categorize(db, "Erbsen", "Tiefkühl");
  categorize(db, "Reis", "Vorrat");
  // Ein Laden mit einer Truhe vor dem Vorratsregal: eine Zeile in den
  // Einstellungen, keine Code-Änderung (Ticket 07).
  db.prepare("UPDATE settings SET value = ? WHERE key = ?").run(
    "Obst & Gemüse|Kühlregal|Tiefkühl|Vorrat|Sonstiges",
    CATEGORIES_KEY,
  );

  applyPlan(db, [entry(chili)], NOW);

  assert.deepEqual(
    shoppingList(db)?.groups.map((group) => group.category),
    ["Tiefkühl", "Vorrat"],
  );
});

test("stellt das Unsortierte dorthin, wo die Einstellungen es nennen", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [
    ["Tomaten", 200, "g"],
    ["Reis", 250, "g"],
    ["Erbsen", 500, "g"],
  ]);
  categorize(db, "Tomaten", "Obst & Gemüse");
  categorize(db, "Reis", "Vorrat");
  categorize(db, "Erbsen", "Tiefkühl");
  // „Sonstiges" ist keine Ausnahme von der Reihenfolge: steht es in der Mitte,
  // stehen seine Zeilen in der Mitte — und eine Kategorie, die der Weg nicht
  // kennt, bleibt davor.
  db.prepare("UPDATE settings SET value = ? WHERE key = ?").run(
    "Obst & Gemüse|Sonstiges|Vorrat",
    CATEGORIES_KEY,
  );

  applyPlan(db, [entry(chili)], NOW);
  addManualLine(db, "Klopapier");

  assert.deepEqual(
    shoppingList(db)?.groups.map((group) => group.category),
    ["Obst & Gemüse", "Tiefkühl", "Sonstiges", "Vorrat"],
  );
});

test("kennt ohne Plan für die Woche keine Liste", () => {
  const db = emptyDb();
  addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);

  assert.equal(shoppingList(db), null);
});

test("liest die gespeicherte Liste und berechnet sie nicht bei jedem Aufruf neu", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  applyPlan(db, [entry(chili)], NOW);

  // Das Rezept ändert sich nach dem Übernehmen. Würde die Liste bei jedem
  // Aufruf neu entstehen, stünde hier 500 g — und das Abhaken aus Ticket 06
  // wäre bei jedem Blick wieder weg.
  db.prepare("UPDATE recipe_ingredients SET amount = 500").run();

  assert.deepEqual(lines(db).map(shown), ["1× 200 g Tomaten"]);
});

test("ersetzt mit dem Plan auch dessen Einkaufsliste", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [["Basilikum", 1, "Bund"]]);

  applyPlan(db, [entry(chili)], NOW);
  applyPlan(db, [entry(sugo)], NOW);

  assert.deepEqual(lines(db).map((line) => line.name), ["Basilikum"]);
  const rows = db.prepare("SELECT COUNT(*) AS n FROM shopping_items").get() as { n: number };
  assert.equal(rows.n, 1);
  const sources = db.prepare("SELECT COUNT(*) AS n FROM shopping_item_sources").get() as {
    n: number;
  };
  assert.equal(sources.n, 1);
});

// ---- Der Einkauf selbst (Ticket 06) ----

/** The one line of a list with a single ingredient. */
function only(db: DatabaseSync): ShoppingLine {
  const all = lines(db);
  assert.equal(all.length, 1);
  return all[0]!;
}

/** What the API would answer with — an HttpError carries its text in the payload. */
function refusal(fn: () => unknown): string {
  try {
    fn();
  } catch (err) {
    if (err instanceof HttpError) return String((err.payload as { error?: string }).error);
    throw err;
  }
  throw new Error("kein Fehler geworfen");
}

function listWith(db: DatabaseSync, ...ingredients: Line[]): void {
  applyPlan(db, [entry(addRecipe(db, "Chili", ingredients))], NOW);
}

test("hakt eine Zeile ab und wieder ab", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"]);

  setLineState(db, only(db).id, { checked: true });
  assert.equal(only(db).checked, true);

  setLineState(db, only(db).id, { checked: false });
  assert.equal(only(db).checked, false);
});

test("lässt das Abgehakte an seinem Platz stehen", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"], ["Bohnen", 1, "Dose"], ["Reis", 250, "g"]);
  const before = lines(db).map((line) => line.name);

  setLineState(db, lines(db)[0]!.id, { checked: true });

  // Abgehaktes bleibt sichtbar und rutscht nicht ans Listenende.
  assert.deepEqual(lines(db).map((line) => line.name), before);
});

test("streicht eine Zeile, ohne sie abzuhaken", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"]);

  // „haben wir noch daheim" ist etwas anderes als „im Wagen".
  setLineState(db, only(db).id, { struck: true });
  assert.equal(only(db).struck, true);
  assert.equal(only(db).checked, false);
});

test("lässt Abhaken und Streichen unabhängig voneinander", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"]);
  const id = only(db).id;

  setLineState(db, id, { checked: true });
  setLineState(db, id, { struck: true });
  assert.equal(only(db).checked, true);

  setLineState(db, id, { checked: false });
  assert.equal(only(db).struck, true);
});

// ---- Nie einkaufen ----

function ingredientId(db: DatabaseSync, name: string): number {
  return (db.prepare("SELECT id FROM ingredients WHERE name = ?").get(name) as { id: number }).id;
}

test("lässt eine Zutat, die nie eingekauft wird, von der Liste weg", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"], ["Wasser", 500, "ml"]);

  setNeverBuy(db, ingredientId(db, "Wasser"), true);

  assert.deepEqual(lines(db).map(shown), ["1× 200 g Tomaten"]);
});

test("das Rezept behält die Zutat, die nie eingekauft wird", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"], ["Wasser", 500, "ml"]);

  setNeverBuy(db, ingredientId(db, "Wasser"), true);

  const [chili] = listRecipes(db);
  assert.deepEqual(chili!.ingredients.map((i) => i.name).toSorted(), ["Tomaten", "Wasser"]);
});

test("gilt auch für jeden Plan, der danach übernommen wird", () => {
  const db = emptyDb();
  const curry = addRecipe(db, "Curry", [["Koriander", 1, "Bund"], ["Reis", 250, "g"]]);
  setNeverBuy(db, ingredientId(db, "Koriander"), true);

  applyPlan(db, [entry(curry)], NOW);

  assert.deepEqual(lines(db).map((line) => line.name), ["Reis"]);
});

test("zurückgenommen steht die Zeile wieder da, mit ihrem Häkchen", () => {
  const db = emptyDb();
  listWith(db, ["Koriander", 1, "Bund"]);
  setLineState(db, only(db).id, { checked: true });
  const koriander = ingredientId(db, "Koriander");

  setNeverBuy(db, koriander, true);
  assert.equal(lines(db).length, 0);

  setNeverBuy(db, koriander, false);
  assert.equal(only(db).name, "Koriander");
  assert.equal(only(db).checked, true);
});

test("ein Freitext-Eintrag mit demselben Namen bleibt auf der Liste", () => {
  const db = emptyDb();
  listWith(db, ["Wasser", 500, "ml"]);
  setNeverBuy(db, ingredientId(db, "Wasser"), true);

  // Von Hand eingetragen ist immer gewollt — da hängt keine Zutat dran.
  addManualLine(db, "Wasser");

  assert.deepEqual(lines(db).map((line) => line.name), ["Wasser"]);
  assert.equal(only(db).ingredientId, null);
});

test("die Zutatenliste sagt, was nie eingekauft wird", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"], ["Wasser", 500, "ml"]);

  setNeverBuy(db, ingredientId(db, "Wasser"), true);
  setNeverBuy(db, ingredientId(db, "Wasser"), true); // zweimal ist kein Fehler

  const never = listIngredients(db).filter((i) => i.neverBuy).map((i) => i.name);
  assert.deepEqual(never, ["Wasser"]);
});

test("kennt keine Zutat, die es nicht gibt, um sie auszunehmen", () => {
  const db = emptyDb();
  assert.match(refusal(() => setNeverBuy(db, 404, true)), /404/);
});

test("kennt keine Zeile, die es nicht gibt", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"]);

  assert.match(refusal(() => setLineState(db, 404, { checked: true })), /nicht mehr auf der Liste/);
});

test("hängt einen Freitext-Eintrag an das Ende der Liste", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"]);

  addManualLine(db, "Klopapier");

  const all = lines(db);
  assert.deepEqual(all.map((line) => line.name), ["Tomaten", "Klopapier"]);
  const manual = all[1]!;
  // Ohne Rezept dahinter: keine Zutat, keine Menge, keine Einheit.
  assert.equal(manual.ingredientId, null);
  assert.equal(manual.amount, null);
  assert.equal(manual.unit, null);
  assert.deepEqual(manual.sources, []);
});

test("stellt den Freitext unter dieselbe Überschrift wie das Unsortierte", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"]);
  categorize(db, "Tomaten", "Obst & Gemüse");

  addManualLine(db, "Klopapier");

  const groups = shoppingList(db)!.groups;
  assert.deepEqual(
    groups.map((group) => [group.category, group.lines.map((line) => line.name)]),
    [
      ["Obst & Gemüse", ["Tomaten"]],
      ["Sonstiges", ["Klopapier"]],
    ],
  );
});

test("hakt und streicht einen Freitext-Eintrag wie jede andere Zeile", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"]);
  addManualLine(db, "Klopapier");
  const manual = lines(db)[1]!;

  setLineState(db, manual.id, { checked: true, struck: true });

  const after = lines(db)[1]!;
  assert.equal(after.checked, true);
  assert.equal(after.struck, true);
});

test("entfernt einen Freitext-Eintrag wieder", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"]);
  addManualLine(db, "Klopapier");

  removeManualLine(db, lines(db)[1]!.id);

  assert.deepEqual(lines(db).map((line) => line.name), ["Tomaten"]);
});

test("löscht keine Zeile, die aus einem Gericht kommt", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"]);

  // Sonst wäre eine Zutat aus dem Plan lautlos weg; dafür ist das Streichen da.
  assert.match(refusal(() => removeManualLine(db, only(db).id)), /aus einem Gericht/);
  assert.equal(lines(db).length, 1);
});

test("nimmt ohne Plan für die Woche keinen Freitext an", () => {
  const db = emptyDb();
  addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);

  assert.match(refusal(() => addManualLine(db, "Klopapier")), /keinen Plan/);
});

test("nimmt keinen leeren Freitext an", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"]);

  assert.match(refusal(() => addManualLine(db, "   ")), /Eintrag fehlt/);
  assert.equal(lines(db).length, 1);
});

test("überlebt mit Häkchen und Freitext den Neustart", () => {
  const dir = mkdtempSync(join(tmpdir(), "food-planner-"));
  const path = join(dir, "shopping.db");
  try {
    const before = openDb(path);
    applyPlan(before, [entry(addRecipe(before, "Chili", [["Tomaten", 200, "g"]]))], NOW);
    const line = shoppingList(before)!.groups[0]!.lines[0]!;
    setLineState(before, line.id, { checked: true });
    addManualLine(before, "Klopapier");
    before.close();

    const after = openDb(path);
    const all = shoppingList(after)!.groups.flatMap((group) => group.lines);
    after.close();

    assert.deepEqual(
      all.map((l) => [l.name, l.checked]),
      [
        ["Tomaten", true],
        ["Klopapier", false],
      ],
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("nimmt dem ersetzten Plan die Häkchen, aber offener Freitext bleibt", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [["Basilikum", 1, "Bund"]]);
  applyPlan(db, [entry(chili)], NOW);
  setLineState(db, lines(db)[0]!.id, { checked: true });
  addManualLine(db, "Klopapier");

  applyPlan(db, [entry(sugo)], NOW);

  // Das eben eingetippte Klopapier verschwindet nicht mit der Korrektur.
  assert.deepEqual(lines(db).map((line) => [line.name, line.checked]), [
    ["Basilikum", false],
    ["Klopapier", false],
  ]);
});

test("offener Freitext überlebt die Ablöse durch den Plan der nächsten Woche", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [["Basilikum", 1, "Bund"]]);
  applyPlan(db, [entry(chili)], new Date("2026-07-30T12:00:00Z"));
  addManualLine(db, "Klopapier");

  applyPlan(db, [entry(sugo)], NOW);

  assert.deepEqual(lines(db).map((line) => line.name), ["Basilikum", "Klopapier"]);
});

test("die Übernahme entsorgt gekauften und gestrichenen Freitext", () => {
  const db = emptyDb();
  const chili = addRecipe(db, "Chili", [["Tomaten", 200, "g"]]);
  const sugo = addRecipe(db, "Sugo", [["Basilikum", 1, "Bund"]]);
  applyPlan(db, [entry(chili)], NOW);
  addManualLine(db, "Klopapier");
  addManualLine(db, "Zahnpasta");
  addManualLine(db, "Batterien");
  const manual = lines(db).filter((line) => line.ingredientId === null);
  setLineState(db, manual[0]!.id, { checked: true }); // gekauft
  setLineState(db, manual[1]!.id, { struck: true }); // haben wir doch

  applyPlan(db, [entry(sugo)], NOW);

  assert.deepEqual(lines(db).map((line) => line.name), ["Basilikum", "Batterien"]);
});

test("die Migration macht den Freitext des aktuellen Plans plan-los", () => {
  const dir = mkdtempSync(join(tmpdir(), "food-planner-"));
  const path = join(dir, "before-issue-11.db");
  try {
    // Eine Datenbank in der Form vor Ticket 11: Freitext hängt am Plan.
    // Fremdschlüssel aus, weil ingredients und units hier nicht aufgebaut
    // werden — die Migration fasst nur plans und shopping_items an.
    const before = new DatabaseSync(path, { enableForeignKeyConstraints: false });
    before.exec(`
      CREATE TABLE plans (
        id         INTEGER PRIMARY KEY,
        week       TEXT NOT NULL UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE shopping_items (
        id            INTEGER PRIMARY KEY,
        plan_id       INTEGER NOT NULL REFERENCES plans(id) ON DELETE CASCADE,
        ingredient_id INTEGER REFERENCES ingredients(id),
        manual_text   TEXT,
        amount        REAL,
        unit_id       INTEGER REFERENCES units(id),
        count         INTEGER NOT NULL DEFAULT 1,
        checked       INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0, 1)),
        struck        INTEGER NOT NULL DEFAULT 0 CHECK (struck IN (0, 1)),
        position      INTEGER NOT NULL DEFAULT 0,
        CHECK ((ingredient_id IS NULL) <> (manual_text IS NULL))
      );
      INSERT INTO plans (id, week, created_at) VALUES
        (1, '2026-W32', '2026-08-05 18:00:00'),
        (2, '2026-W33', '2026-08-12 18:00:00');
      INSERT INTO shopping_items (plan_id, manual_text, checked, position) VALUES
        (1, 'Backpapier', 0, 0),
        (2, 'Klopapier', 1, 0),
        (2, 'Batterien', 0, 1);
    `);
    before.close();

    const after = openDb(path);
    const rows = after
      .prepare(
        "SELECT manual_text AS text, plan_id AS planId, checked FROM shopping_items ORDER BY id",
      )
      .all()
      // node:sqlite rows have no prototype, which deepEqual would object to.
      .map((row) => ({ ...row })) as unknown as {
      text: string;
      planId: number | null;
      checked: number;
    }[];
    after.close();

    // Der Freitext des aktuellen Plans lebt plan-los weiter, Häkchen inklusive;
    // der der Vorwoche gehörte zu einem abgeschlossenen Einkauf und ist weg.
    assert.deepEqual(rows, [
      { text: "Klopapier", planId: null, checked: 1 },
      { text: "Batterien", planId: null, checked: 0 },
    ]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("files a typed entry on the shelf of the ingredient it names", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"]);
  categorize(db, "Tomaten", "Obst & Gemüse");

  addManualLine(db, "tomaten");
  addManualLine(db, "Tomaten in der Dose");

  assert.deepEqual(
    shoppingList(db)!.groups.map((group) => [group.category, group.lines.map((l) => l.name)]),
    [
      ["Obst & Gemüse", ["Tomaten", "tomaten"]],
      ["Sonstiges", ["Tomaten in der Dose"]],
    ],
  );
  // Only the shelf is borrowed: it stays a typed entry, without an ingredient.
  assert.equal(lines(db)[1]!.ingredientId, null);
});

test("umlauts are the same letter, large or small", () => {
  const db = emptyDb();
  listWith(db, ["Äpfel", 2, "Stück"]);
  categorize(db, "Äpfel", "Obst & Gemüse");

  addManualLine(db, "äpfel");
  assert.deepEqual(shoppingList(db)!.groups.map((group) => group.category), ["Obst & Gemüse"]);

  addRecipe(db, "Strudel", [["ÄPFEL", 5, "Stück"]]);
  assert.deepEqual(listIngredients(db).map((ingredient) => ingredient.name), ["Äpfel"]);
});

test("a tick for a line of a replaced list hits no other line", () => {
  const db = emptyDb();
  listWith(db, ["Tomaten", 200, "g"]);
  const old = lines(db)[0]!.id;
  applyPlan(db, [entry(addRecipe(db, "Curry", [["Reis", 200, "g"]]))], NOW);

  assert.throws(() => setLineState(db, old, { checked: true }), HttpError);
  assert.ok(lines(db).every((line) => !line.checked));
});
