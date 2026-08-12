// The shopping list of the week, grouped under its category headings. The
// headings stay at the top while scrolling because they follow the way through
// the store (WF-005). Ticking, striking and free text come in ticket 06 — here
// the lines only have to be the right ones in the right order.
import type { ShoppingList } from "./api.ts";

export function ShoppingPage(props: { list: ShoppingList | null }) {
  const { list } = props;

  if (!list) {
    return (
      <div className="page">
        <h1>Einkauf</h1>
        <div className="empty">
          Für diese Woche steht noch kein Plan. Übernimm zuerst einen Plan — daraus entsteht die
          Einkaufsliste.
        </div>
      </div>
    );
  }

  const total = list.groups.reduce((sum, group) => sum + group.lines.length, 0);

  return (
    <div className="page">
      <div className="page-head">
        <h1>Einkauf</h1>
        <span className="count">{total === 1 ? "1 Position" : `${total} Positionen`}</span>
      </div>

      {list.groups.map((group) => (
        <section className="shop-group" key={group.category}>
          <h2 className="shop-head">{group.category}</h2>
          {group.lines.map((line) => (
            <div className="shop-row" key={line.id}>
              {/* The multiplier stands on every line, as in the SPEC's own
                  example „1× 1 Dose Tomaten" — it is what tells a counted line
                  from a summed one. */}
              <span className="shop-amount">
                {line.count}× {line.amount} {line.unit}
              </span>
              <span>{line.name}</span>
            </div>
          ))}
        </section>
      ))}
    </div>
  );
}
