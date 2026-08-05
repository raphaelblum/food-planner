import { useEffect, useState } from "react";
import { AppShell, type Area } from "./AppShell.tsx";
import { RecipeEditor } from "./RecipeEditor.tsx";
import {
  activeCategory,
  api,
  totalCategory,
  type Ingredient,
  type Recipe,
  type Settings,
  type Unit,
} from "./api.ts";

type Filter = "alle" | "hauptgericht" | "fruehstueck" | "archiv";

const FILTERS: [Filter, string][] = [
  ["alle", "Alle"],
  ["hauptgericht", "Hauptgerichte"],
  ["fruehstueck", "Frühstück"],
  ["archiv", "Archiv"],
];

export function App() {
  const [area, setArea] = useState<Area>("rezepte");
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [units, setUnits] = useState<Unit[]>([]);
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<Filter>("alle");
  // undefined = zu, null = neues Rezept, Recipe = bearbeiten
  const [editing, setEditing] = useState<Recipe | null | undefined>(undefined);
  const [toast, setToast] = useState<string | null>(null);
  const [fresh, setFresh] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([api.recipes(), api.units(), api.ingredients(), api.settings()])
      .then(([r, u, i, s]) => {
        setRecipes(r);
        setUnits(u);
        setIngredients(i);
        setSettings(s);
      })
      .catch((e) => setLoadError(String(e)));
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3600);
    return () => clearTimeout(t);
  }, [toast]);

  /** Nach jedem Schreiben neu laden — die Zutatenliste ändert sich mit. */
  const refresh = async () => {
    const [r, i] = await Promise.all([api.recipes(), api.ingredients()]);
    setRecipes(r);
    setIngredients(i);
  };

  const visible = recipes
    .filter((r) => (filter === "archiv" ? r.archived : !r.archived))
    .filter((r) =>
      filter === "hauptgericht" || filter === "fruehstueck" ? r.type === filter : true,
    )
    .filter((r) => r.name.toLowerCase().includes(search.trim().toLowerCase()));

  if (loadError) {
    return (
      <div className="page">
        <h1>Food Planner</h1>
        <div className="empty">Keine Verbindung zur API: {loadError}</div>
      </div>
    );
  }
  if (!settings) {
    return (
      <div className="page">
        <div className="empty">Lädt …</div>
      </div>
    );
  }

  return (
    <AppShell
      area={area}
      onArea={setArea}
      overlay={
        editing !== undefined && (
          <RecipeEditor
            key={editing?.id ?? "neu"}
            recipe={editing}
            units={units}
            ingredients={ingredients}
            settings={settings}
            onCancel={() => setEditing(undefined)}
            save={(input) => (editing ? api.update(editing.id, input) : api.create(input))}
            onSaved={async (saved, created) => {
              setEditing(undefined);
              await refresh();
              setFresh(saved.id);
              setToast(created ? `„${saved.name}“ angelegt` : `„${saved.name}“ gespeichert`);
            }}
            onArchive={async (r) => {
              await api.archive(r.id, !r.archived);
              setEditing(undefined);
              await refresh();
              setToast(r.archived ? "Aus dem Archiv geholt" : "Rezept archiviert");
            }}
          />
        )
      }
    >
      <div className="page">
        <div className="page-head">
          <h1>Rezepte</h1>
          <button className="primary" onClick={() => setEditing(null)}>
            ＋ Neu
          </button>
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
            onClick={() => setEditing(r)}
          >
            <div className="recipe-main">
              <b>
                {r.type === "fruehstueck" ? "🌅 " : ""}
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

      {toast && <div className="toast">{toast}</div>}
    </AppShell>
  );
}
