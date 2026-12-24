// „Jede Woche": what is bought every week whatever the plan says — Bananen,
// Joghurt. Every applied plan puts these on its list, unticked; a change here
// reaches the list that stands right away. A page over the shopping list, next
// to „Nie einkaufen", and typed like a recipe's line items so the list can file
// them under their category.
import { useEffect, useState } from "react";
import { api, message, type Ingredient, type Unit, type WeeklyItem } from "./api.ts";
import { Icon } from "./icons.tsx";
import { IngredientRow, type Row } from "./IngredientRows.tsx";
import { amountInput, formatAmount, parseAmount } from "./numbers.ts";
import { Banner, LeaveQuestion, Subpage } from "./Subpage.tsx";

export function WeeklyPage(props: {
  units: Unit[];
  ingredients: Ingredient[];
  /** A new name becomes an ingredient, which the autocomplete should know next time. */
  onIngredients: (ingredients: Ingredient[]) => void;
  onClose: () => void;
}) {
  const { units, ingredients, onIngredients, onClose } = props;
  const defaultUnit = (units.find((u) => u.name === "Stück") ?? units[0])?.id ?? 1;
  const emptyRow = (): Row => ({ name: "", amount: "", unitId: defaultUnit });

  const [items, setItems] = useState<WeeklyItem[] | null>(null);
  const [row, setRow] = useState<Row>(emptyRow);
  // null = adding a new item, a number = changing that one.
  const [editingId, setEditingId] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .weekly()
      .then(setItems)
      .catch((err) => setError(message(err)));
  }, []);

  /** Every write answers with all items. */
  const write = async (fn: () => Promise<WeeklyItem[]>): Promise<boolean> => {
    setError(null);
    setBusy(true);
    try {
      setItems(await fn());
      return true;
    } catch (err) {
      setError(message(err));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setRow(emptyRow());
    setEditingId(null);
  };

  const submit = async () => {
    if (busy) return;
    const amount = parseAmount(row.amount);
    if (!row.name.trim() || !(amount > 0)) {
      setError("Die Zeile ist unvollständig.");
      return;
    }
    const line = { name: row.name.trim(), amount, unitId: row.unitId };
    const done = await write(() =>
      editingId === null ? api.addWeekly(line) : api.updateWeekly(editingId, line),
    );
    if (done) {
      reset();
      void api.ingredients().then(onIngredients);
    }
  };

  const [leaving, setLeaving] = useState(false);
  const leave = () => {
    const item = items?.find((each) => each.id === editingId);
    const untouched = item
      ? row.name === item.name && row.amount === amountInput(item.amount) && row.unitId === item.unitId
      : !row.name.trim() && !row.amount.trim();
    if (untouched) onClose();
    else setLeaving(true);
  };

  const edit = (item: WeeklyItem) => {
    setError(null);
    setEditingId(item.id);
    setRow({ name: item.name, amount: amountInput(item.amount), unitId: item.unitId });
  };

  return (
    <Subpage
      title="Jede Woche"
      onBack={leave}
      over={leaving && <LeaveQuestion onStay={() => setLeaving(false)} onLeave={onClose} />}
    >
      {error && <Banner>{error}</Banner>}

      <div className="hint">
        Kommt mit jedem Plan frisch auf die Einkaufsliste, egal was gekocht wird. Was noch
        daheim ist, streichst du einfach auf der Liste.
      </div>

      {items === null ? null : items.length > 0 ? (
        <div className="rows">
          {items.map((item) => (
            <div className={`unit-row${item.id === editingId ? " editing" : ""}`} key={item.id}>
              <button
                className="unit-name weekly-name"
                title="Ändern"
                onClick={() => edit(item)}
              >
                {item.name}
                <span className="weekly-amount">
                  {formatAmount(item.amount)} {item.unit}
                </span>
                {item.neverBuy && <em className="weekly-note">nie kaufen</em>}
              </button>
              <button
                className="remove"
                aria-label={`Nicht mehr jede Woche: ${item.name}`}
                title="Nicht mehr jede Woche"
                disabled={busy}
                onClick={() => {
                  if (item.id === editingId) reset();
                  void write(() => api.removeWeekly(item.id));
                }}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="empty">Noch nichts. Bananen, Joghurt, was jede Woche dazugehört.</div>
      )}

      <div className="field">
        <span>{editingId === null ? "Hinzufügen" : "Ändern"}</span>
        <div className="rows">
          <IngredientRow
            row={row}
            units={units}
            ingredients={ingredients}
            onChange={(patch) => setRow({ ...row, ...patch })}
            onRemove={reset}
            onEnter={() => void submit()}
          />
        </div>
      </div>

      <button className="primary" onClick={() => void submit()} disabled={busy}>
        {editingId === null ? "Hinzufügen" : "Speichern"}
      </button>
      {editingId !== null && (
        <button className="bar-link" onClick={reset}>
          Abbrechen
        </button>
      )}
    </Subpage>
  );
}
