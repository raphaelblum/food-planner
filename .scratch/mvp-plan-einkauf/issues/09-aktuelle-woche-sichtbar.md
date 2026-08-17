# 09 — Rezepte der aktuellen Woche bleiben sichtbar

Status: ready-for-agent

**Beobachtung aus der ersten echten Nutzung (17.08.2026):** Nach Ablauf der
Woche (vermutlich nach 1 Woche) verschwinden die Rezepte des übernommenen
Plans, und man kann den Plan für die nächste Woche generieren. Die Rezepte
werden aber real erst in dieser Woche gekocht — man braucht sie also noch.

**Ursache:** Es wird nichts gelöscht. `GET /api/plan` zeigt den Plan der
ISO-Kalenderwoche, in der *heute* liegt (`plan.ts`, `currentPlan`) — am Montag
um 00:00 fällt der übernommene Plan nur aus der Sicht. Der reale Rhythmus ist
aber der Einkaufszyklus (Freitag → Freitag), nicht Montag–Sonntag.

## Entscheidungen (Grilling 17.08.2026)

**Modell**

1. Die Kalenderwoche ist nicht mehr die Anzeige-Achse. Ein Plan ist „aktuell",
   solange kein neuerer übernommen wurde. Die ISO-Woche bleibt rein internes
   Metadatum für die Rotation; am Schema ändert sich nichts.
2. **Übernahme = Ablöse.** Es gibt immer genau einen aktuellen Plan. Der
   Entwurf ist die Vorschau davor; mit „Übernehmen" wird der alte Plan zur
   Historie. Kein Nebeneinander von „aktuell" und „nächster".
3. Bekannte Kante, bewusst so gelassen: Zweimal Übernehmen in derselben
   ISO-Woche ersetzt den Plan (`plans.week UNIQUE`, kein zweiter
   Historieneintrag); über die Wochengrenze hinweg entstehen zwei Einträge.

**Anzeige**

4. Pläne heißen nach dem Übernahmedatum: **„ab Fr, 14.08."** (aus
   `plans.created_at`). Keine Kalenderwoche in der UI.
5. Volle Historie als Unterseite des Plan-Bereichs (z. B. `/plan/history`),
   erreichbar über einen unaufdringlichen Link („Frühere Wochen"). Die
   Plan-Seite selbst gehört allein dem aktuellen Plan.
6. Ein Historieneintrag: Label + Rezeptnamen, antippbar mit dem
   Cookidoo-Link-Verhalten aus Ticket 10 — sonst nichts (keine Zutaten, keine
   Liste, keine Aktionen). Sortierung: neueste zuerst.
7. Die alte Einkaufsliste stirbt mit der Ablöse: die Einkaufs-Seite zeigt immer
   die Liste des aktuellen Plans. Der Übertrag offener Freitext-Items ist
   Ticket 11, nicht Teil dieses Tickets.

**Technische Konsequenz** (folgt aus 1–2): `GET /api/plan` und die
Einkaufsliste wechseln von „Plan der laufenden ISO-Woche" auf „zuletzt
übernommener Plan"; dazu ein Read-only-Endpoint für die Historie. Rotation und
`cook_events` bleiben unangetastet.

## Comments

**17.08.2026 — umgesetzt.** `currentPlan` und die Einkaufsliste hängen jetzt am
zuletzt übernommenen Plan statt an der ISO-Woche (`server/plan.ts`,
`server/shopping.ts`); `GET /api/plan/history` liefert alle Pläne davor,
neueste zuerst. Die Plan-Seite heißt nach dem Übernahmedatum
(`appliedFrom` in `web/src/api.ts`), darunter führt „Frühere Wochen ›" zur
neuen `web/src/HistoryPage.tsx` — Label, Rezeptnamen, ↗-Link wie auf der
Plan-Karte (Ticket 10). Nebenbei: `dev:server` pinnt seinen Port jetzt auf
8099, damit ein von außen gesetztes `PORT` (z. B. durch ein Preview-Tool) den
API-Server nicht auf den Vite-Port schiebt.

Geprüft an einer Kopie der echten dev.db: der W33-Plan (übernommen Mi, 12.08.)
war vor dem Fix aus der Sicht gefallen und ist wieder da; nach Übernahme eines
zweiten Plans zeigt die Historie den alten mit allen vier Gerichten, das ↗ nur
bei hinterlegtem Link, und die Einkaufsseite die Liste des neuen Plans.
