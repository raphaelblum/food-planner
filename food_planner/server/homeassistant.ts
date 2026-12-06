// The way out to Home Assistant's own API, for what the app hands over to HA —
// so far the shopping list, into a Bring list (WF-002 "Option 4", added on).
// Inside HA the Supervisor proxies the Core API and hands the add-on its token
// (`homeassistant_api: true` in config.yaml). Outside HA, for development, a
// long-lived token and the address of a real instance stand in for both.
import { httpMessage } from "./http.ts";

/** A list of the Bring integration, as HA names it. */
export interface TodoList {
  /** The entity id, `todo.zuhause`. */
  id: string;
  name: string;
}

/** What the app asks of Home Assistant; the tests put a fake in its place. */
export interface HomeAssistant {
  /** The to-do lists the Bring integration has set up. */
  bringLists(): Promise<TodoList[]>;
  /** One item onto a to-do list; Bring keeps the description as its specification. */
  addItem(listId: string, name: string, description: string): Promise<void>;
}

const BASE = process.env.HA_API_URL ?? "http://supervisor/core/api";
const TOKEN = process.env.SUPERVISOR_TOKEN ?? process.env.HA_TOKEN;

/**
 * The Core API through the Supervisor. The Bring lists are read with a template
 * because the REST API states no integration per entity, and `integration_entities`
 * is the one place that does.
 */
export const homeAssistant: HomeAssistant = {
  async bringLists() {
    const ids = JSON.parse(
      await call("template", {
        template: "{{ integration_entities('bring') | select('match', 'todo[.]') | list | tojson }}",
      }),
    ) as string[];
    const lists: TodoList[] = [];
    for (const id of ids) {
      const state = JSON.parse(await call(`states/${id}`)) as {
        attributes?: { friendly_name?: string };
      };
      lists.push({ id, name: state.attributes?.friendly_name ?? id });
    }
    return lists;
  },

  async addItem(listId, name, description) {
    await call("services/todo/add_item", { entity_id: listId, item: name, description });
  },
};

/** One request to the Core API; its answer as text, since `template` answers with text. */
async function call(path: string, body?: unknown): Promise<string> {
  if (!TOKEN) throw httpMessage(503, "Das geht nur, wenn die App in Home Assistant läuft.");
  let res: Response;
  try {
    res = await fetch(`${BASE}/${path}`, {
      method: body === undefined ? "GET" : "POST",
      headers: { authorization: `Bearer ${TOKEN}`, "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    throw httpMessage(504, "Home Assistant antwortet nicht.");
  }
  const text = await res.text();
  if (!res.ok) {
    // HA puts the reason into `message` — for a failed Bring call, the item's name.
    let reason = text;
    try {
      reason = (JSON.parse(text) as { message?: string }).message ?? text;
    } catch {
      // Not JSON: the text is the reason.
    }
    throw httpMessage(502, `Home Assistant lehnt ab: ${reason || `HTTP ${res.status}`}`);
  }
  return text;
}
