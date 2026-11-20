# 10 — Rezepte auf der Plan-Seite öffnen den Cookidoo-Link

Status: ready-for-agent

**Beobachtung aus der ersten echten Nutzung (17.08.2026):** Zum Kochen braucht
man das Rezept auf Cookidoo, kommt aber von der Plan-Seite nicht direkt hin.

**Wunsch:** Auf ein Rezept drücken können, und der hinterlegte Cookidoo-Link
öffnet sich — und zwar sobald der Plan übernommen ist und man auf der
Plan-Seite steht.

## Entscheidungen (17.08.2026)

1. **Eigenes Icon-Knopf (`↗`) auf der Karte**, nicht die ganze Karte als Link.
   Die Karte bleibt frei für spätere Interaktionen, und ein Tap auf eine
   Rezeptzeile heißt in den Rezepten schon „Editor öffnen" — dieselbe Geste
   sollte nicht zwei Dinge tun. Optik und Größe wie die Entwurfs-Handles
   (44 px, `.icon-button`).
2. **Neuer Tab** (`target="_blank"`, `rel="noopener noreferrer"`). Die App läuft
   hinter dem Ingress von Home Assistant: im selben Tab weiterzunavigieren gibt
   den Plan und den Ingress-Pfad auf. Am Handy übernimmt so die Cookidoo-App.
3. **Kein Knopf ohne Link.** Das Feld ist laut SPEC optional; sein Fehlen ist
   der Hinweis, dass der Link fehlt, und ein toter Knopf auf jeder zweiten
   Karte ist schlechter.
4. **Nur der übernommene Plan**, nicht der Entwurf. Der Entwurf verhandelt einen
   Vorschlag (🎲 / ☰), der Plan wird gekocht; ein drittes Icon würde die
   Entwurfs-Karte überladen.

Dazu zwei Dinge, die beim Umsetzen auffielen:

- Das Feld heißt `link` und meint laut SPEC jedes Original-Rezept (Blog,
  Thermomix, YouTube) — geöffnet wird also der hinterlegte Link, nicht nur
  Cookidoo.
- **Der Link wird nirgends validiert.** Ein ohne Schema eingefügter
  `cookidoo.at/…`-Link wäre als `href` ein Pfad *innerhalb* der App und hinter
  dem Ingress ins Leere gelaufen. Dafür gibt es jetzt `web/src/link.ts`.

## Comments

**17.08.2026 (aus dem Grilling zu Ticket 09):** Das Tap-Verhalten gilt auch für
die Rezeptnamen in der Wochen-Historie (`/plan/history`, Ticket 09,
Entscheidung 6) — man kocht real aus dem obersten Historieneintrag und braucht
den Cookidoo-Link dort genauso.

**17.08.2026 — umgesetzt.** Der Knopf sitzt auf der Karte des übernommenen Plans
(`web/src/PlanPage.tsx`, `Card`); `recipeUrl` in `web/src/link.ts` macht aus dem
gespeicherten Feld eine absolute `http(s)`-Adresse oder nichts und ist mit
`web/src/link.test.ts` abgedeckt (dafür läuft `npm test` jetzt auch über
`web/src/*.test.ts`). Für Ticket 09 ist damit beides fertig zum
Wiederverwenden: `recipeUrl` und der `a.icon-button` aus `app.css`.

Geprüft am laufenden Server über alle vier Fälle: voller `https`-Link,
Link ohne Schema (wird ergänzt), Rezept ohne Link und Notiz im Link-Feld
(„steht im Kochbuch" → kein Knopf). Die Entwurfs-Karte hat weiter nur ihre
zwei Handles.

**20.11.2026 — Entscheidung 4 aufgehoben.** Auch der Entwurf bekommt den
`↗`-Knopf, vor 🎲 und ☰: ob man ein Gericht behält, entscheidet sich oft erst
mit einem Blick ins Rezept. Der Knopf ist jetzt eine Komponente (`OpenRecipe`
in `web/src/PlanPage.tsx`) für Entwurfs- und Plan-Karte; ohne Link bleibt er
weiter weg. Am laufenden Server geprüft, auch bei 375 px mit drei Knöpfen und
langem Namen.
