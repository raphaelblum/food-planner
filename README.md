# Food Planner

Lokale Home-Assistant-App für zwei Personen: erzeugt jede Woche einen
Speiseplan, leitet daraus die Einkaufsliste ab und rotiert die Rezepte, damit
nicht jede Woche dasselbe auf den Tisch kommt.

Was die App fachlich tut, steht in [SPEC.md](./SPEC.md); warum sie so gebaut
ist, in [WAYFINDER.md](./WAYFINDER.md) und den Tickets unter `wayfinder/`.

## Aufbau

| Ort | Inhalt |
|---|---|
| `server/` | Node-Server ohne Abhängigkeiten: liefert API und gebautes Frontend, SQLite über `node:sqlite` |
| `server/schema.sql` | Das komplette Datenbankschema |
| `web/` | Frontend mit React und Vite |
| `config.yaml`, `Dockerfile` | Verpackung als Home-Assistant-App |

Die Datenbank liegt produktiv in `/data/food-planner.db`. Nur dieser Pfad
übersteht Add-on-Updates und landet in den Home-Assistant-Backups.

## Entwickeln

Vorausgesetzt ist Node 22.18 oder neuer; produktiv läuft Node 24.

```bash
npm install
npm run dev
```

Das startet die API auf Port 8099 und Vite auf 5173, das `/api` dorthin
weiterreicht. Die Entwicklungs-Datenbank liegt in `data/dev.db` und ist
ignoriert — sie darf jederzeit gelöscht werden.

Einzeln geht auch `npm run dev:server` und `npm run dev:web`. `npm run
typecheck` prüft Server und Frontend zusammen.

## In Home Assistant installieren

Die App wird nicht aus einem Repository geladen, sondern als **lokale App**
direkt auf dem Gerät gebaut. Vorausgesetzt ist HAOS in der 64-Bit-Variante.

1. Diesen Ordner nach `/addons/food_planner` auf dem Home-Assistant-Gerät
   kopieren. Den Zugang dorthin liefert entweder die **Samba share**-App (Share
   `addons`) oder **Advanced SSH & Web Terminal**.
2. In Home Assistant unter *Einstellungen → Add-ons → Add-on Store* im
   ⋮-Menü **Nach Updates suchen** wählen. Danach steht Food Planner unter
   *Local add-ons*.
3. Installieren. Der erste Build dauert auf einem Raspberry Pi einige Minuten,
   weil das Image dort entsteht.
4. Starten. Die App erscheint als Eintrag in der Seitenleiste.

Ein eigener Login fehlt bewusst: die App ist nur über Ingress erreichbar und
erbt damit die Anmeldung von Home Assistant. Es ist kein Port nach außen
geöffnet.

Nach einer neuen Version: Ordner erneut kopieren, *Nach Updates suchen*,
aktualisieren. `/data` bleibt dabei erhalten.
