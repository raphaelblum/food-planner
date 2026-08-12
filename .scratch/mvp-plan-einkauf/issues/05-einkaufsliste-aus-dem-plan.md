# 05 — Einkaufsliste aus dem Plan

**Was zu bauen ist:** Übernehmen erzeugt die Einkaufsliste und wirft den Nutzer
direkt in den Einkauf-Bereich, weil das der nächste Schritt ist. Dort steht,
was für die Woche zu kaufen ist.

Die Liste entsteht aus den Zutaten aller Gerichte des Plans. Aggregiert wird
durch **Zählen identischer Positionen**: gleiche Zutat, gleiche Menge, gleiche
Einheit werden eine Zeile mit Multiplikator („2× 200 g Tomaten"). Mengen werden
nie summiert und Einheiten nie umgerechnet — „2× 200 g Tomaten" und
„1× 1 Dose Tomaten" sind zwei Zeilen. Zu jeder Zeile wird mitgeschrieben, aus
welchen Gerichten sie stammt; sichtbar wird das erst in Ticket 06.

Angezeigt wird nach Kategorie der Zutat gruppiert, mit den Überschriften als
Sticky-Header, weil sie dem Weg durch den Laden folgen. Solange die Kategorien
noch nicht pflegbar sind (Ticket 07), stehen die meisten Zutaten unter
`Sonstiges` — das ist erwartet und kein Fehler dieses Tickets. Dazu ein Zähler
über der Liste.

Interaktion — Abhaken, Streichen, Freitext — kommt in Ticket 06. Hier geht es um
die richtigen Zeilen in der richtigen Reihenfolge.

**Blocked by:** 04 — Plan übernehmen.

**Status:** ready-for-agent

- [ ] Beim Übernehmen entsteht die Einkaufsliste zum Plan und die App wechselt in den Einkauf-Bereich
- [ ] Identische Positionen stehen als eine Zeile mit Multiplikator; unterschiedliche Menge oder Einheit bleiben getrennte Zeilen
- [ ] Keine Zeile summiert Mengen oder rechnet Einheiten um
- [ ] Die Herkunft jeder Zeile ist gespeichert, auch mehrere Gerichte pro Zeile
- [ ] Die Liste ist nach Kategorie gruppiert, die Überschriften bleiben beim Scrollen oben stehen
- [ ] Ein Zähler zeigt den Umfang der Liste
- [ ] Ein Reload zeigt dieselbe Liste; sie wird nicht bei jedem Aufruf neu berechnet
- [ ] Ohne Plan für die Woche sagt der Einkauf-Bereich, dass zuerst ein Plan übernommen werden muss
- [ ] Ein ersetzter Plan ersetzt auch seine Einkaufsliste
