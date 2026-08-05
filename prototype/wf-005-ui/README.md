# PROTOTYPE — WF-005 UI wireframes (throwaway, kept off `main`)

> Three variants of the plan generator and shopping list flow, switchable via
> `?variant=` and a floating bar at the bottom. A standalone Vite app, because
> there is no app code yet (sub-shape B). Mobile first — set the browser to a
> width of about 375 px. A rebuilt HA header stands in for the Ingress panel.

Food Planner itself is a private Home Assistant add-on for two people: it
generates a weekly meal plan, derives the shopping list from it, and rotates
recipes so the same dish does not come up every week. The point is to spend
about 10 minutes less on planning and shopping each week. This prototype only
answers the UI question — it never runs inside Home Assistant.

## Requirements

- Node.js 20.19 or newer, which is what Vite 7 needs. The add-on itself targets
  Node 24 LTS (see [WF-001](../../wayfinder/WF-001-tech-stack.md)).
- npm, for the install step below.
- A browser. Nothing else: no Home Assistant instance, no Raspberry Pi, no
  database, no network access beyond the local dev server.

## Running it

```bash
cd prototype/wf-005-ui
npm install
npm run dev
```

Then open http://localhost:5173. Switch variants with the arrows in the
floating bar, the `←`/`→` keys, or `?variant=A|B|C`.

## The question

What should the flow "generate plan → adjust the draft → apply it → check off
the shopping list" look like, and which navigation (WF-005)?

## Variants

| Key | Name | Core idea |
|---|---|---|
| A | Tabs and steps | Three areas (plan/shopping/recipes) as bottom tabs on a phone and a sidebar from 900 px up; generator as a step flow with filters per slot; breakfast optional |
| B | One page | Everything on one scrolling screen; generator as a bottom sheet; input as a distribution ("of those, quick: 2") |
| C | Shopping first | Shopping list is the start screen (supermarket mode); plan behind a segmented control; generator as a fullscreen takeover |

Everything is in memory: no persistence, no real API. The mock data in
`src/mockData.ts` follows the SPEC (aggregation counts identical positions, it
does not add up quantities). Labels on screen and identifiers in the code are
German, like the app itself.

## The answer

Variant A won, together with the shopping list rows from variant C. Variant B
was dropped. What decided it:

- Only A has navigation that the recipe editor from WF-006 can move into. The
  three areas carry over to the desktop as a sidebar, so one structure serves
  both a phone and a PC.
- The shopping list is used one-handed in a store, so C's row layout beats A's
  small checkboxes: the whole row checks the item off, and both the source
  recipes and "we still have this at home" sit behind a `⋯` menu.
- Breakfast became a checkbox, on by default, because some weeks need none.
  This changes the SPEC, which asked for exactly one breakfast per plan.

[WF-005](../../wayfinder/WF-005-ui-wireframes.md) holds the full reasoning, and
it is the only part of this prototype that is on `main`.
