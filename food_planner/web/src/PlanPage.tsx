// The plan area as the step flow from WF-005: settings, then draft. The draft
// is drawn on the server (the cook history lives there) and then stays in the
// browser until the plan is applied.
import { useState } from "react";
import {
  activeCategory,
  api,
  totalCategory,
  type Draft,
  type DraftSlot,
  type Settings,
  type SlotRequest,
  type TimeCategory,
} from "./api.ts";

/** What a filter chip rotates through; null is "egal". */
const CATEGORIES: (TimeCategory | null)[] = [null, "quick", "medium", "long"];

const CATEGORY_LABELS: Record<TimeCategory, string> = {
  quick: "schnell",
  medium: "mittel",
  long: "lang",
};

/** One main course per eating day is the ceiling (SPEC "Nutzungskontext"). */
const MAX_MAINS = 7;

const DEFAULT_MAINS = 4;

/**
 * The count the user last generated with. It is kept in the browser rather than
 * in `settings`: it is a habit of whoever plans, not a rule of the plan.
 */
const COUNT_KEY = "food-planner.main-count";

function storedCount(): number {
  const stored = Number(localStorage.getItem(COUNT_KEY));
  return Number.isInteger(stored) && stored >= 1 && stored <= MAX_MAINS ? stored : DEFAULT_MAINS;
}

/** The filters of one main course slot. */
type SlotFilter = Pick<SlotRequest, "active" | "total">;

const NO_FILTER: SlotFilter = { active: null, total: null };

function label(category: TimeCategory | null): string {
  return category === null ? "egal" : CATEGORY_LABELS[category];
}

/** The chip's next position, wrapping from "lang" back to "egal". */
function next(category: TimeCategory | null): TimeCategory | null {
  return CATEGORIES[(CATEGORIES.indexOf(category) + 1) % CATEGORIES.length] ?? null;
}

export function PlanPage(props: {
  settings: Settings;
  /** null = still setting up. The draft lives in App so it survives a tab. */
  draft: Draft | null;
  onDraft: (draft: Draft | null) => void;
}) {
  const { settings, draft, onDraft } = props;
  const [filters, setFilters] = useState<SlotFilter[]>(() =>
    Array.from({ length: storedCount() }, () => NO_FILTER),
  );
  const [breakfast, setBreakfast] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setCount = (count: number) => {
    if (count < 1 || count > MAX_MAINS) return;
    setFilters((before) =>
      Array.from({ length: count }, (_, i) => before[i] ?? NO_FILTER),
    );
  };

  const rotate = (index: number, axis: keyof SlotFilter) => {
    setFilters((before) =>
      before.map((filter, i) => (i === index ? { ...filter, [axis]: next(filter[axis]) } : filter)),
    );
  };

  const generate = async () => {
    setBusy(true);
    setError(null);
    try {
      const slots: SlotRequest[] = [
        ...filters.map((filter) => ({ type: "main" as const, ...filter })),
        ...(breakfast ? [{ type: "breakfast" as const, ...NO_FILTER }] : []),
      ];
      const drawn = await api.draft(slots);
      localStorage.setItem(COUNT_KEY, String(filters.length));
      onDraft(drawn);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setBusy(false);
    }
  };

  if (draft) {
    return (
      <div className="page">
        <div className="page-head">
          <h1>Entwurf</h1>
          <button className="bar-link" onClick={() => onDraft(null)}>
            Einstellungen
          </button>
        </div>

        {draft.slots.map((slot, i) => (
          <Card key={i} slot={slot} settings={settings} />
        ))}

        {draft.missing > 0 && (
          <div className="hint">
            {draft.missing === 1 ? "Für ein Gericht" : `Für ${draft.missing} Gerichte`} gab es kein
            Rezept mehr — der Pool ist kleiner als der Plan.
          </div>
        )}

        {draft.slots.length === 0 && (
          <div className="empty">
            Es gibt noch keine Rezepte, aus denen ein Plan entstehen könnte.
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="page">
      <div className="page-head">
        <h1>Plan</h1>
      </div>

      <div className="field">
        <span>Hauptgerichte</span>
        <div className="stepper">
          <button onClick={() => setCount(filters.length - 1)} aria-label="Eins weniger">
            −
          </button>
          <b>{filters.length}</b>
          <button onClick={() => setCount(filters.length + 1)} aria-label="Eins mehr">
            ＋
          </button>
        </div>
      </div>

      {filters.map((filter, i) => (
        <div className="slot" key={i}>
          <span>Gericht {i + 1}</span>
          <div className="chips">
            <button
              className={filter.active ? "on" : ""}
              onClick={() => rotate(i, "active")}
            >
              ⚒ {label(filter.active)}
            </button>
            <button className={filter.total ? "on" : ""} onClick={() => rotate(i, "total")}>
              ⏱ {label(filter.total)}
            </button>
          </div>
        </div>
      ))}

      <label className="check">
        <input
          type="checkbox"
          checked={breakfast}
          onChange={(e) => setBreakfast(e.target.checked)}
        />
        Frühstück dabei
      </label>

      {error && <div className="banner">Der Entwurf kam nicht zustande: {error}</div>}

      <button className="primary generate" onClick={generate} disabled={busy}>
        {busy ? "Würfelt …" : "Plan generieren"}
      </button>
    </div>
  );
}

/** One card of the draft: name, both times coloured, portions. */
function Card(props: { slot: DraftSlot; settings: Settings }) {
  const { slot, settings } = props;
  const { recipe } = slot;
  return (
    <div className="draft-card">
      <b>
        {slot.type === "breakfast" ? "🌅 " : ""}
        {recipe.name}
      </b>
      <div className="badges">
        <span className={"badge " + activeCategory(recipe.activeMin, settings)}>
          ⚒ {recipe.activeMin}
        </span>
        <span className={"badge " + totalCategory(recipe.totalMin, settings)}>
          ⏱ {recipe.totalMin}
        </span>
        <span className="badge">{recipe.servings} Port.</span>
      </div>
    </div>
  );
}
