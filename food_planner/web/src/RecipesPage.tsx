// The recipe list: search, filter chips, one row per recipe. What it shows
// comes in as props — loading and the editor stay in App.
import { useState } from "react";
import { SeasonBadges } from "./SeasonBadges.tsx";
import { activeCategory, totalCategory, type Recipe, type Settings } from "./api.ts";

type Filter = "all" | "main" | "breakfast" | "archive";

const FILTERS: [Filter, string][] = [
  ["all", "Alle"],
  ["main", "Hauptgerichte"],
  ["breakfast", "Frühstück"],
  ["archive", "Archiv"],
];

export function RecipesPage(props: {
  recipes: Recipe[];
  settings: Settings;
  /** The recipe just saved — highlighted so it can be found again. */
  fresh: number | null;
  onNew: () => void;
  onOpen: (recipe: Recipe) => void;
  /** The unit list is maintained from here — it is what the recipes point at. */
  onUnits: () => void;
}) {
  const { recipes, settings, fresh, onNew, onOpen, onUnits } = props;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");

  const visible = recipes
    .filter((r) => (filter === "archive" ? r.archived : !r.archived))
    .filter((r) =>
      filter === "main" || filter === "breakfast" ? r.type === filter : true,
    )
    .filter((r) => r.name.toLowerCase().includes(search.trim().toLowerCase()));

  return (
    <div className="page">
      <div className="page-head">
        <h1>Rezepte</h1>
        <div className="head-actions">
          <button className="bar-link" onClick={onUnits}>
            Einheiten
          </button>
          <button className="primary" onClick={onNew}>
            ＋ Neu
          </button>
        </div>
      </div>

      <input
        className="search"
        placeholder="Rezept suchen"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="chips">
        {FILTERS.map(([key, label]) => (
          <button key={key} className={filter === key ? "on" : ""} onClick={() => setFilter(key)}>
            {label}
          </button>
        ))}
      </div>

      <div className="count">
        {visible.length} {visible.length === 1 ? "Rezept" : "Rezepte"}
      </div>

      {visible.map((r) => (
        <button
          key={r.id}
          className={"recipe-row" + (fresh === r.id ? " fresh" : "")}
          onClick={() => onOpen(r)}
        >
          <div className="recipe-main">
            <b>
              {r.type === "breakfast" ? "🌅 " : ""}
              {r.name}
            </b>
            <div className="badges">
              <span className={"badge " + activeCategory(r.activeMin, settings)}>
                ⚒ {r.activeMin}
              </span>
              <span className={"badge " + totalCategory(r.totalMin, settings)}>
                ⏱ {r.totalMin}
              </span>
              <span className="badge">{r.servings} Port.</span>
              <span className="badge">
                {r.ingredients.length} {r.ingredients.length === 1 ? "Zutat" : "Zutaten"}
              </span>
              {/* All of them, so the boost the generator gives this row reads as
                  a reason rather than as luck. */}
              <SeasonBadges seasons={r.seasons} />
            </div>
          </div>
          <span className="chevron">›</span>
        </button>
      ))}

      {visible.length === 0 && (
        <div className="empty">
          {recipes.length === 0
            ? "Noch keine Rezepte. Leg mit „＋ Neu“ das erste an."
            : "Nichts gefunden."}
        </div>
      )}
    </div>
  );
}
