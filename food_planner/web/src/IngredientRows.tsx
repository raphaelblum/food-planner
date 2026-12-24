// The ingredients as structured rows — amount, unit, name — typed the same way
// in a recipe, a one-off dish and „Jede Woche". Enter leads on to the next row,
// so a whole list goes in without the mouse or a second tap.
import { useEffect, useId, useRef, useState } from "react";
import type { ImportedRecipe, Ingredient, Unit } from "./api.ts";
import { Icon } from "./icons.tsx";
import { amountInput } from "./numbers.ts";
import { matches as contains } from "./search.ts";

/** One ingredient line while it is typed; the amount stays a string until saved. */
export interface Row {
  name: string;
  amount: string;
  unitId: number;
}

/** The rows a Cookidoo import brings; a missing amount stays empty to be typed. */
export function importedRows(found: ImportedRecipe): Row[] {
  return found.ingredients.map((ingredient) => ({
    name: ingredient.name,
    amount: ingredient.amount === null ? "" : amountInput(ingredient.amount),
    unitId: ingredient.unitId,
  }));
}

export function IngredientRows(props: {
  rows: Row[];
  onRows: (rows: Row[]) => void;
  /** What a new row starts as — the forms differ in the unit they begin with. */
  empty: () => Row;
  units: Unit[];
  ingredients: Ingredient[];
}) {
  const { rows, onRows, empty, units, ingredients } = props;
  // The row that was just added takes the focus; the ones the form opens with
  // don't, or a phone would greet the user with its keyboard.
  const [added, setAdded] = useState<number | null>(null);
  const add = () => {
    setAdded(rows.length);
    onRows([...rows, empty()]);
  };

  return (
    <>
      <div className="rows">
        {rows.map((row, i) => (
          <IngredientRow
            key={i}
            row={row}
            units={units}
            ingredients={ingredients}
            autoFocus={i === added}
            onChange={(patch) => onRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)))}
            onRemove={() => {
              setAdded(null);
              onRows(rows.filter((_, j) => j !== i));
            }}
            // From the last row on, and only from one that says something:
            // otherwise a second Enter would stack up empty rows.
            onEnter={() => {
              if (i === rows.length - 1 && row.name.trim()) add();
            }}
          />
        ))}
      </div>
      <button type="button" className="add" onClick={add}>
        <Icon name="plus" size={18} /> Zutat hinzufügen
      </button>
    </>
  );
}

export function IngredientRow(props: {
  row: Row;
  units: Unit[];
  ingredients: Ingredient[];
  autoFocus?: boolean;
  onChange: (patch: Partial<Row>) => void;
  onRemove: () => void;
  /** Enter in the name field: this row is done. */
  onEnter?: () => void;
}) {
  const { row, units, ingredients, autoFocus = false, onChange, onRemove, onEnter } = props;
  const [open, setOpen] = useState(false);
  /** The suggestion the arrow keys stand on; -1 is the text as typed. */
  const [at, setAt] = useState(-1);
  const box = useRef<HTMLDivElement>(null);
  const listId = useId();

  const query = row.name.trim().toLowerCase();
  const matches = ingredients
    .filter((i) => contains(i.name, query))
    .sort((a, b) => {
      if (!query) return b.usage - a.usage;
      const ap = a.name.toLowerCase().startsWith(query) ? 0 : 1;
      const bp = b.name.toLowerCase().startsWith(query) ? 0 : 1;
      return ap - bp || b.usage - a.usage;
    })
    .slice(0, 6);
  const pick = (name: string) => {
    onChange({ name });
    setOpen(false);
    setAt(-1);
  };
  const exact = ingredients.some((i) => i.name.toLowerCase() === query);

  useEffect(() => {
    const away = (e: Event) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false);
    };
    // Tapping elsewhere and tabbing on are the same thing: done with this row.
    document.addEventListener("pointerdown", away);
    document.addEventListener("focusin", away);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("focusin", away);
    };
  }, []);

  return (
    <div className="row" ref={box}>
      {/* Text and not a number field: that one refuses the comma on half the
          keyboards, and hands over nothing at all when it does. */}
      <input
        className="amount"
        inputMode="decimal"
        placeholder="200"
        aria-label="Menge"
        autoComplete="off"
        autoFocus={autoFocus}
        value={row.amount}
        onChange={(e) => onChange({ amount: e.target.value })}
      />
      <select
        className="unit"
        aria-label="Einheit"
        value={row.unitId}
        onChange={(e) => onChange({ unitId: Number(e.target.value) })}
      >
        {units.map((u) => (
          <option key={u.id} value={u.id}>
            {u.name}
          </option>
        ))}
      </select>
      <div className="name-wrap">
        <input
          placeholder="Zutat"
          aria-label="Zutat"
          autoComplete="off"
          role="combobox"
          aria-expanded={open}
          aria-controls={listId}
          aria-activedescendant={open && at >= 0 ? `${listId}-${at}` : undefined}
          value={row.name}
          onChange={(e) => {
            onChange({ name: e.target.value });
            setOpen(true);
            setAt(-1);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={(e) => {
            if (e.key === "Escape" && open) {
              // Closes the suggestions, not the form around them.
              e.preventDefault();
              setOpen(false);
            }
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              setOpen(true);
              const step = e.key === "ArrowDown" ? 1 : -1;
              setAt((now) => Math.max(-1, Math.min(matches.length - 1, now + step)));
            }
            if (e.key === "Enter") {
              e.preventDefault();
              // On a suggestion Enter takes it; the next one ends the row.
              const chosen = open ? matches[at] : undefined;
              if (chosen) return pick(chosen.name);
              setOpen(false);
              onEnter?.();
            }
          }}
        />
        {query !== "" && !exact && !open && <span className="new-tag">neu</span>}
        {open && (matches.length > 0 || query !== "") && (
          <div className="suggest" id={listId} role="listbox" aria-label="Bekannte Zutaten">
            {matches.map((m, i) => (
              <button
                type="button"
                key={m.id}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === at}
                className={i === at ? "at" : ""}
                tabIndex={-1}
                onMouseDown={(e) => {
                  e.preventDefault();
                  pick(m.name);
                }}
              >
                {m.name}
                <em>{m.usage}×</em>
              </button>
            ))}
            {query !== "" && !exact && (
              <button
                type="button"
                className="create"
                tabIndex={-1}
                onMouseDown={(e) => {
                  e.preventDefault();
                  setOpen(false);
                }}
              >
                „{row.name.trim()}“ neu anlegen
              </button>
            )}
          </div>
        )}
      </div>
      <button type="button" className="remove" onClick={onRemove} aria-label="Zeile entfernen">
        <Icon name="close" size={18} />
      </button>
    </div>
  );
}
