// Mock-Daten und Mini-Logik für den UI-Prototyp. Keine echte Rotation —
// nur genug Verhalten, damit sich der Flow echt anfühlt.

export type ZeitKat = "schnell" | "mittel" | "lang";
export type Filter = ZeitKat | "egal";

export interface ZutatPos {
  zutat: string;
  menge: number;
  einheit: string;
  kategorie: string; // Supermarkt-Kategorie
}

export interface Rezept {
  id: number;
  name: string;
  typ: "hauptgericht" | "fruehstueck";
  portionen: number;
  aktivMin: number;
  gesamtMin: number;
  zutaten: ZutatPos[];
}

export function katAktiv(min: number): ZeitKat {
  return min <= 25 ? "schnell" : min <= 45 ? "mittel" : "lang";
}
export function katGesamt(min: number): ZeitKat {
  return min <= 30 ? "schnell" : min <= 60 ? "mittel" : "lang";
}

const G = "Obst & Gemüse";
const K = "Kühlregal";
const V = "Vorrat";

let nextId = 1;
function r(
  name: string,
  typ: Rezept["typ"],
  portionen: number,
  aktivMin: number,
  gesamtMin: number,
  zutaten: [string, number, string, string][],
): Rezept {
  return {
    id: nextId++,
    name,
    typ,
    portionen,
    aktivMin,
    gesamtMin,
    zutaten: zutaten.map(([zutat, menge, einheit, kategorie]) => ({
      zutat,
      menge,
      einheit,
      kategorie,
    })),
  };
}

export const REZEPTE: Rezept[] = [
  r("Spaghetti Bolognese", "hauptgericht", 4, 25, 55, [
    ["Spaghetti", 500, "g", V],
    ["Rinderfaschiertes", 400, "g", K],
    ["Tomaten", 1, "Dose", V],
    ["Zwiebel", 2, "Stück", G],
    ["Knoblauch", 2, "Stück", G],
    ["Karotte", 2, "Stück", G],
  ]),
  r("Kichererbsen-Curry", "hauptgericht", 4, 20, 30, [
    ["Kichererbsen", 2, "Dose", V],
    ["Kokosmilch", 1, "Dose", V],
    ["Tomaten", 1, "Dose", V],
    ["Zwiebel", 1, "Stück", G],
    ["Reis", 300, "g", V],
    ["Spinat", 150, "g", G],
  ]),
  r("Lachs mit Ofengemüse", "hauptgericht", 2, 15, 45, [
    ["Lachsfilet", 2, "Stück", K],
    ["Süßkartoffel", 2, "Stück", G],
    ["Brokkoli", 1, "Stück", G],
    ["Zitrone", 1, "Stück", G],
  ]),
  r("Kürbisrisotto", "hauptgericht", 4, 40, 50, [
    ["Risottoreis", 350, "g", V],
    ["Hokkaido-Kürbis", 1, "Stück", G],
    ["Zwiebel", 1, "Stück", G],
    ["Parmesan", 80, "g", K],
    ["Weißwein", 100, "ml", V],
  ]),
  r("Chili sin Carne", "hauptgericht", 6, 25, 60, [
    ["Kidneybohnen", 2, "Dose", V],
    ["Mais", 1, "Dose", V],
    ["Tomaten", 2, "Dose", V],
    ["Zwiebel", 2, "Stück", G],
    ["Paprika", 2, "Stück", G],
    ["Sauerrahm", 1, "Becher", K],
  ]),
  r("Pad Thai", "hauptgericht", 2, 30, 35, [
    ["Reisnudeln", 250, "g", V],
    ["Tofu", 200, "g", K],
    ["Erdnüsse", 50, "g", V],
    ["Limette", 1, "Stück", G],
    ["Sojasprossen", 150, "g", G],
    ["Ei", 2, "Stück", K],
  ]),
  r("Linsensuppe", "hauptgericht", 4, 20, 45, [
    ["Berglinsen", 300, "g", V],
    ["Karotte", 3, "Stück", G],
    ["Sellerie", 1, "Stück", G],
    ["Zwiebel", 1, "Stück", G],
    ["Frankfurter", 4, "Stück", K],
  ]),
  r("Gemüselasagne", "hauptgericht", 4, 50, 90, [
    ["Lasagneblätter", 1, "Packung", V],
    ["Zucchini", 2, "Stück", G],
    ["Melanzani", 1, "Stück", G],
    ["Tomaten", 2, "Dose", V],
    ["Mozzarella", 2, "Packung", K],
    ["Milch", 500, "ml", K],
  ]),
  r("Shakshuka", "hauptgericht", 2, 15, 30, [
    ["Ei", 4, "Stück", K],
    ["Tomaten", 1, "Dose", V],
    ["Paprika", 2, "Stück", G],
    ["Zwiebel", 1, "Stück", G],
    ["Feta", 100, "g", K],
    ["Fladenbrot", 2, "Stück", V],
  ]),
  r("Halloumi-Wraps", "hauptgericht", 2, 20, 20, [
    ["Tortilla-Wraps", 1, "Packung", V],
    ["Halloumi", 2, "Packung", K],
    ["Paprika", 1, "Stück", G],
    ["Rotkraut", 200, "g", G],
    ["Joghurt", 1, "Becher", K],
  ]),
  r("Chia-Pudding mit Beeren", "fruehstueck", 6, 10, 10, [
    ["Chiasamen", 120, "g", V],
    ["Hafermilch", 800, "ml", V],
    ["Tiefkühl-Beeren", 300, "g", K],
    ["Ahornsirup", 3, "EL", V],
  ]),
  r("Overnight Oats", "fruehstueck", 6, 10, 10, [
    ["Haferflocken", 300, "g", V],
    ["Milch", 600, "ml", K],
    ["Apfel", 3, "Stück", G],
    ["Zimt", 1, "Prise", V],
  ]),
  r("Bircher Müsli", "fruehstueck", 6, 15, 15, [
    ["Haferflocken", 250, "g", V],
    ["Joghurt", 2, "Becher", K],
    ["Apfel", 2, "Stück", G],
    ["Walnüsse", 60, "g", V],
    ["Rosinen", 50, "g", V],
  ]),
];

export const HAUPTGERICHTE = REZEPTE.filter((x) => x.typ === "hauptgericht");
export const FRUEHSTUECKE = REZEPTE.filter((x) => x.typ === "fruehstueck");

// ---- Generator (vereinfachter gewichteter Zufall) ----

export interface SlotFilter {
  arbeit: Filter;
  gesamt: Filter;
}

function passt(rz: Rezept, f: SlotFilter): boolean {
  if (f.arbeit !== "egal" && katAktiv(rz.aktivMin) !== f.arbeit) return false;
  if (f.gesamt !== "egal" && katGesamt(rz.gesamtMin) !== f.gesamt) return false;
  return true;
}

function zieh(pool: Rezept[], ausgeschlossen: Set<number>): Rezept | null {
  const kandidaten = pool.filter((x) => !ausgeschlossen.has(x.id));
  if (kandidaten.length === 0) return null;
  return kandidaten[Math.floor(Math.random() * kandidaten.length)];
}

export function generiereEntwurf(filter: SlotFilter[]): {
  haupt: Rezept[];
  fruehstueck: Rezept;
} {
  const belegt = new Set<number>();
  const haupt: Rezept[] = [];
  for (const f of filter) {
    const gefiltert = HAUPTGERICHTE.filter((x) => passt(x, f));
    // Fallback laut SPEC: wenn Filter nichts hergeben, egal-Pool nehmen
    const rz = zieh(gefiltert.length ? gefiltert : HAUPTGERICHTE, belegt);
    if (rz) {
      belegt.add(rz.id);
      haupt.push(rz);
    }
  }
  const fr = zieh(FRUEHSTUECKE, new Set())!;
  return { haupt, fruehstueck: fr };
}

export function wuerfleNeu(
  aktuell: Rezept,
  schonGezeigt: Set<number>,
  imPlan: Set<number>,
): Rezept {
  const pool =
    aktuell.typ === "hauptgericht" ? HAUPTGERICHTE : FRUEHSTUECKE;
  const tabu = new Set([...schonGezeigt, ...imPlan]);
  return zieh(pool, tabu) ?? zieh(pool, imPlan) ?? aktuell;
}

// ---- Einkaufsliste ----

export interface ListPos {
  key: string;
  zutat: string;
  menge: number;
  einheit: string;
  kategorie: string;
  anzahl: number; // Multiplikator ("2× 200 g")
  quellen: string[]; // Rezeptnamen
  manuell?: boolean;
}

export function baueEinkaufsliste(rezepte: Rezept[]): ListPos[] {
  const map = new Map<string, ListPos>();
  for (const rz of rezepte) {
    for (const z of rz.zutaten) {
      const key = `${z.zutat}|${z.menge}|${z.einheit}`;
      const pos = map.get(key);
      if (pos) {
        pos.anzahl += 1;
        pos.quellen.push(rz.name);
      } else {
        map.set(key, {
          key,
          zutat: z.zutat,
          menge: z.menge,
          einheit: z.einheit,
          kategorie: z.kategorie,
          anzahl: 1,
          quellen: [rz.name],
        });
      }
    }
  }
  return [...map.values()].sort(
    (a, b) =>
      a.kategorie.localeCompare(b.kategorie) || a.zutat.localeCompare(b.zutat),
  );
}

export function posLabel(p: ListPos): string {
  const menge = `${p.menge} ${p.einheit}`;
  return p.anzahl > 1 ? `${p.anzahl}× ${menge}` : menge;
}

export const KATEGORIEN = [G, K, V, "Sonstiges"];
