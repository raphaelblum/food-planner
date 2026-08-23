// The season area (SPEC "Oberfläche"): the fourth navigation point, opening on
// the year. A bar per season over twelve month columns, and the bar is the
// switch — what applies is read off the year picture rather than off a list.
// The filled stretch is the stored period and switches nothing; weather and
// region move real seasons by weeks, which no calendar can know.
//
// Behind the "Jahr / Zutaten" toggle sits the assignment, made from the
// ingredient (SPEC "Zugeordnet wird von der Zutat aus") — the only place in the
// app where an ingredient gets its season.
import { useState } from "react";
import { api, message, type Ingredient, type Season } from "./api.ts";
import { covers, MONTH_INITIALS, MONTHS } from "./year.ts";

type View = "year" | "ingredients";

/** The month the line marks: UTC, like the server counts it (`seasons.ts`). */
function currentMonth(): number {
  return new Date().getUTCMonth() + 1;
}

export function SeasonsPage(props: {
  seasons: Season[];
  onSeasons: (seasons: Season[]) => void;
  ingredients: Ingredient[];
  onIngredients: (ingredients: Ingredient[]) => void;
}) {
  const { seasons, onSeasons, ingredients, onIngredients } = props;
  const [view, setView] = useState<View>("year");
  const [error, setError] = useState<string | null>(null);

  /** Every write answers with the whole list, so this is the only state update. */
  const write = async <T,>(fn: () => Promise<T>, keep: (list: T) => void) => {
    setError(null);
    try {
      keep(await fn());
    } catch (err) {
      setError(message(err));
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <h1>Saison</h1>
      </div>

      <div className="chips">
        <button className={view === "year" ? "on" : ""} onClick={() => setView("year")}>
          Jahr
        </button>
        <button
          className={view === "ingredients" ? "on" : ""}
          onClick={() => setView("ingredients")}
        >
          Zutaten
        </button>
      </div>

      {error && <div className="banner">{error}</div>}

      {view === "year" ? (
        <YearView
          seasons={seasons}
          onToggle={(season) =>
            void write(() => api.setSeasonActive(season.id, !season.active), onSeasons)
          }
        />
      ) : (
        <AssignView
          seasons={seasons}
          ingredients={ingredients}
          onAssign={(ingredient, seasonId) =>
            void write(
              () =>
                seasonId === null
                  ? api.clearIngredientSeason(ingredient.id)
                  : api.setIngredientSeason(ingredient.id, seasonId),
              onIngredients,
            )
          }
        />
      )}
    </div>
  );
}

/** The year: one switchable bar per season, the running month marked. */
function YearView(props: { seasons: Season[]; onToggle: (season: Season) => void }) {
  const { seasons, onToggle } = props;
  const month = currentMonth();

  if (seasons.length === 0) {
    return <div className="empty">Es gibt noch keine Saisons.</div>;
  }

  return (
    <>
      <div className="year">
        <div className="year-row" aria-hidden>
          <span className="year-name" />
          <span className="year-months">
            {MONTH_INITIALS.map((initial, i) => (
              <span key={i} className={i + 1 === month ? "now" : ""}>
                {initial}
              </span>
            ))}
          </span>
        </div>

        {seasons.map((season) => (
          <div className="year-row" key={season.id}>
            <span className="year-name">{season.name}</span>
            {/* The bar is the switch (SPEC "Der Balken ist der Schalter"), so
                the whole row of cells is one button. The cells only show the
                stored period — they never switch anything. */}
            <button
              className={"season-bar" + (season.active ? " on" : "")}
              aria-pressed={season.active}
              aria-label={`${season.name} ${season.active ? "ausschalten" : "einschalten"}`}
              onClick={() => onToggle(season)}
            >
              {MONTHS.map((each) => (
                <span
                  key={each}
                  className={
                    (covers(season.monthFrom, season.monthTo, each) ? "in" : "") +
                    (each === month ? " now" : "")
                  }
                />
              ))}
              {/* Twelve empty cells would otherwise read as a season whose
                  period nobody has filled in yet. */}
              {season.monthFrom === null && <em>ohne Zeitraum</em>}
            </button>
          </div>
        ))}
      </div>

      <div className="hint">
        Ein Tap auf den Balken schaltet die Saison. Der gefüllte Bereich ist der hinterlegte
        Zeitraum, die Linie ist der laufende Monat — geschaltet wird von Hand.
      </div>

      <div className="year-legend">
        <span className="on" /> aktiv
        <span className="off" /> aus
      </div>
    </>
  );
}

/** The assignment table: every ingredient, at most one season. */
function AssignView(props: {
  seasons: Season[];
  ingredients: Ingredient[];
  onAssign: (ingredient: Ingredient, seasonId: number | null) => void;
}) {
  const { seasons, ingredients, onAssign } = props;
  const [search, setSearch] = useState("");

  // By name, not by how often an ingredient is cooked with: this table is read
  // by looking up a word, unlike the autocomplete it comes from.
  const found = ingredients
    .filter((ingredient) => ingredient.name.toLowerCase().includes(search.trim().toLowerCase()))
    .toSorted((a, b) => a.name.localeCompare(b.name, "de"));

  return (
    <>
      <input
        className="search"
        placeholder="Zutat suchen"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="count">
        {found.length} {found.length === 1 ? "Zutat" : "Zutaten"}
      </div>

      <div className="rows">
        {found.map((ingredient) => (
          <div className="assign-row" key={ingredient.id}>
            <span>{ingredient.name}</span>
            <select
              value={ingredient.seasonId ?? ""}
              aria-label={`Saison von ${ingredient.name}`}
              onChange={(e) => onAssign(ingredient, e.target.value ? Number(e.target.value) : null)}
            >
              <option value="">keine</option>
              {seasons.map((season) => (
                <option key={season.id} value={season.id}>
                  {season.name}
                </option>
              ))}
            </select>
          </div>
        ))}
      </div>

      {found.length === 0 && (
        <div className="empty">
          {ingredients.length === 0
            ? "Zutaten entstehen mit den Rezepten — noch gibt es keine."
            : "Nichts gefunden."}
        </div>
      )}
    </>
  );
}
