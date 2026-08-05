---
ticket_id: WF-002
title: Home Assistant Integration Strategy
type: research
status: resolved
blocked_by: []
---

## Resolution (2026-08-05)

**Entschieden: lokale HA-App mit Ingress (Option 1/3 kombiniert).** Die technische
Herleitung steht in [WF-001](./WF-001-tech-stack.md); hier nur, was das für die
vier ursprünglichen Optionen heißt.

- **Option 1 „Docker daneben" ist gestrichen** — auf Home Assistant OS nicht
  vorgesehen, markiert das System als *unsupported*.
- **Option 2 „App" gewinnt** und ist zugleich Option 3: Mit `ingress: true` plus
  `panel_icon`/`panel_title` läuft die App **in der HA-Oberfläche**, mit Eintrag
  in der Seitenleiste, HA-Login und Companion-App-Zugriff. Es ist also keine
  „Website daneben", ohne dass wir dafür Lovelace-Karten bauen müssten.
- **Custom Integration (Python) wurde geprüft und verworfen.** „Alles in Python"
  ist nicht erreichbar: HAs Frontend ist JavaScript, eigene Oberflächen sind Web
  Components — „Custom cards are defined as a custom element", und als Framework
  ist „any other popular framework (except for React…)" erlaubt
  ([Custom Card](https://developers.home-assistant.io/docs/frontend/custom-ui/custom-card/)).
  Der Weg kostet also Python *und* handgeschriebenes JS ohne React.
  Dazu passt das Datenmodell nicht auf Entitäten: der State ist auf 255 Zeichen
  begrenzt (`MAX_LENGTH_STATE_STATE: Final = 255` in
  [core/const.py](https://github.com/home-assistant/core/blob/dev/homeassistant/const.py)),
  und die Entity-Doku warnt vor großen, häufig wechselnden
  `extra_state_attributes`. Rezepte, Koch-Events und Einkaufsliste landeten
  ohnehin in `.storage` — eine Datenbank ohne SQL. Zusätzlich läuft eine
  Integration **im HA-Prozess**: HAs Python-Version, HAs Abhängigkeiten, jedes
  HA-Release ein möglicher Breaking Change. Die App ist ein eigener Container
  und davon entkoppelt.
- **Option 4 „REST API zu HA" ist vorerst unnötig** — die Spec kennt keine
  Automation und keine Benachrichtigung. Nachrüstbar mit `homeassistant_api: true`
  und `SUPERVISOR_TOKEN` über `http://supervisor/core/api/`.

**Frontend bleibt React** (siehe WF-001). Der React-Vorbehalt der Custom-Card-Doku
betrifft nur Web Components in HAs DOM; im Ingress-Panel liefern wir ein eigenes
Dokument im iframe aus — eigener React-Root, eigenes CSS, keine HA-Theme-Vorgaben.

### Offen / später

- **Einkaufsliste als HA-`todo`-Entität spiegeln.** Der einzige Punkt, an dem
  HA-nativ echten Mehrwert brächte: Liste direkt in der Companion-App, per
  Sprache befüllbar. Additiv über die REST-API, keine Architekturfrage.
**Zugriff unterwegs ist geklärt:** HA ist von außen über eine bestehende
Cloudflare-Lösung erreichbar. Weil Ingress unter HAs eigener URL liegt, gilt das
automatisch auch für die App — die Einkaufsliste funktioniert im Supermarkt ohne
zusätzliche Konfiguration. Ein `ports:`-Mapping ins LAN ist damit hinfällig.

## Question

**Wie integrieren wir die Food-Planner App am besten mit Home Assistant?**

Optionen:
1. **Docker Container neben HA** — separate App, über Netzwerk zugänglich
2. **Home Assistant Addon** — native Integration, komplexer Entwicklungs-Setup
3. **HA Frontend Card** — App als Card inside Home Assistant UI
4. **REST API zu HA** — App ist standalone, spricht mit HA-API (falls nötig)

## Context

- Home Assistant OS läuft auf Raspberry Pi
- Nutzer hat bereits HA installiert, möchte keinen zweiten Raspberry
- Food Planner ist relativ unabhängig (keine HA-Automationen nötig)
- Nutzer bevorzugen: "einfach deployen"

## Clarifications Needed

- Braucht die Food Planner App mit Home Assistant zu **sprechen**? (z.B. Notifications, Automationen?)
- Oder ist es nur eine **separate Web-App im selben Netzwerk**?

(Meine Vermutung: Separate Web-App reicht aus — kein tiefes HA-Coupling nötig)
