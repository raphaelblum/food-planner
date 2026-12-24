// What two phones and a shop without reception do to the list. Requests here
// answer when the test says so, in whatever order it says.
import { strict as assert } from "node:assert";
import { test } from "node:test";
import type { ShoppingList } from "./api.ts";
import { createListSync } from "./listSync.ts";

const list = (...names: string[]) => ({ groups: [{ category: names.join(), lines: [] }] }) as ShoppingList;
const name = (shown: ShoppingList | null) => shown?.groups[0]!.category ?? null;
const settle = () => new Promise((resolve) => setTimeout(resolve, 5));

function deferred() {
  let resolve!: (list: ShoppingList | null) => void, reject!: (err: Error) => void;
  const promise = new Promise<ShoppingList | null>((a, b) => ([resolve, reject] = [a, b]));
  return { promise, resolve, reject };
}

function setup() {
  const shown: (string | null)[] = [];
  const errors: string[] = [];
  const server = { list: list("server") as ShoppingList | null, down: false };
  const sync = createListSync({
    read: async () => {
      if (server.down) throw new Error("offline");
      return server.list;
    },
    show: (next) => shown.push(name(next)),
    failed: (err) => errors.push((err as Error).message),
  });
  return { sync, shown, errors, server };
}

test("a single write shows its own answer", async () => {
  const { sync, shown } = setup();
  assert.equal(await sync.write(1, async () => list("a")), true);
  assert.deepEqual(shown, ["a"]);
});

test("overlapping writes show nothing in between and the server's list in the end", async () => {
  const { sync, shown } = setup();
  const [a, b] = [deferred(), deferred()];
  void sync.write(1, () => a.promise);
  void sync.write(2, () => b.promise);
  b.resolve(list("only b"));
  await settle();
  assert.deepEqual(shown, []);
  a.resolve(list("only a"));
  await settle();
  assert.deepEqual(shown, ["server"]);
});

test("a hanging write holds up its own line and no other", async () => {
  const { sync } = setup();
  const sent: string[] = [];
  const hanging = deferred();
  void sync.write(1, () => (sent.push("1 on"), hanging.promise));
  void sync.write(1, async () => (sent.push("1 off"), null));
  void sync.write(2, async () => (sent.push("2 on"), null));
  await settle();
  assert.deepEqual(sent, ["1 on", "2 on"]);
  hanging.resolve(null);
  await settle();
  assert.deepEqual(sent, ["1 on", "2 on", "1 off"]);
});

test("a failed write is reported and taken back, with the server and without", async () => {
  const { sync, shown, errors, server } = setup();
  await sync.sync();
  const fail = async () => {
    throw new Error("no");
  };
  assert.equal(await sync.write(1, fail), false);
  assert.deepEqual(shown, ["server", "server"]);

  server.down = true;
  await sync.write(1, fail);
  assert.deepEqual(shown, ["server", "server", "server"]);
  assert.deepEqual(errors, ["no", "no"]);
});

test("a read that a write overtook is thrown away", async () => {
  const slow = deferred();
  const shown: (string | null)[] = [];
  const sync = createListSync({
    read: () => slow.promise,
    show: (next) => shown.push(name(next)),
    failed: () => {},
  });
  const reading = sync.sync();
  await sync.write(1, async () => list("ticked"));
  slow.resolve(list("before the tick"));
  await reading;
  assert.deepEqual(shown, ["ticked"]);
});

test("a write of its own waits for the ones before it and holds up the ones after", async () => {
  const { sync } = setup();
  const sent: string[] = [];
  const [tick, bring] = [deferred(), deferred()];
  void sync.write(1, () => (sent.push("tick"), tick.promise));
  void sync.alone(() => (sent.push("bring"), bring.promise));
  void sync.write(2, async () => (sent.push("later"), null));
  await settle();
  assert.deepEqual(sent, ["tick"]);
  tick.resolve(null);
  await settle();
  assert.deepEqual(sent, ["tick", "bring"]);
  bring.resolve(null);
  await settle();
  assert.deepEqual(sent, ["tick", "bring", "later"]);
});

test("the late answer to a tick doesn't bring the list of a replaced plan back", async () => {
  const { sync, shown } = setup();
  const late = deferred();
  void sync.write(1, () => late.promise);
  sync.accept(list("new plan"));
  late.resolve(list("old plan"));
  await settle();
  assert.deepEqual(shown, ["new plan", "server"]);
});
