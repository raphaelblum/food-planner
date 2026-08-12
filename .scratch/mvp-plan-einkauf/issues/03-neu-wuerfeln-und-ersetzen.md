# 03 — Neu würfeln und manuell ersetzen

**Was zu bauen ist:** Der Entwurf wird verhandelbar. Passt ein Vorschlag nicht,
tauscht der Nutzer ihn einzeln aus, ohne den ganzen Plan neu zu würfeln.

Auf jeder Entwurfskarte zwei Icon-Buttons:

- **Neu würfeln** zieht für diesen Slot neu, mit denselben Filtern und
  Gewichten. Rezepte, die in diesem Entwurf schon gezeigt wurden, kommen nicht
  wieder — sonst dreht man sich im Kreis. Auch die anderen Karten des Entwurfs
  sind ausgeschlossen, ein Rezept steht weiter höchstens einmal im Plan.
- **Manuell ersetzen** öffnet die Rezeptliste zur freien Wahl: Suche und die
  Typ-Filter wie im Rezepte-Bereich, aber nur der Typ des Slots. Die freie Wahl
  darf die 2-Wochen-Sperre übergehen — wenn der Nutzer das Gericht will, will er
  es. Am Handy als Bottom-Sheet, ab 900 px als zentrierter Dialog.

Ist für „Neu würfeln" nichts mehr übrig, bleibt das Rezept stehen und der Nutzer
erfährt, warum — kein leerer Slot.

**Blocked by:** 02 — Plan-Entwurf würfeln.

**Status:** ready-for-agent

- [x] „Neu würfeln" ersetzt genau eine Karte und lässt die übrigen unangetastet
- [x] Mehrmals hintereinander würfeln zeigt kein Rezept doppelt, solange noch Kandidaten übrig sind
- [x] Sind keine Kandidaten mehr übrig, bleibt die Karte gefüllt und sagt es
- [x] „Manuell ersetzen" bietet nur Rezepte des passenden Typs, ohne archivierte, und erlaubt auch ein in den letzten zwei Wochen gekochtes
- [x] Ein manuell gesetztes Rezept überlebt das Neu-Würfeln anderer Karten
- [x] Die Auswahl erscheint am Handy als Bottom-Sheet, am Desktop als Dialog

## Comments

**2026-08-12 — umgesetzt.** Eine Karte wird über `POST /api/plan/draft/slot`
neu gezogen; dahinter steht `drawSlot` in `server/draw.ts`. Ist nach den
Ausschlüssen nichts übrig, antwortet die Route mit `recipe: null` statt mit
einem Fehler: die Karte behält ihr Rezept und sagt darunter, warum.

**Das Neu-Würfeln gibt den Filter nie auf** — anders als der Entwurf. Ticket 02
lässt den Filter als Letztes fallen, damit keine Karte leer bleibt; hier ist die
Karte schon gefüllt, und „mit denselben Filtern" (dieses Ticket, ebenso SPEC)
wäre nichts wert, wenn ein auf „schnell" gestellter Slot beim Würfeln einen
Dreistundenschmortopf bekäme. Deshalb ist die Auswahl in zwei Teile getrennt:
`pickFitting` zieht innerhalb des Filters und gibt dabei die Sperre auf,
`pickOne` hängt für den Entwurf die zwei Schritte an, die auch noch den Filter
fallen lassen. Genau dieses „nichts Passendes mehr da" ist der Fall, den der
Hinweis auf der Karte meint.

**Wer sich merkt, was schon gezeigt wurde, ist der Browser.** Der Entwurf wird
auf dem Server nie gespeichert, also kann er dort auch keine Historie haben.
`Draft` bekommt deshalb im Client ein Feld `seen`: jedes Rezept, das dieser
Entwurf gezeigt hat, auch die weggewürfelten. Es geht bei jedem Neu-Würfeln als
`exclude` mit. Der Filter der Karte reist ohnehin schon mit ihr (Ticket 02), so
braucht das Neu-Würfeln die Einstellungen nicht noch einmal.

**Die freie Wahl schließt weniger aus als der Würfel.** Sie zeigt die Rezepte
des Slot-Typs ohne archivierte und ohne die, die auf einer anderen Karte stehen
— ein Rezept steht höchstens einmal im Plan. Weggewürfeltes darf dagegen wieder
gewählt werden, und die 2-Wochen-Sperre gilt hier nicht: die Rotation bindet den
Würfel, nicht den Nutzer.

Die Auswahl benutzt `.sheet-back`/`.sheet` aus der Einkaufsliste, also dasselbe
Markup für Bottom-Sheet und Dialog ab 900 px; neu ist nur `.pick-list`, damit
eine lange Liste im Sheet scrollt statt es zu sprengen.

Nachgeprüft am laufenden Server (eigene Wegwerf-Datenbank, `data/dev.db`
unberührt): eine Karte gewürfelt, während die anderen stehen blieben; mehrmals
hintereinander gewürfelt ohne Wiederholung; ein auf „schnell" gestellter Slot,
dem die schnellen Rezepte ausgingen, mit dem Hinweis auf der gefüllten Karte
statt mit dem langen Rezept; ein frischer Entwurf ohne den Hinweis der alten
Karte; die freie Wahl ohne die Rezepte der anderen Karten; Sheet am Handy,
zentrierter Dialog bei 1280 px. 97 Tests grün, `npm run typecheck` sauber.
