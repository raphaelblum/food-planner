// The simple management view the SPEC asks for: see the units, correct a
// spelling, move one to where the hand looks for it in the dropdown, and get
// rid of one nobody uses. It is a page over the recipe list, like the editor —
// units are the recipes' business, not a fourth area of the app.
import { useRef, useState } from "react";
import { api, message, type Unit } from "./api.ts";
import { Icon } from "./icons.tsx";
import { Banner, Subpage } from "./Subpage.tsx";

export function UnitsPage(props: {
  units: Unit[];
  onUnits: (units: Unit[]) => void;
  onClose: () => void;
}) {
  const { units, onUnits, onClose } = props;
  // The unit being renamed, with the text typed so far. Renaming is the only
  // thing here that isn't finished with one tap.
  const [editing, setEditing] = useState<{ id: number; name: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const body = useRef<HTMLDivElement>(null);

  /** Every write answers with the whole list, so this is the only state update. */
  const write = async (fn: () => Promise<Unit[]>) => {
    setError(null);
    try {
      onUnits(await fn());
    } catch (err) {
      // The refusals are what this view is for: a unit in use says so. The
      // banner sits above the list, which is longer than the screen — so the
      // ✕ of a row far down would otherwise look like it did nothing.
      setError(message(err));
      body.current?.scrollTo({ top: 0, behavior: "smooth" });
      // An order shown ahead of the answer is taken back with it.
      void api.units().then(onUnits, () => onUnits(units));
    }
  };

  const rename = async () => {
    if (!editing) return;
    const unit = units.find((u) => u.id === editing.id);
    setEditing(null);
    if (!unit || editing.name.trim() === unit.name) return;
    await write(() => api.renameUnit(editing.id, editing.name));
  };

  /** Swaps a unit with its neighbour and sends the whole order. */
  const move = (index: number, by: number) => {
    const order = units.map((unit) => unit.id);
    const [id] = order.splice(index, 1);
    order.splice(index + by, 0, id!);
    // Ahead of the answer, so that three quick taps move it three places.
    onUnits(order.map((each) => units.find((unit) => unit.id === each)!));
    void write(() => api.reorderUnits(order));
  };

  return (
    <Subpage title="Einheiten" onBack={onClose} body={body}>
      {error && <Banner>{error}</Banner>}

      <div className="hint">
        Die Reihenfolge ist die des Auswahlfelds im Rezept. Umbenennen ändert die Einheit in
        allen Rezepten mit.
      </div>

      <div className="rows">
        {units.map((unit, i) => (
          <div className="unit-row" key={unit.id}>
            {editing?.id === unit.id ? (
              <input
                autoFocus
                aria-label="Einheit umbenennen"
                value={editing.name}
                onChange={(e) => setEditing({ id: unit.id, name: e.target.value })}
                onBlur={() => void rename()}
                onKeyDown={(e) => {
                  if (e.key === "Enter") void rename();
                  if (e.key === "Escape") {
                    // Gives up the renaming, not the page.
                    e.preventDefault();
                    setEditing(null);
                  }
                }}
              />
            ) : (
              <button
                className="unit-name"
                onClick={() => setEditing({ id: unit.id, name: unit.name })}
              >
                {unit.name}
              </button>
            )}

            <button
              className="unit-move"
              disabled={i === 0}
              aria-label={`${unit.name} nach oben`}
              onClick={() => move(i, -1)}
            >
              <Icon name="up" size={18} />
            </button>
            <button
              className="unit-move"
              disabled={i === units.length - 1}
              aria-label={`${unit.name} nach unten`}
              onClick={() => move(i, 1)}
            >
              <Icon name="down" size={18} />
            </button>
            <button
              className="remove"
              aria-label={`${unit.name} löschen`}
              onClick={() => void write(() => api.deleteUnit(unit.id))}
            >
              <Icon name="close" size={18} />
            </button>
          </div>
        ))}
      </div>
    </Subpage>
  );
}
