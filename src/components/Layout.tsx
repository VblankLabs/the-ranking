import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  Trophy,
  GearSix,
  Sword,
  House,
  Bug,
  DownloadSimple,
} from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import {
  checkForUpdates,
  formatDownloadProgressLabel,
  getCachedUpdate,
  getUpdateProgress,
  installPendingUpdate,
  subscribeUpdateInfo,
  subscribeUpdateProgress,
  type UpdateInfo,
  type UpdateInstallProgress,
} from "../lib/api/updater";
import { useTranslation } from "../lib/i18n";

export function Layout({ children }: { children: React.ReactNode }) {
  const location = useLocation();
  const eloKFactor = useStore((state) => state.eloKFactor);
  const autoCheckUpdates = useStore((state) => state.autoCheckUpdates);
  const { t } = useTranslation();
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(() =>
    getCachedUpdate(),
  );
  const [updateProgress, setUpdateProgress] = useState<UpdateInstallProgress>(
    () => getUpdateProgress(),
  );

  useEffect(() => {
    const unsubProgress = subscribeUpdateProgress(setUpdateProgress);
    const unsubInfo = subscribeUpdateInfo(setUpdateInfo);
    return () => {
      unsubProgress();
      unsubInfo();
    };
  }, []);

  useEffect(() => {
    if (!autoCheckUpdates || !isTauri()) return;
    let cancelled = false;
    void checkForUpdates(false)
      .then((info) => {
        if (!cancelled && info) setUpdateInfo(info);
      })
      .catch(() => {
        // Silent background check
      });
    return () => {
      cancelled = true;
    };
  }, [autoCheckUpdates]);

  const isCollectionsActive =
    location.pathname === "/" ||
    location.pathname.startsWith("/collection/") ||
    location.pathname.startsWith("/item/");
  const isSettingsActive = location.pathname.startsWith("/settings");
  const isDevActive = location.pathname.startsWith("/dev");

  return (
    <div className="app-shell scan-ambient">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="wordmark">THE RANKING</div>
          <div className="sub">ELO Media Engine</div>
        </div>

        <nav className="nav-section">
          <div className="nav-label">{t("nav.section")}</div>

          <Link
            to="/"
            className={`nav-item ${isCollectionsActive ? "active" : ""}`}
            style={{ display: "flex" }}
          >
            <House size={15} weight="bold" />
            {t("nav.collections")}
          </Link>

          <div className="nav-label" style={{ marginTop: 12 }}>
            {t("nav.actions")}
          </div>

          <Link
            to="/settings"
            className={`nav-item ${isSettingsActive ? "active" : ""}`}
            style={{ display: "flex" }}
          >
            <GearSix size={15} weight="bold" />
            {t("nav.settings")}
          </Link>

          {import.meta.env.DEV && (
            <>
              <div className="nav-label" style={{ marginTop: 12 }}>
                Dev
              </div>
              <Link
                to="/dev"
                className={`nav-item ${isDevActive ? "active" : ""}`}
                style={{ display: "flex", opacity: 0.7 }}
              >
                <Bug size={15} weight="bold" /> {t("nav.apiTester")}
              </Link>
            </>
          )}
        </nav>

        {updateInfo?.updateAvailable && (
          <div style={{ padding: "0 10px 10px" }}>
            <button
              type="button"
              className="update-banner-btn"
              disabled={
                updateProgress.phase === "downloading" ||
                updateProgress.phase === "installing" ||
                updateProgress.phase === "restarting"
              }
              onClick={() => {
                if (updateInfo.canInstallDirectly) {
                  void installPendingUpdate().catch(() => {
                    // Error state is reflected in updateProgress / Settings
                  });
                } else {
                  void openUrl(updateInfo.downloadUrl ?? updateInfo.releaseUrl);
                }
              }}
            >
              <DownloadSimple size={13} weight="bold" />
              <span>
                {updateProgress.phase === "downloading" ||
                updateProgress.phase === "installing" ||
                updateProgress.phase === "restarting"
                  ? formatDownloadProgressLabel(updateProgress, t)
                  : t("nav.updateAvailable", {
                      version: updateInfo.latestVersion,
                    })}
              </span>
            </button>
            {(updateProgress.phase === "downloading" ||
              updateProgress.phase === "installing" ||
              updateProgress.phase === "restarting") && (
              <div className="update-progress-track">
                <div
                  className={`update-progress-fill ${updateProgress.phase === "downloading" && updateProgress.totalBytes === 0 ? "indeterminate" : ""}`}
                  style={{
                    width:
                      updateProgress.phase === "downloading" &&
                      updateProgress.totalBytes === 0
                        ? "45%"
                        : `${Math.max(8, updateProgress.percent)}%`,
                  }}
                />
              </div>
            )}
          </div>
        )}

        <div
          style={{
            padding: "12px 14px",
            borderTop: "1px solid var(--border)",
            display: "flex",
            flexDirection: "column",
            gap: 4,
          }}
        >
          <div className="label">{t("nav.system")}</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Trophy size={12} style={{ color: "var(--accent)" }} />
            <span
              className="mono"
              style={{ fontSize: 11, color: "var(--text-secondary)" }}
            >
              ELO K={eloKFactor}
            </span>
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <Sword size={12} style={{ color: "#4a9eff" }} />
            <span
              className="mono"
              style={{ fontSize: 11, color: "var(--text-secondary)" }}
            >
              {t("nav.matchupMode")}
            </span>
          </div>
        </div>
      </aside>

      <main className="main-content">{children}</main>
    </div>
  );
}
