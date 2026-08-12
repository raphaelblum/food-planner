// The shopping list of the week, and the tool it becomes in the store: the
// whole row is the tap area for ticking, everything rare sits behind the ⋯
// menu, and the print view drops all of it (WF-005). The headings stay at the
// top while scrolling because they follow the way through the store.
import { useEffect, useState } from "react";
import { api, message, type ShoppingLine, type ShoppingList } from "./api.ts";

export function ShoppingPage(props: {
  list: ShoppingList | null;
  onList: (list: ShoppingList) => void;
}) {
  const { list, onList } = props;
  // The row whose ⋯ menu is open. One at a time: it covers the list.
  const [menu, setMenu] = useState<ShoppingLine | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Opening the area reads the list: while this phone was on another tab, the
  // second one shopping along has ticked things off. Once per visit is enough —
  // every write below answers with the whole list again.
  useEffect(() => {
    api
      .shopping()
      .then((fresh) => fresh && onList(fresh))
      .catch(() => setError("Die Liste kam nicht frisch vom Server."));
  }, []);

  /** Every write answers with the whole list, so this is the only state update. */
  const write = async (fn: () => Promise<ShoppingList>) => {
    setError(null);
    try {
      onList(await fn());
    } catch (err) {
      setError(`Das kam nicht durch: ${message(err)}`);
    }
  };

  if (!list) {
    return (
      <div className="page">
        <h1>Einkauf</h1>
        <div className="empty">
          Für diese Woche steht noch kein Plan. Übernimm zuerst einen Plan — daraus entsteht die
          Einkaufsliste.
        </div>
      </div>
    );
  }

  const all = list.groups.flatMap((group) => group.lines);
  // Struck lines aren't bought, so they don't belong in what's left to get.
  const wanted = all.filter((line) => !line.struck);
  const inCart = wanted.filter((line) => line.checked).length;

  return (
    <div className="page">
      <div className="page-head">
        <h1>Einkauf</h1>
        <span className="count">
          {inCart} / {wanted.length} im Wagen
        </span>
      </div>

      {error && <div className="banner">{error}</div>}

      {list.groups.map((group) => (
        <section className="shop-group" key={group.category}>
          <h2 className="shop-head">{group.category}</h2>
          {group.lines.map((line) => (
            <div className={rowClass(line)} key={line.id}>
              {/* The whole row ticks, not a small checkbox — one hand, in a
                  store, with the other hand on the cart. A struck line isn't
                  bought, so it takes no tick; the ⋯ menu takes it back. */}
              <button
                className="shop-tap"
                disabled={line.struck}
                onClick={() => write(() => api.setLine(line.id, { checked: !line.checked }))}
              >
                <span className="shop-box" aria-hidden>
                  {line.checked ? "✓" : ""}
                </span>
                {line.amount !== null && (
                  <span className="shop-amount">
                    {line.count}× {line.amount} {line.unit}
                  </span>
                )}
                <span className="shop-name">{line.name}</span>
                {line.struck && <span className="shop-tag">haben wir</span>}
              </button>
              <button className="shop-more" onClick={() => setMenu(line)} aria-label="Mehr">
                ⋯
              </button>
            </div>
          ))}
        </section>
      ))}

      <form
        className="shop-add"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          setText("");
          void write(() => api.addLine(text));
        }}
      >
        <input
          className="search"
          value={text}
          placeholder="Noch etwas? z. B. Klopapier"
          onChange={(e) => setText(e.target.value)}
        />
        <button className="primary" disabled={!text.trim()}>
          Hinzufügen
        </button>
      </form>

      {menu && (
        <LineMenu
          line={menu}
          onClose={() => setMenu(null)}
          onStrike={() => {
            setMenu(null);
            void write(() => api.setLine(menu.id, { struck: !menu.struck }));
          }}
          onRemove={() => {
            setMenu(null);
            void write(() => api.removeLine(menu.id));
          }}
        />
      )}
    </div>
  );
}

/**
 * The rare things, out of the way of the shopping: striking, where a line comes
 * from, and removing what was typed in by hand. A bottom sheet on the phone, a
 * centred dialog from 900 px — one markup, one media query.
 */
function LineMenu(props: {
  line: ShoppingLine;
  onClose: () => void;
  onStrike: () => void;
  onRemove: () => void;
}) {
  const { line, onClose, onStrike, onRemove } = props;
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <b>{line.name}</b>

        {isManual(line) ? (
          <div className="hint">Von Hand eingetragen.</div>
        ) : (
          <div className="hint">aus: {line.sources.join(", ")}</div>
        )}

        <button className="sheet-item" onClick={onStrike}>
          {line.struck ? "Doch kaufen" : "Haben wir noch daheim"}
        </button>

        {/* Only what was typed in can go; a dish's ingredient is struck instead. */}
        {isManual(line) && (
          <button className="sheet-item danger" onClick={onRemove}>
            Eintrag löschen
          </button>
        )}

        <button className="bar-link" onClick={onClose}>
          Zurück
        </button>
      </div>
    </div>
  );
}

function rowClass(line: ShoppingLine): string {
  return ["shop-row", line.checked && "is-checked", line.struck && "is-struck"]
    .filter(Boolean)
    .join(" ");
}

/**
 * Typed in by hand rather than drawn from a dish. The ingredient is what the
 * database splits the two by, so it is what is asked here — not the amount,
 * which is only missing as a consequence.
 */
function isManual(line: ShoppingLine): boolean {
  return line.ingredientId === null;
}
