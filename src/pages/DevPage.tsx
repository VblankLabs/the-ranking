import { useEffect, useState } from "react";
import { getCredentialStatus, type CredentialStatus } from "../lib/api/credentials";
import { searchIgdb, type IgdbGame } from "../lib/api/igdb";

export function DevPage() {
  const [status, setStatus] = useState<CredentialStatus | null>(null);
  const [query, setQuery] = useState("The Legend of Zelda");
  const [results, setResults] = useState<IgdbGame[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    getCredentialStatus().then(setStatus).catch((reason: unknown) => setError(String(reason)));
  }, []);

  async function runSearch() {
    setLoading(true);
    setError("");
    try {
      setResults(await searchIgdb(query));
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="settings-page">
      <header className="page-header">
        <h1>API Tester</h1>
        <p className="muted">Disponible únicamente en compilaciones de desarrollo.</p>
      </header>
      <div className="settings-content">
        <section className="settings-section">
          <h2>Credenciales</h2>
          <pre>{JSON.stringify(status, null, 2)}</pre>
        </section>
        <section className="settings-section">
          <h2>Prueba IGDB</h2>
          <div className="search-toolbar">
            <label className="visually-hidden" htmlFor="dev-query">Consulta</label>
            <input id="dev-query" className="input" value={query} onChange={(event) => setQuery(event.target.value)} onKeyDown={(event) => event.key === "Enter" && void runSearch()} />
            <button className="btn btn-primary" disabled={loading || !query.trim()} onClick={() => void runSearch()}>{loading ? "Buscando…" : "Buscar"}</button>
          </div>
          {error && <div className="notice notice-error" role="alert">{error}</div>}
          <pre className="dev-json">{JSON.stringify(results, null, 2)}</pre>
        </section>
      </div>
    </div>
  );
}
