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

- [ ] Saisons lesen, Aktiv-Zustand schalten, Zutat zuordnen, Rezept übersteuern — je ein Eintrag in der Routen-Tabelle
- [ ] Einschalten räumt das Ablehn-Jahr weg
- [ ] Die wirksame Saison-Menge steht an genau einer Stelle und ist getestet: geerbt, minus Abwahl, plus Zusatz
- [ ] Ein Rezept ohne saisonale Zutat und ohne Zusatz hat eine leere Menge
- [ ] „Fällig" ist in beide Richtungen getestet, samt Zeitraum über den Jahreswechsel und samt abgelehntem Jahr
- [ ] Das Saison-Jahr eines Zeitraums über den Jahreswechsel ist das Jahr des Beginns — im Januar also das Vorjahr
- [ ] Kein `new Date()` in der Logik; das Jetzt kommt als Parameter
- [ ] `npm run typecheck` und `npm test` laufen durch

## Comments
