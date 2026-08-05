// Platzhalter bis der Rezepte-Bereich steht (WF-006). Er zeigt nur, dass
// Frontend, API und Datenbank zusammenspielen.
import { useEffect, useState } from "react";

interface Health {
  ok: boolean;
  db: string;
}

export function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [units, setUnits] = useState<{ id: number; name: string }[]>([]);
  const [fehler, setFehler] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      fetch("api/health").then((r) => r.json()),
      fetch("api/units").then((r) => r.json()),
    ])
      .then(([h, u]) => {
        setHealth(h);
        setUnits(u);
      })
      .catch((e) => setFehler(String(e)));
  }, []);

  return (
    <main>
      <h1>Food Planner</h1>
      {fehler && <p className="fehler">Keine Verbindung zur API: {fehler}</p>}
      {health && (
        <p>
          API erreichbar, Datenbank unter <code>{health.db}</code>.
        </p>
      )}
      {units.length > 0 && <p>{units.length} Einheiten angelegt.</p>}
    </main>
  );
}
