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

**Status:** ready-for-agent

- [ ] Vierter Navigationspunkt, am Handy als Tab und ab 900 px in der Seitenleiste, mit derselben Struktur wie die drei bestehenden
- [ ] Der Bereich öffnet auf dem Jahr; je Saison ein Balken über zwölf Monaten, der laufende Monat markiert
- [ ] Ein Tap auf den Balken schaltet die Saison; der Zustand ist am Jahresbild ablesbar
- [ ] Die hinterlegten Monate färben den Balken und schalten nichts
- [ ] Ein Zeitraum über den Jahreswechsel ist als solcher lesbar
- [ ] Hinter „Jahr / Zutaten" ordnet eine Tabelle jeder Zutat höchstens eine Saison zu, inklusive „keine"
- [ ] `npm run typecheck` und `npm test` laufen durch; am laufenden Server geprüft: schalten, zuordnen, neu laden

## Comments
