// The season at a recipe, wherever the recipe stands: the list, the draft card,
// the card of the applied plan and the row of the picker. It sits in its own
// file because those four are in three different pages, and the marking has to
// read the same in all of them (SPEC "Der Saison-Name steht an der Zeile bzw.
// Karte").
import type { RecipeSeason } from "./api.ts";

/**
 * Every season a recipe carries, named — that is what makes the generator's
 * boost read as a reason rather than as luck.
 *
 * A season that is off stands dimmed: on a picker row it is why the dice never
 * offered the dish, and on a plan card it is a switch thrown since the week
 * began. A recipe without a season renders nothing and looks as it always did.
 */
export function SeasonBadges(props: { seasons: RecipeSeason[] }) {
  return props.seasons.map((season) => (
    <span key={season.id} className={"badge season" + (season.active ? "" : " off")}>
      {season.name}
    </span>
  ));
}
