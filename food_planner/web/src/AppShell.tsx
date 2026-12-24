// The navigation shell from WF-005: four areas, a tab bar at the bottom on
// phones, a sidebar from 900 px up. What an area shows is the caller's
// business — the shell only knows the tabs and where the page goes.
import { useLayoutEffect, type ReactNode } from "react";
import { Icon } from "./icons.tsx";

export const AREAS = ["plan", "shopping", "recipes", "season"] as const;
export type Area = (typeof AREAS)[number];

const LABELS: Record<Area, string> = {
  plan: "Plan",
  shopping: "Einkauf",
  recipes: "Rezepte",
  season: "Saison",
};

/** Back to the start of the page — for whoever swaps one page for the next. */
export function scrollToTop(): void {
  document.querySelector(".shell-content")?.scrollTo(0, 0);
}

export function AppShell(props: {
  area: Area;
  onArea: (a: Area) => void;
  /**
   * The areas whose tab carries a dot: something there is waiting to be looked
   * at. The shell doesn't know what — that is the area's business.
   */
  dots?: readonly Area[];
  /** The page of the active area. */
  children: ReactNode;
  /** Sits above everything, including the navigation (editor page). */
  overlay?: ReactNode;
  /** A short message over the page, whatever the page is. */
  toast?: ReactNode;
}) {
  const { area, onArea, dots = [], children, overlay, toast } = props;

  // All areas share one scroll box, so without this a long recipe list leaves
  // the next area half way down.
  useLayoutEffect(scrollToTop, [area]);

  return (
    <div className="shell">
      {/* Under an overlay the page is still there but out of reach, for the
          Tab key as well as for the thumb. */}
      <main className="shell-content" inert={Boolean(overlay)}>
        {children}
      </main>

      <nav className="shell-tabs" aria-label="Bereiche" inert={Boolean(overlay)}>
        {AREAS.map((key) => (
          <button
            key={key}
            className={area === key ? "on" : ""}
            aria-current={area === key ? "page" : undefined}
            onClick={() => (area === key ? scrollToTop() : onArea(key))}
          >
            <Icon name={key} size={23} />
            <span>
              {LABELS[key]}
              {dots.includes(key) && <i className="dot" role="img" aria-label="Es wartet etwas" />}
            </span>
          </button>
        ))}
      </nav>

      {overlay}
      <div className="toasts" role="status">
        {toast}
      </div>
    </div>
  );
}
