# 05 — Die Saison im Bestand sichtbar machen

**Was zu bauen ist:** Die Markierung überall, wo ein Rezept auftaucht — damit der
Boost sich erklärt, statt nach Glück auszusehen (SPEC „Saison > Oberfläche").

- **Der Saison-Name steht an der Zeile bzw. Karte:** in der Rezeptliste, auf der
  Entwurfs-Karte und auf der Karte des übernommenen Plans. Ein Rezept mit
  mehreren Saisons nennt sie alle.
- **In der Ersetzen-Liste** (die Auswahl hinter ☰ auf der Entwurfs-Karte) steht
  der Name einer **inaktiven** Saison gedämpft und die Zeile ist abgeblendet —
  aber voll wählbar, eine flache Liste in normaler Reihenfolge, ohne Umsortieren.
  Ohne diese Kennzeichnung sähe der Unterschied zwischen Würfel und Handauswahl
  wie ein Fehler aus.
- **Der Entwurfs-Hinweis nennt die Saison:** heute sagt er „der Pool ist kleiner
  als der Plan" (`PlanPage.tsx`) und macht damit allein die Pool-Größe
  verantwortlich. Sobald Rezepte als außer Saison verworfen wurden, nennt er
  deren Zahl — „… gab es kein Rezept mehr — 5 Rezepte sind außer Saison". Die
  Zahl liefert Ticket 04.

Ein Frühstücks-Rezept kann eine Saison tragen; sie ist dort **reine Anzeige** und
wirkt im Würfel nicht.

**Blocked by:** Ticket 04 (für die Zahl im Hinweis), Ticket 02 (für die Menge je Rezept).

**Status:** done

- [x] Rezeptliste, Entwurfs-Karte und Plan-Karte nennen die Saisons des Rezepts
- [x] In der Ersetzen-Liste ist eine inaktive Saison gedämpft und die Zeile abgeblendet, aber wählbar
- [x] Die Ersetzen-Liste sortiert nicht um und filtert nichts weg
- [x] Der Entwurfs-Hinweis nennt die Zahl der Außer-Saison-Rezepte, wenn es sie gab, und sonst wie bisher die Pool-Größe
- [x] Ein Rezept ohne Saison sieht überall aus wie heute
- [x] `npm run typecheck` und `npm test` laufen durch; am laufenden Server geprüft: Liste, Entwurf, Plan, Ersetzen-Liste

## Comments

**2026-08-23 — umgesetzt.** Die Markierung steht in `web/src/SeasonBadges.tsx`,
der Hinweis-Text in `draftHint()` in `api.ts`, geprüft von vier Tests in
`web/src/api.test.ts` (161 gesamt).

Entscheidungen, die das Ticket offen gelassen hatte:

- **Eine Komponente für alle vier Orte.** Rezeptliste, Entwurfs-Karte,
  Plan-Karte und Ersetzen-Zeile nennen die Saison mit derselben
  `SeasonBadges` — die drei letzten, weil sie alle aus `Dish` in `PlanPage.tsx`
  gebaut sind. Sie liegt in ihrer eigenen Datei, nicht in `PlanPage.tsx`: die
  Rezeptliste sollte für ein Merkmal nicht von der Plan-Seite abhängen.
- **Gedämpft heißt überall gedämpft.** Eine inaktive Saison steht in `--chip`
  und `--muted` statt in der Saison-Farbe, nicht nur in der Ersetzen-Liste. In
  ihr ist es der Grund, warum der Würfel das Gericht nicht angeboten hat; auf
  einer Plan-Karte ein Schalter, der seit Wochenbeginn umgelegt wurde — beide
  Male dieselbe Tatsache.
- **Abgeblendet wird nur bei Hauptgerichten.** Die Zeile eines Frühstücks-Rezepts
  bleibt voll, auch wenn seine Saison aus ist: dort wirkt die Saison nicht, und
  eine abgeblendete Zeile würde eine Regel behaupten, die für den Pool nicht
  gilt. Der Grund für das Abblenden ist der Unterschied zwischen Würfel und
  Handauswahl — beim Frühstück gibt es keinen.
- **Der Hinweis ist eine getestete Funktion.** `draftHint(missing, outOfSeason)`
  steht neben `appliedFrom()` in `api.ts` — zwei leicht zu verwechselnde Zahlen
  und ein Wortlaut, den die SPEC zitiert, gehören festgenagelt und nicht in ein
  JSX-Fragment.

Am laufenden Server geprüft (Handy, hell): die Liste nennt `Kürbissaison` in der
Saison-Farbe und `Paradeisersaison` gedämpft; die Plan-Karten von letzter Woche
tragen ihre Saisons mit, `Paradeisersaison` inzwischen gedämpft; der Entwurf mit
vier Hauptgerichten sagt „Für 3 Gerichte gab es kein Rezept mehr — 3 Rezepte
sind außer Saison."; die Ersetzen-Liste blendet die drei Außer-Saison-Zeilen ab,
sortiert nicht um, filtert nichts weg, und `Tomatensugo` daraus gewählt landet
auf der Karte. Das Frühstück wurde trotz ausgeschalteter Erdbeersaison gezogen.
