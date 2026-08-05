---
ticket_id: WF-001
title: Tech-Stack für HA-Umgebung wählen
type: research
status: resolved
blocks: [WF-002, WF-003]
---

## Findings (2026-08-05)

### Empfehlung

**Ein lokales Home-Assistant-App (früher „Add-on") im `/addons`-Ordner, mit Ingress. Darin: Node.js 24 LTS als Backend, das die REST-API und das gebaute Frontend ausliefert; React + Vite mit relativem Base-Pfad als Frontend; SQLite über das in Node eingebaute `node:sqlite` in `/data`.**

Der Ausschlag gibt das Deployment, nicht die Sprache: Auf **Home Assistant OS kann man keinen eigenen Container danebenstellen**. Die offizielle Doku sagt für ein „supported system" ausdrücklich, dass „no additional software, outside of the Home Assistant ecosystem, is installed. This includes but are not limited to standalone containers running on the same host" — wer es doch tut, bekommt sein System als *unsupported* bzw. bei kollidierenden Containern als *unhealthy* markiert ([more-info/unsupported/software](https://www.home-assistant.io/more-info/unsupported/software/)). HA OS ist kein Allzweck-Linux, sondern ein Buildroot-System, das nur Core und Apps hostet ([operating-system README](https://github.com/home-assistant/operating-system)). Damit fällt die Vermutung des Tickets („Docker Container neben HA — einfacher als Addon") ersatzlos weg.

**Terminologie-Hinweis:** Seit Release 2026.2 (04.02.2026) heißen Add-ons in HA offiziell **Apps** ([Release 2026.2](https://www.home-assistant.io/blog/2026/02/04/release-20262/)). Technisch ist alles unverändert — der Ordner heißt weiterhin `/addons`, die Datei weiterhin `config.yaml`. Unten wird „App" verwendet, weil die aktuelle Doku das tut.

### Deployment: lokales HA-App mit Ingress

Ein lokales App braucht genau drei Dateien in einem eigenen Unterordner von `/addons`: `Dockerfile`, `config.yaml`, `run.sh`. Der Ordner wird per Samba-App oder SSH-App beschrieben; danach „Settings → Apps → App store → Check for updates", und das App taucht unter „Local apps" zum Installieren auf ([Tutorial](https://developers.home-assistant.io/docs/apps/tutorial/)). Kein Repository, kein Registry-Account, kein CI — für ein Zwei-Personen-Projekt genau die richtige Menge Zeremonie.

Pflichtfelder in `config.yaml` sind `name`, `version`, `slug`, `description`, `arch`. **`arch` kennt heute nur noch `aarch64` und `amd64`** — armv7/armhf sind aus der Liste verschwunden, und die HA-OS-Images für Raspberry Pi 4 und 5 (`haos_rpi4-64`, `haos_rpi5-64`, aktuell 18.2) sind ohnehin ausschließlich 64-Bit ([Konfiguration](https://developers.home-assistant.io/docs/apps/configuration/), [Raspberry-Pi-Installation](https://www.home-assistant.io/installation/raspberrypi/)). Für uns heißt das: **`arch: [aarch64]` genügt**, das ganze Multi-Arch-Thema entfällt.

**Ingress ist das eigentliche Argument für das App-Modell.** Mit `ingress: true` wird die App über die HA-Oberfläche erreichbar: „Authentication is handled by Home Assistant, so neither the user nor the app developer will need to care about the security or port forwarding." Kein zweiter Port, keine zweite URL, kein eigenes Login — und mit `panel_icon`/`panel_title` ein Eintrag in der HA-Seitenleiste, also auch in der Companion-App auf dem Handy. Der Gateway kann HTTP/1.x, Streaming und WebSockets. Bedingungen: Server auf Port 8099 (oder `ingress_port` setzen) und nur Verbindungen von `172.30.32.2` annehmen ([Presentation](https://developers.home-assistant.io/docs/apps/presentation/)).

Das passt zur Spec: „keine Auth" war als *wir wollen keinen eigenen Login bauen* gemeint, nicht als *jeder im WLAN darf ran*. Ingress liefert HA-Auth geschenkt und wir schreiben null Zeilen Auth-Code. Falls sich das als lästig erweist (Einkaufsliste im Supermarkt), kann zusätzlich per `ports:` ein Port direkt aufs LAN gemappt werden — beides parallel ist möglich.

**Der Ingress-Footgun**, und der ist real: Der Pfad lautet `/api/hassio_ingress/{token}/{path}` ([HA Core `hassio/ingress.py`](https://github.com/home-assistant/core/blob/dev/homeassistant/components/hassio/ingress.py)). Das Token steht zur Buildzeit nicht fest, ein hartkodiertes `base href` ist also unmöglich. Konsequenz für das Frontend: **Vite mit `base: './'` bauen** — das erzeugt „all generated URLs to be relative to each file" ([Vite Build](https://vite.dev/guide/build.html)) — und API-Aufrufe relativ zur aktuellen URL adressieren statt absolut mit `/api/...`. Serverseitig liefert Ingress zusätzlich den Header `X-Ingress-Path` mit dem Basis-Pfad, falls man ihn doch mal braucht. Wer einen Client-Side-Router einsetzt, muss dessen Basename ebenfalls zur Laufzeit aus `location.pathname` ableiten. Am ruhigsten wird es, wenn wir Deep-Link-Routing schlicht weglassen oder Hash-Routing nehmen.

Ein Kostenpunkt: Lokale Apps werden **auf dem Pi gebaut**. Die Doku warnt dafür ausdrücklich — „slower, increases device wear, and carries higher failure risk due to dependency changes" ([Publishing](https://developers.home-assistant.io/docs/apps/publishing/)). Ein `npm ci` plus Vite-Build auf einem Pi 4 dauert Minuten. Praktikable Gegenmaßnahme: Frontend lokal auf dem Entwicklungsrechner bauen und das `dist/` mit ins `/addons`-Verzeichnis legen, sodass das Docker-Image nur noch Node installiert und Dateien kopiert.

### Frontend: React + Vite

Hier gibt keine Doku eine Antwort vor — es ist eine Präferenzentscheidung, und die Vermutung des Tickets war richtig. React bleibt, weil es bekannt ist; das schlägt bei einem Feierabendprojekt jeden Bundle-Size-Vergleich. Kein Next.js: React selbst sagt, from-scratch sei die Wahl, wenn „your app has constraints not well-served by existing frameworks", und empfiehlt dafür Vite ([react.dev](https://react.dev/learn/build-a-react-app-from-scratch)). SSR, RSC und Routing-Framework brauchen wir nicht — wir haben zwei Nutzer im LAN und einen Datensatz, der in den Arbeitsspeicher passt. Vue oder Svelte wären technisch gleichwertig; sie zu lernen ist Aufwand ohne Gegenwert.

Der einzige harte Constraint ist der oben beschriebene relative Base-Pfad, und den erfüllt Vite mit einer Zeile Konfiguration.

### Backend: Node.js 24 LTS

Node und Python sind beide vertretbar; Go bringt bei diesem Umfang nichts außer einem dritten Sprach-Kontext. Für Node spricht der gemeinsame Sprachraum mit dem Frontend (geteilte Typen für Rezept/Plan/Einkaufsliste) und — entscheidend — **`node:sqlite`**: seit v22.5.0 in Node eingebaut, seit v23.4.0/v22.13.0 ohne Flag nutzbar, Stability 1.2 „Release candidate" ([Node.js API](https://nodejs.org/api/sqlite.html)). Damit entfällt die native Abhängigkeit (`better-sqlite3` & Co.), die auf einem Alpine-Basisimage sonst Build-Tools und musl-Kompilierung nach sich zieht. Ein Dockerfile ohne Compiler-Toolchain ist auf einem Pi ein spürbarer Unterschied.

Für Python spräche, dass HA offiziell ein `base-python`-Image pflegt und die Doku Python-Beispiele nutzt. Für **Node gibt es kein offizielles HA-Basisimage** ([docker-base](https://github.com/home-assistant/docker-base)) — man installiert Node per `apk add nodejs` auf `ghcr.io/home-assistant/base` (Alpine) oder nimmt direkt ein `node:24-alpine`. Beides ist erlaubt; `init: false` in `config.yaml` deckt Images mit eigenem Init ab. Node 24 („Krypton") und 22 („Jod") sind aktuell LTS ([Node.js Releases](https://nodejs.org/en/about/previous-releases)).

Verwendete Basisimages sind alle nur für `amd64` und `arm64` gebaut — passt zu `arch: [aarch64]`. Alpine (`ghcr.io/home-assistant/base`, aktuell 3.24) ist der Default und der kleinste; `base-debian` (trixie) existiert, falls doch mal glibc gebraucht wird. Seit **Supervisor 2026.04.0 ist `build.yaml` deprecated** und `BUILD_FROM` wird nicht mehr automatisch geliefert — das Basisimage gehört jetzt fest ins `FROM` des Dockerfiles ([Konfiguration](https://developers.home-assistant.io/docs/apps/configuration/)). Ältere Add-on-Tutorials im Netz sind an dieser Stelle veraltet.

### Datenbank: SQLite in `/data`

SQLite, ohne Diskussion. sqlite.org: „SQLite works great as the database engine for most low to medium traffic websites… any site that gets fewer than 100K hits/day should work fine" ([whentouse](https://sqlite.org/whentouse.html)). Wir reden von zwei Personen, ~20–30 Rezepten und einer Plangenerierung pro Woche. Die einzige dokumentierte Grenze — „SQLite only allows one writer at any instant in time" — ist bei zwei gleichzeitig abhakenden Handys irrelevant; WAL-Modus (`PRAGMA journal_mode = WAL`) reicht.

HA selbst nutzt SQLite: „The default, and recommended, database engine is SQLite which does not require any configuration… highly optimized to perform well when using SQLite" ([Recorder](https://www.home-assistant.io/integrations/recorder/)). Ein eigener Datenbankserver wäre hier reine Betriebslast.

Postgres/MariaDB sind damit erledigt: Im offiziellen App-Repository gibt es **nur MariaDB**, kein PostgreSQL ([home-assistant/addons](https://github.com/home-assistant/addons)); Postgres-Apps sind Community-Repositories. Eine solche App zu installieren, hieße einen zweiten Dienst auf dem Pi zu betreiben, dessen Ausfall unsere App mitnimmt — für null Gegenwert.

**Ablageort ist `/data`**: „`/data` is a volume for persistent storage", dort liegt auch `/data/options.json` mit der Nutzerkonfiguration. Read-only sind per Default alle gemappten HA-Verzeichnisse (`homeassistant_config`, `addon_config`, `ssl`, `addons`, `backup`, `share`, `media`); `data` ist immer schreibbar. Wir brauchen keine einzige `map`-Angabe.

### Backup — damit ist der Fog-of-War-Punkt „Datensicherung" beantwortet

**HA-Backups enthalten das `/data` des Apps.** Der Supervisor packt beim App-Backup genau dieses Verzeichnis in das Archiv:

```python
atomic_contents_add(
    backup, self.path_data,
    file_filter=partial(self._is_excluded_by_filter, self.path_data, "data"),
    arcname="data",
)
```

([supervisor/apps/app.py](https://github.com/home-assistant/supervisor/blob/main/supervisor/apps/app.py)). Steuerbar über zwei `config.yaml`-Optionen: `backup: hot|cold` (bei `cold` stoppt der Supervisor die App vor dem Backup — für SQLite die saubere Variante, wenn man sich das WAL-Handling sparen will) und `backup_exclude` mit Glob-Patterns.

Backups werden verschlüsselt als `.tar` unter `/backup` abgelegt, lassen sich zeitgesteuert (täglich empfohlen) erzeugen und auf NAS, Google Drive/OneDrive oder HA Cloud spiegeln ([Backups](https://www.home-assistant.io/common-tasks/general/#backups)). Damit brauchen wir **keine eigene Backup-Strategie** — nur die Empfehlung, in HA ein Backup-Ziel außerhalb des Pi zu konfigurieren. Randnotiz: Ein Voll-Backup sichert auch den `addons`-Ordner selbst, allerdings nur „manually installed or created apps, not those installed from the store" — also genau unseren Quellcode.

### Braucht die App überhaupt HA-Kommunikation?

Nach der Spec: nein. Es gibt keine Automation, keine Benachrichtigung, keinen Sensor. Falls das später kommt, ist der Weg vorgezeichnet — `hassio_api: true` bzw. `homeassistant_api: true` in `config.yaml`, dann liegt in der App die Umgebungsvariable `SUPERVISOR_TOKEN`, und man spricht über den Proxy `http://supervisor/core/api/` bzw. `ws://supervisor/core/websocket` mit Core ([Communication](https://developers.home-assistant.io/docs/apps/communication/)). Das ist eine Erweiterung von zwei Zeilen Konfiguration, keine Architekturentscheidung — die eigentliche Abwägung bleibt WF-002 überlassen.

### Wo die ursprüngliche „Recommended Approach" danebenlag

- **Deployment: falsch.** „Docker Container neben HA (einfacher als Addon, mehr Kontrolle)" ist auf Home Assistant OS nicht vorgesehen und macht die Installation offiziell *unsupported*. Umgekehrt ist das lokale App der *einfachere* Weg: drei Dateien, kein Reverse Proxy, kein Auth, Backup inklusive.
- **Frontend/Backend/DB: richtig geraten** (React, Node, SQLite) — aber aus teils anderen Gründen als angenommen. „Gute HA-Integration" spricht nicht für Node; HA ist Python-lastig und pflegt nur ein Python-Basisimage. Node gewinnt über die geteilte Sprache mit dem Frontend und `node:sqlite`.
- Zwei Details, die ältere Anleitungen anders erzählen: `build.yaml`/`BUILD_FROM` ist seit Supervisor 2026.04.0 abgekündigt, und `arch` kennt kein armv7 mehr.

### Offene Punkte

- **Vorgebautes Image für ein lokales App:** Die Doku beschreibt Prebuild-Images (`image:` in `config.yaml`) nur im Kontext von App-Repositories, nicht für lokale Apps in `/addons`. Ob der Supervisor bei einem lokalen App mit gesetztem `image:` wirklich pullt statt baut, ließ sich aus den Quellen nicht belegen. Fallback ist ohnehin tragfähig: Frontend vorab bauen, `dist/` mitliefern, On-Device-Build bleibt trivial.
- **Ingress und direkter LAN-Port gleichzeitig:** `ingress: true` und `ports:` schließen sich laut Doku nicht aus, aber es gibt keine ausdrückliche Aussage zum Parallelbetrieb. Praktisch zu klären, sobald klar ist, ob HA-Login im Supermarkt stört.
- **Stabilität von `node:sqlite`:** Stability 1.2 heißt „Release candidate" — API-Änderungen sind unwahrscheinlich, aber nicht ausgeschlossen. Der Ausweg (`better-sqlite3` auf einem Debian-Basisimage) ist bekannt und kostet einen Nachmittag.
- **Ressourcenbedarf:** Es gibt keine offizielle HA-Angabe zum Fußabdruck einzelner Apps. Die Empfehlung stützt sich auf die Wahl des Alpine-Basisimages und darauf, dass HA-OS-Images ab 2 GB RAM freigegeben sind — nicht auf eine Messung.

## Question

Welche Technologien sind die **beste Wahl für eine Web-App auf Raspberry Pi + Home Assistant**?

Konkret:
- **Frontend:** React / Vue / Svelte / Plain HTML+JS?
- **Backend:** Node.js / Python / Go?
- **Database:** SQLite / PostgreSQL / etwas anderes?
- **Deployment:** Docker Container / Home Assistant Addon / direkter Service?

## Context

- App läuft auf Raspberry Pi mit Home Assistant OS
- Muss lokal im Netzwerk erreichbar sein (keine Internet-Abhängigkeiten)
- Zwei Nutzer, gemeinsame Daten
- Low-Power Umgebung (Raspberry Pi ist nicht unbegrenzt)
- Ziel: Einfach zu deployen, wartbar

## Recommended Approach

**Frontend:** React (bekannt, component-basiert, mobil-responsive gut)
**Backend:** Node.js (JavaScript Stack, einfach zu deployen, gute HA-Integration)
**Database:** SQLite (lokal, keine externe Abhängigkeit, ausreichend für diesen Use-Case)
**Deployment:** Docker Container neben HA (einfacher als Addon, mehr Kontrolle)

Aber: Das ist eine Vermutung. Diese Recherche sollte prüfen, ob es bessere HA-native Optionen gibt.

## Quellen

Alle URLs am 2026-08-05 gelesen.

**Home Assistant — Deployment und Plattform**

- https://www.home-assistant.io/more-info/unsupported/software/ — belegt, dass eigenständige Container neben HA auf einem HA-OS-Host das System als *unsupported* markieren („no additional software, outside of the Home Assistant ecosystem, is installed. This includes but are not limited to standalone containers running on the same host"); kollidierende Container zusätzlich als *unhealthy*.
- https://github.com/home-assistant/operating-system — README: HA OS ist ein Buildroot-System, „optimized to host Home Assistant and its Apps", ausdrücklich keine reguläre Linux-Distribution.
- https://www.home-assistant.io/installation/ — Vergleich HA OS vs. Container: „Container installations don't have access to apps"; nur HA OS bringt Apps, One-Click-Updates und Backups mit.
- https://www.home-assistant.io/installation/raspberrypi/ — unterstützte Modelle Pi 4 und Pi 5 (≥ 2 GB RAM), Images ausschließlich 64-Bit (`haos_rpi4-64` / `haos_rpi5-64`, Stand 18.2).
- https://www.home-assistant.io/blog/2026/02/04/release-20262/ — Umbenennung „Add-ons" → „Apps" mit Release 2026.2 vom 04.02.2026; Apps-Panel wurde ins Core-Frontend integriert.

**Home Assistant — App-Entwicklung**

- https://developers.home-assistant.io/docs/apps/tutorial/ — lokales App: Ordner `/addons` (per Samba- oder SSH-App erreichbar), drei Dateien (`Dockerfile`, `config.yaml`, `run.sh`), Beispiel-Dockerfile mit `FROM ghcr.io/home-assistant/base:latest`, Installation über „Check for updates" → „Local apps".
- https://developers.home-assistant.io/docs/apps/configuration/ — Pflichtfelder; `arch` nur noch `aarch64`/`amd64`; `map`-Volumes und deren Read-only-Default; `/data` als persistentes Volume mit `/data/options.json`; `backup: hot|cold` und `backup_exclude`; Ingress-Optionen; `init`; Deprecation von `build.yaml`/`BUILD_FROM` seit Supervisor 2026.04.0.
- https://developers.home-assistant.io/docs/apps/presentation/ — Ingress-Anforderungen: `ingress: true`, Port 8099 bzw. `ingress_port`, nur Verbindungen von `172.30.32.2`, Auth durch HA, Header `X-Ingress-Path`, Gateway unterstützt HTTP/1.x, Streaming und WebSockets.
- https://developers.home-assistant.io/docs/apps/communication/ — `hassio_api`/`homeassistant_api`, `SUPERVISOR_TOKEN`, Core-Proxy unter `http://supervisor/core/api/` und `ws://supervisor/core/websocket`.
- https://developers.home-assistant.io/docs/apps/publishing/ — On-Device-Build lokaler Apps ist „slower, increases device wear"; Registry-Images plus Multi-Arch-Manifest sind der bevorzugte Weg für veröffentlichte Apps.
- https://github.com/home-assistant/docker-base — offizielle Basisimages `base` (Alpine 3.24), `base-python` (3.14), `base-debian` (trixie), `base-ubuntu`; alle nur amd64/arm64; **kein** Node.js-Basisimage.
- https://github.com/home-assistant/core/blob/dev/homeassistant/components/hassio/ingress.py — die tatsächliche Ingress-Route `"/api/hassio_ingress/{token}/{path:.*}"` und das Setzen von `X-Ingress-Path`; belegt, dass der Pfad-Präfix zur Buildzeit unbekannt ist.
- https://github.com/home-assistant/supervisor/blob/main/supervisor/apps/app.py — Backup-Implementierung: `path_data` wird als `arcname="data"` ins Backup-Archiv geschrieben, `backup_exclude` als Filter, Cold-Backup stoppt die App.

**Datenbank**

- https://sqlite.org/whentouse.html — „SQLite works great as the database engine for most low to medium traffic websites"; Richtwert < 100K Hits/Tag; Grenze „SQLite only allows one writer at any instant in time".
- https://www.home-assistant.io/integrations/recorder/ — HA selbst nutzt SQLite als Default und empfiehlt es; Warnung vor SD-Karten-Verschleiß bei hoher Schreibrate.
- https://github.com/home-assistant/addons — offizielles App-Repository: MariaDB ist die einzige Datenbank-App, kein PostgreSQL.
- https://www.home-assistant.io/common-tasks/general/#backups — Backup-Inhalt (`config`, `share`, `addons` nur manuell erstellte, `ssl`, `media`), verschlüsselte `.tar` unter `/backup`, Zeitplan und externe Ziele.

**Frontend und Backend**

- https://vite.dev/guide/build.html — `base: './'` erzeugt „all generated URLs to be relative to each file"; Hinweis auf `import.meta.env.BASE_URL` für dynamisch zusammengesetzte URLs.
- https://react.dev/learn/build-a-react-app-from-scratch — wann ein Framework-freier React-Aufbau sinnvoll ist, und Vite als empfohlenes Build-Tool dafür.
- https://nodejs.org/api/sqlite.html — `node:sqlite` seit v22.5.0, ohne Flag seit v23.4.0/v22.13.0, Stability 1.2 „Release candidate", `DatabaseSync`-API.
- https://nodejs.org/en/about/previous-releases — aktuelle LTS-Linien: Node 24 („Krypton") und Node 22 („Jod").
