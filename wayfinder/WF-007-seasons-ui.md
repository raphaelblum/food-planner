---
ticket_id: WF-007
title: "Saisons-UI: Bereich, Schalter, Editor-Markierung, Aktivierungs-Vorschlag"
type: prototype
status: resolved
blocked_by: []
---

## Question

Wie sieht die Saison-Verwaltung in der App aus? Zu klären per Wegwerf-Prototyp
(wie WF-005/WF-006, gegen die bestehende Navigation Plan / Einkauf / Rezepte):

- **Wo lebt der Saisons-Bereich?** Eigener Navigationspunkt, Unterseite der
  Rezepte, oder Teil einer Verwaltungs-Seite (wie Zutaten/Einheiten)?
- **Der Aktiv-Schalter:** Wie schaltet man eine Saison an/aus, und wo sieht man
  auf einen Blick, welche Saisons gerade aktiv sind (auch im Generator)?
- **Markierung an der Zutat:** Wie ordnet man einer Zutat ihre Saison zu
  (Zutaten-Verwaltung)?
- **Übersteuerung im Rezept-Editor:** Wie zeigt der Editor die geerbten
  Saisons, und wie wählt man ab bzw. dazu (Beschluss: beides möglich)?
- **Der Aktivierungs-Vorschlag:** Wo und wann schlägt die App „Es ist April —
  Spargelsaison aktivieren?“ vor (Banner beim Generieren? Hinweis im
  Saisons-Bereich?), und wie lehnt man ab, ohne jede Woche wieder gefragt zu
  werden?

## Prototyp

Drei Varianten liegen auf dem Branch `prototype/wf-007-seasons-ui` unter
`prototype/wf-007-seasons-ui/` — nicht auf `main`, wie schon bei WF-005 und
WF-006. Zum Anschauen: `npm install && npm run dev` in dem Ordner, umschalten
über `?variant=A|B|C`. Was jede Variante beantwortet, steht in ihrer README und
im Kopfkommentar ihrer Datei:

- **A — Verwaltungsseite:** Seite über der Rezeptliste wie die Einheiten,
  Schiebeschalter je Zeile, Zuordnung von der Saison aus, Vorschlag als Banner
  im Generator.
- **B — Eigener Bereich:** vierter Navigationspunkt mit Zwölf-Monats-Kalender,
  der Balken ist der Schalter, Zuordnung von der Zutat aus, Vorschlag als Punkt
  am Tab.
- **C — Kein eigener Ort:** keine Seite; geschaltet wird als Chip-Reihe im
  Generator, zugeordnet in der Zutaten-Verwaltung, und es fragt nie etwas.

Die beiden beschlossenen Grenzfälle (Dosenkürbis raus, Raclette → Winter rein)
stecken in den Seed-Daten, damit jede Variante sie zeigen muss.

## Answer

**Variante B — „Eigener Bereich" (entschieden 2026-08-13).** Die Saison bekommt
einen vierten Navigationspunkt neben Plan, Einkauf und Rezepte. Damit sind die
fünf Fragen der Karte so beantwortet:

- **Wo:** eigener Bereich, am Handy als vierter Tab, ab 900 px als vierter
  Eintrag der Seitenleiste. Er öffnet auf dem Jahr, nicht auf einer Liste.
- **Der Aktiv-Schalter:** ein Balken je Saison über zwölf Monatsspalten, und der
  Balken ist selbst der Schalter. Was aktiv ist, liest man am Jahresbild ab;
  der gefüllte Bereich ist der hinterlegte Zeitraum, eine Linie markiert den
  laufenden Monat. Geschaltet wird trotzdem von Hand — die Monate schalten nie.
- **Markierung an der Zutat:** von der Zutat aus, als Tabelle aller Zutaten mit
  einem Auswahlfeld je Zeile, im selben Bereich hinter dem Umschalter
  „Jahr / Zutaten".
- **Übersteuerung im Rezept-Editor:** kein eigener Abschnitt. Die geerbte Saison
  hängt als Merkmal an der Zutatenzeile, die sie mitbringt, und wird dort
  gestrichen; eine Saison ohne saisonale Zutat kommt über eine eigene Zeile
  unter der Zutatenliste dazu.
- **Der Aktivierungs-Vorschlag:** ein Punkt am Navigationspunkt plus eine Karte
  oben im Saison-Bereich. Der Plan bleibt frei davon. „Heuer nicht" setzt ein
  Kennzeichen an der Saison, das erst das Einschalten wieder aufhebt.

Dazu fiel im Prototyp die Gegenrichtung an, die die Karte nicht gefragt hatte:
eine Saison, die noch aktiv ist, obwohl ihr Zeitraum vorbei ist, bekommt
dieselbe Karte mit „Ausschalten". Ohne sie bliebe die Marillensaison bis zum
nächsten Juli an.

Noch offen und damit Sache von [WF-010](./WF-010-season-spec.md):

- **Ausschalten ≠ ablehnen.** Wer eine Saison im Zeitraum ausschaltet, wird
  wieder gefragt, weil nur „Heuer nicht" das Kennzeichen setzt. Ob das richtig
  ist oder ob Ausschalten innerhalb des Zeitraums als Ablehnung zählen soll,
  ist nicht entschieden.
- **Das Kennzeichen kennt kein Jahr.** Im Prototyp steht „heute" fest, also war
  ein Jahreswechsel nicht zu prüfen. Die Umsetzung braucht eine Jahresangabe,
  sonst gilt eine Ablehnung für immer.
- **Saison-Badges auf Plan-Karten.** Der Prototyp zeigt das Merkmal auf der
  Rezeptliste (Saison-Name je aktiver Saison), aber der Plan-Bereich endet beim
  Einstellungs-Schritt. Wie eine Saison auf einer fertigen Plan-Karte liest,
  ist offen.
