# 01 — Jede Woche: Snacks unabhängig vom Plan

Status: ready-for-agent

**Herkunft:** Grilling vom 06.12.2026. Bananen, Joghurt und ähnliche Snacks
werden jede Woche gekauft, egal was gekocht wird. Bisher ging das nur als
Freitext-Eintrag, und der verschwindet nach dem Abhaken mit der nächsten
Übernahme für immer (Ticket 11 der MVP-Einkaufsliste). Man müsste ihn also
jede Woche neu eintippen.

## Entscheidungen (06.12.2026)

1. **Eigene Liste, als Plan-Zeilen geschrieben.** Die Einträge von „Jede
   Woche“ werden bei jeder Plan-Übernahme auf die Liste dieses Plans
   geschrieben (mit `plan_id`). Dort gelten sie wie Rezept-Zeilen und gehen
   mit dem Plan, mit dem nächsten Plan kommen sie frisch und ungehakt wieder.
   Die Freitext-Regel „gehört zu keinem Plan“ bleibt unangetastet.
2. **Zutat mit Menge und Einheit**, kein Freitext. Damit stehen Bananen unter
   ihrer Kategorie, und „Nie einkaufen“ wirkt auf sie.
3. **Takt = Übernahme**, nicht Kalenderwoche (wie Ticket 09). Auch das
   Ersetzen in derselben Woche schreibt sie neu, die Haken gehen dabei
   verloren wie bei Rezept-Zeilen.
4. **„Diese Woche nicht“ = Streichen.** Keine eigene Aussetzen-Funktion.
5. **Änderungen wirken sofort** auf die laufende Liste: Aufnehmen fügt die
   Zeile hinzu, Rausnehmen nimmt den Anteil wieder weg, wie bei einem eigenen
   Gericht.
6. **Name „Jede Woche“**, auch als Herkunft im ⋯-Menü („aus: Jede Woche“).
7. **Mitzählen**: gleiche Zutat + Menge + Einheit wie eine Rezept-Zeile wird
   eine Zeile mit Zähler, nach der bestehenden Aggregationsregel. Den Anteil
   merkt sich eine eigene Herkunftstabelle, damit Rausnehmen genau ihn abzieht.
8. **Eigene Seite „Jede Woche“** über der Einkaufsliste, neben „Nie
   einkaufen“. Zeilen werden wie im Rezept-Editor eingegeben (Zutat, Menge,
   Einheit) und sind nach Name sortiert.
9. **Keine Abkürzung** im ⋯-Menü einer Listenzeile. Bananen stehen meist gar
   nicht auf der Liste; nachrüsten geht später.
10. **Menge ändern** = alten Anteil raus, neuen rein. Ein Haken darf dabei
    verloren gehen.
11. **Ohne Plan** werden Einträge nur gespeichert und kommen mit dem ersten
    Plan auf die Liste.
12. **Jede Zutat höchstens einmal** in „Jede Woche“.
13. **„Nie einkaufen“ gewinnt**, ohne Sperre: Die Zeile ist auf der Liste
    versteckt, die Seite „Jede Woche“ zeigt den Eintrag mit dem Hinweis „nie
    kaufen“.

## Comments

**06.12.2026 — umgesetzt.** `weekly_items` (eine Zeile pro Zutat) und
`shopping_item_weekly_sources` (Herkunft und Anteil) in `server/schema.sql`;
CRUD in `server/weekly.ts`, die Listen-Seite in `server/shopping.ts`
(`writeWeeklyLines` in `applyPlan`s Transaktion, `addWeeklyLine` /
`removeWeeklyLine` für Änderungen unter der Woche, Herkunft „Jede Woche“ in
`readSources`). Das Zählen und Abziehen teilen sich Gerichte und „Jede Woche“
über `putLine` / `takeLine`. Abgezogen wird über die Herkunftszeile, nicht über
den Schlüssel, weil der sich beim Ändern der Menge gerade verschoben hat.
Eine Einheit, die ein Eintrag braucht, lässt sich nicht löschen. Web: Seite
`WeeklyPage.tsx`, Link „Jede Woche ›“ über „Nie einkaufen ›“.

Im Browser geprüft: Eintrag vor dem ersten Plan kommt mit dem Plan, gleiche
Joghurt-Zeile wird mitgezählt (2×, aus: Müsli, Jede Woche), neuer Eintrag
erscheint sofort, Menge ändern teilt die Zeile wieder auf, „nie kaufen“-Hinweis
auf der Seite.
