// One way out of everything that lies on top: Escape on a keyboard, the back
// button on a phone. Without the latter Android leaves the app — and with it
// Home Assistant's page — when all the user wanted was to close a sheet.
//
// While anything is open there is exactly one extra entry in the browser's
// history. Going back uses it up and closes the topmost layer; if more layers
// are left, a new one is put in. Closing with a button takes the entry out
// again, so the history never piles up.
import { useEffect, useRef } from "react";

const layers: (() => void)[] = [];
let armed = false;
/** Our own `history.back()` is on its way and must not close anything. */
let retreating = false;
let scheduled = false;

/** Brings the history in line with the layers, once the current render settled. */
function settle(): void {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    if (retreating) return;
    if (layers.length > 0 && !armed) {
      history.pushState({ layer: true }, "");
      armed = true;
    } else if (layers.length === 0 && armed) {
      armed = false;
      // Somebody else — Home Assistant around us — may have put an entry on top
      // of ours. Then ours stays: going back would undo theirs.
      if (!(history.state as { layer?: boolean } | null)?.layer) return;
      retreating = true;
      history.back();
      // Should the answer never come, the next step back is the user's again.
      setTimeout(() => {
        if (!retreating) return;
        retreating = false;
        settle();
      }, 500);
    }
  }, 0);
}

function onBack(): void {
  armed = false;
  if (retreating) retreating = false;
  else layers.at(-1)?.();
  settle();
}

function onKey(event: KeyboardEvent): void {
  // A field that has its own use for Escape says so by preventing the default.
  if (event.key !== "Escape" || event.defaultPrevented) return;
  const close = layers.at(-1);
  if (!close) return;
  event.preventDefault();
  close();
}

if (typeof window !== "undefined") {
  window.addEventListener("popstate", onBack);
  window.addEventListener("keydown", onKey);
}

/** Closes this layer on Escape and on the back button while it is mounted and active. */
export function useDismiss(close: () => void, active = true): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (!active) return;
    const layer = () => latest.current();
    layers.push(layer);
    settle();
    return () => {
      layers.splice(layers.indexOf(layer), 1);
      settle();
    };
  }, [active]);
}
