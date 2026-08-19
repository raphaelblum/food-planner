// What the schema and the seed promise about seasons, before anything reads
// them: the eleven Austrian seasons arrive switched off, a hand-thrown switch
// survives the next start, and the shapes that would quietly break the rules
// (two seasons on one ingredient, half a month range) are refused by the
// database rather than by whoever writes the next query.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { openDb, readSettings } from "./db.ts";

function emptyDb(): DatabaseSync {
  return openDb(":memory:");
}

function seasonId(db: DatabaseSync, name: string): number {
  return (db.prepare("SELECT id FROM seasons WHERE name = ?").get(name) as { id: number }).id;
}

function ingredientId(db: DatabaseSync, name: string): number {
  db.prepare("INSERT INTO ingredients (name) VALUES (?) ON CONFLICT(name) DO NOTHING").run(name);
  return (db.prepare("SELECT id FROM ingredients WHERE name = ?").get(name) as { id: number }).id;
}

test("seeds the eleven Austrian seasons, all switched off", () => {
  const db = emptyDb();
  const rows = db
    .prepare("SELECT name, active, month_from AS from_, month_to AS to_ FROM seasons ORDER BY name")
    .all() as unknown as { name: string; active: number; from_: number; to_: number }[];

  assert.equal(rows.length, 11);
  assert.ok(rows.every((row) => row.active === 0));
  // Every seed season carries its months; a range is what makes a suggestion
  // possible at all.
  assert.ok(rows.every((row) => row.from_ !== null && row.to_ !== null));
  assert.deepEqual(
    rows.map((row) => row.name).slice(0, 3),
    ["Bärlauchsaison", "Erdbeersaison", "Kirschensaison"],
  );
});

test("seeds Kraut as the one season that crosses the turn of the year", () => {
  const db = emptyDb();
  const kraut = db
    .prepare("SELECT month_from AS from_, month_to AS to_ FROM seasons WHERE name = ?")
    .get("Kraut- und Kohlsaison") as { from_: number; to_: number };
  // Field by field: node:sqlite hands back rows without a prototype, which a
  // deep-equal against a plain object trips over.
  assert.equal(kraut.from_, 9);
  assert.equal(kraut.to_, 2);

  const wrapping = db
    .prepare("SELECT COUNT(*) AS n FROM seasons WHERE month_from > month_to")
    .get() as { n: number };
  assert.equal(wrapping.n, 1);
});

test("brings the boost as an adjustable number, defaulting to 2", () => {
  const db = emptyDb();
  assert.equal(readSettings(db).rotation_season_boost, 2);
});

test("a second start neither duplicates a season nor undoes a thrown switch", () => {
  // A real file, not ":memory:" — every in-memory database is a fresh one, so
  // it could not tell a restart from a first start.
  const path = join(mkdtempSync(join(tmpdir(), "food-planner-seasons-")), "db.sqlite");
  const first = openDb(path);
  first.prepare("UPDATE seasons SET active = 1 WHERE name = ?").run("Spargelsaison");
  first.close();

  // Seeding is what a restart does; the same database has to survive it.
  const second = openDb(path);
  const count = second.prepare("SELECT COUNT(*) AS n FROM seasons").get() as { n: number };
  assert.equal(count.n, 11);
  const spargel = second
    .prepare("SELECT active FROM seasons WHERE name = ?")
    .get("Spargelsaison") as { active: number };
  assert.equal(spargel.active, 1, "the seed must not throw the switch back");
  second.close();
  rmSync(dirname(path), { recursive: true, force: true });
});

test("an ingredient cannot carry two seasons", () => {
  const db = emptyDb();
  const spargel = ingredientId(db, "Spargel");
  db.prepare("INSERT INTO ingredient_seasons (ingredient_id, season_id) VALUES (?, ?)").run(
    spargel,
    seasonId(db, "Spargelsaison"),
  );
  assert.throws(() =>
    db.prepare("INSERT INTO ingredient_seasons (ingredient_id, season_id) VALUES (?, ?)").run(
      spargel,
      seasonId(db, "Kürbissaison"),
    ),
  );
});

test("a month range is set on both ends or on neither", () => {
  const db = emptyDb();
  // No range at all: a hand switch that never suggests anything.
  db.prepare("INSERT INTO seasons (name) VALUES (?)").run("Winterküche");
  assert.throws(() =>
    db.prepare("INSERT INTO seasons (name, month_from) VALUES (?, ?)").run("Halb", 4),
  );
  assert.throws(() =>
    db.prepare("INSERT INTO seasons (name, month_from, month_to) VALUES (?, ?, ?)").run("Nullter", 0, 4),
  );
});

test("a recipe cannot both drop and add the same season", () => {
  const db = emptyDb();
  db.prepare(
    `INSERT INTO recipes (name, type, servings, active_min, total_min)
     VALUES ('Kürbissuppe', 'main', 4, 20, 30)`,
  ).run();
  const recipe = (db.prepare("SELECT id FROM recipes WHERE name = ?").get("Kürbissuppe") as { id: number }).id;
  const kuerbis = seasonId(db, "Kürbissaison");

  const override = db.prepare(
    "INSERT INTO recipe_season_overrides (recipe_id, season_id, mode) VALUES (?, ?, ?)",
  );
  override.run(recipe, kuerbis, "remove");
  assert.throws(() => override.run(recipe, kuerbis, "add"));
  assert.throws(() => override.run(recipe, kuerbis, "sometimes"));
});

test("dropping a season takes its assignments with it", () => {
  const db = emptyDb();
  const spargel = ingredientId(db, "Spargel");
  const season = seasonId(db, "Spargelsaison");
  db.prepare("INSERT INTO ingredient_seasons (ingredient_id, season_id) VALUES (?, ?)").run(
    spargel,
    season,
  );
  db.prepare("DELETE FROM seasons WHERE id = ?").run(season);

  const left = db.prepare("SELECT COUNT(*) AS n FROM ingredient_seasons").get() as { n: number };
  assert.equal(left.n, 0);
});
