# 07 — Übersteuerung im Rezept-Editor

**Was zu bauen ist:** Die zwei Richtungen, in denen ein Rezept von seinen Zutaten
abweichen darf. Ohne dieses Ticket erbt jedes Rezept stur und Dosenkürbis macht
die Suppe zum Herbstgericht.

Der Editor bekommt **keinen Saison-Abschnitt** (WF-007, SPEC „Oberfläche"):

- **Abwählen an der Zutatenzeile.** Die geerbte Saison hängt als Merkmal an der
  Zutatenzeile, die sie mitbringt, und wird dort gestrichen. Damit steht die
  Übersteuerung da, wo man den Grund sieht — bei der Zutat, nicht in einer Liste
  weiter unten.
- **Dazuwählen über eine eigene Zeile** unter der Zutatenliste, für eine Saison,
  die keine Zutat mitbringt (Raclette → Winter).

Gestrichenes bleibt sichtbar gestrichen, nicht weg — sonst sieht das Rezept beim
nächsten Öffnen aus wie eines, das nie eine Saison hatte, und niemand weiß, ob
die Zuordnung fehlt oder abgewählt wurde.

Zu bedenken: die geerbte Saison ändert sich, wenn sich die Zuordnung der Zutat
ändert (Ticket 03). Eine Abwahl hängt an Rezept **und** Saison, nicht an der
Zutatenzeile — verliert die Zutat später ihre Saison, ist die Abwahl gegenstandslos
und darf nicht als Zusatz wiederauftauchen.

**Blocked by:** Ticket 02, Ticket 03.

**Status:** ready-for-agent

- [ ] Die geerbte Saison steht an der Zutatenzeile, die sie mitbringt
- [ ] Streichen an der Zeile entfernt sie aus der wirksamen Menge und bleibt als gestrichen sichtbar
- [ ] Eine Zeile unter der Zutatenliste wählt eine Saison dazu, die keine Zutat mitbringt
- [ ] Der Editor hat keinen eigenen Saison-Abschnitt
- [ ] Verliert eine Zutat später ihre Saison, wird die Abwahl gegenstandslos und schlägt nicht in einen Zusatz um
- [ ] Speichern und erneutes Öffnen zeigt denselben Stand
- [ ] `npm run typecheck` und `npm test` laufen durch; am laufenden Server geprüft: abwählen, dazuwählen, speichern, neu öffnen

## Comments
