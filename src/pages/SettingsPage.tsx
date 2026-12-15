import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { openUrl } from "@tauri-apps/plugin-opener";
import {
  ArrowSquareOut,
  ArrowsClockwise,
  CheckCircle,
  DownloadSimple,
  Trash,
  UploadSimple,
} from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import {
  clearCredentials,
  getCredentialStatus,
  saveCredentials,
  type CredentialStatus,
} from "../lib/api/credentials";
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
import type { ThemeMode } from "../types";
import { useTranslation } from "../lib/i18n";

const EMPTY_STATUS: CredentialStatus = {
  tmdbConfigured: false,
  rawgConfigured: false,
  igdbConfigured: false,
};

function downloadJson(filename: string, value: unknown) {
  const blob = new Blob([JSON.stringify(value, null, 2)], {
    type: "application/json",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

interface CredentialFieldProps {
  id: string;
  label: string;
  value: string;
  configured: boolean;
  savedPlaceholder: string;
  emptyPlaceholder: string;
  onChange: (value: string) => void;
}

function CredentialField({
  id,
  label,
  value,
  configured,
  savedPlaceholder,
  emptyPlaceholder,
  onChange,
}: CredentialFieldProps) {
  return (
    <div className="input-group">
      <label className="input-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="input"
        type="password"
        autoComplete="off"
        placeholder={configured ? savedPlaceholder : emptyPlaceholder}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  );
}

export function SettingsPage() {
  const { t } = useTranslation();
  const eloKFactor = useStore((state) => state.eloKFactor);
  const setEloKFactor = useStore((state) => state.setEloKFactor);
  const language = useStore((state) => state.language);
  const setLanguage = useStore((state) => state.setLanguage);
  const gameApiProvider = useStore((state) => state.gameApiProvider);
  const setGameApiProvider = useStore((state) => state.setGameApiProvider);
  const theme = useStore((state) => state.theme);
  const setTheme = useStore((state) => state.setTheme);
  const autoCheckUpdates = useStore((state) => state.autoCheckUpdates);
  const setAutoCheckUpdates = useStore((state) => state.setAutoCheckUpdates);
  const exportData = useStore((state) => state.exportData);
  const importData = useStore((state) => state.importData);
  const clearAllData = useStore((state) => state.clearAllData);

  const [draftEloK, setDraftEloK] = useState<number | null>(null);
  const eloK = draftEloK ?? eloKFactor;
  const [status, setStatus] = useState(EMPTY_STATUS);
  const [updateInfo, setUpdateInfo] = useState<UpdateInfo | null>(() =>
    getCachedUpdate(),
  );
  const [updateProgress, setUpdateProgress] = useState<UpdateInstallProgress>(
    () => getUpdateProgress(),
  );
  const [checkingUpdate, setCheckingUpdate] = useState(false);
  const [updateError, setUpdateError] = useState("");
  const [tmdbKey, setTmdbKey] = useState("");
  const [rawgKey, setRawgKey] = useState("");
  const [igdbId, setIgdbId] = useState("");
  const [igdbSecret, setIgdbSecret] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const importRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!isTauri()) return;
    getCredentialStatus()
      .then(setStatus)
      .catch((reason: unknown) => {
        setError(String(reason));
      });
    const unsubProgress = subscribeUpdateProgress(setUpdateProgress);
    const unsubInfo = subscribeUpdateInfo(setUpdateInfo);
    return () => {
      unsubProgress();
      unsubInfo();
    };
  }, []);

  async function save() {
    setSaving(true);
    setError("");
    try {
      setEloKFactor(eloK);
      setDraftEloK(null);
      if (isTauri()) {
        const trimmedTmdb = tmdbKey.trim();
        const trimmedRawg = rawgKey.trim();
        const trimmedIgdbId = igdbId.trim();
        const trimmedIgdbSecret = igdbSecret.trim();

        if (
          !status.igdbConfigured &&
          Boolean(trimmedIgdbId) !== Boolean(trimmedIgdbSecret)
        ) {
          throw new Error(t("settings.igdbBothRequired"));
        }

        const nextStatus = await saveCredentials({
          tmdbKey: trimmedTmdb || undefined,
          rawgKey: trimmedRawg || undefined,
          igdbClientId: trimmedIgdbId || undefined,
          igdbClientSecret: trimmedIgdbSecret || undefined,
        });
        setStatus(nextStatus);

        if (trimmedTmdb && !nextStatus.tmdbConfigured) {
          throw new Error("No se pudo verificar el guardado de TMDB en el llavero.");
        }
        if (trimmedRawg && !nextStatus.rawgConfigured) {
          throw new Error("No se pudo verificar el guardado de RAWG en el llavero.");
        }
        if (
          trimmedIgdbId &&
          trimmedIgdbSecret &&
          !nextStatus.igdbConfigured
        ) {
          throw new Error("No se pudo verificar el guardado de IGDB en el llavero.");
        }
      }
      setTmdbKey("");
      setRawgKey("");
      setIgdbId("");
      setIgdbSecret("");
      setMessage(t("settings.saved"));
      window.setTimeout(() => setMessage(""), 2500);
    } catch (reason: unknown) {
      setError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setSaving(false);
    }
  }

  async function clearProvider(provider: "tmdb" | "rawg" | "igdb") {
    if (
      !confirm(t("settings.clearConfirm", { provider: provider.toUpperCase() }))
    ) {
      return;
    }
    try {
      setStatus(await clearCredentials(provider));
    } catch (reason: unknown) {
      setError(String(reason));
    }
  }

  async function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    try {
      const data: unknown = JSON.parse(await file.text());
      if (!confirm(t("settings.importConfirm"))) return;
      importData(data);
      setDraftEloK(null);
      setMessage(t("settings.importSuccess"));
    } catch (reason: unknown) {
      setError(
        reason instanceof Error ? reason.message : t("settings.importInvalid"),
      );
    }
  }

  async function handleCheckUpdates() {
    if (!isTauri() || checkingUpdate) return;
    setCheckingUpdate(true);
    setUpdateError("");
    try {
      const info = await checkForUpdates(true);
      setUpdateInfo(info);
    } catch (reason: unknown) {
      setUpdateError(reason instanceof Error ? reason.message : String(reason));
    } finally {
      setCheckingUpdate(false);
    }
  }

  async function handleInstallUpdate() {
    if (!isTauri()) return;
    setUpdateError("");
    try {
      await installPendingUpdate();
    } catch (reason: unknown) {
      setUpdateError(reason instanceof Error ? reason.message : String(reason));
    }
  }

  const isInstallingUpdate =
    updateProgress.phase === "downloading" ||
    updateProgress.phase === "installing" ||
    updateProgress.phase === "restarting";

  return (
    <div className="settings-page">
      <header className="page-header">
        <h1>{t("settings.title")}</h1>
        <p className="muted">{t("settings.subtitle")}</p>
      </header>

      <div className="settings-content">
        <section className="settings-section" aria-labelledby="general-heading">
          <h2 id="general-heading">{t("settings.generalHeading")}</h2>
          <div className="settings-grid" style={{ marginTop: 14 }}>
            <article className="settings-card">
              <div className="input-label">{t("settings.languageLabel")}</div>
              <div className="settings-actions">
                <button
                  type="button"
                  className={`tab-btn ${language === "es" ? "active" : ""}`}
                  onClick={() => setLanguage("es")}
                >
                  Español
                </button>
                <button
                  type="button"
                  className={`tab-btn ${language === "en" ? "active" : ""}`}
                  onClick={() => setLanguage("en")}
                >
                  English
                </button>
              </div>
            </article>

            <article className="settings-card">
              <div className="input-label">
                {t("settings.gameProviderLabel")}
              </div>
              <div className="settings-actions">
                <button
                  type="button"
                  className={`tab-btn ${gameApiProvider === "igdb" ? "active" : ""}`}
                  onClick={() => setGameApiProvider("igdb")}
                >
                  IGDB
                </button>
                <button
                  type="button"
                  className={`tab-btn ${gameApiProvider === "rawg" ? "active" : ""}`}
                  onClick={() => setGameApiProvider("rawg")}
                >
                  RAWG
                </button>
              </div>
            </article>

            <article className="settings-card settings-card-wide">
              <div className="input-label">{t("settings.themeLabel")}</div>
              <div className="settings-actions">
                {(["cockpit", "oled", "light"] as ThemeMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    className={`tab-btn ${theme === mode ? "active" : ""}`}
                    onClick={() => setTheme(mode)}
                  >
                    {t(`theme.${mode}`)}
                  </button>
                ))}
              </div>
            </article>
          </div>
        </section>

        <section className="settings-section" aria-labelledby="updates-heading">
          <h2 id="updates-heading">{t("settings.updatesHeading")}</h2>
          <p>{t("settings.updatesDesc")}</p>

          <label
            style={{
              display: "flex",
              alignItems: "center",
              gap: 8,
              fontSize: 12,
              color: "var(--text-secondary)",
              cursor: "pointer",
              marginBottom: 12,
            }}
          >
            <input
              type="checkbox"
              checked={autoCheckUpdates}
              onChange={(e) => setAutoCheckUpdates(e.target.checked)}
              style={{ accentColor: "var(--accent)" }}
            />
            <span>{t("settings.autoCheckUpdates")}</span>
          </label>

          {!isTauri() ? (
            <div className="muted" style={{ fontSize: 12 }}>
              {t("settings.updatesDesktopOnly")}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              <div className="settings-actions">
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  disabled={checkingUpdate || isInstallingUpdate}
                  onClick={() => void handleCheckUpdates()}
                >
                  <ArrowsClockwise size={14} />
                  {checkingUpdate
                    ? t("settings.checkingUpdates")
                    : t("settings.checkNow")}
                </button>

                {updateInfo?.updateAvailable && updateInfo.canInstallDirectly && (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    disabled={isInstallingUpdate}
                    onClick={() => void handleInstallUpdate()}
                  >
                    <DownloadSimple size={14} weight="bold" />
                    {isInstallingUpdate
                      ? formatDownloadProgressLabel(updateProgress, t)
                      : t("settings.installUpdate")}
                  </button>
                )}

                {updateInfo?.updateAvailable &&
                  !updateInfo.canInstallDirectly &&
                  updateInfo.downloadUrl && (
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => void openUrl(updateInfo.downloadUrl!)}
                    >
                      <DownloadSimple size={14} />
                      {t("settings.downloadUpdate")}
                    </button>
                  )}

                {updateInfo?.updateAvailable && (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    disabled={isInstallingUpdate}
                    onClick={() => void openUrl(updateInfo.releaseUrl)}
                  >
                    <ArrowSquareOut size={14} />
                    {t("settings.viewRelease")}
                  </button>
                )}
              </div>

              {isInstallingUpdate && (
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

              {(updateError || updateProgress.error) && (
                <div className="notice notice-error">
                  {updateError || updateProgress.error}
                </div>
              )}

              {updateInfo && !updateError && (
                <div
                  className={`notice ${updateInfo.updateAvailable ? "notice-info" : "notice-success"}`}
                >
                  <CheckCircle size={14} />
                  {updateInfo.updateAvailable
                    ? t("settings.updateAvailable", {
                        latest: updateInfo.latestVersion,
                        current: updateInfo.currentVersion,
                      })
                    : t("settings.upToDate", {
                        version: updateInfo.currentVersion,
                      })}
                </div>
              )}
            </div>
          )}
        </section>

        <section
          className="settings-section"
          aria-labelledby="free-apis-heading"
        >
          <h2 id="free-apis-heading">{t("settings.freeApisHeading")}</h2>
          <p>{t("settings.freeApisDesc")}</p>
          <div className="settings-grid">
            {[
              { name: "Jikan (MyAnimeList)", label: t("media.anime") },
              { name: "Open Library", label: t("media.book") },
              { name: "iTunes Search", label: t("media.music") },
            ].map((source) => (
              <article key={source.name} className="settings-card">
                <div className="credential-heading">
                  <h3>{source.name}</h3>
                  <span className="status-ok">{t("settings.ready")}</span>
                </div>
                <span className="muted" style={{ fontSize: 12 }}>
                  {source.label}
                </span>
              </article>
            ))}
          </div>
        </section>

        <section className="settings-section" aria-labelledby="api-heading">
          <div className="section-heading-row">
            <div>
              <h2 id="api-heading">{t("settings.apisHeading")}</h2>
              <p>{t("settings.apisDesc")}</p>
            </div>
          </div>

          <div className="settings-grid">
            <article className="settings-card">
              <div className="credential-heading">
                <h3>TMDB</h3>
                <span
                  className={
                    status.tmdbConfigured ? "status-ok" : "status-off"
                  }
                >
                  {status.tmdbConfigured
                    ? t("settings.configured")
                    : t("settings.pending")}
                </span>
              </div>
              <CredentialField
                id="tmdb-key"
                label="API Key (v3 Auth)"
                value={tmdbKey}
                configured={status.tmdbConfigured}
                savedPlaceholder={t("settings.savedPlaceholder")}
                emptyPlaceholder={t("settings.notConfiguredPlaceholder")}
                onChange={setTmdbKey}
              />
              <div className="settings-actions">
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    void openUrl("https://www.themoviedb.org/settings/api")
                  }
                >
                  {t("settings.getKey")}
                </button>
                {status.tmdbConfigured && (
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => void clearProvider("tmdb")}
                  >
                    {t("common.delete")}
                  </button>
                )}
              </div>
            </article>

            <article className="settings-card">
              <div className="credential-heading">
                <h3>RAWG</h3>
                <span
                  className={
                    status.rawgConfigured ? "status-ok" : "status-off"
                  }
                >
                  {status.rawgConfigured
                    ? t("settings.configured")
                    : t("settings.pending")}
                </span>
              </div>
              <CredentialField
                id="rawg-key"
                label="API Key"
                value={rawgKey}
                configured={status.rawgConfigured}
                savedPlaceholder={t("settings.savedPlaceholder")}
                emptyPlaceholder={t("settings.notConfiguredPlaceholder")}
                onChange={setRawgKey}
              />
              <div className="settings-actions">
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => void openUrl("https://rawg.io/apidocs")}
                >
                  {t("settings.getKey")}
                </button>
                {status.rawgConfigured && (
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => void clearProvider("rawg")}
                  >
                    {t("common.delete")}
                  </button>
                )}
              </div>
            </article>

            <article className="settings-card settings-card-wide">
              <div className="credential-heading">
                <h3>IGDB / Twitch</h3>
                <span
                  className={
                    status.igdbConfigured ? "status-ok" : "status-off"
                  }
                >
                  {status.igdbConfigured
                    ? t("settings.configured")
                    : t("settings.pending")}
                </span>
              </div>
              <div className="settings-grid">
                <CredentialField
                  id="igdb-id"
                  label="Client ID"
                  value={igdbId}
                  configured={status.igdbConfigured}
                  savedPlaceholder={t("settings.savedPlaceholder")}
                  emptyPlaceholder={t("settings.notConfiguredPlaceholder")}
                  onChange={setIgdbId}
                />
                <CredentialField
                  id="igdb-secret"
                  label="Client Secret"
                  value={igdbSecret}
                  configured={status.igdbConfigured}
                  savedPlaceholder={t("settings.savedPlaceholder")}
                  emptyPlaceholder={t("settings.notConfiguredPlaceholder")}
                  onChange={setIgdbSecret}
                />
              </div>
              <div className="settings-actions">
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() =>
                    void openUrl("https://dev.twitch.tv/console/apps")
                  }
                >
                  {t("settings.openConsole")}
                </button>
                {status.igdbConfigured && (
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => void clearProvider("igdb")}
                  >
                    {t("common.delete")}
                  </button>
                )}
              </div>
            </article>
          </div>
        </section>

        <section className="settings-section" aria-labelledby="elo-heading">
          <h2 id="elo-heading">{t("settings.eloHeading")}</h2>
          <label className="input-label" htmlFor="elo-factor">
            {t("settings.kFactorLabel", { k: eloK })}
          </label>
          <input
            id="elo-factor"
            type="range"
            min="8"
            max="128"
            step="1"
            value={eloK}
            onChange={(event) => setDraftEloK(Number(event.target.value))}
          />
          <p>{t("settings.kFactorHelp")}</p>
        </section>

        <section className="settings-section" aria-labelledby="data-heading">
          <h2 id="data-heading">{t("settings.dataHeading")}</h2>
          <p>{t("settings.dataDesc")}</p>
          <div className="settings-actions">
            <button
              className="btn btn-ghost"
              onClick={() =>
                downloadJson(
                  `the-ranking-${new Date().toISOString().slice(0, 10)}.json`,
                  exportData(),
                )
              }
            >
              <DownloadSimple size={15} /> {t("settings.exportJson")}
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => importRef.current?.click()}
            >
              <UploadSimple size={15} /> {t("settings.importJson")}
            </button>
            <input
              ref={importRef}
              className="visually-hidden"
              type="file"
              accept="application/json,.json"
              onChange={(event) => void importBackup(event)}
            />
            <button
              className="btn btn-danger"
              onClick={() => {
                if (confirm(t("settings.clearAllConfirm"))) {
                  clearAllData();
                  setDraftEloK(null);
                }
              }}
            >
              <Trash size={15} /> {t("settings.clearAll")}
            </button>
          </div>
        </section>

        {error && (
          <div className="notice notice-error" role="alert">
            {error}
          </div>
        )}
        {message && (
          <div className="notice notice-success" role="status">
            <CheckCircle size={15} /> {message}
          </div>
        )}
        <button
          className="btn btn-primary settings-save"
          onClick={() => void save()}
          disabled={saving}
        >
          {saving ? t("common.saving") : t("settings.saveButton")}
        </button>
      </div>
    </div>
  );
}
