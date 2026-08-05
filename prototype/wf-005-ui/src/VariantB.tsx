// Variante B — „Eine Seite“: Plan und Einkaufsliste auf einem Scroll-Screen,
// keine Tabs. Der Generator öffnet als Bottom-Sheet; die Eingabe ist eine
// Verteilung („4 Gerichte, davon 2 schnelle“) statt Filtern pro Slot.
import { useState } from "react";
import {
  ListPos,
  Rezept,
  baueEinkaufsliste,
  generiereEntwurf,
  katAktiv,
  katGesamt,
  posLabel,
  wuerfleNeu,
} from "./mockData";
import "./variantB.css";

interface ShopItem {
  pos: ListPos;
  checked: boolean;
  gestrichen: boolean;
}

export function VariantB() {
  const [sheet, setSheet] = useState(false);
  const [n, setNRaw] = useState(4);
  const [schnelle, setSchnelle] = useState(2);
  const [haupt, setHaupt] = useState<Rezept[]>([]);
  const [fruehstueck, setFruehstueck] = useState<Rezept | null>(null);
  const [gezeigt, setGezeigt] = useState<Set<number>>(new Set());
  const [uebernommen, setUebernommen] = useState(false);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [manuellText, setManuellText] = useState("");
  const [offen, setOffen] = useState<string | null>(null);

  const setN = (v: number) => {
    const nn = Math.max(1, Math.min(7, v));
    setNRaw(nn);
    setSchnelle(Math.min(schnelle, nn));
  };

  const generieren = () => {
    const filter = Array.from({ length: n }, (_, i) =>
      i < schnelle
        ? { arbeit: "schnell" as const, gesamt: "schnell" as const }
        : { arbeit: "egal" as const, gesamt: "egal" as const },
    );
    const e = generiereEntwurf(filter);
    setHaupt(e.haupt);
    setFruehstueck(e.fruehstueck);
    setGezeigt(new Set([...e.haupt.map((x) => x.id), e.fruehstueck.id]));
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
    const liste = baueEinkaufsliste([...haupt, fruehstueck!]);
    setItems(liste.map((pos) => ({ pos, checked: false, gestrichen: false })));
    setUebernommen(true);
    setSheet(false);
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

  const relevant = items.filter((it) => !it.gestrichen);
  const erledigt = relevant.filter((it) => it.checked).length;

  return (
    <div className="vb">
      <div className="vb-scroll">
        <header className="vb-head">
          <div>
            <h1>Diese Woche</h1>
            <span className="vb-sub">KW 32 · 3.–9. August</span>
          </div>
          <button className="vb-new" onClick={() => setSheet(true)}>
            {uebernommen ? "↻ Neu" : "+ Plan"}
          </button>
        </header>

        {!uebernommen ? (
          <div className="vb-hero">
            <span className="vb-hero-emoji">🍳</span>
            <p>Noch kein Plan für diese Woche.</p>
            <button className="vb-primary" onClick={() => setSheet(true)}>
              Plan erstellen
            </button>
          </div>
        ) : (
          <section className="vb-plan">
            <div className="vb-dish vb-fr">
              <span className="vb-dish-emoji">🌅</span>
              <div className="vb-dish-txt">
                <b>{fruehstueck!.name}</b>
                <small>Frühstück Mo–Mi · So vorbereiten</small>
              </div>
            </div>
            {haupt.map((rz) => (
              <div className="vb-dish" key={rz.id}>
                <span className={"vb-dot " + katAktiv(rz.aktivMin)} />
                <div className="vb-dish-txt">
                  <b>{rz.name}</b>
                  <small>
                    {rz.aktivMin} min Arbeit · {rz.gesamtMin} min gesamt
                  </small>
                </div>
              </div>
            ))}
          </section>
        )}

        {uebernommen && (
          <section className="vb-shop">
            <div className="vb-shop-head">
              <h2>Einkaufsliste</h2>
              <span className="vb-progress-txt">
                {erledigt}/{relevant.length}
              </span>
            </div>
            <div className="vb-progress">
              <div
                className="vb-progress-fill"
                style={{ width: relevant.length ? `${(erledigt / relevant.length) * 100}%` : 0 }}
              />
            </div>
            {items
              .slice()
              .sort((a, b) => Number(a.checked) - Number(b.checked))
              .map((it) => (
                <div
                  key={it.pos.key}
                  className={
                    "vb-item" +
                    (it.checked ? " done" : "") +
                    (it.gestrichen ? " struck" : "")
                  }
                >
                  <button
                    className={"vb-check" + (it.checked ? " on" : "")}
                    onClick={() => toggle(it.pos.key, "checked")}
                  >
                    {it.checked ? "✓" : ""}
                  </button>
                  <div
                    className="vb-item-txt"
                    onClick={() => setOffen(offen === it.pos.key ? null : it.pos.key)}
                  >
                    <span>
                      {it.pos.zutat}
                      {!it.pos.manuell && <em> {posLabel(it.pos)}</em>}
                    </span>
                    {offen === it.pos.key && it.pos.quellen.length > 0 && (
                      <small>aus: {it.pos.quellen.join(", ")}</small>
                    )}
                  </div>
                  <button
                    className="vb-strike"
                    onClick={() => toggle(it.pos.key, "gestrichen")}
                    title="haben wir noch daheim"
                  >
                    {it.gestrichen ? "↩" : "✕"}
                  </button>
                </div>
              ))}
            <div className="vb-manuell">
              <input
                placeholder="+ Eintrag (z. B. Klopapier)"
                value={manuellText}
                onChange={(e) => setManuellText(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addManuell()}
              />
            </div>
          </section>
        )}

        <footer className="vb-footer">Rezepte verwalten → WF-006</footer>
      </div>

      {sheet && (
        <div className="vb-overlay" onClick={() => setSheet(false)}>
          <div className="vb-sheet" onClick={(e) => e.stopPropagation()}>
            <div className="vb-grip" />
            <h2>Neuer Plan</h2>
            <div className="vb-sheet-row">
              <span>Hauptgerichte</span>
              <span className="vb-stepper">
                <button onClick={() => setN(n - 1)}>−</button>
                <b>{n}</b>
                <button onClick={() => setN(n + 1)}>+</button>
              </span>
            </div>
            <div className="vb-sheet-row">
              <span>
                davon schnelle <small>(≤ 25 min Arbeit)</small>
              </span>
              <span className="vb-stepper">
                <button onClick={() => setSchnelle(Math.max(0, schnelle - 1))}>−</button>
                <b>{schnelle}</b>
                <button onClick={() => setSchnelle(Math.min(n, schnelle + 1))}>+</button>
              </span>
            </div>
            <div className="vb-sheet-hint">+ 1 Frühstück fürs So-Mealprep, automatisch</div>

            {haupt.length === 0 ? (
              <button className="vb-primary" onClick={generieren}>
                Würfeln 🎲
              </button>
            ) : (
              <>
                <div className="vb-draft">
                  <div className="vb-draft-row">
                    <span className="vb-draft-name">🌅 {fruehstueck!.name}</span>
                    <button onClick={() => neuWuerfeln("fr")}>🎲</button>
                  </div>
                  {haupt.map((rz, i) => (
                    <div className="vb-draft-row" key={rz.id}>
                      <span className="vb-draft-name">
                        {rz.name}
                        <small>
                          {" "}
                          {rz.aktivMin}/{rz.gesamtMin} min
                        </small>
                      </span>
                      <button onClick={() => neuWuerfeln(i)}>🎲</button>
                    </div>
                  ))}
                </div>
                <div className="vb-sheet-actions">
                  <button className="vb-secondary" onClick={generieren}>
                    Alle neu
                  </button>
                  <button className="vb-primary grow" onClick={uebernehmen}>
                    Übernehmen ✓
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
