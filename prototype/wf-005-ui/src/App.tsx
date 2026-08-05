// PROTOTYPE WF-005: Drei Varianten des Plan-Generator/Einkaufslisten-Flows,
// umschaltbar über ?variant=A|B|C und die Floating-Bar unten.
import { useEffect, useState } from "react";
import { VariantA } from "./VariantA";
import { VariantB } from "./VariantB";
import { VariantC } from "./VariantC";

const VARIANTS = [
  { key: "A", name: "Tabs & Schritte", el: <VariantA /> },
  { key: "B", name: "Eine Seite", el: <VariantB /> },
  { key: "C", name: "Einkauf zuerst", el: <VariantC /> },
];

function readVariant(): string {
  const v = new URLSearchParams(location.search).get("variant") ?? "A";
  return VARIANTS.some((x) => x.key === v) ? v : "A";
}

export function App() {
  const [variant, setVariant] = useState(readVariant);

  const go = (dir: number) => {
    const i = VARIANTS.findIndex((x) => x.key === variant);
    const next = VARIANTS[(i + dir + VARIANTS.length) % VARIANTS.length].key;
    const url = new URL(location.href);
    url.searchParams.set("variant", next);
    history.replaceState(null, "", url);
    setVariant(next);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable) return;
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const current = VARIANTS.find((x) => x.key === variant)!;

  return (
    <div className={"phone" + (variant === "A" ? " wide" : "")}>
      <div className="ha-bar">
        <span className="menu">☰</span>
        <span className="title">Food Planner</span>
      </div>
      {/* key erzwingt frisches State pro Variante */}
      <div className="app-area" key={variant}>
        {current.el}
      </div>
      {!import.meta.env.PROD && (
        <div className="proto-switcher">
          <button onClick={() => go(-1)} aria-label="vorherige Variante">←</button>
          <span className="label">
            {current.key} — {current.name}
          </span>
          <button onClick={() => go(1)} aria-label="nächste Variante">→</button>
        </div>
      )}
    </div>
  );
}
