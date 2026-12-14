import { lazy, Suspense, useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { Layout } from "./components/Layout";
import { CollectionsPage } from "./pages/CollectionsPage";
import { CollectionDetailPage } from "./pages/CollectionDetailPage";
import { BattlePage } from "./pages/BattlePage";
import { TournamentPage } from "./pages/TournamentPage";
import { ItemDetailPage } from "./pages/ItemDetailPage";
import { SettingsPage } from "./pages/SettingsPage";
import { useStore } from "./store/useStore";
import "./App.css";

const DevPage = import.meta.env.DEV
  ? lazy(() =>
      import("./pages/DevPage").then((module) => ({ default: module.DevPage })),
    )
  : null;

function App() {
  const theme = useStore((state) => state.theme);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <Routes>
      <Route path="/collection/:id/battle" element={<BattlePage />} />
      <Route path="/collection/:id/tournament" element={<TournamentPage />} />

      <Route
        path="/*"
        element={
          <Layout>
            <Routes>
              <Route path="/" element={<CollectionsPage />} />
              <Route
                path="/collection/:id"
                element={<CollectionDetailPage />}
              />
              <Route path="/item/:id" element={<ItemDetailPage />} />
              <Route path="/settings" element={<SettingsPage />} />
              {DevPage && (
                <Route
                  path="/dev"
                  element={
                    <Suspense fallback={<div className="empty-state">…</div>}>
                      <DevPage />
                    </Suspense>
                  }
                />
              )}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Layout>
        }
      />
    </Routes>
  );
}

export default App;
