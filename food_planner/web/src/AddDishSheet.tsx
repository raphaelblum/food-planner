// The form for a one-off dish: "Weißwurst", a frozen pizza, or something from
// Cookidoo that is cooked once without becoming a recipe.
import { useEffect, useRef, useState } from "react";
import {
  api,
  isCookidooLink,
  message,
  type Applied,
  type DishInput,
  type ImportedRecipe,
  type Ingredient,
  type Unit,
} from "./api.ts";
import { IngredientRows, importedRows, type Row } from "./IngredientRows.tsx";
import { parseAmount } from "./numbers.ts";
import { Sheet } from "./Sheet.tsx";
import { Banner, LeaveQuestion } from "./Subpage.tsx";

/** An untouched row is the one the form starts with, not a half line. */
function isBlank(row: Row): boolean {
  return !row.name.trim() && !row.amount.trim();
}

type DishImport =
  | { status: "idle" }
  | { status: "loading" }
  | { status: "done"; found: ImportedRecipe; pending: boolean }
  | { status: "failed"; message: string };

/** Idle time after the last keystroke before a pasted link is fetched. */
const IMPORT_DELAY = 700;

/**
 * The form for a one-off dish: a name and the line items, typed like a
 * recipe's so the list can file them by category and count them with the
 * recipes' lines. `Stück` comes first because that is what a ready meal is
 * bought in — 4 Weißwürste, 2 Brezen.
 *
 * Or a Cookidoo link, which fills both in, as in the recipe editor: a dish to
 * cook once without taking it into the recipes and the rotation. The link
 * stays on the dish, so the plan card opens it like a recipe's.
 */
export function AddDishSheet(props: {
  units: Unit[];
  /** A Cookidoo import may bring units of its own. */
  onUnits: (units: Unit[]) => void;
  ingredients: Ingredient[];
  onClose: () => void;
  onAdded: (changed: Applied) => void;
}) {
  const { units, onUnits, ingredients, onClose, onAdded } = props;
  const defaultUnit = (units.find((u) => u.name === "Stück") ?? units[0])?.id ?? 1;
  const emptyRow = (): Row => ({ name: "", amount: "", unitId: defaultUnit });
  const [name, setName] = useState("");
  const [link, setLink] = useState("");
  const [rows, setRows] = useState<Row[]>(() => [emptyRow()]);
  const [cookidoo, setCookidoo] = useState<DishImport>({ status: "idle" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Fetching only makes sense once per link.
  const fetched = useRef("");
  // The import lands after a delay, when the closure over rows is stale.
  const rowsNow = useRef(rows);
  useEffect(() => {
    rowsNow.current = rows;
  }, [rows]);

  /**
   * Fills the name if it is empty and the rows if nothing was typed into them.
   * Rows already typed are only replaced on a click — the note offers it.
   */
  const runImport = async (url: string): Promise<void> => {
    fetched.current = url;
    setCookidoo({ status: "loading" });
    try {
      const { recipe: found, units: fresh } = await api.importCookidoo(url);
      // Another link stands there by now, and its own import is on the way.
      if (fetched.current !== url) return;
      onUnits(fresh);
      setName((current) => current.trim() || found.name);
      const typed = rowsNow.current.some((row) => !isBlank(row));
      if (!typed && found.ingredients.length > 0) setRows(importedRows(found));
      setCookidoo({ status: "done", found, pending: typed && found.ingredients.length > 0 });
    } catch (err) {
      if (fetched.current !== url) return;
      setCookidoo({ status: "failed", message: message(err) });
    }
  };

  // A pasted Cookidoo link fetches itself, a moment after typing stops.
  useEffect(() => {
    const url = link.trim();
    if (!isCookidooLink(url) || url === fetched.current) return;
    const timer = setTimeout(() => void runImport(url), IMPORT_DELAY);
    return () => clearTimeout(timer);
  }, [link]);

  const [leaving, setLeaving] = useState(false);
  const leave = () => {
    if (name.trim() || link.trim() || rows.some((row) => !isBlank(row))) setLeaving(true);
    else onClose();
  };

  const submit = async () => {
    if (!name.trim()) {
      setError("Ein Name fehlt.");
      return;
    }
    const filled = rows.filter((r) => !isBlank(r));
    // Cookidoo leaves some amounts out ("Salz nach Geschmack"). The list needs
    // one, so the line is named rather than refused as "unvollständig".
    const unmeasured = filled.find((r) => r.name.trim() && !(parseAmount(r.amount) > 0));
    if (unmeasured) {
      setError(`Bei „${unmeasured.name.trim()}“ fehlt die Menge — ergänzen oder die Zeile entfernen.`);
      return;
    }
    const input: DishInput = {
      name: name.trim(),
      link: link.trim() || null,
      ingredients: filled.map((r) => ({
        name: r.name.trim(),
        amount: parseAmount(r.amount) || 0,
        unitId: r.unitId,
      })),
    };
    setBusy(true);
    setError(null);
    try {
      onAdded(await api.addDish(input));
    } catch (err) {
      setError(message(err));
      setBusy(false);
    }
  };

  return (
    <Sheet title="Eigenes Gericht" onClose={leave}>
      <label className="field">
        <span>Name</span>
        <input
          placeholder="z. B. Weißwurst"
          value={name}
          onChange={(e) => setName(e.target.value)}
          autoFocus
        />
      </label>

      <div className="field">
        <span>Cookidoo-Link (optional)</span>
        <div className="link-row">
          <input
            value={link}
            placeholder="https://cookidoo.at/recipes/recipe/de-AT/…"
            inputMode="url"
            aria-label="Cookidoo-Link"
            onChange={(e) => {
                setLink(e.target.value);
                // The import that is still running was for another link.
                if (cookidoo.status === "loading") {
                  fetched.current = "";
                  setCookidoo({ status: "idle" });
                }
              }}
          />
          <button
            className="fetch"
            disabled={!isCookidooLink(link) || cookidoo.status === "loading"}
            onClick={() => void runImport(link.trim())}
          >
            {cookidoo.status === "loading" ? "…" : cookidoo.status === "done" ? "Neu holen" : "Holen"}
          </button>
        </div>
        {cookidoo.status === "loading" && <div className="note">Zutaten werden geholt …</div>}
        {cookidoo.status === "failed" && (
          <Banner>Import fehlgeschlagen: {cookidoo.message}</Banner>
        )}
        {cookidoo.status === "done" && (
          <div className="note">
            <span>
              Aus Cookidoo: {cookidoo.found.ingredients.length} Zutaten
              {cookidoo.pending ? " gefunden." : " übernommen."}
            </span>
            {cookidoo.pending && (
              <button
                onClick={() => {
                  setRows(importedRows(cookidoo.found));
                  setCookidoo({ ...cookidoo, pending: false });
                }}
              >
                Zutaten ersetzen
              </button>
            )}
          </div>
        )}
      </div>

      <div className="field">
        <span>Einkaufen (optional)</span>
        <IngredientRows
          rows={rows}
          onRows={setRows}
          empty={emptyRow}
          units={units}
          ingredients={ingredients}
        />
      </div>

      <div className="hint">
        Kommt nur in diesen Plan und auf die Einkaufsliste — kein Rezept, keine Rotation.
      </div>

      {error && <Banner>{error}</Banner>}

      <button className="primary" onClick={submit} disabled={busy}>
        {busy ? "Fügt hinzu …" : "Hinzufügen"}
      </button>
      <button className="bar-link" onClick={leave}>
        Abbrechen
      </button>
      {leaving && <LeaveQuestion onStay={() => setLeaving(false)} onLeave={onClose} />}
    </Sheet>
  );
}
