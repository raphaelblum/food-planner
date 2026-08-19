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

- [ ] `schema.sql` kennt Saisons, die Zutaten-Zuordnung und die Rezept-Übersteuerungen; eine Zutat kann nicht zwei Saisons haben
- [ ] Ein Zeitraum über den Jahreswechsel ist speicherbar; halb gesetzte Zeiträume sind es nicht
- [ ] Das Ablehn-Kennzeichen trägt ein Jahr
- [ ] `rotation_season_boost` steht mit `2` in `settings` und wird wie die anderen Knöpfe gelesen
- [ ] Die elf Seed-Saisons stehen mit ihren Monaten in der Datenbank, alle aus
- [ ] Der Seed läuft zweimal ohne Duplikate und ohne einen von Hand geänderten Zustand zurückzusetzen
- [ ] Keine Zuordnung von Seed-Saisons zu bestehenden Zutaten (das ist WF-011)
- [ ] `npm run typecheck` und `npm test` laufen durch

## Comments
