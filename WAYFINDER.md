# Food Planner Wayfinder Map

## Destination

Eine **lokale Web-App auf Raspberry Pi + Home Assistant**, die jede Woche einen intelligenten Speiseplan für 2 Personen generiert, eine aggregierte Einkaufsliste erstellt, und Gerichte basierend auf Häufigkeit + Zubereitungszeit rotiert. Ergebnis: Jede Woche 10 Minuten Zeit sparen für Planung + Einkaufen.

## Notes

- **Domain:** Food Planning & Meal Rotation
- **Constraints:** Nur lokales Netzwerk, Raspberry Pi + Home Assistant, keine Auth, 2 Benutzer
- **Tech Preferences:** Raspberries Pi Addon oder Docker auf Home Assistant bevorzugt
- **Benutzer:** Raphael + Freundin (gemeinsames Rezept-Inventory)

## Decisions so far

Der Tech-Stack ist entschieden (Recherche 2026-08-05, Details in [WF-001](./wayfinder/WF-001-tech-stack.md)):

- **Deployment:** lokale Home-Assistant-App (früher „Add-on") im `/addons`-Ordner mit Ingress. Ein Docker-Container neben HA ist auf Home Assistant OS *nicht* vorgesehen und macht die Installation offiziell unsupported.
- **Stack:** Node.js 24 LTS (liefert API + gebautes Frontend aus), React + Vite mit `base: './'`, SQLite über `node:sqlite` in `/data`.
- **Auth & Zugriff:** kommt über Ingress von HA — kein eigener Login. HA ist von außen über eine bestehende Cloudflare-Lösung erreichbar, damit die App automatisch mit; die Einkaufsliste funktioniert also auch im Supermarkt.
- **Backup:** erledigt durch HA-Backups, die das `/data` der App einschließen. Offen bleibt nur, ein Backup-Ziel außerhalb des Pi zu konfigurieren.

Die Produkt-Kern-Spec ist beschlossen (Grilling-Session 2026-08-05, Details in [SPEC.md](./SPEC.md)):

- **Wochenplan:** N Hauptgerichte (N pro Generierung wählbar) + genau 1 Frühstück (So-Mealprep für Mo–Mi); ungeordnete Liste ohne Tageszuordnung.
- **Rezept:** Name, Typ (Hauptgericht/Frühstück), fixe Portionen (keine Skalierung), aktive Arbeitszeit + Gesamtzeit (beide auto-kategorisiert schnell/mittel/lang), Zutaten, Link, Notizen. Kein Anleitungstext, kein Foto. Archivieren statt Löschen.
- **Zutaten & Einheiten:** gepflegte Auswahllisten (Entitäten), kein Freitext.
- **Generierung:** pro Slot optionale Filter auf beide Zeitachsen; gewichteter Zufall mit Gewicht = (Wochen seit letztem Kochen)² (Deckel 12, nie Gekochtes neutral wie 4), harte 2-Wochen-Sperre; Neu-würfeln/manuell Ersetzen im Entwurf; Übernahme = gekocht (erzeugt Koch-Events).
- **Einkaufsliste:** zählt identische Positionen („2× 200g Tomaten“), keine Summierung/Umrechnung; Abhaken, Streichen, manuelle Einträge; kein Vorrats-Inventar.
- **Speicherung:** Koch-Events und alte Pläne bleiben dauerhaft; erneute Übernahme ersetzt den Wochenplan samt Events.

## Fog of War — noch zu spezifizieren

- **UI/UX Flows:** Exact Wireframes für Plan-Generator, Rezept-Editor, Einkaufslisten-Anzeige
- **Rezept-Import:** Bleibt manuelle Eingabe wirklich zumutbar für die ersten ~20 Rezepte, oder braucht es einen Copy-Paste-Import? (bewusst out of scope, aber ein Ersteinrichtungs-Thema)

## Out of scope

- Externe Rezept-APIs (z.B. Thermomix Online, AllRecipes) — nur manuelle Eingabe
- Mehrere Haushalte/Nutzer-Management — nur ein gemeinsames Konto
- Nährwert-Tracking oder Diät-Logik
- Social Features (teilen, bewerten mit anderen)
- Mobile Apps (nur responsive Web)

---

## Tickets

- [WF-001: Tech-Stack für HA-Umgebung wählen](./wayfinder/WF-001-tech-stack.md) — `research` ✅ resolved
- [WF-002: Home Assistant Integration Strategy](./wayfinder/WF-002-ha-integration.md) — `research` ✅ resolved
- [WF-003: Datenmodell & Datenbankschema](./wayfinder/WF-003-data-model.md) — `grilling` ✅ resolved (siehe [SPEC.md](./SPEC.md))
- [WF-004: Rotations-Algorithmus detaillieren](./wayfinder/WF-004-rotation-algorithm.md) — `grilling` ✅ resolved (siehe [SPEC.md](./SPEC.md))
- [WF-005: UI/UX Wireframes — Plan-Generator & Einkaufsliste](./wayfinder/WF-005-ui-wireframes.md) — `prototype` (blockiert von WF-003)
- [WF-006: Rezept-Editor UI & Workflow](./wayfinder/WF-006-recipe-editor.md) — `prototype` (blockiert von WF-003)
