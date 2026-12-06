// The shopping list, and the tool it becomes in the store: the whole row is the
// tap area for ticking, everything rare sits behind the ⋯ menu, and the print
// view drops all of it (WF-005). The headings stay at the top while scrolling
// because they follow the way through the store.
//
// What is still to get stands above what is done (issue 08): in the store the
// list is read from the top, and scrolling past everything already in the cart
// is what it cost before. Both halves keep the store's headings — the way
// through the shop is what orders a shopping list, in either half.
//
// Or the list goes to Bring: gone through at home, what is there struck, and
// the rest sent with one tap. A sent line counts as done here — the shopping
// goes on in Bring.
import { useEffect, useState } from "react";
import {
  api,
  BringListMissing,
  message,
  type BringList,
  type ShoppingGroup,
  type ShoppingLine,
  type ShoppingList,
} from "./api.ts";

/** An open ⋯ menu: the row, and the heading it currently stands under. */
interface OpenMenu {
  line: ShoppingLine;
  category: string;
}

/**
 * How long a ticked row is left where it stands before it moves down. Matches
 * the `sink` animation in app.css: the row sinks under the thumb that ticked it,
 * and only then does the list regroup — a row that jumped away on touch would
 * leave the next tap over whatever slid up into its place.
 */
const SINK_MS = 300;

/** In the cart, at home or in Bring — either way not to be got from here any more. */
function isDone(line: ShoppingLine): boolean {
  return line.checked || line.struck || line.sent;
}

/**
 * How many Bring items a tap would send: the names with a line still wanted and
 * not yet sent. One per name, because Bring keeps a name only once (`bring.ts`).
 */
function pendingForBring(lines: ShoppingLine[]): number {
  return new Set(lines.filter((line) => !isDone(line)).map((line) => line.name)).size;
}

/** The choice of Bring lists while it is open; "loading" until HA has answered. */
type Picker = { lists: BringList[]; selected: string | null } | "loading";

/**
 * The list split in two, headings kept on both sides. Empty groups are dropped
 * rather than left as a heading over nothing.
 */
function split(
  groups: ShoppingGroup[],
  sinking: ReadonlySet<number>,
): [ShoppingGroup[], ShoppingGroup[]] {
  const open: ShoppingGroup[] = [];
  const done: ShoppingGroup[] = [];
  for (const group of groups) {
    // A row being ticked right now stays open until its animation is over.
    const stillOpen = group.lines.filter((line) => !isDone(line) || sinking.has(line.id));
    const finished = group.lines.filter((line) => isDone(line) && !sinking.has(line.id));
    if (stillOpen.length > 0) open.push({ ...group, lines: stillOpen });
    if (finished.length > 0) done.push({ ...group, lines: finished });
  }
  return [open, done];
}

/** The set without one id, or the same set when it wasn't in it. */
function without(ids: ReadonlySet<number>, id: number): ReadonlySet<number> {
  if (!ids.has(id)) return ids;
  const next = new Set(ids);
  next.delete(id);
  return next;
}

export function ShoppingPage(props: {
  list: ShoppingList | null;
  onList: (list: ShoppingList) => void;
  /** The way through the store — the categories a line can be filed into. */
  categories: string[];
  /** Opens the ingredients that never go on the list. */
  onNeverBuy: () => void;
  /** Opens what goes on the list every week („Jede Woche"). */
  onWeekly: () => void;
  onToast: (text: string) => void;
}) {
  const { list, onList, categories, onNeverBuy, onWeekly, onToast } = props;
  // The row whose ⋯ menu is open. One at a time: it covers the list.
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [text, setText] = useState("");
  const [error, setError] = useState<string | null>(null);
  // The rows just ticked, still sinking towards the done half. A set, not one
  // id: two rows ticked in quick succession both get to sink.
  const [sinking, setSinking] = useState<ReadonlySet<number>>(() => new Set());
  const [picker, setPicker] = useState<Picker | null>(null);
  // A send in flight: the button waits, so a second tap doesn't send it twice.
  const [sending, setSending] = useState(false);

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

  /**
   * Ticking, with the row sinking out of the open half first. The write goes off
   * at once — the second phone in the store shouldn't wait for an animation —
   * while the row is held in place until it has sunk.
   */
  const tick = (line: ShoppingLine) => {
    const next = !line.checked;
    if (next) {
      setSinking((ids) => new Set(ids).add(line.id));
      setTimeout(() => setSinking((ids) => without(ids, line.id)), SINK_MS);
    } else {
      // Un-ticking is a correction, and it goes the other way: the row belongs
      // back up top right away.
      setSinking((ids) => without(ids, line.id));
    }
    void write(() => api.setLine(line.id, { checked: next }));
  };

  /** Opens the choice of Bring lists, as HA knows them right now. */
  const chooseList = async () => {
    setError(null);
    setPicker("loading");
    try {
      setPicker(await api.bringLists());
    } catch (err) {
      setPicker(null);
      setError(`Die Bring-Listen kamen nicht: ${message(err)}`);
    }
  };

  /** Sends what isn't in Bring yet; the first time, the list is asked for first. */
  const sendToBring = async (listId?: string) => {
    setError(null);
    setSending(true);
    try {
      const out = await api.sendToBring(listId);
      if (out.shopping) onList(out.shopping);
      onToast(out.sent === 1 ? "1 Artikel ist in Bring" : `${out.sent} Artikel sind in Bring`);
    } catch (err) {
      if (err instanceof BringListMissing) {
        void chooseList();
      } else {
        setError(`Nach Bring ging es nicht: ${message(err)}`);
        // Part of it may have arrived before the error; the list says which.
        api
          .shopping()
          .then((fresh) => fresh && onList(fresh))
          .catch(() => {});
      }
    } finally {
      setSending(false);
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
        {/* Reachable before the first list too: Wasser can be ruled out
            before it ever turns up, and Bananen wait for the first plan. */}
        <button className="bar-link history-link" onClick={onWeekly}>
          Jede Woche ›
        </button>
        <button className="bar-link history-link" onClick={onNeverBuy}>
          Nie einkaufen ›
        </button>
      </div>
    );
  }

  const all = list.groups.flatMap((group) => group.lines);
  // Struck lines aren't bought, so they don't belong in what's left to get —
  // and sent ones are got in Bring, not here.
  const wanted = all.filter((line) => !line.struck && !line.sent);
  const inCart = wanted.filter((line) => line.checked).length;
  const inBring = all.filter((line) => line.sent && !line.struck).length;
  const pending = pendingForBring(all);
  const [open, done] = split(list.groups, sinking);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Einkauf</h1>
        <span className="count">
          {/* Once everything went to Bring there is no cart here to count. */}
          {[
            (wanted.length > 0 || inBring === 0) && `${inCart} / ${wanted.length} im Wagen`,
            inBring > 0 && `${inBring} in Bring`,
          ]
            .filter(Boolean)
            .join(" · ")}
        </span>
      </div>

      {error && <div className="banner">{error}</div>}

      {/* At the top: the list is gone through from here downwards, striking
          what is at home, and the tap that sends the rest is wanted right
          after — without scrolling back past the whole list. */}
      {pending > 0 && (
        <div className="bring-bar">
          <button className="primary" disabled={sending} onClick={() => void sendToBring()}>
            {sending ? "Wird übertragen …" : `Nach Bring übertragen (${pending})`}
          </button>
          <button className="bar-link" disabled={sending} onClick={() => void chooseList()}>
            Liste wählen
          </button>
        </div>
      )}

      {open.map((group) => (
        <Group
          key={group.category}
          group={group}
          sinking={sinking}
          onTick={tick}
          onMenu={setMenu}
        />
      ))}

      {open.length === 0 && done.length > 0 && (
        <div className="empty">
          {inBring > 0 ? "Alles übrige ist in Bring." : "Alles erledigt — der Wagen ist voll."}
        </div>
      )}

      {/* Above the done half: adding something is part of the shopping, so it
          belongs where the shopping is — not behind everything already in the
          cart. */}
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

      {/* The done half, headings and all. It stays visible: a tick is taken
          back from here, and on paper the whole list is wanted. */}
      {done.length > 0 && (
        <>
          <h2 className="shop-done-head">Erledigt</h2>
          {done.map((group) => (
            <Group
              key={group.category}
              group={group}
              sinking={sinking}
              onTick={tick}
              onMenu={setMenu}
            />
          ))}
        </>
      )}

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
          onNeverBuy={() => {
            setMenu(null);
            void write(async () => {
              await api.setNeverBuy(menu.line.ingredientId!, true);
              // The list is there — the line was just on it.
              return (await api.shopping())!;
            });
          }}
        />
      )}

      {picker && (
        <BringPicker
          picker={picker}
          onClose={() => setPicker(null)}
          onPick={(id) => {
            setPicker(null);
            void sendToBring(id);
          }}
        />
      )}

      {/* At the very end, out of the way of the shopping: both are looked at
          rarely, and the ⋯ menu of a line is the quick way to never buy. */}
      <button className="bar-link history-link" onClick={onWeekly}>
        Jede Woche ›
      </button>
      <button className="bar-link history-link" onClick={onNeverBuy}>
        Nie einkaufen ›
      </button>
    </div>
  );
}

/** One heading with its rows. The same markup in both halves of the list. */
function Group(props: {
  group: ShoppingGroup;
  /** The row on its way down, which keeps its place until it has sunk. */
  sinking: ReadonlySet<number>;
  onTick: (line: ShoppingLine) => void;
  onMenu: (menu: OpenMenu) => void;
}) {
  const { group, sinking, onTick, onMenu } = props;
  return (
    <section className="shop-group">
      <h2 className="shop-head">{group.category}</h2>
      {group.lines.map((line) => (
        <div className={rowClass(line, sinking.has(line.id))} key={line.id}>
          {/* The whole row ticks, not a small checkbox — one hand, in a store,
              with the other hand on the cart. A struck line isn't bought, so it
              takes no tick; the ⋯ menu takes it back. */}
          <button className="shop-tap" disabled={line.struck} onClick={() => onTick(line)}>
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
            {line.sent && !line.struck && <span className="shop-tag">in Bring</span>}
          </button>
          <button
            className="shop-more"
            onClick={() => onMenu({ line, category: group.category })}
            aria-label="Mehr"
          >
            ⋯
          </button>
        </div>
      ))}
    </section>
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
  onNeverBuy: () => void;
}) {
  const { open, categories, onClose, onStrike, onRemove, onCategory, onNeverBuy } = props;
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

        {/* "Haben wir daheim" for good: this week and every week after, in
            every recipe. Taken back on the "Nie einkaufen" page at the end of
            the list. A free-text entry is always wanted, so it has none. */}
        {!isManual(line) && (
          <button className="sheet-item" onClick={onNeverBuy}>
            Nie einkaufen
          </button>
        )}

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

/**
 * Which Bring list the shopping goes to. Picking one sends at once — the sheet
 * is opened by the tap that wanted to send, or by "Liste wählen" right next to
 * it — and the choice is remembered for the taps after.
 */
function BringPicker(props: {
  picker: Picker;
  onClose: () => void;
  onPick: (id: string) => void;
}) {
  const { picker, onClose, onPick } = props;
  return (
    <div className="sheet-back" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <b>In welche Bring-Liste?</b>
        {picker === "loading" ? (
          <div className="hint">Frage Home Assistant …</div>
        ) : (
          picker.lists.map((list) => (
            <button key={list.id} className="sheet-item" onClick={() => onPick(list.id)}>
              {list.name}
              {list.id === picker.selected && " ✓"}
            </button>
          ))
        )}
        <button className="bar-link" onClick={onClose}>
          Zurück
        </button>
      </div>
    </div>
  );
}

function rowClass(line: ShoppingLine, sinking: boolean): string {
  return [
    "shop-row",
    line.checked && "is-checked",
    line.struck && "is-struck",
    sinking && "is-sinking",
  ]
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
