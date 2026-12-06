# Food Planner

Lokale Home-Assistant-App für zwei Personen: erzeugt jede Woche einen
Speiseplan, leitet daraus die Einkaufsliste ab und rotiert die Rezepte, damit
nicht jede Woche dasselbe auf den Tisch kommt.

Was die App fachlich tut, steht in [SPEC.md](./SPEC.md); warum sie so gebaut
ist, in [WAYFINDER.md](./WAYFINDER.md) und den Tickets unter `wayfinder/`.

## Aufbau

Dieses Repository ist ein **App-Repository**: `repository.yaml` an der Wurzel
meldet es bei Home Assistant an, die App selbst liegt in `food_planner/`. Der
Zuschnitt kommt daher, dass Home Assistant jede App mit ihrem eigenen Ordner als
Docker-Kontext baut — alles, was ins Image soll, muss darin liegen.

| Ort | Inhalt |
|---|---|
| `repository.yaml` | Meldet das Repository bei Home Assistant an |
| `food_planner/server/` | Node-Server ohne Abhängigkeiten: liefert API und gebautes Frontend, SQLite über `node:sqlite` |
| `food_planner/server/schema.sql` | Das komplette Datenbankschema |
| `food_planner/web/` | Frontend mit React und Vite |
| `food_planner/config.yaml`, `food_planner/Dockerfile` | Verpackung als Home-Assistant-App |
| `SPEC.md`, `wayfinder/` | Fachliche Spezifikation und Entscheidungen, nicht Teil des Images |

Die Datenbank liegt produktiv in `/data/food-planner.db`. Nur dieser Pfad
übersteht App-Updates und landet in den Home-Assistant-Backups.

## Entwickeln

Vorausgesetzt ist Node 22.18 oder neuer; produktiv läuft Node 24.

```bash
cd food_planner
npm install
npm run dev
```

Das startet die API auf Port 8099 und Vite auf 5173, das `/api` dorthin
weiterreicht. Die Entwicklungs-Datenbank liegt in `data/dev.db` und ist
ignoriert — sie darf jederzeit gelöscht werden.

Einzeln geht auch `npm run dev:server` und `npm run dev:web`. `npm run
typecheck` prüft Server und Frontend zusammen, `npm test` fährt die Tests des
Servers.

Der Cookidoo-Import holt die Seite vom Server aus, nicht aus dem Browser. Er
braucht also einen Netzzugang vom Pi nach draußen; hinter einem Proxy startet
Node mit `--use-env-proxy`.

„Nach Bring übertragen“ auf der Einkaufsliste spricht über den Supervisor mit
der Home-Assistant-API (`homeassistant_api: true`) und braucht dort die
Bring-Integration. Lokal fehlt der Supervisor; mit `HA_API_URL`
(`http://<ha>:8123/api`) und `HA_TOKEN` (ein Long-Lived Access Token) spricht
der Dev-Server stattdessen mit einer echten Instanz.

## In Home Assistant installieren

Alles im Browser, ohne Dateizugriff auf den Pi. Vorausgesetzt ist HAOS in der
64-Bit-Variante.

1. *Einstellungen → Apps*, dann **App installieren**, im ⋮-Menü
   **Repositories**, und dort die URL dieses Repositories eintragen.
2. Die Liste neu laden. **Food Planner** steht jetzt als eigener Abschnitt in
   der Liste.
3. Installieren. Der erste Build dauert auf einem Raspberry Pi einige Minuten,
   weil das Image dort entsteht.
4. Starten. Die App erscheint als Eintrag in der Seitenleiste.

Home Assistant klont das Repository selbst, es muss also vom Pi aus erreichbar
sein. Bei einem privaten Repository geht das nur mit Zugangsdaten in der URL —
deshalb ist es öffentlich.

Ein eigener Login fehlt bewusst: die App ist nur über Ingress erreichbar und
erbt damit die Anmeldung von Home Assistant. Es ist kein Port nach außen
geöffnet.

Nach einer neuen Version: `version` in `food_planner/config.yaml` erhöhen und
pushen. Home Assistant bietet die Aktualisierung dann von selbst an, `/data`
bleibt erhalten.
