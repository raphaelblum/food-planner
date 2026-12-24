// The weeks before the current one, newest first. Right after a handover the
// top entry is the week still being cooked from, so every dish keeps its way
// to the recipe — beyond that the page only shows what was planned, it is not
// a plan: no ingredients, no list, no actions.
import { useEffect, useState } from "react";
import { api, appliedFrom, message, type HistoryEntry } from "./api.ts";
import { OpenRecipe } from "./Dish.tsx";
import { useDismiss } from "./dismiss.ts";
import { Swatch } from "./Motif.tsx";
import { motifOf } from "./motif.ts";
import { Banner } from "./Subpage.tsx";

export function HistoryPage(props: { onBack: () => void }) {
  const { onBack } = props;
  useDismiss(onBack);
  // null = still loading; the list is fetched when the page opens, not at app
  // start — the history is looked at rarely and never changes in between.
  const [entries, setEntries] = useState<HistoryEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .planHistory()
      .then(setEntries)
      .catch((err) => setError(message(err)));
  }, []);

  return (
    <div className="page narrow">
      <div className="page-head">
        <h1>Frühere Wochen</h1>
        <button className="bar-link" onClick={onBack}>
          Zurück
        </button>
      </div>

      {error && <Banner>Die Historie kam nicht an: {error}</Banner>}

      {entries?.length === 0 && (
        <div className="empty">
          Noch keine früheren Wochen. Die Historie beginnt, sobald ein Plan den nächsten ablöst.
        </div>
      )}

      {entries?.map((entry) => (
        <section key={entry.appliedAt} className="section">
          <h2>{appliedFrom(entry.appliedAt)}</h2>
          <div className="history-week">
            {entry.items.map((item, i) => (
              <div key={i} className="history-row">
                <Swatch motif={motifOf(item.name)} />
                <span>{item.name}</span>
                {/* The same handle as on the plan tile (ticket 10): no link,
                    no button. */}
                <OpenRecipe dish={item} className="round" />
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
