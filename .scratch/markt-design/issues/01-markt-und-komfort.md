# 01 — Gestaltung „Markt“ und Komfort

Status: ready-for-agent

**Herkunft:** Drei Prototypen vom 23.12.2026 (A „Ruhig“, B „Markt“, C
„Emaille“). Gewählt wurde B, dazu der Auftrag, Fehlendes im Alltag zu ergänzen.

## Entscheidungen (24.12.2026)

1. **Das Motiv wird erraten, nicht gespeichert** (`web/src/motif.ts`). Erst der
   Name, dann die Zutaten; Auffälliges vor Grundzutaten. Neue Fälle gehören als
   Zeile in `motif.test.ts`.
2. **Icons und Bilder sind Inline-SVG**, die Schrift (Gabarito) wird
   mitgeliefert. Nichts wird zur Laufzeit aus dem Netz geladen.
3. **„Schon gekocht“ ist eine Notiz** (`done` an `plan_items` und
   `plan_dishes`), die Rotation liest sie nicht.
4. **Ids von Plan- und Listenzeilen kommen nie wieder** (`freshId` in
   `server/db.ts`). SQLite vergibt die Ids gelöschter Zeilen neu, und ein Handy
   mit altem Stand hakte dann ein fremdes Gericht ab.
5. **Haken gehen nebeneinander hinaus** (`web/src/listSync.ts`): Eine hängende
   Anfrage hält die anderen nicht auf, angezeigt wird erst, wenn alle zurück
   sind.
6. **Umordnen nach 1,8 s Ruhe** löst das sofortige Absinken aus Ticket 08 der
   MVP-Einkaufsliste ab.

## Offen

- Zwei Pläne in derselben Kalenderwoche: Der zweite ersetzt den ersten, auch
  wenn daraus schon gekocht wurde (SPEC „Entwurf → Übernahme“, Punkt 5). Die App
  fragt jetzt nach, die Regel selbst ist unverändert.
- Bearbeiten beide Handys zugleich dasselbe Rezept, gewinnt das spätere
  Speichern.
