// A page over an area: the recipe editor, the units, the standing lists. It
// covers the navigation, so it is a dialog to the keyboard and the back button
// and says at the top how to get out.
import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { useDismiss } from "./dismiss.ts";
import { Sheet } from "./Sheet.tsx";

export function Subpage(props: {
  title: string;
  /** What leaving is called: „Zurück", or „Abbrechen" where something is lost. */
  back?: string;
  onBack: () => void;
  /** The other end of the bar. */
  action?: ReactNode;
  busy?: boolean;
  body?: Ref<HTMLDivElement>;
  /** Lies over the page and doesn't scroll with it. */
  over?: ReactNode;
  children: ReactNode;
}) {
  const { title, back = "Zurück", onBack, action, busy = false, body, over, children } = props;
  const page = useRef<HTMLDivElement>(null);
  const opener = useRef(document.activeElement as HTMLElement | null);
  useDismiss(onBack);

  useEffect(() => {
    const before = opener.current;
    if (!page.current?.contains(document.activeElement)) page.current?.focus();
    return () => {
      // The page behind is `inert` until this commit is through.
      setTimeout(() => before?.isConnected && before.focus({ preventScroll: true }), 0);
    };
  }, []);

  return (
    <div className="editor" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={page}>
      <div className="editor-bar">
        <button className="bar-link" onClick={onBack} disabled={busy}>
          {back}
        </button>
        <b>{title}</b>
        {action ?? <span />}
      </div>
      <div className="editor-body" ref={body}>
        {children}
      </div>
      {over}
    </div>
  );
}

/** The question before something typed is thrown away. */
export function LeaveQuestion(props: { onStay: () => void; onLeave: () => void }) {
  return (
    <Sheet title="Änderungen verwerfen?" onClose={props.onStay}>
      <p className="hint">Was du hier eingegeben hast, ist noch nicht gespeichert.</p>
      <button className="primary" onClick={props.onStay}>
        Weiter bearbeiten
      </button>
      <button className="sheet-item danger" onClick={props.onLeave}>
        Verwerfen
      </button>
    </Sheet>
  );
}

/** What went wrong, read out as soon as it appears. */
export function Banner(props: { children: ReactNode }) {
  return (
    <div className="banner" role="alert">
      {props.children}
    </div>
  );
}
