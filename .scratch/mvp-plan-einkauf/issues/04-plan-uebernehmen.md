# 04 — Plan übernehmen

**Was zu bauen ist:** Aus dem Entwurf wird der Plan der Woche. Danach zeigt der
Bereich Plan nicht mehr den Generator, sondern was diese Woche gekocht wird —
so lange, bis der Nutzer bewusst neu generiert.

„Plan übernehmen" schreibt den Plan der laufenden Kalenderwoche und pro Gericht
ein Koch-Event. Genau das speist die Rotation aus Ticket 02: unmittelbar nach dem
Übernehmen ist im nächsten Entwurf zu sehen, dass die gerade gekochten Rezepte
gesperrt sind. Das ist die Probe, dass der Kreis geschlossen ist.

Weil der Schritt laut Spec nicht zurückgeholt werden kann, steht der Hinweis
„Übernehmen zählt die Gerichte als gekocht" direkt unter dem Button, nicht in
einem Dialog danach.

Übernehmen in einer Woche, für die schon ein Plan besteht, **ersetzt** ihn: der
alte Plan verschwindet samt seiner Koch-Events, damit eine Korrektur die
Historie nicht doppelt zählt. Pläne früherer Wochen und deren Koch-Events
bleiben dauerhaft stehen — die Rotation braucht zwölf Wochen Rückblick. Eine
Archiv-Ansicht ist nicht Teil dieses Tickets.

Der Wechsel in den Einkauf-Bereich beim Übernehmen kommt mit Ticket 05, weil es
dort erst etwas zu sehen gibt.

**Blocked by:** 02 — Plan-Entwurf würfeln.

**Status:** ready-for-agent

- [x] „Plan übernehmen" speichert den Plan der aktuellen ISO-Woche mit allen Gerichten des Entwurfs
- [x] Pro Gericht entsteht ein Koch-Event auf diese Woche
- [x] Der Bereich Plan zeigt danach den Plan der Woche, mit einem Weg zurück in den Generator („Neu generieren")
- [x] Ein Neustart der App oder ein Reload zeigt weiter den Plan der Woche, nicht den leeren Generator
- [x] Nochmal übernehmen in derselben Woche ersetzt Plan und Koch-Events, statt sie zu verdoppeln
- [x] Pläne und Koch-Events früherer Wochen bleiben unberührt
- [x] Ein direkt danach erzeugter Entwurf enthält keines der eben übernommenen Rezepte
- [x] Der Hinweis auf die Unumkehrbarkeit steht am Button
