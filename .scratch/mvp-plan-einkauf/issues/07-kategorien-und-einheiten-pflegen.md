# 07 — Zutaten-Kategorien und Einheiten pflegen

**Was zu bauen ist:** Die Kategorie-Überschriften der Einkaufsliste werden
brauchbar. Heute bekommt jede neue Zutat `Sonstiges` und es gibt keinen Weg, das
zu ändern — die Gruppierung aus Ticket 05 sortiert also alles in einen Haufen.

Die Kategorie wird dort geändert, wo die falsche Einordnung auffällt: im
⋯-Menü der Einkaufsliste, beim Stehen vor dem falschen Regal. Ein Griff, und die
Zutat ist ab dem nächsten Plan richtig einsortiert. Kein vierter Bereich in der
Navigation.

Die Kategorien selbst sind die aus dem Prototyp — Obst & Gemüse, Kühlregal,
Vorrat, Sonstiges — und liegen so, dass sie sich ohne Code-Änderung erweitern
lassen, wie die Zeit-Schwellen und die Rotations-Zahlen. Ihre Reihenfolge ist der
Weg durch den Laden und bestimmt die Reihenfolge der Überschriften.

Dazu die Einheiten, die die Spec als „simple Verwaltungsansicht" vorsieht: die
Liste sehen, umbenennen und sortieren. Nötig, weil der Cookidoo-Import
selbstständig Einheiten anhängt (`Stängel`) und niemand eine Schreibweise
korrigieren oder eine falsch geratene Einheit loswerden kann. Löschen nur, solange
keine Zutat einer Zeile sie benutzt.

**Blocked by:** 06 — Einkaufsliste im Supermarkt (das ⋯-Menü lebt dort).

**Status:** ready-for-agent

- [x] Im ⋯-Menü einer Zeile lässt sich die Kategorie der Zutat setzen; die Zeile springt sofort unter die richtige Überschrift
- [x] Die geänderte Kategorie gilt auch für die nächste Einkaufsliste
- [x] Die Kategorien und ihre Reihenfolge stehen an einer Stelle, die ohne Code-Änderung erweiterbar ist
- [x] Die Überschriften folgen dieser Reihenfolge, nicht dem Alphabet
- [x] Die Einheitenliste ist einsehbar, umbenennbar und sortierbar
- [x] Eine benutzte Einheit lässt sich nicht löschen, und die App sagt, warum
- [x] Umbenennen einer Einheit ändert sie in allen Rezepten mit, ohne Mengen zu verlieren
