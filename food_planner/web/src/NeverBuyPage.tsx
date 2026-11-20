// The ingredients that never go on the shopping list: always at home (Wasser)
// or never eaten (Koriander). The quick way in is the ⋯ menu of a line, where
// the ingredient is noticed; this page is where the mark is seen and taken back,
// and where one can be set before it ever shows up on a list. A page over the
// shopping list, like the units over the recipes.
import { useEffect, useState } from "react";
import { api, message, type Ingredient } from "./api.ts";

/** How many matches the search offers at once — it is a lookup, not a browse. */
const MATCHES = 8;

export function NeverBuyPage(props: {
  ingredients: Ingredient[];
  onIngredients: (ingredients: Ingredient[]) => void;
  onClose: () => void;
}) {
  const { ingredients, onIngredients, onClose } = props;
  const [search, setSearch] = useState("");
  const [error, setError] = useState<string | null>(null);

  // Read fresh on opening: the ⋯ menu of the list sets the mark without
  // touching the ingredients the app holds.
  useEffect(() => {
    api
      .ingredients()
      .then(onIngredients)
      .catch((err) => setError(message(err)));
  }, []);

  /** Every write answers with the whole ingredient list. */
  const write = async (fn: () => Promise<Ingredient[]>) => {
    setError(null);
    try {
      onIngredients(await fn());
    } catch (err) {
      setError(message(err));
    }
  };

  const byName = (a: Ingredient, b: Ingredient) => a.name.localeCompare(b.name, "de");
  const never = ingredients.filter((i) => i.neverBuy).toSorted(byName);
  const term = search.trim().toLowerCase();
  const matches = term
    ? ingredients
        .filter((i) => !i.neverBuy && i.name.toLowerCase().includes(term))
        .toSorted(byName)
        .slice(0, MATCHES)
    : [];

  return (
    <div className="editor">
      <div className="editor-bar">
        <button className="bar-link" onClick={onClose}>
          Zurück
        </button>
        <b>Nie einkaufen</b>
        <span />
      </div>

      <div className="editor-body">
        {error && <div className="banner">{error}</div>}

        <div className="hint">
          Diese Zutaten kommen nie auf die Einkaufsliste. Im Rezept stehen sie weiter.
        </div>

        {never.length > 0 ? (
          <div className="rows">
            {never.map((ingredient) => (
              <div className="unit-row" key={ingredient.id}>
                <span className="unit-name">{ingredient.name}</span>
                <button
                  className="remove"
                  aria-label={`Wieder einkaufen: ${ingredient.name}`}
                  title="Wieder einkaufen"
                  onClick={() => void write(() => api.setNeverBuy(ingredient.id, false))}
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        ) : (
          <div className="empty">
            Noch keine. Am schnellsten geht es im ⋯-Menü einer Zeile auf der Einkaufsliste.
          </div>
        )}

        <input
          className="search"
          placeholder="Zutat hinzufügen"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />

        {matches.length > 0 && (
          <div className="rows">
            {matches.map((ingredient) => (
              <div className="unit-row" key={ingredient.id}>
                <span className="unit-name">{ingredient.name}</span>
                <button
                  className="remove"
                  aria-label={`Nie einkaufen: ${ingredient.name}`}
                  title="Nie einkaufen"
                  onClick={() => {
                    setSearch("");
                    void write(() => api.setNeverBuy(ingredient.id, true));
                  }}
                >
                  ＋
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Ingredients come into being with the recipes, so only those can be
            marked — a name typed here alone would be a row nothing uses. */}
        {term && matches.length === 0 && (
          <div className="hint">Keine Zutat gefunden. Zutaten entstehen mit den Rezepten.</div>
        )}
      </div>
    </div>
  );
}
