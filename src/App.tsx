import { lazy, Suspense } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { Layout } from "./components/Layout";
import { CollectionsPage } from "./pages/CollectionsPage";
import { CollectionDetailPage } from "./pages/CollectionDetailPage";
import { BattlePage } from "./pages/BattlePage";
import { ItemDetailPage } from "./pages/ItemDetailPage";
import { SettingsPage } from "./pages/SettingsPage";
import "./App.css";

const DevPage = import.meta.env.DEV
  ? lazy(() =>
      import("./pages/DevPage").then((module) => ({ default: module.DevPage })),
    )
  : null;

function App() {
  return (
    <Routes>
      <Route path="/collection/:id/battle" element={<BattlePage />} />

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
                    <Suspense
                      fallback={<div className="empty-state">…</div>}
                    >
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
