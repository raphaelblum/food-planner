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
import { useEffect, useReducer, useRef, useState } from "react";
import {
  api,
  BringListMissing,
  message,
  type BringList,
  type ShoppingGroup,
  type ShoppingLine,
  type ShoppingList,
} from "./api.ts";
import { Icon } from "./icons.tsx";
import type { ListSync } from "./listSync.ts";
import { formatAmount } from "./numbers.ts";
import { Sheet } from "./Sheet.tsx";
import { Banner } from "./Subpage.tsx";

/** An open ⋯ menu: the row, and the heading it currently stands under. */
interface OpenMenu {
  line: ShoppingLine;
  category: string;
}

/**
 * How long the rows stay where they are after the last tick. Whoever has three
 * things from one shelf in hand ticks them in a row, and each row that left on
 * its own would push the next one out from under the thumb.
 */
const HOLD_MS = 1800;

/** How long they then take to leave. Matches the `sink` animation in app.css. */
const SINK_MS = 300;

/** How often the list looks for what the other phone has ticked meanwhile. */
const SYNC_MS = 10_000;

/** The colour of a heading. A category the app wasn't shipped with gets the last one. */
const AISLES: Record<string, string> = {
  "Obst & Gemüse": "produce",
  Kühlregal: "chilled",
  Vorrat: "pantry",
};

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
  /** Rows that were open a moment ago and keep their place for now. */
  kept: ReadonlySet<number>,
): [ShoppingGroup[], ShoppingGroup[]] {
  const open: ShoppingGroup[] = [];
  const done: ShoppingGroup[] = [];
  for (const group of groups) {
    const stillOpen = group.lines.filter((line) => !isDone(line) || kept.has(line.id));
    const finished = group.lines.filter((line) => isDone(line) && !kept.has(line.id));
    if (stillOpen.length > 0) open.push({ ...group, lines: stillOpen });
    if (finished.length > 0) done.push({ ...group, lines: finished });
  }
  return [open, done];
}

/** The list with one line changed, ahead of the server's word for it. */
function withLine(list: ShoppingList, id: number, patch: Partial<ShoppingLine>): ShoppingList {
  return {
    groups: list.groups.map((group) => ({
      ...group,
      lines: group.lines.map((line) => (line.id === id ? { ...line, ...patch } : line)),
    })),
  };
}

export function ShoppingPage(props: {
  /** undefined = not read yet, null = there is no plan to shop for. */
  list: ShoppingList | null | undefined;
  /** Shows a change ahead of the server's word for it. */
  onList: (list: ShoppingList) => void;
  /** Every write and every look at the server goes through this. */
  sync: ListSync;
  /** The way through the store — the categories a line can be filed into. */
  categories: string[];
  /** Opens the ingredients that never go on the list. */
  onNeverBuy: () => void;
  /** Opens what goes on the list every week („Jede Woche"). */
  onWeekly: () => void;
  /** The entry being typed. It lives in App, so a look into the plan keeps it. */
  text: string;
  onText: (text: string | ((now: string) => string)) => void;
  /** On its way to Bring: the button waits, and what is on the list is settled. */
  sending: boolean;
  onSending: (sending: boolean) => void;
  /** Names of known ingredients, offered while something is typed in. */
  known: string[];
  onToast: (text: string, undo?: () => void) => void;
}) {
  const { list, onList, sync, categories, onNeverBuy, onWeekly, known, onToast } = props;
  const { text, onText: setText, sending, onSending: setSending } = props;
  // The row whose ⋯ menu is open. One at a time: it covers the list.
  const [menu, setMenu] = useState<OpenMenu | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picker, setPicker] = useState<Picker | null>(null);

  // The second phone shopping along ticks things off too, so the list is read
  // on opening, whenever the app comes back to the front, and every few seconds
  // in between.
  const [stale, setStale] = useState(false);
  useEffect(() => {
    let gone = false;
    const look = () => {
      if (document.hidden) return;
      sync.sync().then(
        () => !gone && setStale(false),
        () => !gone && setStale(true),
      );
    };
    look();
    const timer = setInterval(look, SYNC_MS);
    document.addEventListener("visibilitychange", look);
    return () => {
      gone = true;
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, [sync]);

  // Rows only change halves when things have calmed down, whoever ticked them:
  // what was open on the last look stays among the open ones until then.
  const kept = useRef<Set<number>>(new Set());
  const [sinking, setSinking] = useState(false);
  const [, regroup] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    if (!list) return;
    const lines = list.groups.flatMap((group) => group.lines);
    for (const line of lines) if (!isDone(line)) kept.current.add(line.id);
    setSinking(false);
    if (!lines.some((line) => isDone(line) && kept.current.has(line.id))) return;

    let timer = setTimeout(() => {
      setSinking(true);
      timer = setTimeout(() => {
        moveFocusOn();
        kept.current = new Set(lines.filter((line) => !isDone(line)).map((line) => line.id));
        setSinking(false);
        regroup();
      }, SINK_MS);
    }, HOLD_MS);
    return () => clearTimeout(timer);
  }, [list]);

  const change = (line: ShoppingLine, state: { checked?: boolean; struck?: boolean }) => {
    // What is on its way to Bring is settled; a tick now would buy it twice.
    if (!list || sending) return Promise.resolve(false);
    onList(withLine(list, line.id, state));
    return sync.write(line.id, () => api.setLine(line.id, state));
  };

  /** Shows at once: reception between the shelves is poor. */
  const tick = (line: ShoppingLine) => void change(line, { checked: !line.checked });

  const strike = (line: ShoppingLine) => {
    void change(line, { struck: !line.struck }).then((ok) => {
      if (!ok || line.struck) return;
      onToast(`„${line.name}“ ist daheim`, () => {
        void sync.write(line.id, () => api.setLine(line.id, { struck: false }));
      });
    });
  };

  const add = async () => {
    const wanted = text.trim();
    const twin = list?.groups
      .flatMap((group) => group.lines)
      .find((line) => isManual(line) && !isDone(line) && line.name.toLowerCase() === wanted.toLowerCase());
    if (!wanted || sending) return;
    setText("");
    if (twin) return onToast(`„${twin.name}“ steht schon auf der Liste`);
    const ok = await sync.write("add", () => api.addLine(wanted));
    // Back into the field for another try, unless something new stands there.
    if (!ok) setText((now) => now || wanted);
  };

  /** Deletes a typed entry; the undo writes it anew, with its tick. */
  const remove = async (line: ShoppingLine) => {
    if (!(await sync.write(line.id, () => api.removeLine(line.id)))) return;
    const again = async () => {
      const fresh = await api.addLine(line.name);
      if (!line.checked && !line.struck) return fresh;
      const id = Math.max(
        ...fresh.groups.flatMap((g) => g.lines).filter(isManual).map((each) => each.id),
      );
      return api.setLine(id, { checked: line.checked, struck: line.struck });
    };
    // One that went to Bring would come back as still to be sent there.
    onToast(`„${line.name}“ gelöscht`, line.sent ? undefined : () => void sync.write("add", again));
  };

  const neverBuy = async (line: ShoppingLine) => {
    const never = (on: boolean) =>
      sync.write(line.id, async () => {
        await api.setNeverBuy(line.ingredientId!, on);
        return api.shopping();
      });
    if (!(await never(true))) return;
    onToast(`„${line.name}“ wird nie mehr eingekauft`, () => void never(false));
  };

  // Only the last question for the lists may open the choice, and not once the
  // user has moved on: an answer out of Home Assistant can take its time.
  const asked = useRef(0);
  const closePicker = () => {
    asked.current += 1;
    setPicker(null);
  };

  /** Opens the choice of Bring lists, as HA knows them right now. */
  const chooseList = async () => {
    setError(null);
    setPicker("loading");
    const at = ++asked.current;
    try {
      const lists = await api.bringLists();
      if (asked.current === at) setPicker(lists);
    } catch (err) {
      if (asked.current !== at) return;
      setPicker(null);
      setError(`Die Bring-Listen kamen nicht: ${message(err)}`);
    }
  };

  /** Sends what isn't in Bring yet; the first time, the list is asked for first. */
  const sendToBring = async (listId?: string) => {
    setError(null);
    setSending(true);
    const at = ++asked.current;
    let sent = 0;
    let problem: unknown = null;
    // After the ticks still under way: what is in the cart isn't sent.
    await sync.alone(async () => {
      try {
        const out = await api.sendToBring(listId);
        sent = out.sent;
        return out.shopping;
      } catch (err) {
        problem = err;
        // Part of it may have arrived before the error; the list says which.
        return null;
      }
    });
    setSending(false);
    if (problem === null) {
      onToast(sent === 1 ? "1 Artikel ist in Bring" : `${sent} Artikel sind in Bring`);
    } else if (!(problem instanceof BringListMissing)) {
      setError(`Nach Bring ging es nicht: ${message(problem)}`);
    } else if (asked.current === at) {
      void chooseList();
    }
  };

  const leaveFor = (open: () => void) => () => {
    closePicker();
    open();
  };
  const links = <ListLinks onWeekly={leaveFor(onWeekly)} onNeverBuy={leaveFor(onNeverBuy)} />;

  if (list === undefined) {
    return (
      <div className="page narrow">
        <h1>Einkauf</h1>
        <div className="empty">
          {stale ? "Die Liste ist gerade nicht erreichbar. Sie wird weiter versucht." : "Lädt …"}
        </div>
      </div>
    );
  }

  if (!list) {
    return (
      <div className="page narrow">
        <h1>Einkauf</h1>
        <div className="empty">
          Für diese Woche steht noch kein Plan. Übernimm zuerst einen Plan — daraus entsteht die
          Einkaufsliste.
        </div>
        {/* Reachable before the first list too: Wasser can be ruled out
            before it ever turns up, and Bananen wait for the first plan. */}
        {links}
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
  const [open, done] = split(list.groups, kept.current);

  return (
    <div className="page narrow">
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

      {wanted.length > 0 && (
        <div
          className="progress"
          role="progressbar"
          aria-label="Im Wagen"
          aria-valuenow={inCart}
          aria-valuemax={wanted.length}
        >
          <i style={{ width: `${(inCart / wanted.length) * 100}%` }} />
        </div>
      )}

      {error && <Banner>{error}</Banner>}
      {stale && <Banner>Kein Kontakt zum Server. Das ist der letzte bekannte Stand.</Banner>}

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
          {inBring > 0 ? "Alles Übrige ist in Bring." : "Alles erledigt, der Wagen ist voll."}
        </div>
      )}

      {/* Above the done half: adding something is part of the shopping, so it
          belongs where the shopping is — not behind everything already in the
          cart. */}
      <form
        className="shop-add"
        onSubmit={(e) => {
          e.preventDefault();
          void add();
        }}
      >
        <input
          className="search"
          value={text}
          placeholder="Noch etwas? z. B. Klopapier"
          aria-label="Eintrag hinzufügen"
          enterKeyHint="done"
          list="known-ingredients"
          onChange={(e) => setText(e.target.value)}
        />
        {/* Only from the second letter on: before that it is a list of
            everything. A known name also finds its shelf by itself. */}
        <datalist id="known-ingredients">
          {text.trim().length > 1 && known.map((name) => <option key={name} value={name} />)}
        </datalist>
        <button className="primary" disabled={!text.trim()} aria-label="Hinzufügen">
          <Icon name="plus" />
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
              sinking={false}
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
            strike(menu.line);
          }}
          onRemove={() => {
            setMenu(null);
            void remove(menu.line);
          }}
          onCategory={(category) => {
            setMenu(null);
            void sync.write(menu.line.id, () =>
              api.setCategory(menu.line.ingredientId!, category),
            );
          }}
          onNeverBuy={() => {
            setMenu(null);
            void neverBuy(menu.line);
          }}
        />
      )}

      {picker && (
        <BringPicker
          picker={picker}
          onClose={closePicker}
          onPick={(id) => {
            setPicker(null);
            void sendToBring(id);
          }}
        />
      )}

      {/* At the very end, out of the way of the shopping: both are looked at
          rarely, and the ⋯ menu of a line is the quick way to never buy. */}
      {links}
    </div>
  );
}

/** The two standing lists behind this one. */
function ListLinks(props: { onWeekly: () => void; onNeverBuy: () => void }) {
  return (
    <div className="list-links">
      <button className="bar-link more-link" onClick={props.onWeekly}>
        Jede Woche <Icon name="chevron" size={18} />
      </button>
      <button className="bar-link more-link" onClick={props.onNeverBuy}>
        Nie einkaufen <Icon name="chevron" size={18} />
      </button>
    </div>
  );
}

/** One heading with its rows. The same markup in both halves of the list. */
function Group(props: {
  group: ShoppingGroup;
  /** The done rows are on their way out of this half. */
  sinking: boolean;
  onTick: (line: ShoppingLine) => void;
  onMenu: (menu: OpenMenu) => void;
}) {
  const { group, sinking, onTick, onMenu } = props;
  return (
    <section className="shop-group">
      <h2 className={`shop-head aisle-${AISLES[group.category] ?? "other"}`}>{group.category}</h2>
      {group.lines.map((line) => (
        <div className={rowClass(line, sinking && isDone(line))} key={line.id}>
          {/* The whole row ticks, not a small checkbox — one hand, in a store,
              with the other hand on the cart. A struck line isn't bought, so it
              takes no tick; the ⋯ menu takes it back. */}
          <button
            className="shop-tap"
            aria-pressed={line.checked}
            disabled={line.struck}
            onClick={() => onTick(line)}
          >
            <span className="shop-box">{line.checked && <Icon name="check" size={18} />}</span>
            <span className="shop-text">
              <span className="shop-name">{line.name}</span>
              {line.struck && <span className="shop-tag">haben wir</span>}
              {line.sent && !line.struck && <span className="shop-tag">in Bring</span>}
            </span>
            {line.amount !== null && (
              <span className="shop-amount">
                {line.count > 1 && `${line.count}× `}
                {formatAmount(line.amount)} {line.unit}
              </span>
            )}
          </button>
          <button
            className="shop-more"
            onClick={() => onMenu({ line, category: group.category })}
            aria-label={`Mehr zu ${line.name}`}
          >
            <Icon name="more" />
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
    <Sheet title={line.name} onClose={onClose}>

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
          <h3 className="sheet-label">Regal im Laden</h3>
          <div className="chips">
            {categories.map((name) => (
              <button
                key={name}
                className={name === category ? "on" : ""}
                aria-pressed={name === category}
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
    </Sheet>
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
    <Sheet title="In welche Bring-Liste?" onClose={onClose}>
      {picker === "loading" ? (
        <div className="hint">Frage Home Assistant …</div>
      ) : (
        picker.lists.map((list) => (
          <button key={list.id} className="sheet-item" onClick={() => onPick(list.id)}>
            {list.name}
            {list.id === picker.selected && <Icon name="check" />}
          </button>
        ))
      )}
      <button className="bar-link" onClick={onClose}>
        Zurück
      </button>
    </Sheet>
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

/**
 * For whoever ticks with the keyboard: the row about to leave takes the focus
 * with it, so it goes on to the next open one first.
 */
function moveFocusOn(): void {
  const at = document.activeElement;
  if (!at?.matches('.shop-tap[aria-pressed="true"]')) return;
  const rows = [...document.querySelectorAll<HTMLElement>(".shop-tap")];
  rows
    .slice(rows.indexOf(at as HTMLElement))
    .find((row) => row.getAttribute("aria-pressed") === "false")
    ?.focus({ preventScroll: true });
}
