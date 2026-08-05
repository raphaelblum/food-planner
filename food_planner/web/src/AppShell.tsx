// Das Navigationsgerüst aus WF-005: drei Bereiche, am Handy als Tab-Leiste
// unten, ab 900 px als Seitenleiste. Plan und Einkauf sind noch leer — sie
// kommen mit dem Generator und der Einkaufsliste.
import type { ReactNode } from "react";

export type Area = "plan" | "einkauf" | "rezepte";

export function AppShell(props: {
  area: Area;
  onArea: (a: Area) => void;
  children: ReactNode;
  /** Liegt über allem, auch über der Navigation (Editor-Seite). */
  overlay?: ReactNode;
}) {
  const { area, onArea, children, overlay } = props;
  return (
    <div className="shell">
      <div className="shell-content">
        {area === "plan" && (
          <Placeholder title="Plan" text="Der Wochenplan-Generator kommt als Nächstes." />
        )}
        {area === "einkauf" && (
          <Placeholder
            title="Einkauf"
            text="Die Einkaufsliste entsteht, sobald ein Plan übernommen wird."
          />
        )}
        {area === "rezepte" && children}
      </div>

      <nav className="shell-tabs">
        <button className={area === "plan" ? "on" : ""} onClick={() => onArea("plan")}>
          <span aria-hidden>📋</span>
          <span>Plan</span>
        </button>
        <button className={area === "einkauf" ? "on" : ""} onClick={() => onArea("einkauf")}>
          <span aria-hidden>🛒</span>
          <span>Einkauf</span>
        </button>
        <button className={area === "rezepte" ? "on" : ""} onClick={() => onArea("rezepte")}>
          <span aria-hidden>📖</span>
          <span>Rezepte</span>
        </button>
      </nav>

      {overlay}
    </div>
  );
}

function Placeholder(props: { title: string; text: string }) {
  return (
    <div className="page">
      <h1>{props.title}</h1>
      <div className="empty">{props.text}</div>
    </div>
  );
}
