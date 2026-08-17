---
ticket_id: WF-010
title: "SPEC.md um das Saison-Kapitel erweitern"
type: task
status: resolved
blocked_by: [WF-007, WF-008]
---

## Question

Das Ziel dieses Karten-Abschnitts: SPEC.md bekommt ein Saison-Kapitel, das die
Beschlüsse aus dem Charting (2026-08-13), dem UI-Prototyp (WF-007) und der
Generator-Grillrunde (WF-008) zusammenführt — Datenmodell (Saison-Entität,
Zutat-Zuordnung, Rezept-Override), Aktivierungslogik mit Zeitraum-Hinweis,
Generator-Regeln, UI-Verortung. Die Seed-Saisons kommen aus WF-009.

Danach ist der Weg frei: Implementierungs-Tickets können wie beim MVP unter
`.scratch/` geschnitten werden — das liegt hinter dem Ziel dieser Karte.

## Answer

**Geschrieben am 2026-08-17:** [SPEC.md](../SPEC.md) hat das Kapitel „Saison“ —
Entität und Zeitraum, Zuordnung über die Zutat mit Rezept-Übersteuerung,
Aktivierung samt Vorschlag in beide Richtungen, Generator-Wirkung,
Oberfläche, Seed-Kalender. Dazu geändert: der Auswahl-Algorithmus hat Schritt 1b
und den Boost, „Entwurf → Übernahme“ nennt die Saison bei Neu-würfeln und
Ersetzen, und die Oberfläche zählt vier Bereiche statt drei.

Drei Fragen fielen beim Schreiben an und sind mit entschieden:

- **Saison-Name auch auf der Plan-Karte** (Entwurf und übernommener Plan), nicht
  nur an der Rezeptzeile — sonst sieht der Boost nach Glück aus. Damit ist der
  Fog-of-War-Punkt aus WF-007 erledigt.
- **Ausschalten im Zeitraum zählt als Ablehnen** und setzt dasselbe
  Jahres-Kennzeichen wie „Heuer nicht“; Einschalten hebt es auf. Beide Gesten
  sagen dasselbe, und nach bewusstem Ausschalten erneut zu fragen wäre die App,
  die widerspricht. Erledigt den zweiten Fog-of-War-Punkt aus WF-007.
- **Krautsaison kulinarisch geseedet** (September–Februar statt Juni–November
  frisch): als Lagergemüse ist Kraut fast ganzjährig da, die schaltbare Saison
  lohnt sich für deftige Herbst- und Wintergerichte. Sie ist damit die einzige
  Seed-Saison über den Jahreswechsel — woraus die Spec die Regel zieht, dass ein
  Zeitraum wickeln darf und das Saison-Jahr am Beginn hängt.

**Nicht enthalten:** die Erst-Befüllung des Bestands. Das ist
[WF-011](./WF-011-season-backfill.md) und fehlt als eigener Abschnitt; der Rest
des Kapitels steht ohne sie, und die Umsetzung kann davor beginnen.
