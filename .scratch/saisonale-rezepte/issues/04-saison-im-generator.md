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

**Status:** done

- [x] Ein Hauptgericht mit einer inaktiven Saison wird nicht gewürfelt, auch wenn eine zweite Saison desselben Rezepts aktiv ist
- [x] Ein Rezept ohne Saison ist immer im Pool
- [x] Der Boost ist ein Multiplikator auf das Rotationsgewicht und greift einmal je Rezept, unabhängig von der Zahl aktiver Saisons
- [x] `rotation_season_boost = 1` verhält sich wie ohne Boost
- [x] Der Ausschluss fällt im Fallback nicht — ist nur Außer-Saison übrig, kommt die Karte nicht
- [x] Neu-würfeln folgt denselben Regeln und antwortet mit nichts, wenn nur Außer-Saison übrig ist
- [x] Der Frühstücks-Pool ist von beidem unberührt
- [x] Die Antwort des Entwurfs trägt die Zahl der als außer Saison verworfenen Rezepte
- [x] `npm run typecheck` und `npm test` laufen durch

## Comments

**2026-08-23 — umgesetzt.** Beide Eingriffe stehen in `server/draw.ts`, geprüft
von 14 neuen Tests in `draw.test.ts` (158 gesamt). Sieben von ihnen fallen um,
wenn man Ausschluss und Boost herausnimmt; die anderen sieben sind Wächter für
das, was sich **nicht** ändern durfte — Frühstück, Rezept ohne Saison, Boost
gleich 1, archiviert ist nicht außer Saison.

Der Ausschluss sitzt in `readPool()`, also im gemeinsamen Pool-Lesen: Entwurf
und Neu-würfeln können damit nicht auseinanderlaufen, und weil der Fallback
(`pickOne`) nur noch aus diesem Pool wählt, gibt der Ausschluss von selbst nie
nach — Sperre und Zeitfilter fallen, die Saison nicht, und eher bleibt die Karte
leer.

Entscheidungen, die das Ticket offen gelassen hatte:

- **`drawDraft()` antwortet mit `{ slots, outOfSeason }`** statt mit einer Liste.
  Die Zahl ist eine Eigenschaft des Pools, nicht eines Slots, und ein zweiter
  Weg, sie zu holen, könnte eine andere Zahl liefern als die, mit der gezogen
  wurde. Die elf bestehenden Aufrufe in `draw.test.ts` und `plan.test.ts` lesen
  jetzt `.slots`; `routes.ts` gibt `outOfSeason` neben `missing` mit.
- **Der Boost hängt an `seasonal()`** — `type === "main"` und mindestens eine
  Saison. Nach dem Ausschluss ist „hat eine Saison" gleichbedeutend mit „hat
  eine aktive Saison", also braucht das Gewicht die Aktiv-Prüfung nicht noch
  einmal.
- **Archiviert wird vor der Saison gefiltert.** Ein archiviertes Kürbisgericht
  zählt nicht als außer Saison — sonst nennt der Hinweis eine Zahl, die auch
  eine eingeschaltete Saison nicht kleiner macht.
- **Die Tests nutzen die elf Seed-Saisons** statt eigener: der Name ist
  eindeutig, und ein `INSERT` mit „Kürbissaison" fällt am `UNIQUE` um. Eine
  Saison kommt über eine `add`-Übersteuerung ans Rezept — der kürzeste Weg zur
  wirksamen Menge, ohne Zutaten zu verdrahten.
- **`Draft.outOfSeason` steht schon in `web/src/api.ts`**, damit die Deklaration
  nicht hinter der Antwort des Servers zurückbleibt. Angezeigt wird die Zahl in
  Ticket 05.
- **Die Testnamen ab dem Abschnitt „Season" sind englisch**, wie CLAUDE.md es
  verlangt und der Rest des Features geschrieben ist; die deutschen darüber
  bleiben, wie sie sind.

Am laufenden Server geprüft: mit eingeschalteter Kürbissaison zieht der Entwurf
`Kürbisrisotto` mit, ausgeschaltet fehlt es und die Antwort trägt
`missing: 1, outOfSeason: 1`.
