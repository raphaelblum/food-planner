---
ticket_id: WF-003
title: Datenmodell & Datenbankschema
type: grilling
status: resolved
blocked_by: []
blocks: [WF-004, WF-005, WF-006]
---

## Resolution (2026-08-05)

Fachlich vollständig beantwortet in [SPEC.md](../SPEC.md). Kernpunkte:

- **Recipe:** Name, Typ (Hauptgericht/Frühstück), fixe Portionen (keine Skalierung), aktive Arbeitszeit + Gesamtzeit in Minuten (beide auto-kategorisiert), Link (optional), Notizen (optional). Kein Anleitungstext, kein Foto. Archivieren statt Löschen.
- **Ingredients:** eigene Entität, M:N zu Rezepten mit Menge + Einheit; Einheiten als feste, erweiterbare Auswahlliste.
- **Rotation History:** Koch-Events (Rezept + Woche) entstehen bei Plan-Übernahme, bleiben dauerhaft; erneute Übernahme derselben Woche ersetzt Plan + Events.
- **Weekly Plan:** alle Pläne bleiben gespeichert, UI zeigt primär den aktuellen.
- **Notizen:** ja. **Inventar:** nein (bewusst entschieden).

Die Blockierung durch WF-001 wurde aufgehoben: das fachliche Modell ist stack-agnostisch. Das konkrete DB-Schema entsteht mit WF-001.

## Question

**Wie speichern wir Rezepte, Zutaten, Rotations-History und Pläne?**

Konkret:
- **Recipe Entity:** Welche Felder genau? (Name, Zubereitungszeit, Kategorie, Zutaten, Links, Notizen?)
- **Ingredient Storage:** Wie verlinken wir Zutaten zu Rezepten? (M:N Beziehung mit Mengen?)
- **Rotation History:** Wie speichern wir, wann welches Rezept gekocht wurde? (für 8-Wochen-Memory)
- **Weekly Plan:** Speichern wir jeden generierten Plan, oder nur den aktuellen?
- **Constraints & Metadata:** Speichern wir Geschwindigkeits-Kategorien pro Rezept?

## Context

- Rezepte sind für **4 Portionen (2 Personen, 2 Ess-Tage)** — fixed
- Zutaten haben **Name, Menge, Einheit** (z.B. "200g", "1 Dose")
- Intelligente Rotation braucht **8-Wochen-History** pro Rezept
- Zutaten-Aggregation braucht **Gruppierung nach Name + Größe**
- Zubereitungszeit wird zur **Kategorisierung** verwendet (schnell/durchschnitt/lang)

## To Clarify

- Sollen alte Pläne gespeichert bleiben (Historie), oder nur der aktuelle Plan?
- Brauchen wir Notizen zu Rezepten? (z.B. "passt gut zu Salat XYZ")
- Sollen Zutaten ein Inventar haben? (z.B. "haben noch Tomaten im Kühlschrank")
