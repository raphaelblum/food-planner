# 01 — Prefactor: Bereichsseiten und Server-Routen

**Was zu bauen ist:** Nichts, was der Nutzer merkt — die App verhält sich vor und
nach diesem Ticket identisch. Es macht nur Platz für die beiden fehlenden
Bereiche.

Heute entscheidet `AppShell` selbst, was in Plan und Einkauf steht (zwei
eingebaute Platzhalter), und gibt nur den Rezepte-Bereich als `children`
weiter. Nach diesem Ticket bekommt die Shell die Seite je Bereich übergeben und
kümmert sich ausschließlich um Navigation und Layout; die Rezeptliste wird eine
eigene Seiten-Komponente neben dem Zustand, der heute in `App` liegt.

Auf dem Server wächst `handleApi` als Kette aus `if` und `switch` mit jedem
Endpunkt. Plan und Einkaufsliste bringen rund zehn weitere mit. Also: eine
Tabelle aus Methode, Pfadmuster und Handler, über die die bestehenden
Endpunkte unverändert laufen — Pfad-Parameter (`/api/recipes/:id`) kommen
geparst am Handler an, statt in jedem Zweig neu per Regex.

Bewusst nicht Teil davon: eine Router-Bibliothek. Der Server hat keine
Abhängigkeiten und soll keine bekommen.

**Blocked by:** Nichts — kann sofort starten.

**Status:** ready-for-agent

- [x] `AppShell` enthält keine Platzhalter und keine Bereichs-Sonderfälle mehr, sondern rendert die Seite, die es für den aktiven Bereich übergeben bekommt
- [x] Die Rezeptliste ist eine eigene Komponente, die ihre Daten als Props bekommt
- [x] Die API-Endpunkte stehen in einer Routen-Tabelle; ein neuer Endpunkt ist ein Tabelleneintrag, keine neue Verzweigung
- [x] Pfad-Parameter werden einmal zentral geparst
- [x] Kein neues npm-Paket
- [x] `npm run typecheck` und `npm test` laufen durch; Rezepte anlegen, bearbeiten, archivieren und der Cookidoo-Import funktionieren unverändert

## Comments

**2026-08-06 — umgesetzt.** Die Tabelle steht in `server/routes.ts`, das Matching
in `server/router.ts` (mit Tests). Ein Schlüssel ist `"<Methode> <Pfad>"`, `:id`
trifft nur Ziffern und kommt als Zahl beim Handler an — die Parameternamen
stehen im Typ, ein Tippfehler fällt beim Typecheck auf. `server/index.ts` macht
nur noch Transport (statische Dateien, JSON rein/raus, Fehler auf Status).

Im Frontend liegen die drei Bereiche als `PlanPage`, `ShoppingPage` und
`RecipesPage` nebeneinander; `AppShell` kennt nur noch die Tabs.

Nachgeprüft am laufenden Server: anlegen, bearbeiten, archivieren, Archiv-Filter
und der Cookidoo-Import (`r753705`, 14 Zutaten) verhalten sich wie vorher,
ebenso die 404er für unbekannte Pfade und für `/api/recipes/abc`.
