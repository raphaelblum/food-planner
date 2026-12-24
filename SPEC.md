# Food Planner — Produkt-Kern-Spec

Erste Spezifikation des fachlichen Verhaltens: Wochenplan-Generierung, Rotation,
Einkaufsliste und Rezept-Verwaltung. Tech-Stack und Deployment sind bewusst
ausgeklammert (siehe WF-001/WF-002). Beschlossen in der Grilling-Session vom
2026-08-05, aufgelöst damit WF-003 und WF-004.

Das Kapitel [Saison](#saison) kam später dazu (Charting 2026-08-13,
WF-007 bis WF-009, zusammengeführt in WF-010 am 2026-08-17).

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

Gilt identisch für Hauptgerichte und Frühstück, jeweils auf dem eigenen Pool.
Der einzige Unterschied betrifft die Saison: der Saison-Ausschluss in Schritt 1
und der Boost in Schritt 3 gelten **nur für Hauptgerichte** (siehe
[Saison](#saison)).

1. **Kandidaten** = alle nicht archivierten Rezepte des passenden Typs, die die
   Slot-Filter erfüllen. Bei Hauptgerichten fällt hier auch alles heraus, von
   dessen wirksamen Saisons nicht **jede** aktiv ist.
2. **Harte Sperre:** Rezepte, die in den letzten **2 Wochen** gekocht wurden
   (laut Koch-Events), werden ausgeschlossen.
3. **Gewicht** = `min(wochen_seit_letztem_kochen, 12)²`, bei Hauptgerichten mit
   mindestens einer Saison **× Saison-Boost** (Default 2).
   Nie gekochte Rezepte zählen neutral wie 4 Wochen (Gewicht 16).
4. **Ziehung:** gewichteter Zufall ohne Zurücklegen (ein Rezept höchstens
   einmal pro Plan).
5. **Fallback:** Ist der Kandidaten-Pool leer (Filter zu streng bei kleinem
   Pool), wird das am längsten nicht gekochte passende Rezept genommen; die
   2-Wochen-Sperre fällt dabei als letztes. **Der Saison-Ausschluss fällt
   nie** — eher bleibt ein Slot leer.

Keine weiteren Sonderregeln (insbesondere keine Obergrenze für nie gekochte
Rezepte pro Plan).

### Entwurf → Übernahme

1. Der Generator zeigt einen **Plan-Entwurf**.
2. Pro Gericht: **„Neu würfeln“** (zieht mit denselben Filtern/Gewichten neu,
   Saison-Regeln eingeschlossen; bereits gezeigte Rezepte kommen in diesem
   Entwurf nicht wieder), **„Manuell ersetzen“** (freie Wahl aus der
   Rezeptliste, darf auch die 2-Wochen-Sperre und die Saison ignorieren) oder
   **„Weglassen“**. Ein weiteres Gericht oder das Frühstück kommt mit „＋“ dazu,
   gewählt oder gewürfelt; „Alle neu“ würfelt den ganzen Entwurf noch einmal.
   Passt ein Gericht nicht zum Filter seines Slots (Fallback in Schritt 5 der
   Auswahl), sagt die Karte das.
3. **„Plan übernehmen“** macht den Entwurf zum Plan der Woche und erzeugt die
   Einkaufsliste.
4. **Übernahme = gekocht:** Beim Übernehmen wird pro Gericht ein Koch-Event
   (Rezept + Woche) geschrieben. Es gibt keine nachträgliche
   „doch nicht gekocht“-Korrektur.
5. Erneutes Übernehmen in derselben Woche **ersetzt** den bestehenden Plan;
   dessen Koch-Events werden zurückgenommen. Weil dabei Einkaufsliste, Häkchen
   und eigene Gerichte mitgehen, fragt die App vorher nach.
6. Der Entwurf bleibt im Browser, auch über ein Neuladen hinweg, höchstens
   sieben Tage. Übernimmt das andere Handy inzwischen einen Plan, verfällt er.

### Schon gekocht

Jedes Gericht des laufenden Plans lässt sich als **gekocht** markieren und
wieder zurücknehmen, eigene Gerichte eingeschlossen. Es rutscht dann ans Ende
und verblasst, damit beide sehen, was noch da ist. Die Markierung liegt am
Server und ist **reine Notiz**: Für die Rotation zählt weiter die Übernahme.

### Eigene Gerichte

Zum übernommenen Plan kommt per **„＋ Eigenes Gericht“** einmalig etwas
dazu, das kein Rezept ist, z. B. ein Fertiggericht oder Weißwurst. Es hat einen
Namen und optional Zutatenzeilen (Menge · Einheit · Zutat, wie im Rezept,
Einheit vorbelegt mit `Stück`).

- **Aus einem Cookidoo-Link:** Ein eingefügter Link füllt Name und
  Zutatenzeilen wie im Rezept-Editor — für ein Gericht, das man einmal kochen
  will, ohne es in die Rezepte und die Rotation zu nehmen. Der Link bleibt am
  Gericht: Die Plan-Karte öffnet ihn mit `↗` wie bei einem Rezept, auch in der
  Historie. Zeilen ohne Menge („nach Geschmack“) müssen ergänzt oder entfernt
  werden, weil die Liste eine Menge braucht.
- Die Zutaten kommen sofort auf die Einkaufsliste des Plans. Sie werden mit den
  Zeilen der Rezepte zusammengezählt und nach Kategorie einsortiert.
- Ein eigenes Gericht ist **kein Rezept**: Es steht nicht in der Rezeptliste,
  schreibt kein Koch-Event und spielt für die Rotation keine Rolle.
- Es lässt sich wieder entfernen. Dabei geht genau sein Anteil von der
  Einkaufsliste.
- Es gehört zu seinem Plan: Ersetzt eine erneute Übernahme in derselben Woche
  den Plan, geht es mit. In der Historie erscheint es beim Plan, zu dem es
  gehörte.

## Saison

Der Plan soll im Mai nach Spargel und im Oktober nach Kürbis greifen, ohne dass
jemand eine Liste pflegt. Dafür gibt es **Saisons**: benannte Zeiträume, die von
Hand geschaltet werden und den Würfel beeinflussen.

### Die Saison als Entität

- Eine Saison hat einen **Namen** („Spargelsaison“), einen **Aktiv-Zustand** und
  optional einen **Monats-Zeitraum** (von–bis).
- **Geschaltet wird ausschließlich von Hand.** Der Zeitraum schaltet nie
  selbst; aus ihm macht die App nur einen Vorschlag (siehe unten). Damit bleibt
  der Schalter die einzige Wahrheit darüber, was gilt — Witterung und Region
  verschieben echte Saisons um Wochen, das kann kein Kalender wissen.
- Ein Zeitraum darf **über den Jahreswechsel laufen** (September–Februar). Als
  **Saison-Jahr** gilt dann das Kalenderjahr, in dem der Zeitraum beginnt.
- Ein Zeitraum ist optional: eine Saison ohne Monate ist ein reiner
  Handschalter und schlägt nie etwas vor.

### Zuordnung: Zutat trägt, Rezept erbt

- **Saisonalität hängt an der Zutat.** Einer Zutat wird ihre Saison zugeordnet
  (Spargel → Spargelsaison); eine Zutat hat höchstens eine.
- **Das Rezept erbt** die Saisons seiner Zutaten. Es hat kein eigenes
  Saison-Feld, sondern nur **Übersteuerungen** in zwei Richtungen:
  - **Abwählen**, wo das Erben falsch ist (Dosenkürbis im Suppenrezept ist
    ganzjährig zu haben, also raus mit der Kürbissaison).
  - **Dazuwählen**, wo keine Zutat sie mitbringt (Raclette gehört in den
    Winter, ohne dass eine seiner Zutaten saisonal wäre).
- Die **wirksame Saison-Menge** eines Rezepts ist damit: geerbt aus den
  Zutaten, minus Abwahl, plus Zusatz. Sie ist das, worauf der Generator schaut.

### Aktivierung und Vorschlag

- **Fällig zum Einschalten** ist eine Saison, wenn der laufende Monat in ihrem
  Zeitraum liegt, sie aus ist und sie für dieses Saison-Jahr nicht abgelehnt
  wurde.
- **Fällig zum Ausschalten** ist eine Saison, die noch an ist, obwohl der
  laufende Monat außerhalb ihres Zeitraums liegt. Ohne diese Gegenrichtung
  bliebe die Marillensaison bis zum nächsten Juli an.
- Der Vorschlag erscheint als **Punkt am Navigationspunkt** und als **Karte im
  Saison-Bereich**. Der Plan-Bereich bleibt frei davon — ein Banner im
  Generator würde beim Kochen-Planen nach Verwaltung fragen.
- **Ablehnen gilt für ein Saison-Jahr.** „Heuer nicht“ setzt das Kennzeichen,
  ohne die Saison einzuschalten. **Eine Saison im Zeitraum auszuschalten setzt
  dasselbe Kennzeichen** — beide Gesten sagen „nicht heuer“, und nach einem
  bewussten Ausschalten nächste Woche wieder gefragt zu werden, wäre die App,
  die widerspricht. Einschalten hebt das Kennzeichen auf.

### Wirkung auf den Generator

Vollständig in [Auswahl-Algorithmus](#auswahl-algorithmus-gewichteter-zufall);
hier die Begründung:

- **Ausschluss:** Ein Hauptgericht ist nur würfelbar, wenn **jede** Saison
  seiner wirksamen Menge aktiv ist. Eine aktive rettet die inaktive Partnerin
  nicht — der Spargel im Risotto wird nicht dadurch verfügbar, dass die
  Erdbeeren es sind. Ein Rezept ohne Saison ist immer dabei.
- **Der Ausschluss ist hart** und gibt anders als Sperre und Zeitfilter nie
  nach: die beiden sind Wünsche, die Saison ist eine Tatsache über den Laden.
  Eher bleibt eine Karte leer — dass ein Entwurf weniger Karten als Slots hat,
  ist ohnehin erlaubt.
- **Boost:** Multiplikator auf das fertige Rotationsgewicht, **einmal je
  Rezept** statt je Saison. Saisonal ist ein Ja oder Nein, keine Menge; sonst
  käme ein Rezept aus drei aktiven Saisons auf ×8 und füllte den Plan allein.
- Der Faktor ist ein **zentral änderbarer Wert** (`rotation_season_boost`,
  Default 2) neben den anderen Rotations-Knöpfen; **`1` schaltet den Boost ab**.
  Zum Maß: bei ~40 Hauptgerichten, von denen 6 in Saison sind, steigt der
  saisonale Anteil der Ziehung von ~15 % auf ~26 %.
- **Frühstück bleibt unberührt** — kein Ausschluss, kein Boost. Der Pool ist zu
  klein, um ihn zu beschneiden, und er hat aus demselben Grund schon keine
  Zeitfilter. Eine Saison-Markierung an einem Frühstücks-Rezept ist reine
  Anzeige.
- **Neu würfeln** folgt denselben Regeln; bleibt nur Außer-Saison übrig,
  antwortet es mit demselben Nichts wie bei einem unerfüllbaren Zeitfilter.
- **Manuell ersetzen** erreicht weiter jedes Rezept.

### Oberfläche

- Die Saison hat einen **eigenen Bereich** — vierter Navigationspunkt neben
  Plan, Einkauf und Rezepte, am Handy als Tab, ab 900 px in der Seitenleiste.
- Er öffnet auf dem **Jahr**: ein Balken je Saison über zwölf Monatsspalten, mit
  einer Linie für den laufenden Monat. **Der Balken ist der Schalter**, der
  gefüllte Bereich der hinterlegte Zeitraum. Was aktiv ist, liest man am
  Jahresbild ab statt an einer Liste.
- **Zugeordnet wird von der Zutat aus**, als Tabelle aller Zutaten mit einem
  Auswahlfeld je Zeile, im selben Bereich hinter dem Umschalter
  „Jahr / Zutaten“.
- Im **Rezept-Editor** gibt es keinen Saison-Abschnitt: die geerbte Saison hängt
  als Merkmal an der Zutatenzeile, die sie mitbringt, und wird dort gestrichen.
  Eine Saison ohne saisonale Zutat kommt über eine eigene Zeile unter der
  Zutatenliste dazu.
- **Der Saison-Name steht an der Zeile bzw. Karte**, wo ein Rezept auftaucht: in
  der Rezeptliste, auf der Entwurfs- und der Plan-Karte. Damit erklärt sich der
  Boost, statt nach Glück auszusehen.
- In der **Ersetzen-Liste** steht der Name einer inaktiven Saison gedämpft und
  die Zeile ist abgeblendet, aber voll wählbar — sonst sähe der Unterschied
  zwischen Würfel und Handauswahl wie ein Fehler aus.
- **Leere Karten erklären sich:** der Entwurfs-Hinweis nennt, wie viele Rezepte
  als außer Saison verworfen wurden („… gab es kein Rezept mehr — 5 Rezepte
  sind außer Saison“), statt allein die Pool-Größe verantwortlich zu machen.

### Seed-Saisons (Österreich)

Ausgeliefert wird der recherchierte Freiland-Kalender (WF-009, Details und
Quellen in `wayfinder/assets/WF-009-saisonkalender.md`). Alle Seed-Saisons
starten **aus** — geschaltet wird von Hand, auch am ersten Tag.

| Saison | Monate | Zutaten |
|---|---|---|
| Bärlauchsaison | März–Mai | Bärlauch |
| Spargelsaison | April–Juni | Spargel |
| Erdbeersaison | Mai–Juli | Erdbeeren |
| Kirschensaison | Mai–Juli | Kirschen/Weichseln |
| Schwammerlsaison | Juni–Oktober | Eierschwammerl, Steinpilze |
| Marillensaison | Juli–August | Marillen |
| Zwetschkensaison | Juli–September | Zwetschken |
| Paradeisersaison | Juli–Oktober | Tomaten/Paradeiser |
| Paprikasaison | Juli–Oktober | Paprika |
| Kürbissaison | August–November | Kürbis |
| Kraut- und Kohlsaison | September–Februar | Kraut/Kohl |

- **Lagerware zählt nicht.** Kürbis wird nach der Ernte datiert, Tomaten und
  Paprika ohne beheiztes Glashaus.
- **Kraut ist die Ausnahme** und bewusst kulinarisch geschnitten: als
  Lagergemüse ist es fast ganzjährig heimisch zu haben, der Sinn einer
  schaltbaren Krautsaison sind deftige Herbst- und Wintergerichte. Sie ist
  damit auch die einzige Saison, die den Jahreswechsel überschreitet, und die
  einzige, die im Winter überhaupt etwas anbietet.
- Paradeiser und Paprika bleiben **getrennte Saisons** trotz gleicher Monate:
  die Saison hängt an der Zutat, und die beiden sollen einzeln schaltbar sein.

**Noch offen:** wie der bestehende Bestand seine Zuordnung bekommt —
Namens-Abgleich beim Seed, geführte Durchsicht der geerbten Rezepte,
Seed-Verhalten beim App-Update. Das ist WF-011 und fehlt hier bewusst; der
Rest des Kapitels steht ohne es.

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
    Nennt der Text eine bekannte Zutat („Milch“), steht er in deren Regal,
    sonst unter „Sonstiges“.
  - **Nie einkaufen** — das dauerhafte Streichen, an der Zutat statt an der
    Zeile: Was immer daheim ist (Wasser) oder nicht gegessen wird (Koriander),
    kommt in keiner Woche auf die Liste. Im Rezept bleibt die Zutat stehen.
    Gesetzt im ⋯-Menü einer Zeile, gesehen und zurückgenommen auf der Seite
    „Nie einkaufen“ am Ende der Liste. Die Liste blendet die Zutat beim Lesen
    aus, statt sie beim Schreiben wegzulassen — zurückgenommen steht die Zeile
    wieder da, mit ihrem Häkchen. Freitext-Einträge betrifft es nicht.
  - **Jede Woche** — das Gegenstück: Was unabhängig vom Plan jede Woche
    gekauft wird (Bananen, Joghurt), steht als Zeile mit Zutat, Menge und
    Einheit auf der Seite „Jede Woche“ am Ende der Liste, jede Zutat höchstens
    einmal. Jede Plan-Übernahme schreibt diese Zeilen frisch und ungehakt auf
    die Liste des neuen Plans, auch beim Ersetzen in derselben Woche; danach
    gelten sie wie Rezept-Zeilen: abhaken, streichen („haben wir noch“),
    gleiche Zutat + Menge + Einheit wird mitgezählt, Herkunft „Jede Woche“.
    Änderungen auf der Seite wirken sofort auf die laufende Liste. Ohne Plan
    werden sie nur gespeichert und kommen mit dem ersten. „Nie einkaufen“
    gewinnt; die Seite zeigt so eine Zeile mit einem Hinweis.
- **Zwei Handys, schlechter Empfang:** Ein Haken wirkt sofort und wird im
  Hintergrund gespeichert; misslingt das, springt er zurück und die App sagt es.
  Die Haken des anderen Handys kommen von selbst, spätestens nach zehn Sekunden.
- **Die Liste ordnet sich erst um, wenn kurz nichts mehr getippt wird.** Rutschte
  jede Zeile einzeln weg, träfe der nächste Griff die falsche.
- **Ein geändertes Rezept ändert die laufende Liste nicht** — sie ist vielleicht
  schon halb eingekauft. Beim Speichern steht das dabei.
- **Kein Vorrats-Inventar** — bewusst entschieden; das Streichen deckt den
  Bedarf. „Nie einkaufen“ ist keines: keine Mengen, kein Bestand.

## Speicherung

- **Koch-Events** (Rezept + Woche der Übernahme) werden dauerhaft behalten;
  die Rotation braucht mindestens 12 Wochen Rückblick.
- **Alte Wochenpläne** inkl. Einkaufslisten bleiben ebenfalls erhalten; die UI
  zeigt primär den aktuellen Plan (ein Archiv ist kein Muss für die erste
  Version).

## Oberfläche

Entschieden in den Prototypen zu WF-005 und WF-006 (Details und Begründung
dort):

- **„Markt“ als Gestaltung** (24.12.2026): Jedes Gericht trägt Farbe und Bild
  seiner Hauptzutat, am Plan als Kachel, in Listen als kleines Feld. Das Motiv
  wird aus Name und Zutaten **erraten und nirgends gespeichert** (`motif.ts`),
  damit niemand Bilder pflegen muss; Unbekanntes bekommt einen Teller. Alles
  rund um die Gerichte bleibt schlicht. Hell und dunkel folgen dem Gerät.
- Ein Tipp auf ein Gericht zeigt **Zutaten, Notizen und Portionen**; der Pfeil
  in der Ecke öffnet das Original-Rezept direkt.
- Die Zeiten stehen in Worten („50 min, davon 25 Arbeit“). Die Zeit-Kategorien
  erscheinen nur, wo sie etwas bewirken: bei den Filtern und im Editor.
- Die **Rezeptliste** findet auch über Zutaten und sortiert nach Name, nach
  längster Pause oder nach Dauer. Jede Zeile sagt, wann zuletzt gekocht wurde.
- Die App öffnet dort, wo man sie verlassen hat. **Zurück-Taste und Escape**
  schließen, was oben liegt. Was sich zurückholen lässt, bietet
  „Rückgängig“ an; angefangene Eingaben gehen nicht ohne Nachfrage verloren.
- Vier Bereiche — **Plan, Einkauf, Rezepte, Saison**. Am Handy als Tab-Leiste
  unten, am Desktop ab 900 px als Seitenleiste; dieselbe Struktur, eine Media
  Query. Der Saison-Bereich kam mit WF-007 dazu (siehe [Saison](#saison)).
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
- **Automatisches Schalten der Saisons** nach Kalender, und Lagerware-Logik
  („Kürbis gibt es eingelagert bis Februar“) — der Zeitraum schlägt vor, der
  Mensch entscheidet
- Anleitungstexte und Fotos
- Vorrats-Inventar
- Nährwert-Tracking, Auth, Mobile Apps und Rezept-Import aus anderen Portalen
  als Cookidoo (siehe WAYFINDER.md „Out of scope“)
- Tech-Stack, Deployment, Backup (WF-001, WF-002, offen)
