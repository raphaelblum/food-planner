# 06 — Einkaufsliste im Supermarkt

**Was zu bauen ist:** Die Liste wird zum Werkzeug für den Einkauf — einhändig
bedienbar, zu zweit gleichzeitig benutzbar, notfalls auf Papier.

- **Abhaken** über die ganze Zeile als Tap-Fläche, nicht über eine kleine
  Checkbox. Der Zustand liegt auf dem Server, damit zwei Handys sich beim
  arbeitsteiligen Einkaufen sehen; abgehaktes bleibt sichtbar, aber gedimmt und
  durchgestrichen. Der Zähler aus Ticket 05 zeigt jetzt den Fortschritt
  („7 / 24 im Wagen").
- **⋯-Menü** je Zeile für das Seltene, das im Laden nicht im Weg stehen darf:
  „haben wir noch daheim" (streichen, vor dem Einkauf) und die Herkunft der
  Position („aus: Kürbisrisotto").
- **Freitext-Einträge** am Listenende für alles, was in keinem Rezept steht
  („Klopapier"), abhakbar und streichbar wie die übrigen Zeilen und wieder
  entfernbar.
- **Druckansicht** über eine Print-Media-Query: helle, schnörkellose Liste ohne
  Navigation, Chips und Buttons.

Ob die Liste hell oder dunkel ist, hat der Prototyp offen gelassen — folge dem,
was die übrige App tut, das ist keine Entscheidung für dieses Ticket.

**Blocked by:** 05 — Einkaufsliste aus dem Plan.

**Status:** ready-for-agent

- [x] Ein Tap irgendwo auf der Zeile hakt ab und wieder ab
- [x] Der Zustand überlebt Reload und ist auf einem zweiten Gerät zu sehen
- [x] Abgehaktes bleibt an seinem Platz, gedimmt und durchgestrichen
- [x] Der Zähler zeigt Abgehaktes zu Gesamt
- [x] Das ⋯-Menü erlaubt Streichen und zeigt die Gerichte, aus denen die Position kommt
- [x] Gestrichenes ist als „haben wir" erkennbar und vom Abgehakten unterscheidbar
- [x] Freitext-Einträge lassen sich anlegen, abhaken, streichen und löschen
- [x] Der Druck (oder die Druckvorschau) zeigt die Liste ohne Navigation und Bedienelemente
- [x] Am Desktop ab 900 px funktioniert alles ebenso, ohne zweiten Codepfad

## Comments

**2026-08-12, Agent:** Die Druckansicht ist gebaut — `@media print` in
`app.css` nimmt Tab-Leiste, ⋯-Buttons, das Freitext-Feld und den Dialog weg,
setzt helle Farben und löst die Sticky-Header. Das Kästchen bleibt stehen, damit
die Liste auf Papier mit dem Stift weitergeführt werden kann.

Der Haken bleibt offen, weil die Prüfung fehlt, nicht die Umsetzung: die
Browser-Werkzeuge dieser Session können keine Druckvorschau rendern. Geprüft ist
nur, dass die Regeln fehlerfrei geparst werden und ihre Selektoren die
vorhandenen Elemente treffen. Ein Blick mit ⌘P im Einkauf-Bereich schließt den
Punkt.

**2026-08-13, Agent:** Der Haken ist gesetzt. Geprüft mit Playwright über
`emulateMedia({ media: "print" })` gegen den gebauten Stand: die Liste steht auf
Weiß, Tab-Leiste, ⋯-Buttons, Freitext-Feld und „Hinzufügen" fehlen, die Kästchen
und der Zähler bleiben. Bei 1280 px und bei 390 px dasselbe Bild. Ein offener
⋯-Dialog verschwindet mit, weil `.sheet` im Backdrop `.sheet-back` liegt.
Die Zutat, die als „haben wir" gestrichen ist, druckt sehr blass — auf Papier
gewollt, sie soll nicht gekauft werden.
