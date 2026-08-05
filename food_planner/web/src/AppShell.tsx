// The navigation shell from WF-005: three areas, a tab bar at the bottom on
// phones, a sidebar from 900 px up. Plan and shopping are still empty — they
// come with the generator and the shopping list.
import type { ReactNode } from "react";

export type Area = "plan" | "shopping" | "recipes";

export function AppShell(props: {
  area: Area;
  onArea: (a: Area) => void;
  children: ReactNode;
  /** Sits above everything, including the navigation (editor page). */
  overlay?: ReactNode;
}) {
  const { area, onArea, children, overlay } = props;
  return (
    <div className="shell">
      <div className="shell-content">
        {area === "plan" && (
          <Placeholder title="Plan" text="Der Wochenplan-Generator kommt als Nächstes." />
        )}
        {area === "shopping" && (
          <Placeholder
            title="Einkauf"
            text="Die Einkaufsliste entsteht, sobald ein Plan übernommen wird."
          />
        )}
        {area === "recipes" && children}
      </div>

      <nav className="shell-tabs">
        <button className={area === "plan" ? "on" : ""} onClick={() => onArea("plan")}>
          <span aria-hidden>📋</span>
          <span>Plan</span>
        </button>
        <button className={area === "shopping" ? "on" : ""} onClick={() => onArea("shopping")}>
          <span aria-hidden>🛒</span>
          <span>Einkauf</span>
        </button>
        <button className={area === "recipes" ? "on" : ""} onClick={() => onArea("recipes")}>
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
