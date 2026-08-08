# Issue tracker: Local Markdown

Issues and specs (you may know a spec as a PRD) for this repo live as markdown
files in `.scratch/`. The repo is on GitHub, but GitHub Issues are not used.

## Conventions

- One feature per directory: `.scratch/<feature-slug>/`
- The spec is `.scratch/<feature-slug>/spec.md`. The product-wide spec is `SPEC.md` at the repo root.
- Implementation issues are one file per ticket at
  `.scratch/<feature-slug>/issues/<NN>-<slug>.md`, numbered from `01` — never a
  single combined tickets file
- Triage state is recorded as a `Status:` line near the top of each issue file
  (see `triage-labels.md` for the role strings)
- Comments and conversation history append to the bottom of the file under a
  `## Comments` heading
- Issue files are committed, not gitignored

## When a skill says "publish to the issue tracker"

Create a new file under `.scratch/<feature-slug>/` (creating the directory if needed).

## When a skill says "fetch the relevant ticket"

Read the file at the referenced path. The user will normally pass the path or the
issue number directly.

## Wayfinding operations

Used by `/wayfinder`. This repo keeps its wayfinder outside `.scratch/`:

- **Map**: `WAYFINDER.md` at the repo root — Destination, Notes, Decisions so far, Fog.
- **Child ticket**: `wayfinder/WF-NNN-<slug>.md`, numbered from `001`, with the
  question in the body. YAML frontmatter carries `ticket_id`, `title`, `type`
  (`research`/`prototype`/`grilling`/`task`), `status` (`claimed`/`resolved`) and
  `blocked_by`.
- **Blocking**: `blocked_by: [WF-003]` in the frontmatter. A ticket is unblocked
  when every ticket it lists is `resolved`.
- **Frontier**: scan `wayfinder/` for tickets that are open, unblocked and
  unclaimed; lowest number wins.
- **Claim**: set `status: claimed` and save before any work.
- **Resolve**: append the answer under a `## Resolution (<date>)` heading, set
  `status: resolved`, then append a context pointer (gist + link) to the
  Decisions-so-far section of `WAYFINDER.md`.
