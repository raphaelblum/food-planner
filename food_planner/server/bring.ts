// The shopping list handed over to Bring, through Home Assistant's Bring
// integration. The list is gone through at home first — what is still there is
// struck — and one tap sends the rest; from then on the shopping happens in
// Bring. A sent line is marked, so a second tap sends only what came on the
// list since (a one-off dish, a free-text entry), never the same thing twice.
import type { DatabaseSync } from "node:sqlite";
import { HttpError, httpMessage } from "./http.ts";
import type { HomeAssistant, TodoList } from "./homeassistant.ts";
import { shoppingList, type ShoppingLine, type ShoppingList } from "./shopping.ts";

/** The settings row that remembers the Bring list, by its entity id. */
const LIST_KEY = "bring_list";

const ENTITY_ID = /^todo\.[a-z0-9_]+$/;

/** One Bring item: a name, and the amounts as its specification. */
export interface BringItem {
  name: string;
  description: string;
  /** The lines of the list it stands for, marked as sent once it is in Bring. */
  lineIds: number[];
}

/**
 * What a tap sends: every name that has a line not yet in Bring. Bring keeps a
 * name only once per list, so the lines of one name become one item, and its
 * specification names all of them — `2× 200 g, 1 Dose` for the Tomaten. A line
 * of that name that was sent before goes along: the item that arrives replaces
 * the one in Bring, and it has to carry the whole amount.
 */
export function pendingItems(lines: ShoppingLine[]): BringItem[] {
  // In the cart or at home is not to be bought, and not to be sent either.
  const wanted = lines.filter((line) => !line.checked && !line.struck);
  const byName = new Map<string, ShoppingLine[]>();
  for (const line of wanted) {
    const found = byName.get(line.name);
    if (found) found.push(line);
    else byName.set(line.name, [line]);
  }
  return [...byName.entries()]
    .filter(([, lines]) => lines.some((line) => !line.sent))
    .map(([name, lines]) => ({
      name,
      description: lines.map(amountText).filter(Boolean).join(", "),
      lineIds: lines.map((line) => line.id),
    }));
}

/** The amount of a line as the list shows it, `2× 200 g`; empty for free text. */
function amountText(line: ShoppingLine): string {
  if (line.amount === null) return "";
  const amount = line.amount.toLocaleString("de-AT", { maximumFractionDigits: 3 });
  const unit = line.unit ? ` ${line.unit}` : "";
  return `${line.count > 1 ? `${line.count}× ` : ""}${amount}${unit}`;
}

/** The Bring lists to choose from, and the one chosen so far. */
export async function bringLists(
  db: DatabaseSync,
  ha: HomeAssistant,
): Promise<{ lists: TodoList[]; selected: string | null }> {
  const lists = await ha.bringLists();
  if (lists.length === 0) {
    throw httpMessage(404, "In Home Assistant ist keine Bring-Liste eingerichtet.");
  }
  return { lists, selected: selectedList(db) };
}

function selectedList(db: DatabaseSync): string | null {
  const row = db.prepare("SELECT value FROM settings WHERE key = ?").get(LIST_KEY) as
    | { value: string }
    | undefined;
  return row?.value ?? null;
}

/**
 * Sends what is pending to the Bring list — `listId` when the tap came from
 * choosing one, which is then remembered, otherwise the one chosen before.
 * Items go one by one and each is marked once Bring has it: if HA fails half
 * way, what arrived stays marked and the next tap sends only the rest.
 */
export async function sendToBring(
  db: DatabaseSync,
  ha: HomeAssistant,
  listId?: string,
): Promise<{ shopping: ShoppingList | null; sent: number }> {
  if (listId !== undefined) {
    if (!ENTITY_ID.test(listId)) throw httpMessage(400, `not a to-do list: ${listId}`);
    db.prepare(
      "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
    ).run(LIST_KEY, listId);
  }
  const target = selectedList(db);
  // The client opens the choice of lists on this answer, not on the message.
  if (target === null) {
    throw new HttpError(409, { error: "Wähle zuerst eine Bring-Liste.", needsList: true });
  }

  const list = shoppingList(db);
  if (list === null) throw httpMessage(409, "Es gibt noch keinen Plan.");
  const items = pendingItems(list.groups.flatMap((group) => group.lines));

  const mark = db.prepare("UPDATE shopping_items SET sent = 1 WHERE id = ?");
  let sent = 0;
  for (const item of items) {
    try {
      await ha.addItem(target, item.name, item.description);
    } catch (err) {
      const reason = err instanceof HttpError ? (err.payload as { error: string }).error : String(err);
      const done = sent > 0 ? `${sent} von ${items.length} sind in Bring. ` : "";
      throw new HttpError(err instanceof HttpError ? err.status : 502, {
        error: `${done}${reason}`,
      });
    }
    for (const id of item.lineIds) mark.run(id);
    sent += 1;
  }
  return { shopping: shoppingList(db), sent };
}
