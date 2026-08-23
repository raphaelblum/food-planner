# 03 — Der Saison-Bereich: Jahr als Schalter, Zutaten-Tabelle

**Was zu bauen ist:** Der vierte Bereich, und damit das Erste, was man von der
Saison sieht. Nach diesem Ticket ist das Feature benutzbar: Saisons schalten und
Zutaten zuordnen.

Die Navigation bekommt einen vierten Punkt neben Plan, Einkauf und Rezepte — am
Handy als Tab, ab 900 px in der Seitenleiste. `AppShell` kennt heute drei
Bereiche (`Area` in `AppShell.tsx`); die Struktur bleibt, es kommt einer dazu.

Der Bereich öffnet auf dem **Jahr**: je Saison ein Balken über zwölf
Monatsspalten, eine Linie markiert den laufenden Monat. **Der Balken ist der
Schalter** — ein Tap schaltet die Saison an oder aus. Der gefüllte Bereich zeigt
den hinterlegten Zeitraum und schaltet nie selbst; er ist Information, kein
Automatismus. Was aktiv ist, liest man am Jahresbild ab, nicht an einer Liste.
Ein Zeitraum über den Jahreswechsel (Kraut, September–Februar) muss als zwei
Stücke am Rand lesbar sein, nicht als ein Balken, der sich verkehrt spannt.

Hinter dem Umschalter „Jahr / Zutaten" liegt die **Zuordnung von der Zutat aus**:
eine Tabelle aller Zutaten mit einem Auswahlfeld je Zeile („keine" plus die
Saisons). Das ist der einzige Ort, an dem zugeordnet wird.

Bewusst **nicht** Teil davon: der Aktivierungs-Vorschlag (Ticket 06) und die
Saison-Namen im Bestand (Ticket 05). Dieses Ticket schaltet und ordnet zu.

**Blocked by:** Ticket 02.

**Status:** done

- [x] Vierter Navigationspunkt, am Handy als Tab und ab 900 px in der Seitenleiste, mit derselben Struktur wie die drei bestehenden
- [x] Der Bereich öffnet auf dem Jahr; je Saison ein Balken über zwölf Monaten, der laufende Monat markiert
- [x] Ein Tap auf den Balken schaltet die Saison; der Zustand ist am Jahresbild ablesbar
- [x] Die hinterlegten Monate färben den Balken und schalten nichts
- [x] Ein Zeitraum über den Jahreswechsel ist als solcher lesbar
- [x] Hinter „Jahr / Zutaten" ordnet eine Tabelle jeder Zutat höchstens eine Saison zu, inklusive „keine"
- [x] `npm run typecheck` und `npm test` laufen durch; am laufenden Server geprüft: schalten, zuordnen, neu laden

## Comments

**2026-08-23 — umgesetzt.** Der vierte Bereich steht in
`web/src/SeasonsPage.tsx`, der vierte Navigationspunkt in `AppShell.tsx`
(🍃 Saison), und die Monats-Arithmetik in `web/src/year.ts`, geprüft von fünf
Tests in `year.test.ts` (144 gesamt).

Der Bereich folgt der Variante B des Prototyps aus
[WF-007](../../../wayfinder/WF-007-seasons-ui.md), nicht einer neu erfundenen
Form: alle Saisons in **einer** Karte, Name links, Balken rechts, und der
Balken sind zwölf einzelne Monatszellen mit 2 px Abstand. Damit liest sich der
Zeitraum über den Jahreswechsel von selbst als zwei Stücke am Rand — Kraut füllt
1, 2, 9, 10, 11, 12 und lässt März bis August leer, was genau die sechs Monate
sind, die ein verkehrt gespannter Balken gefüllt hätte. Aus dem Prototyp kommen
auch die drei Saison-Farben (`--season`, `--season-bg`, `--season-border`), die
Legende „aktiv / aus" und der Hinweis unter dem Jahr; die Farben brauchen
Ticket 05 und 07 für die Namen am Rezept.

Entscheidungen, die das Ticket offen gelassen hatte:

- **Die Monats-Arithmetik ist ein eigenes Modul** mit `covers()` und
  `coveredMonths()`, testbar ohne Markup. Sie wiederholt die Regel aus
  `server/seasons.ts` — dieselben drei Zeilen, aber die eine rechnet, was fällig
  ist, und die andere, was gefüllt wird; ein Server-Aufruf je Zelle wäre der
  teurere Weg zur selben Zahl.
- **Der laufende Monat wird in UTC gelesen**, wie ihn der Server zählt. Sonst
  könnte die Linie einen anderen Monat markieren als den, für den eine Saison
  fällig ist.
- **Die Zutaten-Tabelle sortiert nach Namen** statt nach Verwendungshäufigkeit,
  in der die Liste vom Server kommt: hier wird ein Wort gesucht, nicht das
  häufigste angeboten. Dazu ein Suchfeld — 24 Zutaten sind es heute, und die
  Tabelle ist der einzige Ort, an dem zugeordnet wird.
- **Der Saison-Name bricht um, statt abzuschneiden.** „Kraut- und Kohlsaison"
  ist der Name des Schalters; eine zwei Zeilen hohe Zeile kostet weniger als ein
  „Kraut- und Kohls…".
- **Schalten und Zuordnen lesen die Rezepte neu** (`refreshRecipes()` in
  `App.tsx`), weil beides die wirksame Saison-Menge verschiebt, die Ticket 05 an
  der Zeile nennt — obwohl keiner der beiden Schreibvorgänge ein Rezept anfasst.

Am laufenden Server geprüft (Handy 375 px und Desktop, hell und dunkel):
schalten (Kürbissaison an, `aria-pressed` kippt mit), zuordnen (Kürbis →
Kürbissaison, worauf `Kürbisrisotto` die Saison erbt) und neu laden — beides
steht danach noch. Keine Konsolen-Fehler.
