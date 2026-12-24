// The bottom sheet of WF-005, a centred dialog from 900 px: one frame for every
// menu, picker and question, so all of them close the same way — a tap beside
// it, Escape, the back button — and all of them keep the keyboard inside.
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";
import { useDismiss } from "./dismiss.ts";

const FOCUSABLE = "button:not(:disabled), a[href], input:not(:disabled), select, textarea";

export function Sheet(props: {
  /** Names the dialog, and stands on top of it unless `head` does. */
  title: string;
  head?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  const { title, head, onClose, children } = props;
  const box = useRef<HTMLDivElement>(null);
  // Read while rendering: by the time an effect runs, autoFocus has moved it.
  const opener = useRef(document.activeElement as HTMLElement | null);
  useDismiss(onClose);

  // The focus goes in with the sheet and back to where it was afterwards. A
  // field that asked for it (autoFocus) keeps it.
  useEffect(() => {
    const before = opener.current;
    if (!box.current?.contains(document.activeElement)) box.current?.focus();
    return () => {
      if (before?.isConnected) before.focus({ preventScroll: true });
    };
  }, []);

  const keepInside = (event: KeyboardEvent) => {
    if (event.key !== "Tab" || !box.current) return;
    const stops = [...box.current.querySelectorAll<HTMLElement>(FOCUSABLE)];
    const [first, last] = [stops[0], stops.at(-1)];
    const at = document.activeElement;
    if (event.shiftKey && (at === first || at === box.current)) {
      event.preventDefault();
      last?.focus();
    } else if (!event.shiftKey && at === last) {
      event.preventDefault();
      first?.focus();
    }
  };

  // A tap beside the sheet, start and end: marking a text and letting go outside
  // is no wish to leave.
  const beside = useRef(false);

  return (
    <div
      className="sheet-back"
      onPointerDown={(e) => {
        beside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (beside.current && e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={box}
        onKeyDown={keepInside}
      >
        {head ?? <h2 className="sheet-title">{title}</h2>}
        {children}
      </div>
    </div>
  );
}
