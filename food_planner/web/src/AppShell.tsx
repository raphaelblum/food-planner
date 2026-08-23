// The navigation shell from WF-005: four areas, a tab bar at the bottom on
// phones, a sidebar from 900 px up. What an area shows is the caller's
// business — the shell only knows the tabs and where the page goes.
import type { ReactNode } from "react";

export type Area = "plan" | "shopping" | "recipes" | "season";

const TABS: [Area, string, string][] = [
  ["plan", "📋", "Plan"],
  ["shopping", "🛒", "Einkauf"],
  ["recipes", "📖", "Rezepte"],
  ["season", "🍃", "Saison"],
];

export function AppShell(props: {
  area: Area;
  onArea: (a: Area) => void;
  /** The page of the active area. */
  children: ReactNode;
  /** Sits above everything, including the navigation (editor page). */
  overlay?: ReactNode;
}) {
  const { area, onArea, children, overlay } = props;
  return (
    <div className="shell">
      <div className="shell-content">{children}</div>

      <nav className="shell-tabs">
        {TABS.map(([key, icon, label]) => (
          <button key={key} className={area === key ? "on" : ""} onClick={() => onArea(key)}>
            <span aria-hidden>{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {overlay}
    </div>
  );
}
