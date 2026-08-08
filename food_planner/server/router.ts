// The API as a table instead of a chain of ifs: a new endpoint is one more
// entry, and the ids in a path are read here rather than in every handler.
import type { IncomingMessage } from "node:http";

/** The parameter names in a route key: `POST /api/recipes/:id/archive` → `"id"`. */
type ParamName<Key extends string> = Key extends `${string}:${infer Rest}`
  ? Rest extends `${infer Name}/${infer Tail}`
    ? Name | ParamName<`/${Tail}`>
    : Rest
  : never;

/**
 * Path parameters, already numbers. Every parameter this API has is a database
 * id, so `:id` only matches digits — `/api/recipes/abc` stays a 404 instead of
 * reaching a handler with a NaN.
 */
type Params<Key extends string = string> = Record<ParamName<Key>, number>;

/** Answers one request; whatever it returns is sent as JSON. */
type Handler<Key extends string = string> = (
  req: IncomingMessage,
  params: Params<Key>,
) => unknown;

/** The route table, keyed by `"<method> <path>"` with `:name` for an id. */
type Routes<Key extends string = string> = { [K in Key]: Handler<K> };

/** A matched route with its parameters already bound. */
type Matched = (req: IncomingMessage) => unknown;

export type Router = (method: string, pathname: string) => Matched | undefined;

/** Inside the router the parameter names are unknown — only that they are ids. */
type LooseHandler = (req: IncomingMessage, params: Record<string, number>) => unknown;

interface Route {
  method: string;
  pattern: RegExp;
  names: string[];
  handle: LooseHandler;
}

export function createRouter<Key extends string>(routes: Routes<Key>): Router {
  const table = Object.entries(routes).map(([key, handle]) =>
    compile(key, handle as LooseHandler),
  );

  return (method, pathname) => {
    for (const route of table) {
      if (route.method !== method) continue;
      const found = route.pattern.exec(pathname);
      if (!found) continue;
      const params: Record<string, number> = {};
      route.names.forEach((name, i) => (params[name] = Number(found[i + 1])));
      return (req) => route.handle(req, params);
    }
    return undefined;
  };
}

function compile(key: string, handle: LooseHandler): Route {
  const [method, path, ...rest] = key.split(" ");
  if (!method || !path || rest.length > 0) {
    throw new Error(`Route "${key}" is not "<method> <path>"`);
  }

  const names: string[] = [];
  const source = path
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
    .replace(/:(\w+)/g, (_, name: string) => {
      names.push(name);
      return "(\\d+)";
    });

  return { method, pattern: new RegExp(`^${source}$`), names, handle };
}
