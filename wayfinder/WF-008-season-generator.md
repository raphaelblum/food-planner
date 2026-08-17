---
ticket_id: WF-008
title: "Saison im Generator: Boost-Faktor, Pool-Ausschluss, Fallback"
type: grilling
status: resolved
blocked_by: []
---

## Question

Wie greift die Saison exakt in den Auswahl-Algorithmus (SPEC „gewichteter
Zufall“) ein? Beschlossen ist: Rezepte inaktiver Saisons fliegen aus dem
Kandidaten-Pool, Rezepte aktiver Saisons bekommen einen moderaten
Gewichts-Boost. Offen:

- **Boost-Formel:** Multiplikator auf das Rotationsgewicht
  `min(wochen, 12)²`? Welcher Default-Faktor, und heißt „als Setting
  justierbar“ ein Eintrag in der `settings`-Tabelle wie die anderen Knöpfe?
- **Mehrere aktive Saisons:** stapelt sich der Boost, wenn ein Rezept in zwei
  aktiven Saisons liegt, oder gilt er einmal?
- **Fallback:** Der bestehende Fallback lockert zu strenge Slot-Filter — muss
  er auch den Saison-Ausschluss lockern können, wenn der Pool sonst leer ist,
  oder bleibt der Ausschluss hart?
- **Neu-würfeln & manuell ersetzen:** Neu-würfeln zieht mit denselben Regeln
  (inkl. Saison-Ausschluss?); die manuelle Ersetzen-Liste zeigt laut Beschluss
  auch Außer-Saison-Rezepte — gekennzeichnet?
- **Frühstücks-Slot:** unterliegt der Frühstücks-Pool denselben Saison-Regeln,
  oder bleibt er unberührt (er hat laut SPEC bewusst keine Filter)?

## Answer

**Entschieden in der Grillrunde 2026-08-17.** Der Reihe nach, weil jede Antwort
die nächste trägt:

- **Wann ist ein Rezept in Saison?** Die wirksame Saison-Menge eines Rezepts ist
  das von den Zutaten Geerbte, nach Abwahl und Zusatz am Rezept. Gewürfelt wird
  ein Rezept nur, wenn **jede** Saison dieser Menge aktiv ist; ein Rezept ohne
  Saison ist immer dabei. Eine aktive Saison rettet die inaktive Partnerin
  nicht — eine inaktive Saison heißt, dass diese Zutat nicht im Laden liegt, und
  der Spargel im Risotto wird nicht dadurch verfügbar, dass die Erdbeeren es
  sind.
- **Boost-Formel:** `gewicht = min(wochen, 12)² × rotation_season_boost`, also
  ein Multiplikator auf das fertige Rotationsgewicht. Er verschiebt die
  Rangfolge innerhalb der saisonalen Gruppe nicht und kann nicht vom
  Gewichts-Deckel geschluckt werden, anders als ein Bonus vor dem Quadrieren.
- **Mehrere aktive Saisons:** der Boost gilt **einmal**. Saisonal ist ein Ja
  oder Nein, keine Menge; bei einem Multiplikator würde Stapeln ein Rezept aus
  drei aktiven Saisons auf ×8 heben und den Plan allein füllen.
- **Default-Faktor 2**, als Zeile `rotation_season_boost` in der
  `settings`-Tabelle neben den anderen Rotations-Knöpfen und über denselben
  `need()`-Pfad gelesen. Damit schaltet der Wert `1` den Boost ab, ohne den Code
  zu ändern. Zum Maß: bei ~40 Hauptgerichten, von denen 6 in Saison sind, geht
  der saisonale Anteil der Ziehung von ~15 % auf ~26 % — im Vier-Slot-Plan etwa
  eine saisonale Karte statt einer halben.
- **Fallback: der Ausschluss bleibt hart.** Außer-Saison-Rezepte kommen gar
  nicht in die Kandidatenliste und stehen damit außerhalb der bestehenden
  Nachgeben-Kette. Sperre und Zeitfilter geben nach, weil sie Wünsche sind; die
  Saison gibt nicht nach, weil sie eine Tatsache über den Laden ist. Ein Slot
  kommt eher leer zurück — dass ein Entwurf weniger Karten als Slots hat, ist
  ohnehin erlaubt.
- **Frühstück bleibt unberührt:** kein Ausschluss, kein Boost, der
  Frühstücks-Pool würfelt wie bisher. Eine Saison-Markierung an einem
  Frühstücks-Rezept ist damit reine Anzeige. Der Ausschluss sitzt also im
  gemeinsamen Pool-Lesen, greift dort aber nur für `main`.
- **Neu-würfeln** zieht mit denselben Regeln, weil es dasselbe Pool-Lesen
  benutzt; Entwurf und Neu-würfeln können nicht auseinanderlaufen. Bleibt nur
  Außer-Saison übrig, antwortet es mit demselben ehrlichen Nichts, das es heute
  bei einem unerfüllbaren Zeitfilter gibt.
- **Manuell ersetzen** erreicht weiter jedes Rezept, in einer flachen Liste in
  normaler Reihenfolge. Eine saisonale Zeile trägt ihren Saison-Namen wie in der
  Rezeptliste (WF-007); bei einer inaktiven steht er gedämpft und die Zeile ist
  abgeblendet, aber voll wählbar.
- **Unbeachtete Saisons** bekommen keinen Sonderfall: nie eingeschaltet ist
  inaktiv, und ihre Rezepte sind draußen. Das Netz dagegen steht schon aus
  WF-007 — der Punkt am Navigationspunkt und die Karte im Saison-Bereich, sobald
  die hinterlegten Monate die Saison fällig melden.
- **Leere Karten erklären sich:** die Ziehung meldet mit, wie viele Kandidaten
  sie als außer Saison verworfen hat, und der Entwurfs-Hinweis nennt es
  („… gab es kein Rezept mehr — 5 Rezepte sind außer Saison“). Der heutige
  Wortlaut, der allein die Pool-Größe verantwortlich macht, wird damit falsch
  und weicht.

Nicht Sache dieser Karte und weiter bei
[WF-010](./WF-010-season-spec.md): das Saison-Merkmal auf einer fertigen
Plan-Karte, und ob Ausschalten im Zeitraum als Ablehnen zählt.
