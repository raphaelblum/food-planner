# 01 — Saison-Schema und Seed-Saisons

**Was zu bauen ist:** Das Fundament, ohne dass die App sich verhält. Nach diesem
Ticket kennt die Datenbank Saisons, ordnet sie Zutaten zu, hält die
Rezept-Übersteuerungen und bringt den Boost-Knopf mit — sichtbar ist davon
nichts.

Drei Tabellen (SPEC „Saison"):

- `seasons` — Name (eindeutig), Aktiv-Zustand, optional `month_from`/`month_to`
  (1–12). Ein Zeitraum darf über den Jahreswechsel laufen (`from > to`, z. B.
  9–2); beide Monate sind entweder gesetzt oder beide leer. Dazu das
  Ablehn-Kennzeichen als **Jahresangabe** (`declined_year`), nicht als Flag —
  sonst gilt eine Ablehnung für immer.
- `ingredient_seasons` — die Zuordnung. Eine Zutat hat **höchstens eine** Saison,
  also gehört das als Spalte an die Zutat oder als Tabelle mit `UNIQUE` auf
  `ingredient_id`; die Entscheidung liegt beim Umsetzen.
- `recipe_season_overrides` — Rezept × Saison × Richtung (`remove` | `add`).
  Beides muss speicherbar sein: Dosenkürbis streicht die geerbte Kürbissaison,
  Raclette wählt Winter dazu, ohne dass eine Zutat sie mitbringt.

Dazu `rotation_season_boost` mit Default `2` in `settings`, gelesen über
denselben `need()`-Pfad wie die anderen Rotations-Knöpfe (`draw.ts`) — der Wert
`1` schaltet den Boost ab.

Der Seed legt die **elf Saisons aus SPEC „Seed-Saisons (Österreich)"** an, alle
**aus** und mit ihren Monaten, idempotent wie die anderen Seeds
(`ON CONFLICT DO NOTHING`).

Bewusst **nicht** Teil davon: die Zuordnung der Seed-Saisons zu den schon
vorhandenen Zutaten. Ob der Seed Namen abgleicht, ob er Varianten trifft und was
beim App-Update passiert, ist offen und liegt bei
[WF-011](../../../wayfinder/WF-011-season-backfill.md). Dieses Ticket legt die
Saisons an, mehr nicht.

**Blocked by:** Nichts — kann sofort starten.

**Status:** ready-for-agent

- [x] `schema.sql` kennt Saisons, die Zutaten-Zuordnung und die Rezept-Übersteuerungen; eine Zutat kann nicht zwei Saisons haben
- [x] Ein Zeitraum über den Jahreswechsel ist speicherbar; halb gesetzte Zeiträume sind es nicht
- [x] Das Ablehn-Kennzeichen trägt ein Jahr
- [x] `rotation_season_boost` steht mit `2` in `settings` und wird wie die anderen Knöpfe gelesen
- [x] Die elf Seed-Saisons stehen mit ihren Monaten in der Datenbank, alle aus
- [x] Der Seed läuft zweimal ohne Duplikate und ohne einen von Hand geänderten Zustand zurückzusetzen
- [x] Keine Zuordnung von Seed-Saisons zu bestehenden Zutaten (das ist WF-011)
- [x] `npm run typecheck` und `npm test` laufen durch

## Comments

**2026-08-19 — umgesetzt.** Die drei Tabellen stehen in `server/schema.sql`, Seed
und Boost-Default in `server/db.ts`, geprüft von `server/seasons.test.ts` (8
Tests).

Zwei Entscheidungen, die das Ticket offen gelassen hatte:

- **Die Zuordnung ist eine eigene Tabelle** `ingredient_seasons`, nicht eine
  Spalte an `ingredients`. Der `ingredient_id` ist dort Primärschlüssel — damit
  sagt das Schema selbst „höchstens eine Saison je Zutat", und der ganze Rest
  bleibt rein additiv: `CREATE TABLE IF NOT EXISTS` genügt, es braucht kein
  `ALTER TABLE` und keinen Eintrag in `migrate()`.
- **Die Übersteuerung** trägt `mode` (`remove` | `add`) mit
  `PRIMARY KEY (recipe_id, season_id)`, womit ein Rezept dieselbe Saison nicht
  gleichzeitig streichen und dazuwählen kann.

Der Zeitraum liegt als `month_from`/`month_to` mit `CHECK`, dass beide oder
keiner gesetzt sind; `month_from > month_to` ist der Zeitraum über den
Jahreswechsel und trifft nur Kraut (9–2). Das Ablehn-Kennzeichen ist
`declined_year` und trägt ein Jahr.

Nachgeprüft an einer Kopie der echten `dev.db`: die drei Tabellen entstehen auf
einer bestehenden Datenbank, die elf Saisons kommen dazu, und die vorhandenen
fünf Rezepte samt Plan bleiben unberührt. Ein zweiter Start setzt einen von Hand
geworfenen Schalter nicht zurück (eigener Test gegen eine echte Datei, weil jede
`":memory:"`-Datenbank einen ersten Start vortäuschen würde).
