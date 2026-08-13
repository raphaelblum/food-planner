---
ticket_id: WF-011
title: "Erst-Befüllung: bestehende Zutaten und Rezepte den Saisons zuordnen"
type: grilling
status: open
blocked_by: []
---

## Question

Die Seed-Saisons stehen ([WF-009](./WF-009-season-calendar.md)) — aber wie
bekommt der Bestand seine Zuordnung? Die Seed-Daten können Saisons anlegen und
bekannten Zutaten-Namen zuordnen (Spargel → Spargelsaison), doch:

- **Namens-Abgleich:** Matcht der Seed nur exakte Zutaten-Namen, oder auch
  Varianten („Grüner Spargel", „Hokkaido")? Was passiert mit Treffern —
  automatisch zuordnen oder als Vorschlag zum Bestätigen?
- **Durchsicht der Rezepte:** Nach der Zutaten-Zuordnung erben die Rezepte —
  braucht es eine geführte Durchsicht (z.B. Liste aller neu saisonal
  gewordenen Rezepte zum Bestätigen/Abwählen), oder reicht stilles Erben plus
  Korrektur bei Gelegenheit?
- **Update-Verhalten:** Läuft der Seed nur bei leerer Saison-Tabelle, oder
  auch bei einem Add-on-Update, das neue Seed-Saisons mitbringt?

Die Zuordnungs-UI steht mit [WF-007](./WF-007-seasons-ui.md): zugeordnet wird
von der Zutat aus, in einer Tabelle im Saison-Bereich, und die Rezepte erben
still — die Übersteuerung sitzt an der Zutatenzeile im Editor. Eine geführte
Durchsicht hätte also keinen eigenen Ort und müsste sich einen nehmen; das ist
die Frage, die dieses Ticket jetzt stellen kann.
