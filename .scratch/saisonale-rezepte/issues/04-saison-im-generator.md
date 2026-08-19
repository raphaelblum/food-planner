# 04 — Saison im Generator: Ausschluss und Boost

**Was zu bauen ist:** Die Wirkung, um die es beim ganzen Feature geht — der
Würfel achtet auf die Saison. Beschlossen in
[WF-008](../../../wayfinder/WF-008-season-generator.md), festgehalten in SPEC
„Auswahl-Algorithmus".

Zwei Eingriffe in `draw.ts`, beide **nur für Hauptgerichte**:

- **Ausschluss im Kandidaten-Lesen:** Ein Rezept ist nur würfelbar, wenn **jede**
  Saison seiner wirksamen Menge aktiv ist. Eine aktive rettet die inaktive
  Partnerin nicht. Ein Rezept ohne Saison ist immer dabei. Der Ausschluss sitzt
  im gemeinsamen Pool-Lesen (`readPool`), damit Entwurf und Neu-würfeln nicht
  auseinanderlaufen können.
- **Boost im Gewicht:** `min(wochen, 12)² × rotation_season_boost` für ein Rezept
  mit mindestens einer Saison — **einmal**, nicht je Saison. Drei aktive Saisons
  ergeben nicht ×8.

**Der Ausschluss gibt nie nach.** Sperre und Zeitfilter fallen im Fallback, die
Saison nicht — eher bleibt ein Slot leer. Der Entwurf verträgt weniger Karten als
Slots (`missing`), das ist der Weg hier.

**Frühstück bleibt unberührt:** kein Ausschluss, kein Boost.

Dazu die Zahl für den Hinweis: die Ziehung meldet mit, **wie viele Kandidaten sie
als außer Saison verworfen** hat, damit der Entwurf es sagen kann. Die Anzeige
selbst ist Ticket 05.

**Blocked by:** Ticket 02.

**Status:** ready-for-agent

- [ ] Ein Hauptgericht mit einer inaktiven Saison wird nicht gewürfelt, auch wenn eine zweite Saison desselben Rezepts aktiv ist
- [ ] Ein Rezept ohne Saison ist immer im Pool
- [ ] Der Boost ist ein Multiplikator auf das Rotationsgewicht und greift einmal je Rezept, unabhängig von der Zahl aktiver Saisons
- [ ] `rotation_season_boost = 1` verhält sich wie ohne Boost
- [ ] Der Ausschluss fällt im Fallback nicht — ist nur Außer-Saison übrig, kommt die Karte nicht
- [ ] Neu-würfeln folgt denselben Regeln und antwortet mit nichts, wenn nur Außer-Saison übrig ist
- [ ] Der Frühstücks-Pool ist von beidem unberührt
- [ ] Die Antwort des Entwurfs trägt die Zahl der als außer Saison verworfenen Rezepte
- [ ] `npm run typecheck` und `npm test` laufen durch

## Comments
