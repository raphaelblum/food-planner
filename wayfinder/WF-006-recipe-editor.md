---
ticket_id: WF-006
title: Rezept-Editor UI & Workflow
type: prototype
status: resolved
blocked_by: [WF-003]
---

## Question

**Wie sieht der Workflow aus, um neue Rezepte hinzuzufügen?**

Konkret:
1. **Form-Felder:**
   - Rezept-Name
   - Zubereitungszeit (Minuten) — wird in schnell/durchschnitt/lang kategorisiert
   - Zutaten Input (wie? z.B. "200g Tomaten, 1 Dose Mais, ...")
   - Thermomix-Link (optional)
   - Weitere Felder? (Notizen, Kategorie, etc.)

2. **UX Flow:**
   - Modal Popup oder separate Seite?
   - Validate & Save?
   - Success Feedback?

3. **Zutaten-Input:**
   - Freier Text oder Structured Input?
   - Auto-Complete für Zutaten-Names?
   - Einheiten-Dropdown? (g, ml, Stück, Dose, etc.)

## Context

- Rezepte sind für **4 Portionen** (2 Personen, Frühstück ODER Hauptgericht)
- Zutaten sind **in voller Menge** für diese Portion eingegeben
- Nutzer mögen es wahrscheinlich **einfach** (nicht zu viele Felder)

## Verdikt (2026-08-05)

**Gewinner: Variante A** („Formularseite"). B und C sind verworfen.

### Rezept-Liste — Einstieg in den Editor

Der Rezepte-Bereich zeigt Suchfeld, Filter-Chips (Alle / Hauptgerichte /
Frühstück / Archiv) und je Rezept eine Zeile mit Name, beiden Zeiten (farbig
nach Kategorie), Portionen und Zutaten-Anzahl. **„＋ Neu"** oben rechts legt an,
ein Tap auf die Zeile bearbeitet. Der Archiv-Filter ist der einzige Weg zu
archivierten Rezepten — sie sind aus der Liste raus, aber nicht weg (SPEC).

### Editor — eigene Seite, kein Overlay

Der Editor ist eine **eigene Seite über der Liste** mit `Abbrechen` und
`Speichern` im Kopf. Am Desktop bleibt die Seitenleiste stehen und der Editor
füllt den Inhaltsbereich. Felder in dieser Reihenfolge:

1. **Name**
2. **Typ** als Segmented Control (Hauptgericht / Frühstück)
3. **Portionen** als Stepper
4. **Arbeitszeit** und **Gesamtzeit** nebeneinander, je ein Minutenfeld mit
   der Kategorie (`schnell` / `mittel` / `lang`) als farbiges Etikett direkt
   darunter — sie aktualisiert sich beim Tippen, damit sichtbar ist, wie das
   Rezept später in den Slot-Filtern landet.
5. **Zutaten**, siehe unten
6. **Link** und **Notizen** hinter „＋ Link und Notizen" eingeklappt, weil
   beide optional sind und die Maske sonst länger wirkt, als sie ist.

Beim Bearbeiten steht **„Archivieren"** am Seitenende. Hartes Löschen taucht in
der Oberfläche nicht auf; laut SPEC ist es nur für nie verplante Fehleingaben
erlaubt und damit kein Fall für den Alltags-Editor.

### Zutaten — strukturierte Zeilen

Eine Zeile je Zutat: **Menge · Einheiten-Dropdown · Name mit Autocomplete**,
dazu „＋ Zutat hinzufügen" und ein ✕ je Zeile. Das Autocomplete schlägt nach
Häufigkeit vor und bietet am Ende „«Name» neu anlegen" an — so bleiben Zutaten
Entitäten, ohne dass eine eigene Verwaltungsansicht nötig ist, um eine neue
anzulegen. Die Einheiten kommen aus der festen Liste der SPEC.

### Validierung — beim Speichern, zweifach angezeigt

`Speichern` prüft und zeigt Fehler an zwei Stellen: als Sammel-Banner oben
(damit man weiß, wie viel noch fehlt, ohne zu scrollen) und rot am jeweiligen
Feld. Geprüft wird: Name vorhanden und nicht doppelt, Portionen ≥ 1, beide
Zeiten gesetzt, Gesamtzeit ≥ Arbeitszeit, mindestens eine vollständige
Zutatenzeile. Nach dem Speichern geht es zurück in die Liste, die neue Zeile
ist kurz markiert und ein Toast nennt nebenbei neu angelegte Zutaten.

### Was aus B und C nicht übernommen wird

- **C (geführte Schritte)** kostet für ein Formular mit sechs Feldern zu viele
  Bildschirme, und die Schritt-Metapher ist schon beim Generator belegt.
- **B (Schnellerfassung)** ist als Editor verworfen — der Text-Parser bleibt
  aber der naheliegende Kandidat für den **Rezept-Import**, falls sich das
  Abtippen der ersten ~20 Rezepte doch als zu mühsam erweist. Im Prototyp
  löst er `gramm`, `Pck` und `2 Zwiebeln` korrekt auf und weist Zeilen ohne
  Menge wie `etwas Olivenöl` ab. Das bleibt ein eigenes Thema (siehe
  WAYFINDER „Fog of War"), kein Teil dieses Editors.

### Prototyp

Alle drei Varianten liegen auf dem Wegwerf-Branch
**`prototype/wf-006-recipe-editor`** (eigenständige Vite-App, `?variant=A|B|C`,
Umschalter im Kopf). Jede hängt im Rezepte-Bereich des in WF-005 entschiedenen
Gerüsts, damit der Editor neben dem Rest der App beurteilt wird und nicht auf
einer leeren Seite. Auf `main` bleibt nur dieses Verdikt. Zum Nachsehen:

```bash
git switch prototype/wf-006-recipe-editor
cd prototype/wf-006-recipe-editor && npm install && npm run dev
```

## Goal

Wireframes/Mockups für:
- Rezept-Add-Form
- Zutaten-Input-Methode
- Validation & Fehlerbehandlung
- (Optional) Edit-Rezept Screen

So dass Nutzer sehen: "Ja, so kann ich schnell Rezepte hinzufügen"
