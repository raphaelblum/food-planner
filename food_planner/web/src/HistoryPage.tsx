// The weeks before the current one, newest first. Right after a handover the
// top entry is the week still being cooked from, so every dish keeps its way
// to the recipe — beyond that the page only shows what was planned, it is not
// a plan: no ingredients, no list, no actions.
import { useEffect, useState } from "react";
import { api, appliedFrom, message, type HistoryEntry } from "./api.ts";
import { recipeUrl } from "./link.ts";

export function HistoryPage(props: { onBack: () => void }) {
  const { onBack } = props;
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
    <div className="page">
      <div className="page-head">
        <h1>Frühere Wochen</h1>
        <button className="bar-link" onClick={onBack}>
          Zurück
        </button>
      </div>

      {error && <div className="banner">Die Historie kam nicht an: {error}</div>}

      {entries?.length === 0 && (
        <div className="empty">
          Noch keine früheren Wochen — die Historie beginnt, sobald ein Plan den nächsten ablöst.
        </div>
      )}

      {entries?.map((entry) => (
        <section key={entry.appliedAt} className="history-week">
          <h2 className="history-head">{appliedFrom(entry.appliedAt)}</h2>
          {entry.items.map((item, i) => {
            const url = recipeUrl(item.link);
            return (
              <div key={i} className="history-row">
                <span className="history-name">
                  {item.slotType === "breakfast" ? "🌅 " : ""}
                  {item.name}
                </span>
                {/* The same handle as on the plan card (ticket 10): no link,
                    no button. */}
                {url && (
                  <a
                    className="icon-button"
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`Rezept öffnen: ${item.name}`}
                    title="Rezept öffnen"
                  >
                    ↗
                  </a>
                )}
              </div>
            );
          })}
        </section>
      ))}
    </div>
  );
}
