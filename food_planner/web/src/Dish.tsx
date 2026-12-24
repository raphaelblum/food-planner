// How a dish reads wherever it stands — a tile of the plan or the draft, a row
// of a list, the sheet behind both. The parts are here so that a time or a
// season looks the same in all of them.
import type { ReactNode } from "react";
import type { Recipe } from "./api.ts";
import { Icon } from "./icons.tsx";
import { recipeUrl } from "./link.ts";
import { MotifArt, Swatch } from "./Motif.tsx";
import { motifOf } from "./motif.ts";
import { duration, formatAmount } from "./numbers.ts";
import { SeasonBadges } from "./SeasonBadges.tsx";
import { Sheet } from "./Sheet.tsx";

interface Named {
  name: string;
  ingredients: { name: string; amount: number; unit: string }[];
}

/** Both times in words. Where all of it is work, saying it twice explains nothing. */
export function Times(props: { recipe: Pick<Recipe, "activeMin" | "totalMin"> }) {
  const { activeMin, totalMin } = props.recipe;
  return (
    <>
      <strong>{duration(totalMin)}</strong>
      {activeMin < totalMin &&
        `, davon ${activeMin < 120 ? activeMin : duration(activeMin)} Arbeit`}
    </>
  );
}

/**
 * A dish as a tile in the colour of its main ingredient. The name is the button
 * and stretches over the whole tile; what else can be tapped lies above it.
 */
export function Tile(props: {
  dish: Named & { link: string | null };
  /** The times of a recipe, the shopping of a one-off dish. */
  meta: ReactNode;
  recipe?: Recipe;
  /** Finds the tile again after the page around it has changed. */
  id: string;
  done?: boolean;
  /** Which meal it is, where the tiles around it don't say. */
  tag?: string;
  /** A line under the times. */
  note?: string;
  onOpen: () => void;
  /** The handles of a draft card. */
  children?: ReactNode;
}) {
  const { dish, meta, recipe, id, done = false, tag, note, onOpen, children } = props;
  const motif = motifOf(dish.name, dish.ingredients);
  return (
    <article className={`tile tone-${motif}${done ? " is-done" : ""}`}>
      <MotifArt motif={motif} />
      <h3>
        <button className="tile-name" data-dish={id} onClick={onOpen}>
          {dish.name}
        </button>
      </h3>
      {meta && <div className="meta">{meta}</div>}
      {note && <div className="meta">{note}</div>}
      {(done || tag || (recipe && recipe.seasons.length > 0)) && (
        <div className="badges">
          {done && (
            <span className="badge">
              <Icon name="check" size={14} /> gekocht
            </span>
          )}
          {tag && <span className="badge">{tag}</span>}
          {recipe && <SeasonBadges seasons={recipe.seasons} />}
        </div>
      )}
      <OpenRecipe dish={dish} className="tile-link" />
      {children}
    </article>
  );
}

/**
 * The way to the original recipe, on every tile alike. No button without a
 * link: its absence is the hint that one is missing, and a dead control on
 * every second tile is worse.
 *
 * A new tab on purpose: the app runs behind Home Assistant's Ingress, so
 * leaving in the same tab gives up the plan and the Ingress path, and on the
 * phone this hands over to the Cookidoo app.
 */
export function OpenRecipe(props: {
  dish: { name: string; link: string | null };
  className: string;
  children?: ReactNode;
}) {
  const { dish, className, children } = props;
  const url = recipeUrl(dish.link);
  if (!url) return null;
  return (
    <a
      className={className}
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Rezept öffnen: ${dish.name}`}
      title="Rezept öffnen"
    >
      <Icon name="open" />
      {children}
    </a>
  );
}

/** A recipe as a row of a list: the recipe area and the free choice of a slot. */
export function RecipeRow(props: {
  recipe: Recipe;
  /** What else there is to say about it here, under the times. */
  note?: ReactNode;
  className?: string;
  onClick: () => void;
}) {
  const { recipe, note, className = "", onClick } = props;
  return (
    <button className={`recipe-row ${className}`} data-recipe={recipe.id} onClick={onClick}>
      <Swatch motif={motifOf(recipe.name, recipe.ingredients)} />
      <span className="recipe-main">
        <b>{recipe.name}</b>
        <span className="meta">
          <Times recipe={recipe} /> <span className="portions">· {recipe.servings} Port.</span>
        </span>
        {note && <span className="row-note">{note}</span>}
        {recipe.seasons.length > 0 && (
          <span className="badges">
            <SeasonBadges seasons={recipe.seasons} />
          </span>
        )}
      </span>
      <Icon name="chevron" />
    </button>
  );
}

/**
 * What stands behind a tile: the ingredients and the notes, which until now
 * were only to be read in the editor — in the middle of cooking, the wrong
 * place to look something up.
 */
export function DishSheet(props: {
  dish: Named & { link: string | null };
  meta?: ReactNode;
  servings?: number;
  notes?: string | null;
  onClose: () => void;
  /** What can be done with the dish here, as `sheet-item` buttons. */
  children?: ReactNode;
}) {
  const { dish, meta, servings, notes, onClose, children } = props;
  const motif = motifOf(dish.name, dish.ingredients);
  return (
    <Sheet
      title={dish.name}
      onClose={onClose}
      head={
        <div className={`sheet-head tone-${motif}`}>
          <MotifArt motif={motif} />
          <h2>{dish.name}</h2>
          {meta && <div className="meta">{meta}</div>}
        </div>
      }
    >
      {/* Stays in its corner while the notes and ingredients scroll. */}
      <div className="sheet-close">
        <button className="tile-link" onClick={onClose} aria-label="Schließen">
          <Icon name="close" />
        </button>
      </div>
      {notes && <p className="dish-notes">{notes}</p>}

      {dish.ingredients.length > 0 && (
        <>
          <h3 className="sheet-label">
            {servings ? `Zutaten für ${servings} ${servings === 1 ? "Portion" : "Portionen"}` : "Zutaten"}
          </h3>
          <ul className="amounts">
            {dish.ingredients.map((item, i) => (
              <li key={i}>
                <span>{item.name}</span>
                <span>
                  {formatAmount(item.amount)} {item.unit}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}

      <OpenRecipe dish={dish} className="primary">
        Rezept öffnen
      </OpenRecipe>
      {/* „Kochbuch Oma, Seite 34" is no link, but it is where the recipe is. */}
      {dish.link && !recipeUrl(dish.link) && <p className="hint">Rezept: {dish.link}</p>}
      {children}
    </Sheet>
  );
}
