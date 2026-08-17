# 11 — Freitext-Einträge überleben die Übernahme

Status: ready-for-agent

**Herkunft:** Nachfolger-Idee aus dem Grilling zu Ticket 09 (17.08.2026),
Entscheidung 7. Ursprünglich als „offene Items in die neue Liste kopieren"
gedacht; beim Klären wurde daraus ein stärkeres Modell.

Mit „Übernahme = Ablöse" (Ticket 09) stirbt die alte Einkaufsliste in dem
Moment, in dem der neue Plan übernommen wird. Rezept-Zutaten sind damit
korrekt weg — Freitext-Einträge („Klopapier"), die nie abgehakt wurden, aber
auch. Die waren an keinen Plan gebunden gemeint, sondern schlicht „müssen wir
noch kaufen".

## Entscheidungen (17.08.2026)

1. **Freitext-Einträge gehören zu keinem Plan.** Sie sind eine stehende
   Besorgungsliste (`shopping_items.plan_id IS NULL`), die die Einkaufsansicht
   wie bisher ans Ende mischt. Ablöse und Ersetzen können sie prinzipiell
   nicht mehr löschen — kein Kopieren nötig, die Nachfrage-Frage entfällt.
2. **Die Übernahme räumt auf:** abgehakte (= gekauft) und gestrichene
   (= haben wir doch) Freitext-Einträge werden beim Übernehmen des nächsten
   Plans entsorgt; offene bleiben stehen — über jede Wochengrenze und jede
   Korrektur hinweg. Gegen die 1-Tag-Frist entschieden: die bräuchte einen
   Zeitstempel pro Abhaken und eine Uhr im Lesepfad, und bis zur Übernahme
   stört Abgehaktes gedimmt am Ende nicht (erst recht nicht mit Ticket 08).
3. Abhaken, Streichen und Löschen während des Einkaufs bleiben unverändert
   (Ticket 06).
4. Bestehende Datenbanken werden migriert: der Freitext des aktuellen Plans
   wird plan-los (Zustand bleibt), der früherer Pläne gehörte zu
   abgeschlossenen Einkäufen und entfällt.

## Comments

**17.08.2026 — umgesetzt.** `plan_id` ist für Freitext-Zeilen NULL
(`schema.sql`, zweite CHECK-Regel); `addManualLine` schreibt plan-los mit
eigener Positions-Sequenz, `readLines` sortiert Freitext hinter die
Plan-Zeilen, und `sweepDoneManualLines` läuft in `applyPlan`s Transaktion
(`server/shopping.ts`, `server/plan.ts`). Die Migration sitzt in
`server/db.ts` (`migrate`): Tabellen-Neuaufbau, weil SQLite kein NOT NULL
fallen lassen kann, mit Fremdschlüsseln aus, damit das DROP nicht in
`shopping_item_sources` kaskadiert. Web unverändert — die API ist dieselbe.

Geprüft an einer Kopie der echten dev.db (die ein offenes „Klopapier" aus dem
ersten Einkauf trug): Migration macht es plan-los und erhält den Zustand; es
überlebt die Übernahme eines neuen Plans; abgehakt wird es von der nächsten
Übernahme entsorgt; neuer Freitext landet plan-los. Die echte dev.db wurde
beim Dev-Server-Neustart mitmigriert — Liste vollständig, Häkchen und
Streichung erhalten.
