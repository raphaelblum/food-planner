---
ticket_id: WF-005
title: UI/UX Wireframes — Plan-Generator & Einkaufsliste
type: prototype
status: resolved
blocked_by: [WF-003]
---

## Question

**Wie sieht der UI/UX Flow für Plan-Generierung und Einkaufslisten-Anzeige aus?**

Konkret:
1. **Plan-Generator Screen:**
   - Input: Anzahl Frühstücke, Anzahl Hauptgerichte, Verteilung nach Geschwindigkeit
   - Button: "Generate Plan"
   - Output: Wochenplan (Mo-So) mit Rezepten

2. **Einkaufsliste:**
   - Wie präsentieren wir die aggregierten Zutaten?
   - Mit Häkchen zum Abhaken?
   - Kategorien (optional)?
   - Druck-Freundlich?

3. **Navigation:**
   - Tabs / Menu? (Plan, Rezepte, Einkaufsliste, Einstellungen)
   - Mobile vs. Desktop Layout?

## Context

- Mobil-responsive (Smartphone im Heimnetzwerk)
- Zielgruppe: Schnell + einfach zu nutzen
- Use Case: Jede Woche 10 Minuten investieren

## Verdikt (2026-08-05)

**Gewinner: Variante A** („Tabs & Schritte“), mit der Einkaufslisten-Zeile aus
Variante C. Variante B ist verworfen.

### Navigation — drei Bereiche, zwei Gewänder

Plan, Einkauf, Rezepte sind die drei Bereiche. Dieselbe Struktur bedient beide
Geräte, per Media Query ab 900 px umgeschaltet — ein Markup, kein zweiter
Codepfad:

- **Handy:** Tab-Leiste am unteren Rand.
- **Desktop:** Seitenleiste links (220 px), Inhalt zentriert auf max. 680 px,
  Overlays werden zu zentrierten Dialogen statt Bottom-Sheets.

Die App wird am PC genauso benutzt wie am Handy — die reine Bottom-Tab-Optik
von Variante A wirkte dafür zu sehr nach „Mobile-App“. Der Ausschlag für A war
aber die Struktur, nicht die Optik: nur A hat ein Navigationsgerüst, in dem die
Rezeptverwaltung aus WF-006 einen Platz hat. B und C hätten dafür nachträglich
Navigation erfinden müssen.

### Plan-Generator — Schritt-Flow

1. **Einstellungen:** Stepper für die Anzahl Hauptgerichte, darunter je Gericht
   zwei Filter-Chips (Arbeitszeit, Gesamtzeit), die durch
   `egal → schnell → mittel → lang` durchrotieren.
2. **Entwurf:** eine Karte pro Gericht mit Name, beiden Zeiten (farbig nach
   Kategorie) und Portionen; „Neu würfeln“ und „Manuell ersetzen“ als
   Icon-Buttons auf der Karte. Manuell ersetzen öffnet die Rezeptliste
   (Bottom-Sheet am Handy, Dialog am Desktop).
3. **Übernehmen** wechselt in den Einkauf-Bereich, weil das der nächste Schritt
   ist. Der Hinweis „Übernehmen zählt die Gerichte als gekocht“ steht direkt
   unter dem Button, weil der Schritt laut SPEC nicht rückholbar ist.

**Frühstück ist optional** — eine Checkbox neben dem Stepper, standardmäßig
angehakt. „Selten brauchen wir keins“, aber es kommt vor. Das ändert die SPEC:
statt „genau 1 Frühstück“ jetzt 0 oder 1. Siehe [SPEC.md](../SPEC.md).

### Einkaufsliste — Struktur aus Variante C

Der meistgenutzte Screen, und der einzige, der unterwegs einhändig bedient
wird. Deshalb aus C übernommen:

- **Ganze Zeile ist die Tap-Fläche** zum Abhaken, nicht nur eine kleine
  Checkbox.
- **Sekundäres hinter ein ⋯-Menü:** „haben wir noch daheim“ (streichen) und die
  Herkunft der Position („aus: Kürbisrisotto“). Beides ist selten gebraucht und
  darf im Supermarkt nicht im Weg stehen.
- **Kategorie-Überschriften** (Obst & Gemüse, Kühlregal, Vorrat, Sonstiges) als
  Sticky-Header — sie folgen dem Weg durch den Laden.
- **Abgehaktes bleibt sichtbar**, aber gedimmt und durchgestrichen; dazu ein
  Zähler „7 / 24 im Wagen“.
- **Freitext-Eingabe** am Listenende für Nicht-Rezept-Artikel.
- **Druckansicht** über eine Print-Media-Query (helle, schnörkellose Liste).

Offen gelassen: ob die Liste hell oder dunkel ist. Variante C war dunkel, das
ist Geschmackssache und keine Struktur-Entscheidung.

Aus B übernommen wird nur der Fortschritts-Zähler. Die Verteilungs-Eingabe
(„4 Gerichte, davon 2 schnelle“) ist näher am Denken beim Planen als vier
Filterzeilen und wäre als Schnelleingabe über den Slot-Filtern denkbar —
bewusst zurückgestellt, bis sich die Slot-Filter im Alltag als zu umständlich
erweisen.

### Prototyp

Alle drei Varianten liegen auf dem Wegwerf-Branch **`prototype/wf-005-ui`**
(eigenständige Vite-App, `?variant=A|B|C`, Floating-Bar zum Umschalten). Auf
`main` bleibt nur dieses Verdikt. Zum Nachsehen:

```bash
git switch prototype/wf-005-ui
cd prototype/wf-005-ui && npm install && npm run dev
```

## Goal

Wireframes/Mockups (auch rough sketches) für:
- Plan-Generator UI
- Einkaufslisten-Anzeige
- Mobile Layout

So dass der Nutzer sieht: "Ja, so will ich das nutzen" (oder "Nein, ich hätte es anders erwartet")
