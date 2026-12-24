// The free choice for one card: search and the recipes of that slot's type.
// Whether a dish was cooked last week doesn't matter here — the rotation is
// what the dice obey, not the user — but it is said, because it helps choosing.
import { useState } from "react";
import type { Recipe, RecipeType } from "./api.ts";
import { RecipeRow } from "./Dish.tsx";
import { Icon } from "./icons.tsx";
import { cookedLabel } from "./numbers.ts";
import { searchRecipes } from "./search.ts";
import { Sheet } from "./Sheet.tsx";

/** Whether the dice would have passed this recipe over, which the picker dims. */
function outOfSeason(type: RecipeType, recipe: Recipe): boolean {
  return type === "main" && recipe.seasons.some((season) => !season.active);
}

export function RecipePicker(props: {
  type: RecipeType;
  choices: Recipe[];
  onClose: () => void;
  onPick: (recipe: Recipe) => void;
  /** Leaves the choice to the dice — for a card that is still empty. */
  onDice?: () => void;
}) {
  const { type, choices, onClose, onPick, onDice } = props;
  const [search, setSearch] = useState("");
  const found = searchRecipes(choices, search);

  return (
    <Sheet title={type === "breakfast" ? "Frühstück wählen" : "Hauptgericht wählen"} onClose={onClose}>
      {onDice && choices.length > 0 && (
        <button className="sheet-item" onClick={onDice}>
          <Icon name="dice" /> Würfeln lassen
        </button>
      )}

      <input
        className="search"
        type="search"
        placeholder="Rezept oder Zutat suchen"
        aria-label="Rezept oder Zutat suchen"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        // Not with the dice on offer: the keyboard would lie over the list.
        autoFocus={!onDice}
      />

      <div className="pick-list">
        {found.map(({ recipe, via }) => (
          <RecipeRow
            key={recipe.id}
            recipe={recipe}
            note={via.length > 0 ? `mit ${via.join(", ")}` : cookedLabel(recipe.weeksSinceCooked)}
            // Dimmed, not sorted away and not filtered out: the free choice
            // reaches every recipe, and without the marking the difference
            // between dice and hand would look like a bug. Only for main
            // courses — a season on a breakfast recipe is display only, so
            // dimming it there would claim a rule that isn't applied.
            className={outOfSeason(type, recipe) ? "out-of-season" : ""}
            onClick={() => onPick(recipe)}
          />
        ))}

        {found.length === 0 && (
          <div className="empty">
            {choices.length === 0 ? "Es gibt kein weiteres Rezept dieser Art." : "Nichts gefunden."}
          </div>
        )}
      </div>

      <button className="bar-link" onClick={onClose}>
        Zurück
      </button>
    </Sheet>
  );
}
