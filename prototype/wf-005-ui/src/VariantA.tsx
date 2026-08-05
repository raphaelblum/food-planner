// Variante A — „Tabs & Schritte“: klassische Bottom-Tabs (Plan/Einkauf/Rezepte).
// Der Generator ist ein Schritt-Flow: Einstellungen → Entwurf → übernommener Plan.
// Filter werden pro Slot gesetzt (wie in der SPEC beschrieben).
import { useState } from "react";
import {
  Filter,
  ListPos,
  Rezept,
  SlotFilter,
  baueEinkaufsliste,
  generiereEntwurf,
  HAUPTGERICHTE,
  katAktiv,
  katGesamt,
  posLabel,
  wuerfleNeu,
} from "./mockData";
import "./variantA.css";

const FILTER_WERTE: Filter[] = ["egal", "schnell", "mittel", "lang"];

type Tab = "plan" | "einkauf" | "rezepte";
type Phase = "setup" | "entwurf" | "aktiv";

interface ShopItem {
  pos: ListPos;
  checked: boolean;
  gestrichen: boolean;
}

export function VariantA() {
  const [tab, setTab] = useState<Tab>("plan");
  const [phase, setPhase] = useState<Phase>("setup");
  const [slots, setSlots] = useState<SlotFilter[]>([
    { arbeit: "egal", gesamt: "egal" },
    { arbeit: "egal", gesamt: "egal" },
    { arbeit: "schnell", gesamt: "egal" },
    { arbeit: "egal", gesamt: "egal" },
  ]);
  const [haupt, setHaupt] = useState<Rezept[]>([]);
  const [mitFruehstueck, setMitFruehstueck] = useState(true);
  const [fruehstueck, setFruehstueck] = useState<Rezept | null>(null);
  const [gezeigt, setGezeigt] = useState<Set<number>>(new Set());
  const [ersetzeIdx, setErsetzeIdx] = useState<number | null>(null);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [manuellText, setManuellText] = useState("");
  const [offen, setOffen] = useState<string | null>(null);

  const setN = (n: number) => {
    const next = [...slots];
    while (next.length < n) next.push({ arbeit: "egal", gesamt: "egal" });
    setSlots(next.slice(0, Math.max(1, Math.min(7, n))));
  };

  const cycle = (i: number, feld: keyof SlotFilter) => {
    const next = slots.map((s, j) =>
      j === i
        ? { ...s, [feld]: FILTER_WERTE[(FILTER_WERTE.indexOf(s[feld]) + 1) % 4] }
        : s,
    );
    setSlots(next);
  };

  const generieren = () => {
    const e = generiereEntwurf(slots);
    setHaupt(e.haupt);
    setFruehstueck(mitFruehstueck ? e.fruehstueck : null);
    setGezeigt(
      new Set([
        ...e.haupt.map((x) => x.id),
        ...(mitFruehstueck ? [e.fruehstueck.id] : []),
      ]),
    );
    setPhase("entwurf");
  };

  const neuWuerfeln = (idx: number | "fr") => {
    const imPlan = new Set([...haupt.map((x) => x.id), fruehstueck?.id ?? -1]);
    if (idx === "fr") {
      const neu = wuerfleNeu(fruehstueck!, gezeigt, imPlan);
      setFruehstueck(neu);
      setGezeigt(new Set([...gezeigt, neu.id]));
    } else {
      const neu = wuerfleNeu(haupt[idx], gezeigt, imPlan);
      setHaupt(haupt.map((x, i) => (i === idx ? neu : x)));
      setGezeigt(new Set([...gezeigt, neu.id]));
    }
  };

  const uebernehmen = () => {
    const liste = baueEinkaufsliste([...haupt, ...(fruehstueck ? [fruehstueck] : [])]);
    setItems(liste.map((pos) => ({ pos, checked: false, gestrichen: false })));
    setPhase("aktiv");
    setTab("einkauf");
  };

  const toggle = (key: string, feld: "checked" | "gestrichen") =>
    setItems(items.map((it) => (it.pos.key === key ? { ...it, [feld]: !it[feld] } : it)));

  const addManuell = () => {
    if (!manuellText.trim()) return;
    setItems([
      ...items,
      {
        pos: {
          key: `man-${Date.now()}`,
          zutat: manuellText.trim(),
          menge: 0,
          einheit: "",
          kategorie: "Sonstiges",
          anzahl: 1,
          quellen: [],
          manuell: true,
        },
        checked: false,
        gestrichen: false,
      },
    ]);
    setManuellText("");
  };

  return (
    <div className="va">
      <div className="va-content">
        {tab === "plan" && phase === "setup" && (
          <div className="va-page">
            <h1>Neuer Wochenplan</h1>
            <div className="va-card">
              <div className="va-row-between">
                <span>Hauptgerichte</span>
                <span className="va-stepper">
                  <button onClick={() => setN(slots.length - 1)}>−</button>
                  <b>{slots.length}</b>
                  <button onClick={() => setN(slots.length + 1)}>+</button>
                </span>
              </div>
              <label className="va-fr-toggle">
                <input
                  type="checkbox"
                  checked={mitFruehstueck}
                  onChange={(e) => setMitFruehstueck(e.target.checked)}
                />
                + 1 Frühstück (So-Mealprep)
              </label>
            </div>
            <h2>Filter pro Gericht</h2>
            {slots.map((s, i) => (
              <div className="va-card va-slot" key={i}>
                <span className="va-slot-nr">{i + 1}</span>
                <div className="va-slot-filter">
                  <button className={s.arbeit !== "egal" ? "on" : ""} onClick={() => cycle(i, "arbeit")}>
                    Arbeit: {s.arbeit}
                  </button>
                  <button className={s.gesamt !== "egal" ? "on" : ""} onClick={() => cycle(i, "gesamt")}>
                    Gesamt: {s.gesamt}
                  </button>
                </div>
              </div>
            ))}
            <button className="va-primary" onClick={generieren}>
              Entwurf generieren
            </button>
          </div>
        )}

        {tab === "plan" && phase === "entwurf" && (
          <div className="va-page">
            <div className="va-row-between">
              <h1>Entwurf</h1>
              <button className="va-link" onClick={() => setPhase("setup")}>
                ← Einstellungen
              </button>
            </div>
            {fruehstueck && (
              <EntwurfCard rz={fruehstueck} label="Frühstück" onDice={() => neuWuerfeln("fr")} />
            )}
            {haupt.map((rz, i) => (
              <EntwurfCard
                key={rz.id}
                rz={rz}
                label={`Gericht ${i + 1}`}
                filter={slots[i]}
                onDice={() => neuWuerfeln(i)}
                onErsetzen={() => setErsetzeIdx(i)}
              />
            ))}
            <button className="va-primary" onClick={uebernehmen}>
              Plan übernehmen · Einkaufsliste erstellen
            </button>
            <div className="va-hint center">Übernehmen zählt die Gerichte als gekocht (Rotation).</div>
          </div>
        )}

        {tab === "plan" && phase === "aktiv" && (
          <div className="va-page">
            <h1>Plan dieser Woche</h1>
            {fruehstueck && (
              <div className="va-card va-done-card">
                <b>🌅 {fruehstueck.name}</b>
                <span className="va-hint">Frühstück Mo–Mi · So vorbereiten</span>
              </div>
            )}
            {haupt.map((rz) => (
              <div className="va-card va-done-card" key={rz.id}>
                <b>{rz.name}</b>
                <span className="va-hint">
                  {rz.aktivMin} min Arbeit · {rz.gesamtMin} min gesamt · {rz.portionen} Portionen
                </span>
              </div>
            ))}
            <button className="va-secondary" onClick={() => setPhase("setup")}>
              Neu planen (ersetzt diesen Plan)
            </button>
          </div>
        )}

        {tab === "einkauf" && (
          <div className="va-page">
            <h1>Einkaufsliste</h1>
            {items.length === 0 ? (
              <div className="va-empty">
                Noch keine Liste — zuerst im Tab „Plan“ einen Wochenplan übernehmen.
              </div>
            ) : (
              <>
                {["Obst & Gemüse", "Kühlregal", "Vorrat", "Sonstiges"].map((kat) => {
                  const inKat = items.filter(
                    (it) => it.pos.kategorie === kat && !it.checked,
                  );
                  if (inKat.length === 0) return null;
                  return (
                    <div key={kat}>
                      <h2>{kat}</h2>
                      {inKat.map((it) => (
                        <div
                          className={"va-shop-row" + (it.gestrichen ? " struck" : "")}
                          key={it.pos.key}
                        >
                          <button className="va-check" onClick={() => toggle(it.pos.key, "checked")} />
                          <div className="va-shop-main" onClick={() => setOffen(offen === it.pos.key ? null : it.pos.key)}>
                            <span>
                              <b>{it.pos.zutat}</b>
                              {!it.pos.manuell && <span className="va-menge"> {posLabel(it.pos)}</span>}
                            </span>
                            {offen === it.pos.key && it.pos.quellen.length > 0 && (
                              <span className="va-quellen">aus: {it.pos.quellen.join(", ")}</span>
                            )}
                          </div>
                          <button className="va-strike" onClick={() => toggle(it.pos.key, "gestrichen")}
                            title="haben wir noch daheim">
                            {it.gestrichen ? "↩" : "✕"}
                          </button>
                        </div>
                      ))}
                    </div>
                  );
                })}
                <div className="va-manuell">
                  <input
                    placeholder="Eintrag hinzufügen (z. B. Klopapier)"
                    value={manuellText}
                    onChange={(e) => setManuellText(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && addManuell()}
                  />
                  <button onClick={addManuell}>+</button>
                </div>
                {items.some((it) => it.checked) && (
                  <>
                    <h2>Im Wagen ({items.filter((it) => it.checked).length})</h2>
                    {items
                      .filter((it) => it.checked)
                      .map((it) => (
                        <div className="va-shop-row done" key={it.pos.key}>
                          <button className="va-check on" onClick={() => toggle(it.pos.key, "checked")}>✓</button>
                          <div className="va-shop-main">
                            <span>
                              {it.pos.zutat}
                              {!it.pos.manuell && <span className="va-menge"> {posLabel(it.pos)}</span>}
                            </span>
                          </div>
                        </div>
                      ))}
                  </>
                )}
              </>
            )}
          </div>
        )}

        {tab === "rezepte" && (
          <div className="va-page">
            <h1>Rezepte</h1>
            <div className="va-empty">Rezeptliste & Editor → eigenes Ticket (WF-006).</div>
          </div>
        )}
      </div>

      {ersetzeIdx !== null && (
        <div className="va-overlay" onClick={() => setErsetzeIdx(null)}>
          <div className="va-sheet" onClick={(e) => e.stopPropagation()}>
            <h2>Gericht {ersetzeIdx + 1} ersetzen</h2>
            {HAUPTGERICHTE.filter((x) => !haupt.some((h) => h.id === x.id)).map((rz) => (
              <button
                key={rz.id}
                className="va-pick"
                onClick={() => {
                  setHaupt(haupt.map((x, i) => (i === ersetzeIdx ? rz : x)));
                  setGezeigt(new Set([...gezeigt, rz.id]));
                  setErsetzeIdx(null);
                }}
              >
                <b>{rz.name}</b>
                <span className="va-hint">
                  {rz.aktivMin} min Arbeit · {rz.gesamtMin} min gesamt
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      <nav className="va-tabs">
        <button className={tab === "plan" ? "on" : ""} onClick={() => setTab("plan")}>
          📋<span>Plan</span>
        </button>
        <button className={tab === "einkauf" ? "on" : ""} onClick={() => setTab("einkauf")}>
          🛒<span>Einkauf</span>
        </button>
        <button className={tab === "rezepte" ? "on" : ""} onClick={() => setTab("rezepte")}>
          📖<span>Rezepte</span>
        </button>
      </nav>
    </div>
  );
}

function EntwurfCard(props: {
  rz: Rezept;
  label: string;
  filter?: SlotFilter;
  onDice: () => void;
  onErsetzen?: () => void;
}) {
  const { rz, label, filter, onDice, onErsetzen } = props;
  return (
    <div className="va-card va-entwurf">
      <div className="va-entwurf-head">
        <span className="va-tag">
          {label}
          {filter && (filter.arbeit !== "egal" || filter.gesamt !== "egal") && (
            <em>
              {" "}
              · {filter.arbeit !== "egal" ? `Arbeit ${filter.arbeit}` : ""}
              {filter.arbeit !== "egal" && filter.gesamt !== "egal" ? ", " : ""}
              {filter.gesamt !== "egal" ? `Gesamt ${filter.gesamt}` : ""}
            </em>
          )}
        </span>
        <div className="va-entwurf-actions">
          <button onClick={onDice} title="Neu würfeln">🎲</button>
          {onErsetzen && <button onClick={onErsetzen} title="Manuell ersetzen">✏️</button>}
        </div>
      </div>
      <b className="va-rz-name">{rz.name}</b>
      <div className="va-badges">
        <span className={"va-badge " + katAktiv(rz.aktivMin)}>⚒ {rz.aktivMin} min</span>
        <span className={"va-badge " + katGesamt(rz.gesamtMin)}>⏱ {rz.gesamtMin} min</span>
        <span className="va-badge neutral">{rz.portionen} Port.</span>
      </div>
    </div>
  );
}
