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

- [ ] „Neu würfeln" ersetzt genau eine Karte und lässt die übrigen unangetastet
- [ ] Mehrmals hintereinander würfeln zeigt kein Rezept doppelt, solange noch Kandidaten übrig sind
- [ ] Sind keine Kandidaten mehr übrig, bleibt die Karte gefüllt und sagt es
- [ ] „Manuell ersetzen" bietet nur Rezepte des passenden Typs, ohne archivierte, und erlaubt auch ein in den letzten zwei Wochen gekochtes
- [ ] Ein manuell gesetztes Rezept überlebt das Neu-Würfeln anderer Karten
- [ ] Die Auswahl erscheint am Handy als Bottom-Sheet, am Desktop als Dialog
