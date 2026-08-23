// The draw is the part of the plan nobody can check by looking at it, so the
// rules from SPEC.md ("Auswahl-Algorithmus") are pinned here: the lock, the
// weighting, one recipe at most per draft, and the fallback. The randomness is
// injected, so a draw is repeatable.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { openDb } from "./db.ts";
import { drawDraft, drawSlot, type SlotRequest } from "./draw.ts";
import type { RecipeType } from "./recipes.ts";
import { isoWeek } from "./weeks.ts";

const NOW = new Date("2026-08-06T12:00:00Z");
const DAY = 86_400_000;

/** Schema and seeded settings, no recipes — every test brings its own pool. */
function emptyDb(): DatabaseSync {
  return openDb(":memory:");
}

interface RecipeOptions {
  type?: RecipeType;
  activeMin?: number;
  totalMin?: number;
  archived?: boolean;
  /** One cook event per entry, that many weeks before `NOW`. */
  cooked?: number[];
}

function addRecipe(db: DatabaseSync, name: string, options: RecipeOptions = {}): number {
  const { type = "main", activeMin = 20, totalMin = 25, archived = false, cooked = [] } = options;
  const res = db
    .prepare(
      `INSERT INTO recipes (name, type, servings, active_min, total_min, archived)
       VALUES (?, ?, 4, ?, ?, ?)`,
    )
    .run(name, type, activeMin, totalMin, archived ? 1 : 0);
  const id = Number(res.lastInsertRowid);
  const event = db.prepare("INSERT INTO cook_events (recipe_id, week) VALUES (?, ?)");
  for (const weeksAgo of cooked) {
    event.run(id, isoWeek(new Date(NOW.getTime() - weeksAgo * 7 * DAY)));
  }
  return id;
}

/**
 * One of the eleven seeded seasons, thrown the way the test needs it. The
 * switch is the only thing the draw looks at — the months only ever make a
 * suggestion (SPEC "Geschaltet wird ausschließlich von Hand").
 */
function switchSeason(db: DatabaseSync, name: string, active: boolean): number {
  const { id } = db.prepare("SELECT id FROM seasons WHERE name = ?").get(name) as { id: number };
  db.prepare("UPDATE seasons SET active = ? WHERE id = ?").run(active ? 1 : 0, id);
  return id;
}

/**
 * Puts a season on a recipe the short way — as an addition, which is a season
 * no ingredient brings (Raclette in winter). What the draw judges is the
 * effective set, and how it got there is `seasons.ts`' business.
 */
function giveSeason(db: DatabaseSync, recipeId: number, seasonId: number): void {
  db.prepare(
    "INSERT INTO recipe_season_overrides (recipe_id, season_id, mode) VALUES (?, ?, 'add')",
  ).run(recipeId, seasonId);
}

function setting(db: DatabaseSync, key: string, value: number): void {
  db.prepare("UPDATE settings SET value = ? WHERE key = ?").run(String(value), key);
}

function mainSlot(filter: Partial<Omit<SlotRequest, "type">> = {}): SlotRequest {
  return { type: "main", active: null, total: null, ...filter };
}

/** A seeded generator (mulberry32) — the same seed draws the same plan twice. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** How often each recipe comes up when a single slot is drawn many times. */
function tally(db: DatabaseSync, slot: SlotRequest, rounds = 600): Map<string, number> {
  const random = seeded(7);
  const counts = new Map<string, number>();
  for (let i = 0; i < rounds; i++) {
    for (const drawn of drawDraft(db, [slot], { now: NOW, random }).slots) {
      counts.set(drawn.recipe.name, (counts.get(drawn.recipe.name) ?? 0) + 1);
    }
  }
  return counts;
}

test("füllt jeden Slot und gibt den Filter mit zurück", () => {
  const db = emptyDb();
  addRecipe(db, "Chili", { activeMin: 15, totalMin: 25 });
  addRecipe(db, "Lasagne", { activeMin: 40, totalMin: 90 });
  addRecipe(db, "Chia-Pudding", { type: "breakfast" });

  const draft = drawDraft(
    db,
    [mainSlot({ active: "quick" }), mainSlot(), { type: "breakfast", active: null, total: null }],
    { now: NOW, random: seeded(1) },
  ).slots;

  assert.equal(draft.length, 3);
  assert.equal(draft[0]!.recipe.name, "Chili");
  assert.equal(draft[0]!.active, "quick");
  assert.equal(draft[2]!.recipe.name, "Chia-Pudding");
});

test("trennt die Pools von Hauptgericht und Frühstück", () => {
  const db = emptyDb();
  addRecipe(db, "Chili");
  addRecipe(db, "Chia-Pudding", { type: "breakfast" });

  const mains = tally(db, mainSlot(), 30);
  const breakfast = tally(db, { type: "breakfast", active: null, total: null }, 30);

  assert.deepEqual([...mains.keys()], ["Chili"]);
  assert.deepEqual([...breakfast.keys()], ["Chia-Pudding"]);
});

test("lässt das Frühstück weg, wenn kein Slot dafür kommt", () => {
  const db = emptyDb();
  addRecipe(db, "Chili");
  addRecipe(db, "Chia-Pudding", { type: "breakfast" });

  const draft = drawDraft(db, [mainSlot()], { now: NOW, random: seeded(1) }).slots;

  assert.deepEqual(
    draft.map((slot) => slot.type),
    ["main"],
  );
});

test("zieht nur Rezepte, die die Slot-Filter erfüllen", () => {
  const db = emptyDb();
  addRecipe(db, "Schnell und kurz", { activeMin: 10, totalMin: 20 });
  addRecipe(db, "Schnell und lang", { activeMin: 10, totalMin: 120 });
  addRecipe(db, "Lang und lang", { activeMin: 90, totalMin: 120 });

  const both = tally(db, mainSlot({ active: "quick", total: "quick" }));
  assert.deepEqual([...both.keys()], ["Schnell und kurz"]);

  const activeOnly = tally(db, mainSlot({ active: "quick" }));
  assert.deepEqual([...activeOnly.keys()].sort(), ["Schnell und kurz", "Schnell und lang"]);
});

test("zieht nie ein archiviertes Rezept", () => {
  const db = emptyDb();
  addRecipe(db, "Aktiv");
  addRecipe(db, "Aussortiert", { archived: true });

  assert.deepEqual([...tally(db, mainSlot()).keys()], ["Aktiv"]);
});

test("schließt Rezepte der letzten zwei Wochen aus", () => {
  const db = emptyDb();
  addRecipe(db, "Diese Woche", { cooked: [0] });
  addRecipe(db, "Letzte Woche", { cooked: [1] });
  addRecipe(db, "Vor zwei Wochen", { cooked: [2] });
  addRecipe(db, "Vor sechs Wochen", { cooked: [6] });

  const drawn = [...tally(db, mainSlot()).keys()].sort();
  assert.deepEqual(drawn, ["Vor sechs Wochen", "Vor zwei Wochen"]);
});

test("gewichtet mit dem Quadrat der Wochen, nicht mit den Wochen", () => {
  const db = emptyDb();
  addRecipe(db, "Vor zwölf Wochen", { cooked: [12] });
  addRecipe(db, "Vor drei Wochen", { cooked: [3] });

  // 12² zu 3² ist 16 : 1 — linear wären es nur 4 : 1.
  const counts = tally(db, mainSlot());
  const ratio = counts.get("Vor zwölf Wochen")! / counts.get("Vor drei Wochen")!;
  assert.ok(ratio > 9 && ratio < 28, `Verhältnis ${ratio} passt nicht zu 16 : 1`);
});

test("deckelt das Gewicht, damit ein Uraltes nicht alles verdrängt", () => {
  const db = emptyDb();
  addRecipe(db, "Vor zwölf Wochen", { cooked: [12] });
  addRecipe(db, "Vor fünfzig Wochen", { cooked: [50] });

  const counts = tally(db, mainSlot());
  const ratio = counts.get("Vor fünfzig Wochen")! / counts.get("Vor zwölf Wochen")!;
  assert.ok(ratio > 0.7 && ratio < 1.4, `Verhältnis ${ratio} ist nicht ausgeglichen`);
});

test("zählt ein nie gekochtes Rezept wie vier Wochen", () => {
  const db = emptyDb();
  addRecipe(db, "Nie gekocht");
  addRecipe(db, "Vor vier Wochen", { cooked: [4] });

  const counts = tally(db, mainSlot());
  const ratio = counts.get("Nie gekocht")! / counts.get("Vor vier Wochen")!;
  assert.ok(ratio > 0.7 && ratio < 1.4, `Verhältnis ${ratio} ist nicht ausgeglichen`);
});

test("zieht kein Rezept zweimal in denselben Entwurf", () => {
  const db = emptyDb();
  for (const name of ["A", "B", "C", "D", "E"]) addRecipe(db, name, { cooked: [5] });

  const random = seeded(3);
  for (let round = 0; round < 50; round++) {
    const draft = drawDraft(db, [mainSlot(), mainSlot(), mainSlot(), mainSlot()], {
      now: NOW,
      random,
    }).slots;
    const names = draft.map((slot) => slot.recipe.name);
    assert.equal(new Set(names).size, names.length, `doppelt: ${names.join(", ")}`);
  }
});

test("nimmt bei zu strengem Filter das am längsten nicht gekochte Rezept", () => {
  const db = emptyDb();
  addRecipe(db, "Vor drei Wochen", { activeMin: 90, totalMin: 120, cooked: [3] });
  addRecipe(db, "Vor neun Wochen", { activeMin: 90, totalMin: 120, cooked: [9] });

  // Kein Rezept ist schnell — statt einer Lücke kommt der Fallback.
  const draft = drawDraft(db, [mainSlot({ active: "quick" })], { now: NOW, random: seeded(1) }).slots;

  assert.equal(draft.length, 1);
  assert.equal(draft[0]!.recipe.name, "Vor neun Wochen");
});

test("gibt im Fallback die Sperre auf, bevor es den Filter aufgibt", () => {
  const db = emptyDb();
  addRecipe(db, "Gesperrt und schnell", { activeMin: 10, totalMin: 20, cooked: [0] });
  addRecipe(db, "Frei, aber lang", { activeMin: 90, totalMin: 120, cooked: [8] });

  const draft = drawDraft(db, [mainSlot({ active: "quick" })], { now: NOW, random: seeded(1) }).slots;

  assert.equal(draft[0]!.recipe.name, "Gesperrt und schnell");
});

test("nimmt im Fallback ein nie gekochtes Rezept vor jedem gekochten", () => {
  const db = emptyDb();
  addRecipe(db, "Nie gekocht", { activeMin: 90, totalMin: 120 });
  addRecipe(db, "Vor fünfzig Wochen", { activeMin: 90, totalMin: 120, cooked: [50] });

  // Kein Rezept ist schnell, also entscheidet der Fallback.
  const draft = drawDraft(db, [mainSlot({ active: "quick" })], { now: NOW, random: seeded(1) }).slots;

  assert.equal(draft[0]!.recipe.name, "Nie gekocht");
});

test("lässt einen Slot leer, wenn der Pool kleiner ist als der Plan", () => {
  const db = emptyDb();
  addRecipe(db, "Das einzige Rezept");

  const draft = drawDraft(db, [mainSlot(), mainSlot()], { now: NOW, random: seeded(1) }).slots;

  assert.equal(draft.length, 1);
});

test("nimmt die Sperre aus den settings, nicht aus dem Code", () => {
  const db = emptyDb();
  addRecipe(db, "Vor drei Wochen", { cooked: [3] });
  addRecipe(db, "Vor sechs Wochen", { cooked: [6] });
  // Mit der voreingestellten Sperre von 2 Wochen wären beide frei.
  setting(db, "rotation_lock_weeks", 4);

  assert.deepEqual([...tally(db, mainSlot()).keys()], ["Vor sechs Wochen"]);
});

test("nimmt den Deckel aus den settings, nicht aus dem Code", () => {
  const db = emptyDb();
  addRecipe(db, "Vor drei Wochen", { cooked: [3] });
  addRecipe(db, "Vor fünfzig Wochen", { cooked: [50] });
  // Bei Deckel 2 zählen beide gleich; mit dem voreingestellten 12 nicht.
  setting(db, "rotation_weight_cap", 2);

  const counts = tally(db, mainSlot());
  const ratio = counts.get("Vor fünfzig Wochen")! / counts.get("Vor drei Wochen")!;
  assert.ok(ratio > 0.7 && ratio < 1.4, `Verhältnis ${ratio} ist nicht ausgeglichen`);
});

test("nimmt den Wert für nie Gekochtes aus den settings, nicht aus dem Code", () => {
  const db = emptyDb();
  addRecipe(db, "Nie gekocht");
  addRecipe(db, "Vor zehn Wochen", { cooked: [10] });
  setting(db, "rotation_never_cooked_weeks", 10);

  const counts = tally(db, mainSlot());
  const ratio = counts.get("Nie gekocht")! / counts.get("Vor zehn Wochen")!;
  assert.ok(ratio > 0.7 && ratio < 1.4, `Verhältnis ${ratio} ist nicht ausgeglichen`);
});

test("weicht auf das am längsten nicht Gekochte aus, wenn die Sperre alles trifft", () => {
  const db = emptyDb();
  addRecipe(db, "Diese Woche", { cooked: [0] });
  addRecipe(db, "Vor sechs Wochen", { cooked: [6] });
  setting(db, "rotation_lock_weeks", 8);

  const draft = drawDraft(db, [mainSlot()], { now: NOW, random: seeded(1) }).slots;

  assert.equal(draft.length, 1);
  assert.equal(draft[0]!.recipe.name, "Vor sechs Wochen");
});

/* ---- Eine einzelne Karte neu würfeln (Ticket 03) ---- */

test("würfelt eine einzelne Karte aus demselben Pool", () => {
  const db = emptyDb();
  addRecipe(db, "Chili");
  addRecipe(db, "Chia-Pudding", { type: "breakfast" });

  const drawn = drawSlot(db, mainSlot(), [], { now: NOW, random: seeded(1) });

  assert.equal(drawn?.name, "Chili");
});

test("hält beim Neu-Würfeln den Filter der Karte ein", () => {
  const db = emptyDb();
  addRecipe(db, "Schnell", { activeMin: 10, totalMin: 20 });
  addRecipe(db, "Lang", { activeMin: 90, totalMin: 120 });

  const drawn = drawSlot(db, mainSlot({ active: "quick" }), [], { now: NOW, random: seeded(1) });

  assert.equal(drawn?.name, "Schnell");
});

test("zeigt beim Neu-Würfeln kein ausgeschlossenes Rezept noch einmal", () => {
  const db = emptyDb();
  const shown = addRecipe(db, "Schon gezeigt");
  addRecipe(db, "Noch nicht gezeigt");

  const drawn = drawSlot(db, mainSlot(), [shown], { now: NOW, random: seeded(1) });

  assert.equal(drawn?.name, "Noch nicht gezeigt");
});

test("gibt beim Neu-Würfeln nichts zurück, wenn alle Kandidaten ausgeschlossen sind", () => {
  const db = emptyDb();
  const a = addRecipe(db, "A");
  const b = addRecipe(db, "B");
  addRecipe(db, "Frühstück", { type: "breakfast" });

  const drawn = drawSlot(db, mainSlot(), [a, b], { now: NOW, random: seeded(1) });

  assert.equal(drawn, undefined);
});

test("gibt beim Neu-Würfeln die Sperre auf, aber nie den Filter", () => {
  const db = emptyDb();
  const shown = addRecipe(db, "Schon gezeigt", { activeMin: 10, totalMin: 20 });
  addRecipe(db, "Gesperrt, aber schnell", { activeMin: 10, totalMin: 20, cooked: [0] });
  addRecipe(db, "Frei, aber lang", { activeMin: 90, totalMin: 120, cooked: [8] });

  const drawn = drawSlot(db, mainSlot({ active: "quick" }), [shown], {
    now: NOW,
    random: seeded(1),
  });

  assert.equal(drawn?.name, "Gesperrt, aber schnell");
});

test("gibt beim Neu-Würfeln nichts zurück, statt den Filter zu übergehen", () => {
  const db = emptyDb();
  const shown = addRecipe(db, "Schon gezeigt", { activeMin: 10, totalMin: 20 });
  addRecipe(db, "Lang", { activeMin: 90, totalMin: 120, cooked: [8] });

  // Die Karte ist schon gefüllt: sie behält lieber ihr Rezept, als eines zu
  // bekommen, das der Filter ausschließt.
  const drawn = drawSlot(db, mainSlot({ active: "quick" }), [shown], {
    now: NOW,
    random: seeded(1),
  });

  assert.equal(drawn, undefined);
});

test("würfelt ein archiviertes Rezept auch einzeln nicht", () => {
  const db = emptyDb();
  const active = addRecipe(db, "Aktiv");
  addRecipe(db, "Aussortiert", { archived: true });

  assert.equal(drawSlot(db, mainSlot(), [active], { now: NOW, random: seeded(1) }), undefined);
});

/* ---- Season: exclusion and boost (issue 04) ----
   The names from here on are English, as CLAUDE.md asks and as the rest of the
   season feature is written; the German ones above stay as they are. */

test("leaves out a main course while one of its seasons is off", () => {
  const db = emptyDb();
  const risotto = addRecipe(db, "Kürbisrisotto");
  addRecipe(db, "Chili");
  giveSeason(db, risotto, switchSeason(db, "Kürbissaison", false));

  assert.deepEqual([...tally(db, mainSlot()).keys()], ["Chili"]);
});

test("one active season does not save the inactive partner", () => {
  const db = emptyDb();
  const both = addRecipe(db, "Spargel mit Erdbeeren");
  addRecipe(db, "Chili");
  giveSeason(db, both, switchSeason(db, "Erdbeersaison", true));
  giveSeason(db, both, switchSeason(db, "Spargelsaison", false));

  // The asparagus in the risotto doesn't become available by the strawberries
  // being there (SPEC "Wirkung auf den Generator").
  assert.deepEqual([...tally(db, mainSlot()).keys()], ["Chili"]);
});

test("a recipe without a season is always in the pool", () => {
  const db = emptyDb();
  addRecipe(db, "Chili");
  switchSeason(db, "Kürbissaison", false);

  assert.deepEqual([...tally(db, mainSlot()).keys()], ["Chili"]);
});

test("a main course whose every season is on is drawn like any other", () => {
  const db = emptyDb();
  const risotto = addRecipe(db, "Kürbisrisotto");
  giveSeason(db, risotto, switchSeason(db, "Kürbissaison", true));

  assert.deepEqual([...tally(db, mainSlot()).keys()], ["Kürbisrisotto"]);
});

test("boosts a seasonal recipe over one that carries no season", () => {
  const db = emptyDb();
  const inSeason = addRecipe(db, "In Saison", { cooked: [6] });
  addRecipe(db, "Ohne Saison", { cooked: [6] });
  giveSeason(db, inSeason, switchSeason(db, "Kürbissaison", true));

  // Same weeks since, so the boost of 2 is the whole difference.
  const counts = tally(db, mainSlot());
  const ratio = counts.get("In Saison")! / counts.get("Ohne Saison")!;
  assert.ok(ratio > 1.4 && ratio < 2.8, `Verhältnis ${ratio} passt nicht zu 2 : 1`);
});

test("boosts once per recipe, not once per season", () => {
  const db = emptyDb();
  const one = addRecipe(db, "Eine Saison", { cooked: [6] });
  const three = addRecipe(db, "Drei Saisons", { cooked: [6] });
  giveSeason(db, one, switchSeason(db, "Kürbissaison", true));
  for (const name of ["Kraut- und Kohlsaison", "Paprikasaison", "Erdbeersaison"]) {
    giveSeason(db, three, switchSeason(db, name, true));
  }

  // Three active seasons would come to ×8 and fill the plan on their own.
  const counts = tally(db, mainSlot());
  const ratio = counts.get("Drei Saisons")! / counts.get("Eine Saison")!;
  assert.ok(ratio > 0.7 && ratio < 1.4, `Verhältnis ${ratio} ist nicht ausgeglichen`);
});

test("a boost of 1 behaves like no boost at all", () => {
  const db = emptyDb();
  const inSeason = addRecipe(db, "In Saison", { cooked: [6] });
  addRecipe(db, "Ohne Saison", { cooked: [6] });
  giveSeason(db, inSeason, switchSeason(db, "Kürbissaison", true));
  setting(db, "rotation_season_boost", 1);

  const counts = tally(db, mainSlot());
  const ratio = counts.get("In Saison")! / counts.get("Ohne Saison")!;
  assert.ok(ratio > 0.7 && ratio < 1.4, `Verhältnis ${ratio} ist nicht ausgeglichen`);
});

test("takes the boost from the settings, not from the code", () => {
  const db = emptyDb();
  const inSeason = addRecipe(db, "In Saison", { cooked: [6] });
  addRecipe(db, "Ohne Saison", { cooked: [6] });
  giveSeason(db, inSeason, switchSeason(db, "Kürbissaison", true));
  setting(db, "rotation_season_boost", 8);

  const counts = tally(db, mainSlot());
  const ratio = counts.get("In Saison")! / counts.get("Ohne Saison")!;
  assert.ok(ratio > 5 && ratio < 13, `Verhältnis ${ratio} passt nicht zu 8 : 1`);
});

test("the exclusion doesn't give way in the fallback — the card stays empty", () => {
  const db = emptyDb();
  const risotto = addRecipe(db, "Kürbisrisotto", { cooked: [50] });
  giveSeason(db, risotto, switchSeason(db, "Kürbissaison", false));

  // The lock and the filter give way here (see the tests above); the season is
  // a fact about the shop and doesn't (SPEC "Der Ausschluss ist hart").
  const draft = drawDraft(db, [mainSlot({ active: "quick" })], { now: NOW, random: seeded(1) });

  assert.deepEqual(draft.slots, []);
});

test("a re-roll answers with nothing when only out-of-season is left", () => {
  const db = emptyDb();
  const shown = addRecipe(db, "Schon gezeigt");
  const risotto = addRecipe(db, "Kürbisrisotto");
  giveSeason(db, risotto, switchSeason(db, "Kürbissaison", false));

  assert.equal(drawSlot(db, mainSlot(), [shown], { now: NOW, random: seeded(1) }), undefined);
});

test("the breakfast pool is untouched by exclusion and boost", () => {
  const db = emptyDb();
  const pudding = addRecipe(db, "Chia-Pudding", { type: "breakfast", cooked: [6] });
  addRecipe(db, "Müsli", { type: "breakfast", cooked: [6] });
  giveSeason(db, pudding, switchSeason(db, "Erdbeersaison", false));

  // A marking on a breakfast recipe is display only (SPEC "Frühstück bleibt
  // unberührt") — it is neither left out nor favoured.
  const counts = tally(db, { type: "breakfast", active: null, total: null });
  assert.deepEqual([...counts.keys()].sort(), ["Chia-Pudding", "Müsli"]);
  const ratio = counts.get("Chia-Pudding")! / counts.get("Müsli")!;
  assert.ok(ratio > 0.7 && ratio < 1.4, `Verhältnis ${ratio} ist nicht ausgeglichen`);
});

test("the draft reports how many main courses it dropped as out of season", () => {
  const db = emptyDb();
  addRecipe(db, "Chili");
  const off = switchSeason(db, "Kürbissaison", false);
  for (const name of ["Kürbisrisotto", "Kürbissuppe", "Kürbisgnocchi"]) {
    giveSeason(db, addRecipe(db, name), off);
  }

  const draft = drawDraft(db, [mainSlot(), mainSlot()], { now: NOW, random: seeded(1) });

  // One card, and the reason the second one is missing (issue 05 says it).
  assert.equal(draft.slots.length, 1);
  assert.equal(draft.outOfSeason, 3);
});

test("counts nothing as out of season when no season is off", () => {
  const db = emptyDb();
  addRecipe(db, "Chili");
  giveSeason(db, addRecipe(db, "Kürbisrisotto"), switchSeason(db, "Kürbissaison", true));

  const draft = drawDraft(db, [mainSlot()], { now: NOW, random: seeded(1) });

  assert.equal(draft.outOfSeason, 0);
});

test("counts an archived main course as archived, not as out of season", () => {
  const db = emptyDb();
  addRecipe(db, "Chili");
  const risotto = addRecipe(db, "Kürbisrisotto", { archived: true });
  giveSeason(db, risotto, switchSeason(db, "Kürbissaison", false));

  const draft = drawDraft(db, [mainSlot()], { now: NOW, random: seeded(1) });

  assert.equal(draft.outOfSeason, 0);
});
