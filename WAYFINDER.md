# Food Planner Wayfinder Map

## Destination

Eine **lokale Web-App auf Raspberry Pi + Home Assistant**, die jede Woche einen intelligenten Speiseplan für 2 Personen generiert, eine aggregierte Einkaufsliste erstellt, und Gerichte basierend auf Häufigkeit + Zubereitungszeit rotiert. Ergebnis: Jede Woche 10 Minuten Zeit sparen für Planung + Einkaufen.

## Notes

- **Domain:** Food Planning & Meal Rotation
- **Constraints:** Nur lokales Netzwerk, Raspberry Pi + Home Assistant, keine Auth, 2 Benutzer
- **Tech Preferences:** Raspberries Pi Addon oder Docker auf Home Assistant bevorzugt
- **Benutzer:** Raphael + Freundin (gemeinsames Rezept-Inventory)

## Decisions so far

(noch keine — das ist der Start der Kartierung)

## Fog of War — noch zu spezifizieren

- **Tech-Stack Details:** Welche Frontend/Backend/DB-Technologien für Home Assistant Umgebung?
- **HA Integration:** Addon Development vs. Docker Container vs. direkter Service?
- **Rotations-Algorithmen:** Detaillierte Logik für 8-Wochen-Memory + Häufigkeits-Tracking
- **UI/UX Flows:** Exact Wireframes für Plan-Generator, Rezept-Editor, Einkaufslisten-Anzeige
- **Datenmodell Feinheiten:** Welche Felder speichern wir genau? Wie speichern wir Rotations-History?
- **Datensicherung:** Backup-Strategie für Rezepte?

## Out of scope

- Externe Rezept-APIs (z.B. Thermomix Online, AllRecipes) — nur manuelle Eingabe
- Mehrere Haushalte/Nutzer-Management — nur ein gemeinsames Konto
- Nährwert-Tracking oder Diät-Logik
- Social Features (teilen, bewerten mit anderen)
- Mobile Apps (nur responsive Web)

---

## Tickets

- [WF-001: Tech-Stack für HA-Umgebung wählen](./wayfinder/WF-001-tech-stack.md) — `research`
- [WF-002: Home Assistant Integration Strategy](./wayfinder/WF-002-ha-integration.md) — `research` (blockiert von WF-001)
- [WF-003: Datenmodell & Datenbankschema](./wayfinder/WF-003-data-model.md) — `grilling` (blockiert von WF-001)
- [WF-004: Rotations-Algorithmus detaillieren](./wayfinder/WF-004-rotation-algorithm.md) — `grilling` (blockiert von WF-003)
- [WF-005: UI/UX Wireframes — Plan-Generator & Einkaufsliste](./wayfinder/WF-005-ui-wireframes.md) — `prototype` (blockiert von WF-003)
- [WF-006: Rezept-Editor UI & Workflow](./wayfinder/WF-006-recipe-editor.md) — `prototype` (blockiert von WF-003)
