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

## Goal

Wireframes/Mockups für:
- Rezept-Add-Form
- Zutaten-Input-Methode
- Validation & Fehlerbehandlung
- (Optional) Edit-Rezept Screen

So dass Nutzer sehen: "Ja, so kann ich schnell Rezepte hinzufügen"
