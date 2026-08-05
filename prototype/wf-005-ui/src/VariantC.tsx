// Variante C — „Einkauf zuerst“: Die Einkaufsliste ist der Startscreen
// (Supermarkt-Modus: ganze Zeile = Tap-Fläche, dunkel, dicht). Der Plan liegt
// hinter einer Segment-Control, der Generator ist ein Fullscreen-Takeover.
import { useState } from "react";
import {
  Filter,
  ListPos,
  Rezept,
  SlotFilter,
  baueEinkaufsliste,
  generiereEntwurf,
  KATEGORIEN,
  katAktiv,
  katGesamt,
  posLabel,
  wuerfleNeu,
} from "./mockData";
import "./variantC.css";

const FILTER_WERTE: Filter[] = ["egal", "schnell", "mittel", "lang"];

interface ShopItem {
  pos: ListPos;
  checked: boolean;
  gestrichen: boolean;
}

export function VariantC() {
  const [seite, setSeite] = useState<"einkauf" | "plan">("einkauf");
  const [generator, setGenerator] = useState(false);
  const [slots, setSlots] = useState<SlotFilter[]>([
    { arbeit: "egal", gesamt: "egal" },
    { arbeit: "egal", gesamt: "egal" },
    { arbeit: "schnell", gesamt: "egal" },
    { arbeit: "egal", gesamt: "egal" },
  ]);
  const [haupt, setHaupt] = useState<Rezept[]>([]);
  const [fruehstueck, setFruehstueck] = useState<Rezept | null>(null);
  const [gezeigt, setGezeigt] = useState<Set<number>>(new Set());
  const [entwurfDa, setEntwurfDa] = useState(false);
  const [plan, setPlan] = useState<Rezept[]>([]);
  const [items, setItems] = useState<ShopItem[]>([]);
  const [menuKey, setMenuKey] = useState<string | null>(null);
  const [manuellText, setManuellText] = useState("");

  const setN = (n: number) => {
    const next = [...slots];
    while (next.length < n) next.push({ arbeit: "egal", gesamt: "egal" });
    setSlots(next.slice(0, Math.max(1, Math.min(7, n))));
  };

  const cycle = (i: number, feld: keyof SlotFilter) =>
    setSlots(
      slots.map((s, j) =>
        j === i
          ? { ...s, [feld]: FILTER_WERTE[(FILTER_WERTE.indexOf(s[feld]) + 1) % 4] }
          : s,
      ),
    );

  const generieren = () => {
    const e = generiereEntwurf(slots);
    setHaupt(e.haupt);
    setFruehstueck(e.fruehstueck);
    setGezeigt(new Set([...e.haupt.map((x) => x.id), e.fruehstueck.id]));
    setEntwurfDa(true);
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
    const alle = [...haupt, fruehstueck!];
    setPlan(alle);
    setItems(
      baueEinkaufsliste(alle).map((pos) => ({ pos, checked: false, gestrichen: false })),
    );
    setGenerator(false);
    setEntwurfDa(false);
    setSeite("einkauf");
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
    <div className="vc">
      <div className="vc-top">
        <div className="vc-seg">
          <button className={seite === "einkauf" ? "on" : ""} onClick={() => setSeite("einkauf")}>
            🛒 Einkauf
          </button>
          <button className={seite === "plan" ? "on" : ""} onClick={() => setSeite("plan")}>
            📋 Plan
          </button>
        </div>
      </div>

      {seite === "einkauf" && (
        <div className="vc-scroll">
          {items.length === 0 ? (
            <div className="vc-empty">
              <p>Keine Einkaufsliste.</p>
              <button className="vc-primary" onClick={() => setSeite("plan")}>
                Zum Plan →
              </button>
            </div>
          ) : (
            <>
              <div className="vc-status">
                <b>
                  {erledigt} / {relevant.length}
                </b>{" "}
                im Wagen
                <button className="vc-print" onClick={() => window.print()} title="Drucken">
                  🖨
                </button>
              </div>
              {KATEGORIEN.map((kat) => {
                const inKat = items.filter((it) => it.pos.kategorie === kat);
                if (inKat.length === 0) return null;
                return (
                  <section key={kat}>
                    <div className="vc-kat">{kat}</div>
                    {inKat.map((it) => (
                      <div key={it.pos.key}>
                        <div
                          className={
                            "vc-row" +
                            (it.checked ? " done" : "") +
                            (it.gestrichen ? " struck" : "")
                          }
                          onClick={() => toggle(it.pos.key, "checked")}
                        >
                          <span className="vc-box">{it.checked ? "✓" : ""}</span>
                          <span className="vc-row-txt">
                            {it.pos.zutat}
                            {!it.pos.manuell && <em>{posLabel(it.pos)}</em>}
                          </span>
                          <button
                            className="vc-more"
                            onClick={(e) => {
                              e.stopPropagation();
                              setMenuKey(menuKey === it.pos.key ? null : it.pos.key);
                            }}
                          >
                            ⋯
                          </button>
                        </div>
                        {menuKey === it.pos.key && (
                          <div className="vc-row-menu">
                            <button
                              onClick={() => {
                                toggle(it.pos.key, "gestrichen");
                                setMenuKey(null);
                              }}
                            >
                              {it.gestrichen ? "↩ doch kaufen" : "✕ haben wir daheim"}
                            </button>
                            {it.pos.quellen.length > 0 && (
                              <span className="vc-quellen">aus: {it.pos.quellen.join(", ")}</span>
                            )}
                          </div>
                        )}
                      </div>
                    ))}
                  </section>
                );
              })}
              <div className="vc-manuell">
                <input
                  placeholder="+ Eintrag (z. B. Klopapier)"
                  value={manuellText}
                  onChange={(e) => setManuellText(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && addManuell()}
                />
              </div>
            </>
          )}
        </div>
      )}

      {seite === "plan" && (
        <div className="vc-scroll">
          {plan.length === 0 ? (
            <div className="vc-empty">
              <p>Noch kein Plan für diese Woche.</p>
              <button className="vc-primary" onClick={() => setGenerator(true)}>
                Plan generieren 🎲
              </button>
            </div>
          ) : (
            <>
              <div className="vc-status">
                KW 32
                <button className="vc-print" onClick={() => setGenerator(true)} title="neu planen">
                  ↻
                </button>
              </div>
              {plan.map((rz) => (
                <div className="vc-plan-row" key={rz.id}>
                  <span className="vc-plan-name">
                    {rz.typ === "fruehstueck" ? "🌅 " : ""}
                    {rz.name}
                  </span>
                  <span className={"vc-zeit " + katAktiv(rz.aktivMin)}>
                    {rz.aktivMin}′ / {rz.gesamtMin}′
                  </span>
                </div>
              ))}
              <div className="vc-hint">
                Zeiten: aktive Arbeit / gesamt. Kein Tag zugeordnet — ihr entscheidet spontan.
              </div>
            </>
          )}
        </div>
      )}

      {generator && (
        <div className="vc-gen">
          <div className="vc-gen-head">
            <button className="vc-gen-close" onClick={() => setGenerator(false)}>
              ✕
            </button>
            <h1>Neuer Plan</h1>
          </div>
          <div className="vc-gen-body">
            <div className="vc-gen-n">
              <button onClick={() => setN(slots.length - 1)}>−</button>
              <div className="vc-gen-n-mid">
                <b>{slots.length}</b>
                <span>Hauptgerichte + 1 Frühstück</span>
              </div>
              <button onClick={() => setN(slots.length + 1)}>+</button>
            </div>
            <div className="vc-gen-slots">
              {slots.map((s, i) => (
                <div className="vc-gen-slot" key={i}>
                  <span>#{i + 1}</span>
                  <button className={s.arbeit !== "egal" ? "on" : ""} onClick={() => cycle(i, "arbeit")}>
                    ⚒ {s.arbeit}
                  </button>
                  <button className={s.gesamt !== "egal" ? "on" : ""} onClick={() => cycle(i, "gesamt")}>
                    ⏱ {s.gesamt}
                  </button>
                </div>
              ))}
            </div>
            {!entwurfDa ? (
              <button className="vc-primary big" onClick={generieren}>
                Würfeln 🎲
              </button>
            ) : (
              <>
                <div className="vc-gen-draft">
                  <div className="vc-gen-draft-row" onClick={() => neuWuerfeln("fr")}>
                    <span>🌅 {fruehstueck!.name}</span>
                    <span className="vc-dice">🎲</span>
                  </div>
                  {haupt.map((rz, i) => (
                    <div className="vc-gen-draft-row" key={rz.id} onClick={() => neuWuerfeln(i)}>
                      <span>
                        {rz.name}{" "}
                        <em className={katGesamt(rz.gesamtMin)}>
                          {rz.aktivMin}′/{rz.gesamtMin}′
                        </em>
                      </span>
                      <span className="vc-dice">🎲</span>
                    </div>
                  ))}
                </div>
                <div className="vc-hint center">Zeile antippen = neu würfeln</div>
                <button className="vc-primary big" onClick={uebernehmen}>
                  Übernehmen → Einkaufsliste
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
