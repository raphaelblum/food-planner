---
ticket_id: WF-004
title: Rotations-Algorithmus detaillieren
type: grilling
status: resolved
blocked_by: [WF-003]
---

## Resolution (2026-08-05)

Vollständig festgelegt in [SPEC.md](../SPEC.md), Abschnitt „Auswahl-Algorithmus“:

- **Scoring:** gewichteter Zufall, Gewicht = `min(wochen_seit_letztem_kochen, 12)²`; harte Sperre für die letzten 2 Wochen.
- **Plan-Generierung:** pro Slot optionale Filter auf Arbeitszeit- UND Gesamtzeit-Kategorie (Default egal); Ziehung ohne Zurücklegen; Frühstück gleiche Logik auf eigenem Pool ohne Filter.
- **Neue Rezepte:** neutrales Gewicht wie 4 Wochen (16), keine Obergrenze pro Plan.
- **Wenig Daten / kleiner Pool:** Fallback = am längsten nicht gekochtes passendes Rezept; die 2-Wochen-Sperre fällt als letztes.
- **Entwurf-Flow:** Neu-würfeln pro Slot, manuelles Ersetzen (darf Sperre ignorieren), explizite Plan-Übernahme = gekocht.

## Question

**Wie funktioniert der Rotations-Algorithmus genau?**

Spezifische Fragen:
1. **Häufigkeits-Scoring:** Wie berechnen wir, wie "selten" ein Rezept ist?
   - Zählen wir nur, ob es in den letzten 8 Wochen vorkam (ja/nein)?
   - Oder gewichten wir: "vor 8 Wochen = weniger schlecht als vor 1 Woche"?
   - Formula: z.B. `score = sum(weight^weeks_ago for each week it appeared)`?

2. **Plan-Generierung:** Welche Logik beim Generieren?
   - Schritt 1: Filtern nach Geschwindigkeit (schnell/durchschnitt/lang) basierend auf Input
   - Schritt 2: Von filtered Set, sortieren nach Score (seltene zuerst)
   - Schritt 3: Random Auswahl aus Top-N? Oder deterministisch?

3. **Edge Cases:**
   - Neue Rezepte (noch nie gekocht): Haben die höchste Priorität?
   - Weniger als 8 Wochen Daten: Wie handhaben wir das beim Start?
   - Zu wenige Rezepte der gewünschten Kategorie: Fallback-Logik?

## Context

- 8-Wochen Memory = 8 Einträge (wenn jede Woche geplant wird)
- Goal: "Nicht jede Woche das gleiche essen" (intelligent verteilt)
- Input vom Nutzer: Anzahl Frühstücke, Hauptgerichte, Verteilung nach Geschwindigkeit

## Recommendation

**Option A (einfach für MVP):**
- Score = wie viel Wochen seit letztem Vorkommen
- Plan-Gen: Filter nach Geschwindigkeit → Sortiere nach Score descending → Nimm die besten N
- Neue Rezepte: Score = infinity (immer bevorzugt)

Aber: Das ist spekulativ — diese Session sollte die genaue Logik festlegen.
