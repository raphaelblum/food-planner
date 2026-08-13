---
ticket_id: WF-008
title: "Saison im Generator: Boost-Faktor, Pool-Ausschluss, Fallback"
type: grilling
status: open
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
