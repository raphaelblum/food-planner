# 02 — Saison-API und die wirksame Saison-Menge

**Was zu bauen ist:** Der Serverteil über dem Schema — Lesen und Schreiben der
Saisons, und die eine Funktion, auf die sich später Generator, Rezeptliste und
Editor stützen.

Endpunkte als Einträge in der Routen-Tabelle (`routes.ts`), keine neue
Verzweigung:

- Saisons lesen — Name, Zeitraum, Aktiv-Zustand, Ablehn-Jahr.
- Aktiv-Zustand einer Saison setzen. **Einschalten löscht das Ablehn-Jahr**
  (SPEC: „Einschalten hebt das Kennzeichen auf").
- Zuordnung einer Zutat setzen und löschen (höchstens eine Saison je Zutat).
- Übersteuerung eines Rezepts setzen und löschen (`remove` und `add`).

Dazu die **wirksame Saison-Menge** eines Rezepts als eigene, getestete Funktion:
geerbt aus den Zutaten, minus `remove`, plus `add`. Sie ist der einzige Ort, an
dem diese Regel steht — Generator (Ticket 04) und Anzeige (Ticket 05) fragen sie,
sie rechnen sie nicht nach. Die Rezept-Antwort trägt sie mit, damit die Liste
nicht je Zeile nachfragen muss.

Was „fällig" heißt, gehört ebenfalls hierher, weil es auf Monaten rechnet und
nicht auf Pixeln: **fällig zum Einschalten**, wenn der laufende Monat im Zeitraum
liegt, die Saison aus ist und das Ablehn-Jahr nicht das laufende Saison-Jahr
ist; **fällig zum Ausschalten**, wenn sie an ist und der Monat außerhalb liegt.
Als Saison-Jahr gilt das Kalenderjahr, in dem der Zeitraum **beginnt** — bei
einem Zeitraum über den Jahreswechsel ist das im Januar also das Vorjahr. Das
Datum kommt wie in `draw.ts` und `plan.ts` als `now`-Parameter herein, sonst ist
es nicht testbar.

**Blocked by:** Ticket 01.

**Status:** ready-for-agent

- [x] Saisons lesen, Aktiv-Zustand schalten, Zutat zuordnen, Rezept übersteuern — je ein Eintrag in der Routen-Tabelle
- [x] Einschalten räumt das Ablehn-Jahr weg
- [x] Die wirksame Saison-Menge steht an genau einer Stelle und ist getestet: geerbt, minus Abwahl, plus Zusatz
- [x] Ein Rezept ohne saisonale Zutat und ohne Zusatz hat eine leere Menge
- [x] „Fällig" ist in beide Richtungen getestet, samt Zeitraum über den Jahreswechsel und samt abgelehntem Jahr
- [x] Das Saison-Jahr eines Zeitraums über den Jahreswechsel ist das Jahr des Beginns — im Januar also das Vorjahr
- [x] Kein `new Date()` in der Logik; das Jetzt kommt als Parameter
- [x] `npm run typecheck` und `npm test` laufen durch

## Comments

**2026-08-19 — umgesetzt.** `server/seasons.ts` trägt, was der Server über
Saisons weiß; die Endpunkte sind sechs Einträge in `routes.ts`, geprüft von 21
neuen Tests in `server/seasons.test.ts` (139 gesamt).

Die wirksame Menge steht in `effectiveSeasons()` — geerbt aus den Zutaten, minus
`remove`, plus `add`, in dieser Reihenfolge und nur dort. Sie liefert eine Map
über alle Rezepte statt einer Funktion je Rezept, weil die Rezeptliste sie für
jede Zeile braucht: `listRecipes()` hängt sie als `seasons` (Id, Name,
Aktiv-Zustand) an jedes Rezept, damit Ticket 05 nicht je Zeile nachfragt.

Entscheidungen, die das Ticket offen gelassen hatte:

- **Fällig steht am gelesenen Datensatz.** `listSeasons(db, now)` gibt je Saison
  `due: "on" | "off" | null` mit — Ticket 06 braucht den Punkt an der Navigation
  und die Karte im Bereich, und beides aus derselben Antwort zu lesen erspart
  eine zweite Route. `now` ist Pflichtparameter ohne Default; `new Date()` steht
  nur in `routes.ts`.
- **Der Monat wird in UTC gelesen**, wie schon die ISO-Woche in `weeks.ts`. In
  der Nacht auf den Monatsersten kommt der Vorschlag damit ein paar Stunden
  später.
- **Sechs Routen, keine Sammelroute:** `GET /api/seasons`,
  `POST /api/seasons/:id/active`, `PUT` und `DELETE /api/ingredients/:id/season`,
  `PUT` und `DELETE /api/recipes/:id/seasons/:seasonId`. Die Zuordnung antwortet
  mit der Zutatenliste — das ist die Tabelle, die sie zeigt, und `listIngredients()`
  trägt dafür `seasonId` mit; die Übersteuerung antwortet mit dem Rezept, der
  Schalter mit der ganzen Saison-Liste.
- **Kein „Heuer nicht".** Das Ablehn-Jahr wird hier nur gelöscht (beim
  Einschalten), nie gesetzt — das Setzen sind die Gesten aus Ticket 06. **Für
  Ticket 06 heißt das: `setSeasonActive()` muss dort noch einmal aufgemacht
  werden**, denn „Ausschalten im Zeitraum zählt als Ablehnen" fehlt noch. Heute
  ist eine im Zeitraum ausgeschaltete Saison sofort wieder `due: "on"`.
- **Die Wire-Typen in `web/src/api.ts`** sind mitgezogen (`Ingredient.seasonId`,
  `Recipe.seasons`), damit die Deklaration nicht hinter der Antwort des Servers
  zurückbleibt. Fetch-Helfer und Oberfläche bleiben Ticket 03.

Das Saison-Jahr eines Zeitraums über den Jahreswechsel ist das Jahr des Beginns:
im Januar 2027 gehört Kraut zur Saison 2026, ein `declined_year` von 2026 lässt
den Vorschlag also ruhen, eines von 2027 nicht.

Nachgeprüft an einer Kopie der echten `dev.db`: am 19. August 2026 sind sechs
Saisons fällig — alle, deren Zeitraum den August deckt, Kraut also nicht. `Kürbis`
zugeordnet hängt `Kürbisrisotto` an die Kürbissaison, eine Abwahl am Rezept räumt
sie wieder weg. Plan und Einkaufsliste bleiben unberührt.
