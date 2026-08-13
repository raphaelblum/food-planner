---
ticket_id: WF-007
title: "Saisons-UI: Bereich, Schalter, Editor-Markierung, Aktivierungs-Vorschlag"
type: prototype
status: open
blocked_by: []
---

## Question

Wie sieht die Saison-Verwaltung in der App aus? Zu klären per Wegwerf-Prototyp
(wie WF-005/WF-006, gegen die bestehende Navigation Plan / Einkauf / Rezepte):

- **Wo lebt der Saisons-Bereich?** Eigener Navigationspunkt, Unterseite der
  Rezepte, oder Teil einer Verwaltungs-Seite (wie Zutaten/Einheiten)?
- **Der Aktiv-Schalter:** Wie schaltet man eine Saison an/aus, und wo sieht man
  auf einen Blick, welche Saisons gerade aktiv sind (auch im Generator)?
- **Markierung an der Zutat:** Wie ordnet man einer Zutat ihre Saison zu
  (Zutaten-Verwaltung)?
- **Übersteuerung im Rezept-Editor:** Wie zeigt der Editor die geerbten
  Saisons, und wie wählt man ab bzw. dazu (Beschluss: beides möglich)?
- **Der Aktivierungs-Vorschlag:** Wo und wann schlägt die App „Es ist April —
  Spargelsaison aktivieren?“ vor (Banner beim Generieren? Hinweis im
  Saisons-Bereich?), und wie lehnt man ab, ohne jede Woche wieder gefragt zu
  werden?

## Prototyp

Drei Varianten liegen auf dem Branch `prototype/wf-007-seasons-ui` unter
`prototype/wf-007-seasons-ui/` — nicht auf `main`, wie schon bei WF-005 und
WF-006. Zum Anschauen: `npm install && npm run dev` in dem Ordner, umschalten
über `?variant=A|B|C`. Was jede Variante beantwortet, steht in ihrer README und
im Kopfkommentar ihrer Datei:

- **A — Verwaltungsseite:** Seite über der Rezeptliste wie die Einheiten,
  Schiebeschalter je Zeile, Zuordnung von der Saison aus, Vorschlag als Banner
  im Generator.
- **B — Eigener Bereich:** vierter Navigationspunkt mit Zwölf-Monats-Kalender,
  der Balken ist der Schalter, Zuordnung von der Zutat aus, Vorschlag als Punkt
  am Tab.
- **C — Kein eigener Ort:** keine Seite; geschaltet wird als Chip-Reihe im
  Generator, zugeordnet in der Zutaten-Verwaltung, und es fragt nie etwas.

Die beiden beschlossenen Grenzfälle (Dosenkürbis raus, Raclette → Winter rein)
stecken in den Seed-Daten, damit jede Variante sie zeigen muss.

## Answer

Offen — noch keine Variante gewählt.
