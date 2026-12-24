// The shopping list between two phones and a poor reception. Ticks show at once
// and go out side by side, so one request stuck between the shelves doesn't
// hold up the next. Every answer is the whole list as the server had it at that
// moment — with several under way none of them knows them all, so nothing is
// shown until the last is back, and then the list is read once more.
import type { ShoppingList } from "./api.ts";

export interface ListSync {
  /**
   * Sends a write. Writes of one lane keep their order (tick, then un-tick);
   * different lanes don't wait for each other. Resolves to whether it arrived.
   */
  write: (lane: string | number, fn: () => Promise<ShoppingList | null>) => Promise<boolean>;
  /** A write that needs all others to have arrived, and holds up the later ones. */
  alone: (fn: () => Promise<ShoppingList | null>) => Promise<boolean>;
  /** Reads what the other phone did. Rejects only when the reading itself fails. */
  sync: () => Promise<void>;
  /** Takes over a list that came with another answer, like applying a plan. */
  accept: (list: ShoppingList | null) => void;
}

export function createListSync(io: {
  read: () => Promise<ShoppingList | null>;
  show: (list: ShoppingList | null) => void;
  /** A write failed. What it changed on the screen is taken back afterwards. */
  failed: (err: unknown) => void;
}): ListSync {
  /** The last list the server confirmed; undefined until there was one. */
  let confirmed: ShoppingList | null | undefined;
  let open = 0;
  /** Moves with every write, so a read can tell whether it is out of date. */
  let epoch = 0;
  let mixed = false;
  let failure = false;
  let barrier: Promise<unknown> = Promise.resolve();
  const lanes = new Map<string | number, Promise<unknown>>();

  const confirm = (list: ShoppingList | null) => {
    confirmed = list;
    io.show(list);
  };

  const finish = async (answer: ShoppingList | null) => {
    const [reread, broken] = [mixed || failure || answer === null, failure];
    mixed = false;
    failure = false;
    if (!reread) return confirm(answer);

    const at = epoch;
    try {
      const list = await io.read();
      if (epoch === at) confirm(list);
    } catch {
      // Out of reach altogether. What failed must not go on looking done.
      if (epoch === at && broken && confirmed !== undefined) io.show(confirmed);
    }
  };

  const run = (
    before: Promise<unknown>,
    fn: () => Promise<ShoppingList | null>,
  ): Promise<boolean> => {
    if (open > 0) mixed = true;
    open += 1;
    epoch += 1;
    return before.then(async () => {
      let answer: ShoppingList | null = null;
      let ok = true;
      try {
        answer = await fn();
        if (answer) confirmed = answer;
      } catch (err) {
        ok = false;
        failure = true;
        io.failed(err);
      }
      open -= 1;
      if (open === 0) await finish(answer);
      return ok;
    });
  };

  const write: ListSync["write"] = (lane, fn) => {
    const done = run(Promise.all([lanes.get(lane), barrier]), fn);
    lanes.set(lane, done);
    void done.then(() => lanes.get(lane) === done && lanes.delete(lane));
    return done;
  };

  return {
    write,
    alone: (fn) => {
      const done = run(Promise.all([barrier, ...lanes.values()]), fn);
      barrier = done;
      return done;
    },
    sync: async () => {
      if (open > 0) return;
      const at = epoch;
      const list = await io.read();
      if (epoch === at && open === 0) confirm(list);
    },
    accept: (list) => {
      epoch += 1;
      // The answer to a tick that is still out there knows nothing of this list.
      if (open > 0) mixed = true;
      confirm(list);
    },
  };
}
