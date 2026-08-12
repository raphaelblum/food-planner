# 02 — Plan-Entwurf würfeln

**Was zu bauen ist:** Der Bereich Plan wird benutzbar. Der Nutzer stellt ein, wie
viele Hauptgerichte er diese Woche kochen will, schränkt einzelne Gerichte auf
eine Zeit-Kategorie ein, entscheidet über das Frühstück und bekommt auf einen
Druck einen Plan-Entwurf vorgeschlagen.

Der Einstellungs-Schritt aus dem Prototyp: ein Stepper für die Anzahl
Hauptgerichte, darunter je Gericht zwei Filter-Chips (Arbeitszeit, Gesamtzeit),
die durch `egal → schnell → mittel → lang` rotieren, und eine Checkbox für das
Frühstück, standardmäßig angehakt. Die zuletzt benutzte Anzahl ist beim nächsten
Mal voreingestellt.

Der Entwurfs-Schritt zeigt eine Karte pro Gericht mit Name, beiden Zeiten
(farbig nach Kategorie, wie in der Rezeptliste) und Portionen. Ein Entwurf ist
noch nichts Bleibendes: er lebt im Browser, bis er übernommen wird (Ticket 04).

Gezogen wird auf dem Server, weil dort die Koch-Historie liegt. Hauptgerichte
und Frühstück laufen durch dieselbe Ziehung, jeweils auf ihrem eigenen Pool;
der Frühstücks-Slot kennt keine Filter. Die Regeln stehen in `SPEC.md`
(Abschnitt „Auswahl-Algorithmus"), die Zahlen dahinter in der `settings`-Tabelle
(`rotation_lock_weeks`, `rotation_weight_cap`, `rotation_never_cooked_weeks`) —
sie gehören nicht als Literale in den Code:

```
Gewicht = min(Wochen seit letztem Kochen, 12)²      // nie gekocht zählt wie 4 Wochen → 16
```

Die Ziehung ist der Teil, den man nicht von Hand nachprüfen kann, also braucht
sie Tests: dass die Sperre greift, dass ein länger nicht gekochtes Rezept
häufiger gezogen wird als ein frisches, dass kein Rezept zweimal im Plan landet,
und dass ein leerer Kandidaten-Pool nicht in einer leeren Karte endet, sondern
im Fallback (das am längsten nicht gekochte passende Rezept; die 2-Wochen-Sperre
fällt als letztes).

**Blocked by:** 01 — Prefactor: Bereichsseiten und Server-Routen.

**Status:** ready-for-agent

- [x] Im Bereich Plan lassen sich Anzahl Hauptgerichte, Filter je Slot und Frühstück an/aus einstellen; die Anzahl ist beim nächsten Aufruf vorbelegt
- [x] „Plan generieren" zeigt für jeden Slot eine Karte mit Name, Arbeitszeit, Gesamtzeit und Portionen
- [x] Ein Slot mit Filter liefert nur Rezepte der gewählten Kategorien
- [x] Rezepte der letzten zwei Wochen erscheinen nicht im Entwurf
- [x] Kein Rezept steht zweimal im selben Entwurf
- [x] Archivierte Rezepte werden nie gezogen
- [x] Ist der Pool nach Filtern und Sperre leer, kommt trotzdem ein Vorschlag statt einer Lücke oder eines Fehlers
- [x] Sperre, Deckel und der Wert für nie Gekochtes kommen aus `settings`, nicht aus dem Code
- [x] Tests decken Sperre, Gewichtung, Ziehung ohne Zurücklegen und Fallback ab
- [x] Frühstück aus heißt: Entwurf ohne Frühstücks-Karte, und das ist gültig

## Comments

**2026-08-06 — umgesetzt.** Die Ziehung steht in `server/plan.ts`, die Wochen-
Rechnung daneben in `server/weeks.ts` (ISO-Wochen wie `2026-W32`, Abstände in
ganzen Wochen). Ein Slot ist überall dasselbe Ding — Typ plus die zwei
Kategorien —, deshalb laufen Hauptgerichte und Frühstück durch denselben Aufruf,
jeder auf seinem Pool. Der Endpunkt ist `POST /api/plan/draft`; die Antwort gibt
den Filter je Karte mit zurück, damit Ticket 03 einzeln neu würfeln kann, ohne
die Einstellungen wieder zu kennen.

Die Anzahl Hauptgerichte liegt im `localStorage` statt in `settings`: sie ist
eine Gewohnheit des Geräts, keine Regel des Plans, und braucht so keinen
Schreib-Endpunkt. Der Entwurf selbst lebt in `App`, nicht in `PlanPage` — so
übersteht er einen Blick in die Rezepte und ist für Ticket 04 schon da.

**Zwei Entscheidungen, die die Spec offen lässt:**

1. **Der Fallback gibt die Sperre auf, bevor er den Filter aufgibt.** „Die
   2-Wochen-Sperre fällt als letztes" (SPEC) und „ein Slot mit Filter liefert nur
   Rezepte der gewählten Kategorien" (dieses Ticket) widersprechen sich, wenn
   nach Filter und Sperre nichts übrig ist. Vorrang hat der Filter: wer „schnell"
   einstellt und einen Dreistundenschmortopf bekommt, hat die Einstellung
   umsonst gemacht. Erst wenn *kein* Rezept den Filter erfüllt, fällt auch der,
   damit die Karte nicht leer bleibt.
2. **Ein nie gekochtes Rezept gewinnt den Fallback** gegen jedes gekochte. Die
   neutralen 4 Wochen gelten nur fürs Gewicht; „am längsten nicht gekocht" nimmt
   die Frage wörtlich.

Ist der Pool kleiner als der Plan, kommen weniger Karten — doppelt darf kein
Rezept stehen. Der Entwurf sagt dann, wie viele Slots leer blieben, statt die
Lücke unerklärt zu lassen.

Nachgeprüft am laufenden Server (eigene Wegwerf-Datenbank, `data/dev.db`
unberührt): Kategorie-Filter, die Sperre gegen zwei frisch gekochte Rezepte,
Frühstück an und aus, das Merken der Anzahl über einen Reload, archivierte
Rezepte draußen, und der Hinweis bei 7 Slots auf einem Pool von 3. 41 Tests
grün, `npm run typecheck` sauber.
