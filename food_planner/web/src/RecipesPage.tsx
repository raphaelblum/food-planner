// The recipe list: search, filter chips, one row per recipe. What it shows
// comes in as props — loading and the editor stay in App.
import { useEffect, useRef, useState } from "react";
import type { Recipe } from "./api.ts";
import { RecipeRow } from "./Dish.tsx";
import { Icon } from "./icons.tsx";
import { cookedLabel } from "./numbers.ts";
import { searchRecipes, SORTS, sortRecipes, type Sort } from "./search.ts";
import { recall, remember } from "./storage.ts";

type Filter = "all" | "main" | "breakfast" | "archive";

const FILTERS: [Filter, string][] = [
  ["all", "Alle"],
  ["main", "Hauptgerichte"],
  ["breakfast", "Frühstück"],
  ["archive", "Archiv"],
];

const SORT_LABELS: Record<Sort, string> = {
  name: "A–Z",
  overdue: "Lange nicht gekocht",
  quick: "Schnell zuerst",
};

const isSort = (value: unknown): value is Sort => SORTS.includes(value as Sort);

export function RecipesPage(props: {
  recipes: Recipe[];
  /** The recipe just saved — highlighted so it can be found again. */
  fresh: number | null;
  onNew: () => void;
  onOpen: (recipe: Recipe) => void;
  /** The unit list is maintained from here — it is what the recipes point at. */
  onUnits: () => void;
}) {
  const { recipes, fresh, onNew, onOpen, onUnits } = props;
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [sort, setSort] = useState<Sort>(() => recall("recipe-sort", isSort) ?? "name");

  const pool = recipes
    .filter((r) => (filter === "archive" ? r.archived : !r.archived))
    .filter((r) => (filter === "main" || filter === "breakfast" ? r.type === filter : true));
  const visible = searchRecipes(sortRecipes(pool, sort), search);

  // A new recipe lands wherever the alphabet puts it, which on a long list is
  // off the screen.
  const shown = useRef<number | null>(null);
  useEffect(() => {
    const row = fresh === shown.current ? null : document.querySelector(`[data-recipe="${fresh}"]`);
    if (!row) return;
    // Once: later reads of the list leave the page where it was scrolled to.
    shown.current = fresh;
    row.scrollIntoView({ block: "nearest" });
  }, [fresh, recipes]);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Rezepte</h1>
        <div className="head-actions">
          <button className="bar-link" onClick={onUnits}>
            Einheiten
          </button>
          <button className="primary" onClick={onNew}>
            <Icon name="plus" /> Neu
          </button>
        </div>
      </div>

      <input
        className="search"
        type="search"
        placeholder="Rezept oder Zutat suchen"
        aria-label="Rezept oder Zutat suchen"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
      />

      <div className="chips">
        {FILTERS.map(([key, label]) => (
          <button
            key={key}
            className={filter === key ? "on" : ""}
            aria-pressed={filter === key}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="list-head">
        <span className="count">
          {visible.length} {visible.length === 1 ? "Rezept" : "Rezepte"}
        </span>
        <select
          aria-label="Sortieren"
          value={sort}
          onChange={(e) => {
            const picked = e.target.value as Sort;
            setSort(picked);
            remember("recipe-sort", picked);
          }}
        >
          {SORTS.map((key) => (
            <option key={key} value={key}>
              {SORT_LABELS[key]}
            </option>
          ))}
        </select>
      </div>

      <div className="recipe-list">
        {visible.map(({ recipe, via }) => (
          <RecipeRow
            key={recipe.id}
            recipe={recipe}
            note={[
              recipe.type === "breakfast" && "Frühstück",
              via.length > 0 ? `mit ${via.join(", ")}` : cookedLabel(recipe.weeksSinceCooked),
            ]
              .filter(Boolean)
              .join(" · ")}
            className={fresh === recipe.id ? "fresh" : ""}
            onClick={() => onOpen(recipe)}
          />
        ))}
      </div>

      {visible.length === 0 && (
        <div className="empty">
          {recipes.length === 0
            ? "Noch keine Rezepte. Leg mit „Neu“ das erste an, am schnellsten mit einem Cookidoo-Link."
            : search.trim()
              ? `Nichts gefunden zu „${search.trim()}“.`
              : filter === "archive"
                ? "Das Archiv ist leer."
                : "Hier gibt es noch kein Rezept."}
        </div>
      )}
    </div>
  );
}
