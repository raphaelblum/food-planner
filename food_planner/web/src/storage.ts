// What the browser remembers for whoever holds this phone: habits and half-done
// steps, never facts about the plan — those are the server's. Reading and
// writing may both fail (storage blocked or full), and then the app simply
// starts from its defaults.

const PREFIX = "food-planner.";

/** The stored value, or null when there is none or it doesn't pass the check. */
export function recall<T>(key: string, valid: (value: unknown) => value is T): T | null {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw === null) return null;
    const value: unknown = JSON.parse(raw);
    return valid(value) ? value : null;
  } catch {
    return null;
  }
}

/** Stores a value; null forgets it. */
export function remember(key: string, value: unknown): void {
  try {
    if (value === null) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, JSON.stringify(value));
  } catch {
    // Nothing to do about it, and nothing depends on it.
  }
}
