# Food Planner — Produkt-Kern-Spec

Erste Spezifikation des fachlichen Verhaltens: Wochenplan-Generierung, Rotation,
Einkaufsliste und Rezept-Verwaltung. Tech-Stack und Deployment sind bewusst
ausgeklammert (siehe WF-001/WF-002). Beschlossen in der Grilling-Session vom
2026-08-05, aufgelöst damit WF-003 und WF-004.

## Nutzungskontext

- 2 Personen, gemeinsames Rezept-Inventory, lokales Netzwerk, keine Auth.
- Geplant wird **1 Hauptspeise pro Ess-Tag** (ob mittags oder abends ist egal).
- Nicht jeder Tag wird verplant; es gibt freie Tage.
- Gekocht wird meistens in 4 Portionen (2 Personen × 2 Tage).
- Sonntags wird **Frühstücks-Mealprep** für Mo–Mi gemacht (Pool: 5–10 Rezepte,
  z. B. Chia-Pudding).
- Pool aktuell ca. 20 Hauptgericht-Rezepte.

## Rezept

### Felder

| Feld | Typ | Pflicht | Anmerkung |
|---|---|---|---|
| Name | Text | ja | |
| Typ | `hauptgericht` \| `fruehstueck` | ja | strikt getrennte Pools |
| Portionen | Zahl | ja | fix pro Rezept (typisch 4, manche 2), **keine Skalierung** |
| Aktive Arbeitszeit | Minuten | ja | Schnippeln, Rühren, am Herd stehen |
| Gesamtzeit | Minuten | ja | inkl. passiver Ofen-/Schmorzeit |
| Zutaten | Liste (Zutat + Menge + Einheit) | ja | siehe unten |
| Link | URL | nein | Original-Rezept (Blog, Thermomix, YouTube) |
| Notizen | Freitext | nein | z. B. „weniger Salz“, „passt gut zu Salat XYZ“ |

Bewusst **nicht** enthalten: Anleitungstext (die App ist ein Planer, kein
Kochbuch — das „Wie“ steht hinterm Link oder im Kopf) und Foto.

### Zeit-Kategorien

Beide Zeiten werden automatisch kategorisiert (`schnell` / `mittel` / `lang`).
Schwellwerte sind zentral definiert und änderbar; Startwerte:

| Kategorie | Aktive Arbeitszeit | Gesamtzeit |
|---|---|---|
| schnell | ≤ 25 min | ≤ 30 min |
| mittel | 26–45 min | 31–60 min |
| lang | > 45 min | > 60 min |

### Zutaten und Einheiten

- **Zutaten sind eigene Entitäten**, keine Freitexte pro Rezept. Beim
  Rezept-Erfassen wird per Autocomplete ausgewählt oder neu angelegt. Damit ist
  „Tomate“ über alle Rezepte hinweg garantiert dieselbe Zutat.
- **Einheiten sind eine feste Auswahlliste** (kein Freitext), erweiterbar über
  eine simple Verwaltungsansicht. Startliste: `g`, `kg`, `ml`, `l`, `Stück`,
  `Dose`, `Packung`, `Glas`, `Bund`, `EL`, `TL`, `Prise`. Der Cookidoo-Import
  hängt eine unbekannte Einheit ebenfalls an (siehe unten).

### Import aus einem Cookidoo-Link

Der Link steht als **erstes Feld** im Rezept-Editor, weil er die halbe Eingabe
erledigt. Erkennt die App darin einen Cookidoo-Link, holt sie die Seite und
füllt Name, Portionen, beide Zeiten und die Zutaten. Das passiert von selbst,
kurz nach dem Einfügen; ein „Holen“ daneben wiederholt es.

- **Gefüllt wird nur, was leer ist.** Ein selbst gesetzter Wert bleibt stehen.
  Stehen schon Zutaten in der Liste, ersetzt der Import sie nicht von selbst,
  sondern bietet „Zutaten ersetzen“ an.
- **Quelle** ist die Zutatenliste der öffentlichen Rezeptseite; ein Cookidoo-
  Abo ist nicht nötig. Die Anleitung wird nicht gelesen — die App bleibt ein
  Planer und verweist dafür auf den Link.
- **Mengen** werden in Zahl und Einheit getrennt (`½ TL` → 0,5 TL). Eine
  Spanne (`1–2 EL`) zählt als ihre Untergrenze, eine Zutat ohne Einheit als
  `Stück`.
- **Einheiten** werden auf eine Schreibweise gebracht (`Prisen` → `Prise`).
  Kennt die App eine Einheit nicht, hängt sie sie an die Auswahlliste an,
  statt die Menge zu verlieren — so kommt `Stängel` beim ersten Rezept mit
  Petersilie dazu.
- **Zeiten:** Cookidoos „Vorbereitung“ wird zur Arbeitszeit, die Gesamtzeit zur
  Gesamtzeit. Das ist eine Schätzung, die im Editor sichtbar und änderbar
  bleibt.
- **Fehlschläge** (kein Cookidoo-Link, Rezept gelöscht, kein Netz) stehen als
  Meldung am Feld; der Editor bleibt normal benutzbar.

Andere Rezeptportale bleiben außerhalb: sie liefern keine so verlässliche
Zutatenliste, und der Pool wächst nun einmal aus Cookidoo.

### Archivieren statt Löschen

Aussortierte Rezepte werden **archiviert**: raus aus Rotations-Pool und
Rezeptliste (einblendbar über Filter), aber weiterhin aus alten Plänen und
Koch-Events referenzierbar. Hartes Löschen ist nur für Rezepte erlaubt, die
noch nie in einem Plan vorkamen (Fehleingaben).

## Wochenplan

- Ein Plan besteht aus **N Hauptgerichten + optional 1 Frühstück**.
- N wird bei jeder Generierung angegeben (Default: zuletzt verwendeter Wert).
- Das Frühstück ist **abwählbar** (Default: dabei). Meistens wird eines
  gebraucht, aber nicht jede Woche. Ein Plan ohne Frühstück ist gültig.
- Der Plan ist eine **ungeordnete Liste ohne Tageszuordnung** — wann welches
  Gericht gekocht wird, entscheiden die Nutzer spontan.

### Generierungs-Eingaben

- Anzahl Hauptgericht-Slots.
- **Pro Hauptgericht-Slot** optional: Filter auf Arbeitszeit-Kategorie und/oder
  Gesamtzeit-Kategorie (Default: egal). Beispiel: „Slot 1: Arbeit schnell +
  Gesamt schnell; Slot 2: alles egal; Slot 3: Arbeit schnell, Gesamt egal.“
- Der Frühstücks-Slot ist **an oder aus** und hat **keine Filter** (Pool zu
  klein); die Zeitfelder der Frühstücks-Rezepte sind reine Info.

### Auswahl-Algorithmus (gewichteter Zufall)

Gilt identisch für Hauptgerichte und Frühstück, jeweils auf dem eigenen Pool:

1. **Kandidaten** = alle nicht archivierten Rezepte des passenden Typs, die die
   Slot-Filter erfüllen.
2. **Harte Sperre:** Rezepte, die in den letzten **2 Wochen** gekocht wurden
   (laut Koch-Events), werden ausgeschlossen.
3. **Gewicht** = `min(wochen_seit_letztem_kochen, 12)²`.
   Nie gekochte Rezepte zählen neutral wie 4 Wochen (Gewicht 16).
4. **Ziehung:** gewichteter Zufall ohne Zurücklegen (ein Rezept höchstens
   einmal pro Plan).
5. **Fallback:** Ist der Kandidaten-Pool leer (Filter zu streng bei kleinem
   Pool), wird das am längsten nicht gekochte passende Rezept genommen; die
   2-Wochen-Sperre fällt dabei als letztes.

Keine weiteren Sonderregeln (insbesondere keine Obergrenze für nie gekochte
Rezepte pro Plan).

### Entwurf → Übernahme

1. Der Generator zeigt einen **Plan-Entwurf**.
2. Pro Gericht: **„Neu würfeln“** (zieht mit denselben Filtern/Gewichten neu;
   bereits gezeigte Rezepte kommen in diesem Entwurf nicht wieder) oder
   **„Manuell ersetzen“** (freie Wahl aus der Rezeptliste, darf auch die
   2-Wochen-Sperre ignorieren).
3. **„Plan übernehmen“** macht den Entwurf zum Plan der Woche und erzeugt die
   Einkaufsliste.
4. **Übernahme = gekocht:** Beim Übernehmen wird pro Gericht ein Koch-Event
   (Rezept + Woche) geschrieben. Es gibt keine nachträgliche
   „doch nicht gekocht“-Korrektur.
5. Erneutes Übernehmen in derselben Woche **ersetzt** den bestehenden Plan;
   dessen Koch-Events werden zurückgenommen.

## Einkaufsliste

- Entsteht automatisch bei Plan-Übernahme aus den Zutaten aller Gerichte.
- **Aggregation = Zählen identischer Positionen**, niemals Mengen-Summierung
  oder Einheiten-Umrechnung: gleiche Zutat + gleiche Menge + gleiche Einheit →
  eine Zeile mit Multiplikator. Beispiel: „2× 200 g Tomaten“ und
  „1× 1 Dose Tomaten“ sind zwei getrennte Zeilen.
- Pro Position ist einsehbar (aufklappbar), **aus welchen Gerichten** sie
  stammt.
- Funktionen:
  - **Abhaken** beim Einkaufen (Zustand wird gespeichert, auch arbeitsteilig
    auf zwei Handys sinnvoll).
  - **Streichen** vor dem Einkauf („haben wir noch daheim“).
  - **Manuelle Freitext-Einträge** für Nicht-Rezept-Artikel („Klopapier“).
- **Kein Vorrats-Inventar** — bewusst entschieden; das Streichen deckt den
  Bedarf.

## Speicherung

- **Koch-Events** (Rezept + Woche der Übernahme) werden dauerhaft behalten;
  die Rotation braucht mindestens 12 Wochen Rückblick.
- **Alte Wochenpläne** inkl. Einkaufslisten bleiben ebenfalls erhalten; die UI
  zeigt primär den aktuellen Plan (ein Archiv ist kein Muss für die erste
  Version).

## Oberfläche

Entschieden in den Prototypen zu WF-005 und WF-006 (Details und Begründung
dort):

- Drei Bereiche — **Plan, Einkauf, Rezepte**. Am Handy als Tab-Leiste unten, am
  Desktop ab 900 px als Seitenleiste; dieselbe Struktur, eine Media Query.
- Der Generator ist ein **Schritt-Flow**: Einstellungen → Entwurf → Übernehmen.
  Übernehmen wechselt direkt in den Einkauf-Bereich.
- Die Einkaufsliste ist auf **einhändige Bedienung im Supermarkt** ausgelegt:
  ganze Zeile abhaken, Streichen und Herkunft hinter einem ⋯-Menü,
  Kategorie-Überschriften, Zähler, druckbar.
- Der Rezept-Editor ist eine **eigene Seite** über der Rezeptliste, kein
  Overlay. Zutaten werden als strukturierte Zeilen erfasst (Menge · Einheit ·
  Name mit Autocomplete, das neue Zutaten anlegt); die Zeit-Kategorie steht
  live unter dem Minutenfeld. Validiert wird beim Speichern, angezeigt als
  Sammel-Banner und am Feld.

## Bewusst außerhalb dieser Spec

- Portions-Skalierung und Einheiten-Umrechnung
- Tageszuordnung der Gerichte
- Anleitungstexte und Fotos
- Vorrats-Inventar
- Nährwert-Tracking, Auth, Mobile Apps und Rezept-Import aus anderen Portalen
  als Cookidoo (siehe WAYFINDER.md „Out of scope“)
- Tech-Stack, Deployment, Backup (WF-001, WF-002, offen)
