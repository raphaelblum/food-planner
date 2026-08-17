# 08 — Einkaufsliste: Offenes oben, Erledigtes gruppiert

Status: ready-for-agent

**Beobachtung aus der ersten echten Nutzung (17.08.2026):** Beim Einkaufen
muss man durch die ganze Liste scrollen, weil abgehakte und gestrichene
Positionen an ihrem Platz bleiben.

**Wunsch:** Abgehakte Sachen und als „haben wir noch daheim" markierte Sachen
sollen sichtbar bleiben, aber gruppiert — die noch zu holenden Items stehen
beim Einkaufen oben, das Erledigte gesammelt darunter.

## Entscheidungen (17.08.2026)

1. **Zwei Hälften auf einer Seite:** oben, was noch zu holen ist; darunter unter
   der Überschrift „Erledigt" alles Abgehakte und Gestrichene. Kein Einklappen —
   von unten wird ein Häkchen auch zurückgenommen, und auf Papier will man die
   ganze Liste.
2. **Abhaken animiert die Zeile nach unten**, statt sie springen zu lassen: die
   Zeile bleibt 300 ms an ihrem Platz und sinkt weg (`sink` in `app.css`), erst
   dann gruppiert die Liste neu. Sonst läge nach dem Tap sofort die
   nachgerutschte Zeile unter dem Finger.
3. **Die Kategorie-Gruppierung bleibt in beiden Hälften erhalten** — der Weg
   durch den Laden ordnet eine Einkaufsliste, auch die erledigte. Leere Gruppen
   entfallen statt als Überschrift über nichts zu stehen.
4. **Gestrichenes zählt als erledigt** und steht in derselben Hälfte: es wird
   nicht gekauft, also gehört es nicht zu dem, was noch zu holen ist. Keine
   dritte Gruppe.
5. **Das Hinzufügen-Feld steht über der Erledigt-Hälfte.** Etwas dazuschreiben
   gehört zum Einkauf, also dorthin, wo der Einkauf ist — nicht hinter alles,
   was schon im Wagen liegt.
6. Zurücknehmen geht ohne Animation: die Korrektur gehört sofort wieder nach
   oben. Streichen ebenso — das ⋯-Menü schließt sich dabei, das trägt den
   Übergang.

## Comments

**17.08.2026 — umgesetzt** in `web/src/ShoppingPage.tsx` (`split`, `Group`,
`tick`) und `web/src/app.css` (`shop-done-head`, `@keyframes sink`). Rein im
Browser: die API liefert die Liste unverändert. `SINK_MS` und die
Animationsdauer müssen zusammenpassen, das steht an beiden Stellen. Wer
`prefers-reduced-motion` gesetzt hat, bekommt die Umgruppierung ohne Bewegung.

`sinking` ist ein Set, nicht eine id: mit einer einzelnen id verlor die erste
Zeile ihre Animation, sobald zwei Häkchen schnell hintereinander kamen.

Geprüft an einer Kopie der echten dev.db: Aufteilung samt Kategorie-Überschriften
in beiden Hälften, Zeile bleibt beim Abhaken mit laufender `sink`-Animation oben
und landet danach unter ihrer eigenen Kategorie im Erledigt-Teil, zwei schnelle
Häkchen sinken beide, Zurücknehmen holt die Zeile wieder nach oben. Die
Bewegung selbst ließ sich im Testbrowser nicht filmen (versteckte Panes
pausieren Animationen und drosseln Timer) — geprüft ist, dass die Animation mit
der richtigen Dauer läuft, nicht wie sie aussieht.
