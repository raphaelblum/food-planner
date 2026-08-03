---
ticket_id: WF-002
title: Home Assistant Integration Strategy
type: research
status: open
blocked_by: [WF-001]
---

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
