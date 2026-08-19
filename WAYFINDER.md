# Food Planner Wayfinder Map

## Destination

Eine **lokale Web-App auf Raspberry Pi + Home Assistant**, die jede Woche einen intelligenten Speiseplan für 2 Personen generiert, eine aggregierte Einkaufsliste erstellt, und Gerichte basierend auf Häufigkeit + Zubereitungszeit rotiert. Ergebnis: Jede Woche 10 Minuten Zeit sparen für Planung + Einkaufen.

**Aktueller Abschnitt — Saisonale Rezepte (seit 2026-08-13):** Der MVP ist
umgesetzt (Add-on 0.4.0, Tickets unter `.scratch/mvp-plan-einkauf/`, alle elf
erledigt). Das Ziel dieses Abschnitts ist erreicht: SPEC.md hat sein
Saison-Kapitel (WF-010), und die Umsetzung ist in Tickets geschnitten
(`.scratch/saisonale-rezepte/`). Offen im Abschnitt bleibt allein die
Erst-Befüllung des Bestands (WF-011).

## Notes

- **Domain:** Food Planning & Meal Rotation
- **Constraints:** Nur lokales Netzwerk, Raspberry Pi + Home Assistant, keine Auth, 2 Benutzer
- **Tech Preferences:** Raspberry Pi App oder Docker auf Home Assistant bevorzugt
- **Benutzer:** Raphael + Freundin (gemeinsames Rezept-Inventory)

## Decisions so far

Der Tech-Stack ist entschieden (Recherche 2026-08-05, Details in [WF-001](./wayfinder/WF-001-tech-stack.md)):

- **Deployment:** lokale Home-Assistant-App im `/addons`-Ordner mit Ingress. Ein Docker-Container neben HA ist auf Home Assistant OS *nicht* vorgesehen und macht die Installation offiziell unsupported.
- **Stack:** Node.js 24 LTS (liefert API + gebautes Frontend aus), React + Vite mit `base: './'`, SQLite über `node:sqlite` in `/data`.
- **Auth & Zugriff:** kommt über Ingress von HA — kein eigener Login. HA ist von außen über eine bestehende Cloudflare-Lösung erreichbar, damit die App automatisch mit; die Einkaufsliste funktioniert also auch im Supermarkt.
- **Backup:** erledigt durch HA-Backups, die das `/data` der App einschließen. Offen bleibt nur, ein Backup-Ziel außerhalb des Pi zu konfigurieren.

Die Produkt-Kern-Spec ist beschlossen (Grilling-Session 2026-08-05, Details in [SPEC.md](./SPEC.md)):

- **Wochenplan:** N Hauptgerichte (N pro Generierung wählbar) + optional 1 Frühstück (So-Mealprep für Mo–Mi, abwählbar); ungeordnete Liste ohne Tageszuordnung.
- **Rezept:** Name, Typ (Hauptgericht/Frühstück), fixe Portionen (keine Skalierung), aktive Arbeitszeit + Gesamtzeit (beide auto-kategorisiert schnell/mittel/lang), Zutaten, Link, Notizen. Kein Anleitungstext, kein Foto. Archivieren statt Löschen.
- **Zutaten & Einheiten:** gepflegte Auswahllisten (Entitäten), kein Freitext.
- **Generierung:** pro Slot optionale Filter auf beide Zeitachsen; gewichteter Zufall mit Gewicht = (Wochen seit letztem Kochen)² (Deckel 12, nie Gekochtes neutral wie 4), harte 2-Wochen-Sperre; Neu-würfeln/manuell Ersetzen im Entwurf; Übernahme = gekocht (erzeugt Koch-Events).
- **Einkaufsliste:** zählt identische Positionen („2× 200g Tomaten“), keine Summierung/Umrechnung; Abhaken, Streichen, manuelle Einträge; kein Vorrats-Inventar.
- **Speicherung:** Koch-Events und alte Pläne bleiben dauerhaft; erneute Übernahme ersetzt den Wochenplan samt Events.

Der UI-Flow für Plan-Generator und Einkaufsliste steht (Prototyp 2026-08-05, Details in [WF-005](./wayfinder/WF-005-ui-wireframes.md)):

- **Navigation:** drei Bereiche — Plan, Einkauf, Rezepte. Am Handy Tab-Leiste unten, am Desktop ab 900 px Seitenleiste; dieselbe Struktur, eine Media Query. Die App wird an beiden Geräten gleich viel benutzt.
- **Generator:** Schritt-Flow Einstellungen → Entwurf → Übernehmen. Filter pro Gericht als Chips, Neu-würfeln und manuell Ersetzen auf der Entwurfs-Karte. Übernehmen wechselt in den Einkauf-Bereich.
- **Frühstück ist abwählbar** (Default: dabei) — das ersetzt „genau 1 Frühstück“ in der Spec.
- **Einkaufsliste:** für den Supermarkt gebaut — ganze Zeile abhaken, Streichen und Herkunft hinter einem ⋯-Menü, Kategorie-Überschriften, Zähler, druckbar. Hell oder dunkel ist noch offen.
- Die drei Prototyp-Varianten liegen auf dem Branch `prototype/wf-005-ui`, nicht auf `main`.

Der Rezept-Editor steht (Prototyp 2026-08-05, Details in [WF-006](./wayfinder/WF-006-recipe-editor.md)):

- **Eigene Seite statt Overlay**, erreichbar über „＋ Neu" bzw. einen Tap auf die Rezeptzeile; `Abbrechen`/`Speichern` im Kopf, „Archivieren" am Seitenende.
- **Felder in fester Reihenfolge:** Name, Typ, Portionen, Arbeits- und Gesamtzeit (Kategorie erscheint live unter dem Feld), Zutaten; Link und Notizen eingeklappt.
- **Zutaten als strukturierte Zeilen** — Menge · Einheit · Name mit Autocomplete, das neue Zutaten direkt anlegt. Kein Freitext.
- **Validierung beim Speichern**, als Sammel-Banner oben und rot am Feld.

Der Rezept-Import kommt aus dem Cookidoo-Link (2026-08-05, Details in [SPEC.md](./SPEC.md)):

- **Der Link ist das erste Feld** im Editor. Ist es ein Cookidoo-Link, holt der Server die öffentliche Rezeptseite und füllt Name, Portionen, beide Zeiten und die Zutaten — ohne Cookidoo-Abo und ohne Klick.
- **Gefüllt wird nur, was leer ist**; eine schon gefüllte Zutatenliste wird erst auf Klick ersetzt. Damit kostet ein versehentlicher Import nichts.
- **Unbekannte Einheiten wachsen in die Auswahlliste** (`Stängel`), statt dass die Menge verloren geht. Das weicht „feste Auswahlliste“ aus der Spec bewusst auf.
- Damit ist die Fog-of-War-Frage nach dem Import beantwortet: kein Zeilen-Parser für Copy-Paste, sondern der Link, den die Rezepte ohnehin haben.

Das Saison-Grundmodell steht (Charting-Grilling 2026-08-13, Detail landet über [WF-010: SPEC.md um das Saison-Kapitel erweitern](./wayfinder/WF-010-season-spec.md) in SPEC.md):

- **Saisons sind benannte, manuell schaltbare Entitäten** („Spargelsaison“, „Kürbissaison“) mit optional hinterlegten Monaten; aus den Monaten macht die App nur einen **Aktivierungs-Vorschlag**, geschaltet wird von Hand.
- **Saisonalität hängt an der Zutat**, das Rezept **erbt** sie und kann **ab- und dazuwählen** (Dosenkürbis raus, Raclette → Winter rein).
- **Generator:** Rezepte inaktiver Saisons fliegen aus dem Würfel-Pool (manuell ersetzbar bleiben sie), Rezepte aktiver Saisons bekommen einen **moderaten Gewichts-Boost** (Faktor als Setting).

Die Saisons-UI steht (Prototyp 2026-08-13, Details in [WF-007](./wayfinder/WF-007-seasons-ui.md)):

- **Die Saison bekommt einen eigenen Bereich** — ein vierter Navigationspunkt
  neben Plan, Einkauf und Rezepte, am Handy als Tab, ab 900 px in der
  Seitenleiste. Er öffnet auf dem Jahr: ein Balken je Saison über zwölf
  Monatsspalten, mit einer Linie für den laufenden Monat.
- **Der Balken ist der Schalter.** Was aktiv ist, liest man am Jahresbild ab
  statt an einer Liste; die hinterlegten Monate färben den Balken, schalten aber
  nichts.
- **Zugeordnet wird von der Zutat aus** — eine Tabelle aller Zutaten mit einem
  Auswahlfeld je Zeile, im selben Bereich. Im Rezept-Editor gibt es dafür
  keinen eigenen Abschnitt: die geerbte Saison hängt an der Zutatenzeile, die
  sie mitbringt, und wird dort gestrichen.
- **Der Vorschlag drängt sich nicht in den Plan** — ein Punkt am
  Navigationspunkt und eine Karte im Saison-Bereich; „Heuer nicht" setzt ein
  Kennzeichen, das erst das Einschalten aufhebt.
- Die drei Prototyp-Varianten liegen auf dem Branch
  `prototype/wf-007-seasons-ui`, nicht auf `main`.

Die Saison im Generator steht (Grilling 2026-08-17, Details in [WF-008](./wayfinder/WF-008-season-generator.md)):

- **Gewürfelt wird ein Rezept nur, wenn jede seiner Saisons aktiv ist** — eine
  aktive rettet die inaktive Partnerin nicht, denn eine inaktive Saison heißt,
  dass diese Zutat nicht im Laden liegt. Ohne Saison ist ein Rezept immer dabei.
- **Der Boost ist ein Multiplikator** auf das Rotationsgewicht
  (`min(wochen, 12)² × rotation_season_boost`), gilt **einmal** je Rezept
  statt je Saison, und steht mit Default 2 in der `settings`-Tabelle — `1`
  schaltet ihn ab.
- **Der Ausschluss ist hart** und gibt anders als Sperre und Zeitfilter nie
  nach: die beiden sind Wünsche, die Saison ist eine Tatsache über den Laden.
  Eine Karte bleibt eher leer, und der Entwurfs-Hinweis nennt dann die Zahl der
  Außer-Saison-Rezepte.
- **Frühstück bleibt unberührt** — kein Ausschluss, kein Boost; dort ist die
  Saison-Markierung reine Anzeige.
- **Neu-würfeln folgt denselben Regeln**, manuell ersetzen erreicht weiter jedes
  Rezept — außer Saison abgeblendet und gekennzeichnet, aber wählbar.

Die Seed-Saisons für Österreich sind recherchiert (Research 2026-08-13, Details in [WF-009](./wayfinder/WF-009-season-calendar.md)):

- **Elf Zutaten, elf Saisons** (Schwammerl als eine) — u.a. Bärlauch (Mitte März–Anfang Mai), Spargel (April–24. Juni), Erdbeeren (Mai–Juli), Kirschen (Ende Mai–Juli), Marillen (Juli–Mitte August), Schwammerl (Juni–Oktober), Zwetschken (Juli–September), Paradeiser/Paprika (Juli–Oktober), Kürbis (August–November), Kraut (Juni–November frisch).
- **Grenzfälle sind entschieden:** Kürbis nach Ernte statt Lagerdauer, Tomaten/Paprika ohne beheiztes Glashaus, Kraut wahlweise als kulinarische Herbst/Winter-Saison — jeweils mit Seed-Empfehlung in der Findings-Datei.
- **Quellenlage:** Freiland-Monate primär aus dem Saisonkalender der umweltberatung (Stand 2024, trennt unbeheizten Anbau von Lagerware), Spargel und Marille direkt von der Landwirtschaftskammer.

Das Saison-Kapitel steht in [SPEC.md](./SPEC.md) (WF-010, 2026-08-17). Drei
Fragen fielen beim Schreiben an und sind dort mit entschieden:

- **Der Saison-Name steht auch auf der Plan-Karte**, nicht nur an der
  Rezeptzeile — sonst sieht der Boost nach Glück aus.
- **Ausschalten im Zeitraum zählt als Ablehnen** und setzt dasselbe
  Jahres-Kennzeichen wie „Heuer nicht“; Einschalten hebt es auf.
- **Die Krautsaison wird kulinarisch geseedet** (September–Februar), weil Kraut
  als Lagergemüse fast ganzjährig da ist. Sie ist damit die einzige Saison über
  den Jahreswechsel und die einzige, die im Winter etwas anbietet.

## Fog of War — noch zu spezifizieren

- (Die Erst-Befüllung des Bestands ist mit den Seed-Daten aus WF-009 greifbar geworden und lebt jetzt als Ticket [WF-011](./wayfinder/WF-011-season-backfill.md).)
- Die Implementierungs-Tickets sind geschnitten und liegen unter
  `.scratch/saisonale-rezepte/issues/` (01–07: Schema und Seed, API und wirksame
  Menge, Saison-Bereich, Generator, Markierung im Bestand, Vorschlag,
  Übersteuerung im Editor). Die Erst-Befüllung ist in keinem davon enthalten —
  sie hängt an WF-011.

## Out of scope

- Rezept-Import aus anderen Portalen als Cookidoo (AllRecipes, Chefkoch, Blogs) — dort ist die Zutatenliste nicht verlässlich strukturiert
- Cookidoos Anleitungstexte und Thermomix-Schritte — die App bleibt ein Planer und verlinkt dafür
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
- [WF-005: UI/UX Wireframes — Plan-Generator & Einkaufsliste](./wayfinder/WF-005-ui-wireframes.md) — `prototype` ✅ resolved
- [WF-006: Rezept-Editor UI & Workflow](./wayfinder/WF-006-recipe-editor.md) — `prototype` ✅ resolved
- [WF-007: Saisons-UI — Bereich, Schalter, Editor-Markierung, Aktivierungs-Vorschlag](./wayfinder/WF-007-seasons-ui.md) — `prototype` ✅ resolved (Variante B: eigener Bereich)
- [WF-008: Saison im Generator — Boost-Faktor, Pool-Ausschluss, Fallback](./wayfinder/WF-008-season-generator.md) — `grilling` ✅ resolved (harter Ausschluss, Boost ×2 einmalig)
- [WF-009: Saisonkalender Österreich als Seed-Daten](./wayfinder/WF-009-season-calendar.md) — `research` ✅ resolved
- [WF-010: SPEC.md um das Saison-Kapitel erweitern](./wayfinder/WF-010-season-spec.md) — `task` ✅ resolved (Kapitel „Saison“ in [SPEC.md](./SPEC.md))
- [WF-011: Erst-Befüllung — Bestand den Saisons zuordnen](./wayfinder/WF-011-season-backfill.md) — `grilling`
