// The unit list: a maintained selection rather than free text (SPEC), which
// is why every way it changes lives here — the import that appends `Stängel`
// as much as the management view that corrects the spelling afterwards.
import type { DatabaseSync } from "node:sqlite";
import { inTransaction } from "./db.ts";
import { httpMessage } from "./http.ts";

export interface Unit {
  id: number;
  name: string;
}

export function listUnits(db: DatabaseSync): Unit[] {
  return db
    .prepare("SELECT id, name FROM units ORDER BY position, id")
    .all() as unknown as Unit[];
}

/**
 * Looks up the unit or appends it to the list. The list is a maintained
 * selection (SPEC), so this is deliberately the only way it grows: an import
 * that meets "Stängel" adds it once instead of dropping the amount.
 */
export function ensureUnit(db: DatabaseSync, name: string): number {
  const clean = name.trim();
  const found = db.prepare("SELECT id FROM units WHERE fold(name) = fold(?)").get(clean) as
    | { id: number }
    | undefined;
  if (found) return found.id;

  const { next } = db
    .prepare("SELECT COALESCE(MAX(position), 0) + 1 AS next FROM units")
    .get() as { next: number };
  const res = db.prepare("INSERT INTO units (name, position) VALUES (?, ?)").run(clean, next);
  return Number(res.lastInsertRowid);
}

/**
 * Sorts the list the way the dropdown in the recipe editor shows it. Ids the
 * request doesn't name keep their order behind the named ones, so a view that
 * was open while an import appended a unit doesn't drop it.
 */
export function reorderUnits(db: DatabaseSync, ids: number[]): void {
  const known = listUnits(db).map((unit) => unit.id);
  const named = ids.filter((id) => known.includes(id));
  const order = [...new Set([...named, ...known])];

  inTransaction(db, () => {
    const move = db.prepare("UPDATE units SET position = ? WHERE id = ?");
    order.forEach((id, i) => move.run(i, id));
  });
}

/**
 * Corrects a spelling. The recipes point at the id, so every amount keeps its
 * unit — that is the whole reason the import may guess a name (`Stängel`)
 * without anyone having to repair the recipes afterwards.
 */
export function renameUnit(db: DatabaseSync, id: number, name: string): void {
  const clean = name.trim();
  if (!clean) throw httpMessage(400, "Ein Name fehlt.");

  // The unique index is case-sensitive, so „TL" and „tl" would both fit into
  // the list and split the recipes between two units that read the same.
  const clash = db
    .prepare("SELECT id FROM units WHERE fold(name) = fold(?) AND id IS NOT ?")
    .get(clean, id);
  if (clash) throw httpMessage(409, `„${clean}“ gibt es schon.`);

  const res = db.prepare("UPDATE units SET name = ? WHERE id = ?").run(clean, id);
  if (res.changes === 0) throw httpMessage(404, "Die Einheit gibt es nicht mehr.");
}

/**
 * Removes a unit nothing points at. A used one stays and says how often it is
 * used: the amounts of a recipe would otherwise stand there without their unit,
 * and renaming is what a wrong spelling needs anyway.
 */
export function deleteUnit(db: DatabaseSync, id: number): void {
  const unit = db.prepare("SELECT name FROM units WHERE id = ?").get(id) as
    | { name: string }
    | undefined;
  if (!unit) throw httpMessage(404, "Die Einheit gibt es nicht mehr.");

  const said = whyItStays(db, { id, name: unit.name });
  if (said) throw httpMessage(409, said);

  db.prepare("DELETE FROM units WHERE id = ?").run(id);
}

/**
 * Why the unit can't go, or null if it can. Every place that points at it is
 * named: a recipe is repaired by editing it, while a shopping list of the week
 * keeps its unit until the next plan replaces it, a one-off dish keeps it for
 * the history, and „Jede Woche" is repaired on its own page.
 */
function whyItStays(db: DatabaseSync, { id, name }: Unit): string | null {
  const { recipeLines, dishLines, weeklyLines, listLines } = db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM recipe_ingredients    WHERE unit_id = ?) AS recipeLines,
              (SELECT COUNT(*) FROM plan_dish_ingredients WHERE unit_id = ?) AS dishLines,
              (SELECT COUNT(*) FROM weekly_items          WHERE unit_id = ?) AS weeklyLines,
              (SELECT COUNT(*) FROM shopping_items        WHERE unit_id = ?) AS listLines`,
    )
    .get(id, id, id, id) as {
    recipeLines: number;
    dishLines: number;
    weeklyLines: number;
    listLines: number;
  };

  const places: string[] = [];
  if (recipeLines > 0) {
    places.push(`in ${recipeLines} ${recipeLines === 1 ? "Zutatenzeile" : "Zutatenzeilen"}`);
  }
  if (dishLines > 0) places.push("bei einem eigenen Gericht");
  if (weeklyLines > 0) places.push("in „Jede Woche“");
  if (listLines > 0) places.push("auf der Einkaufsliste");
  if (places.length === 0) return null;
  const last = places.pop()!;
  const listed = places.length > 0 ? `${places.join(", ")} und ${last}` : last;
  return `„${name}“ steht noch ${listed}.`;
}

/**
 * Refuses line items in a unit that isn't there any more: the other phone may
 * have deleted it while this one still offered it.
 */
export function requireUnits(db: DatabaseSync, lines: readonly { unitId: number }[]): void {
  const known = new Set(listUnits(db).map((unit) => unit.id));
  if (lines.some((line) => !known.has(line.unitId))) {
    throw httpMessage(400, "Eine der Einheiten gibt es nicht mehr.");
  }
}
