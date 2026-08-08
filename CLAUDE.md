# Food Planner — Conventions

## Language

- **All code is English**: identifiers, type names, enum/string-literal values (`"main"`, `"breakfast"`), CSS class names, database schema, comments, and commit messages.
- **The app UI is German**: labels, placeholders, buttons, toasts, and validation messages shown to the user stay German (e.g. `"Hauptgericht"`, `"Arbeitszeit fehlt."`).
- Seed data that users see (units like `Stück`, categories like `Sonstiges`) is German too — it is content, not code.

## Agent skills

### Issue tracker

Issues live as markdown files under `.scratch/<feature>/issues/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical roles, unrenamed. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
