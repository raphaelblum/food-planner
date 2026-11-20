# Food Planner — Conventions

## Language

- **All code is English**: identifiers, type names, enum/string-literal values (`"main"`, `"breakfast"`), CSS class names, database schema, comments, and commit messages.
- **The app UI is German**: labels, placeholders, buttons, toasts, and validation messages shown to the user stay German (e.g. `"Hauptgericht"`, `"Arbeitszeit fehlt."`).
- Seed data that users see (units like `Stück`, categories like `Sonstiges`) is German too — it is content, not code.

## Versioning

The add-on version is `version:` in `food_planner/config.yaml` (Home Assistant reads it; `package.json`'s version is unused). The user always pushes by hand.

- **Bump once per push.** When committing a change, check `git status -sb` / `git log origin/main..main`: if `main` has nothing unpushed (it equals `origin/main`), this is the first change since the last push — bump the version too. If there are already unpushed commits, the bump is already among them; don't bump again.
- Bump the minor version (`0.6.0` → `0.7.0`) when new features are among the unpushed work, the patch version (`0.6.0` → `0.6.1`) for small tweaks and fixes. If a later unpushed change turns a patch bump into a feature release, raise the pending bump instead of adding a second one: drop the unpushed bump commit (`git rebase --onto <bump>^ <bump>`, it is not pushed yet) and commit the raised bump at the end, its message naming everything the version brings.
- The bump is its own commit after the change: `bump: version X.Y.Z — <what this version brings>`.
- Never push.

## Agent skills

### Issue tracker

Issues live as markdown files under `.scratch/<feature>/issues/`. See `docs/agents/issue-tracker.md`.

### Triage labels

The five canonical roles, unrenamed. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: `CONTEXT.md` and `docs/adr/` at the repo root. See `docs/agents/domain.md`.
