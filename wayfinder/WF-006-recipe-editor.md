---
ticket_id: WF-006
title: Rezept-Editor UI & Workflow
type: prototype
status: open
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

## Prototyp (2026-08-05)

Drei Varianten liegen auf dem Wegwerf-Branch **`prototype/wf-006-recipe-editor`**
(eigenständige Vite-App, `?variant=A|B|C`, Umschalter im Kopf). Jede hängt im
Rezepte-Bereich des in WF-005 entschiedenen Gerüsts, damit der Editor neben dem
Rest der App beurteilt wird und nicht auf einer leeren Seite:

| Variante | Zutaten-Eingabe | Wo der Editor liegt |
|---|---|---|
| A — Formularseite | eine Zeile je Zutat: Menge, Einheiten-Dropdown, Name mit Autocomplete | eigene Seite über der Liste, `Abbrechen`/`Speichern` im Kopf |
| B — Schnellerfassung | eine Textzeile je Zutat (`200 g Tomaten`), live geparst | Sheet am Handy, Dialog ab 900 px; die Liste bleibt dahinter sichtbar |
| C — Geführte Schritte | aus dem Zutaten-Bestand antippen, Menge danach über ein Pad | Vollbild-Takeover, vier Schritte mit Fortschrittsbalken |

Zum Nachsehen:

```bash
git switch prototype/wf-006-recipe-editor
cd prototype/wf-006-recipe-editor && npm install && npm run dev
```

Offen: welche Variante gewinnt. Die Antwort gehört hierher, der Rest bleibt auf
dem Branch.

## Goal

Wireframes/Mockups für:
- Rezept-Add-Form
- Zutaten-Input-Methode
- Validation & Fehlerbehandlung
- (Optional) Edit-Rezept Screen

So dass Nutzer sehen: "Ja, so kann ich schnell Rezepte hinzufügen"
