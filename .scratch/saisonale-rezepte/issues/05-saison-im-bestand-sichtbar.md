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

**Status:** ready-for-agent

- [ ] Rezeptliste, Entwurfs-Karte und Plan-Karte nennen die Saisons des Rezepts
- [ ] In der Ersetzen-Liste ist eine inaktive Saison gedämpft und die Zeile abgeblendet, aber wählbar
- [ ] Die Ersetzen-Liste sortiert nicht um und filtert nichts weg
- [ ] Der Entwurfs-Hinweis nennt die Zahl der Außer-Saison-Rezepte, wenn es sie gab, und sonst wie bisher die Pool-Größe
- [ ] Ein Rezept ohne Saison sieht überall aus wie heute
- [ ] `npm run typecheck` und `npm test` laufen durch; am laufenden Server geprüft: Liste, Entwurf, Plan, Ersetzen-Liste

## Comments
