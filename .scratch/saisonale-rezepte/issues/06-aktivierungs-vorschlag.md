# 06 — Der Aktivierungs-Vorschlag

**Was zu bauen ist:** Das Netz gegen die vergessene Saison. Der Ausschluss ist
hart (Ticket 04), also verschwinden die Rezepte einer nie eingeschalteten Saison
still aus dem Würfel — dieser Vorschlag ist das Einzige, was davor bewahrt.

- **Wo er erscheint:** ein Punkt am Navigationspunkt „Saison" und eine Karte oben
  im Saison-Bereich. **Der Plan-Bereich bleibt frei davon** — ein Banner im
  Generator würde beim Kochen-Planen nach Verwaltung fragen.
- **In beide Richtungen:** „Es ist April — Spargelsaison einschalten?" und, für
  eine Saison, die noch an ist, obwohl ihr Zeitraum vorbei ist,
  „Marillensaison ausschalten?". Ohne die Gegenrichtung bliebe sie bis zum
  nächsten Juli an.
- **„Heuer nicht"** setzt das Ablehn-Jahr, ohne die Saison einzuschalten; danach
  fragt die App in diesem Saison-Jahr nicht wieder. Einschalten hebt es auf
  (Ticket 02).
- **Ausschalten im Zeitraum zählt als Ablehnen** und setzt dasselbe Ablehn-Jahr
  (SPEC „Aktivierung und Vorschlag"). Beide Gesten sagen „nicht heuer", und nach
  einem bewussten Ausschalten nächste Woche wieder gefragt zu werden, wäre die
  App, die widerspricht. Achtung: Ausschalten **außerhalb** des Zeitraums ist
  keine Ablehnung, sondern das Befolgen des Ausschalt-Vorschlags.

Fällig oder nicht rechnet der Server (Ticket 02); dieses Ticket zeigt es und
verdrahtet die drei Gesten.

**Blocked by:** Ticket 03.

**Status:** ready-for-agent

- [ ] Ein Punkt am Navigationspunkt, sobald mindestens eine Saison fällig ist — in beide Richtungen
- [ ] Eine Karte oben im Saison-Bereich benennt die fällige Saison und bietet Einschalten bzw. Ausschalten an
- [ ] Der Plan-Bereich zeigt nichts davon
- [ ] „Heuer nicht" schaltet nicht ein und lässt die Frage für dieses Saison-Jahr ruhen
- [ ] Ausschalten innerhalb des Zeitraums lässt die Frage ebenfalls ruhen; Ausschalten außerhalb setzt kein Kennzeichen
- [ ] Nach dem Einschalten fragt die App im nächsten Saison-Jahr wieder
- [ ] `npm run typecheck` und `npm test` laufen durch

## Comments
