---
ticket_id: WF-001
title: Tech-Stack für HA-Umgebung wählen
type: research
status: open
blocks: [WF-002, WF-003]
---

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
