// The shopping list of the week, and the tool it becomes in the store: the
// whole row is the tap area for ticking, everything rare sits behind the ⋯
// menu, and the print view drops all of it (WF-005). The headings stay at the
// top while scrolling because they follow the way through the store.
import { useEffect, useState } from "react";
import { api, message, type ShoppingLine, type ShoppingList } from "./api.ts";

/** An open ⋯ menu: the row, and the heading it currently stands under. */
interface OpenMenu {
  line: ShoppingLine;
  category: string;
}

export function ShoppingPage(props: {
  list: ShoppingList | null;
  onList: (list: ShoppingList) => void;
  /** The way through the store — the categories a line can be filed into. */
  categories: string[];
}) {
  const { list, onList, categories } = props;
  // The row whose ⋯ menu is open. One at a time: it covers the list.
  const [menu, setMenu] = useState<OpenMenu | null>(null);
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
              <button
                className="shop-more"
                onClick={() => setMenu({ line, category: group.category })}
                aria-label="Mehr"
              >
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
          open={menu}
          categories={categories}
          onClose={() => setMenu(null)}
          onStrike={() => {
            setMenu(null);
            void write(() => api.setLine(menu.line.id, { struck: !menu.line.struck }));
          }}
          onRemove={() => {
            setMenu(null);
            void write(() => api.removeLine(menu.line.id));
          }}
          onCategory={(category) => {
            setMenu(null);
            void write(() => api.setCategory(menu.line.ingredientId!, category));
          }}
        />
      )}
    </div>
  );
}

/**
 * The rare things, out of the way of the shopping: striking, where a line comes
 * from, the category of the ingredient, and removing what was typed in by hand.
 * A bottom sheet on the phone, a centred dialog from 900 px — one markup, one
 * media query.
 */
function LineMenu(props: {
  open: OpenMenu;
  categories: string[];
  onClose: () => void;
  onStrike: () => void;
  onRemove: () => void;
  onCategory: (category: string) => void;
}) {
  const { open, categories, onClose, onStrike, onRemove, onCategory } = props;
  const { line, category } = open;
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

        {/* The wrong shelf is noticed here, in front of it, so it is corrected
            here: one tap and the line stands under the right heading — this
            week and every week after. A free-text entry has no ingredient to
            file, so it has no categories either. */}
        {!isManual(line) && (
          <>
            <div className="hint">Regal im Laden</div>
            <div className="chips">
              {categories.map((name) => (
                <button
                  key={name}
                  className={name === category ? "on" : ""}
                  onClick={() => onCategory(name)}
                >
                  {name}
                </button>
              ))}
            </div>
          </>
        )}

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
