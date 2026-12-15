import { useState, useEffect, useRef, useCallback, type ChangeEvent } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  X,
  MagnifyingGlass,
  Plus,
  CheckCircle,
  UploadSimple,
  Trash,
} from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import {
  MEDIA_TYPE_CONFIG,
  type GameApiProvider,
  type MediaType,
} from "../types";
import {
  searchMediaDatabasePage,
  type UnifiedSearchResult,
} from "../lib/api/search";
import { saveCoverFromFile, saveCoverFromUrl } from "../lib/api/covers";
import { useTranslation } from "../lib/i18n";
import { ModalShell } from "./ModalShell";

interface Props {
  collectionId: string;
  mediaType: MediaType;
  onClose: () => void;
}

export function AddItemModal({ collectionId, mediaType, onClose }: Props) {
  const { t, lang } = useTranslation();
  const config = MEDIA_TYPE_CONFIG[mediaType];
  const canSearch = config.searchApi !== "none";
  const defaultGameProvider = useStore((state) => state.gameApiProvider);
  const { addItem, updateItem, getItemsByCollection } = useStore();

  const [tab, setTab] = useState<"search" | "manual">(
    canSearch ? "search" : "manual",
  );
  const [query, setQuery] = useState("");
  const [gameProvider, setGameProvider] =
    useState<GameApiProvider>(defaultGameProvider);
  const [strictFranchise, setStrictFranchise] = useState(false);
  const [results, setResults] = useState<UnifiedSearchResult[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
  const [addedCount, setAddedCount] = useState(0);

  // Manual form
  const [title, setTitle] = useState("");
  const [year, setYear] = useState("");
  const [extraMeta, setExtraMeta] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreviewUrl, setCoverPreviewUrl] = useState("");
  const [savingManual, setSavingManual] = useState(false);
  const [manualError, setManualError] = useState("");

  const fileInputRef = useRef<HTMLInputElement>(null);
  const modalBodyRef = useRef<HTMLDivElement>(null);
  const sentinelRef = useRef<HTMLDivElement>(null);
  const seenIdsRef = useRef<Set<string>>(new Set());
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestRef = useRef(0);

  // Snapshot items already in the collection when the modal opened so items added
  // during this session remain visible with a green check instead of jumping the list.
  const [initialExternalIds] = useState<Set<string>>(() => {
    const set = new Set<string>();
    for (const item of getItemsByCollection(collectionId)) {
      if (!item.externalId) continue;
      set.add(item.externalId);
      const colonIdx = item.externalId.indexOf(":");
      if (colonIdx !== -1) {
        set.add(item.externalId.slice(colonIdx + 1));
      }
    }
    return set;
  });

  function isAlreadyInCollection(externalId: string): boolean {
    if (initialExternalIds.has(externalId)) return true;
    const colonIdx = externalId.indexOf(":");
    return colonIdx !== -1 && initialExternalIds.has(externalId.slice(colonIdx + 1));
  }

  useEffect(() => {
    return () => {
      if (coverPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(coverPreviewUrl);
      }
    };
  }, [coverPreviewUrl]);

  function resetPaginationState() {
    requestRef.current += 1;
    seenIdsRef.current = new Set();
    setPage(1);
    setHasMore(false);
    setLoadingMore(false);
  }

  useEffect(() => {
    if (!canSearch || !query.trim()) {
      requestRef.current += 1;
      return;
    }
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(async () => {
      const requestId = ++requestRef.current;
      setLoading(true);
      setLoadingMore(false);
      setError("");
      try {
        const data = await searchMediaDatabasePage(mediaType, query, {
          language: lang,
          gameProvider,
          strictFranchise,
          page: 1,
        });
        if (requestId === requestRef.current) {
          seenIdsRef.current = new Set(data.items.map((item) => item.externalId));
          setResults(data.items);
          setPage(1);
          setHasMore(data.hasMore);
        }
      } catch (err: unknown) {
        if (requestId === requestRef.current) {
          seenIdsRef.current = new Set();
          setResults([]);
          setPage(1);
          setHasMore(false);
          setError(err instanceof Error ? err.message : String(err));
        }
      } finally {
        if (requestId === requestRef.current) setLoading(false);
      }
    }, 300);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [canSearch, gameProvider, lang, mediaType, query, strictFranchise]);

  const loadMore = useCallback(async () => {
    if (!canSearch || !query.trim() || loading || loadingMore || !hasMore) {
      return;
    }
    const activeRequestId = requestRef.current;
    const nextPage = page + 1;
    setLoadingMore(true);
    try {
      const data = await searchMediaDatabasePage(mediaType, query, {
        language: lang,
        gameProvider,
        strictFranchise,
        page: nextPage,
      });
      if (activeRequestId !== requestRef.current) return;

      const fresh = data.items.filter(
        (item) => !seenIdsRef.current.has(item.externalId),
      );
      for (const item of fresh) {
        seenIdsRef.current.add(item.externalId);
      }
      if (fresh.length > 0) {
        setResults((prev) => [...prev, ...fresh]);
      }
      setPage(nextPage);
      setHasMore(data.hasMore && fresh.length > 0);
    } catch {
      if (activeRequestId === requestRef.current) {
        setHasMore(false);
      }
    } finally {
      if (activeRequestId === requestRef.current) {
        setLoadingMore(false);
      }
    }
  }, [
    canSearch,
    gameProvider,
    hasMore,
    lang,
    loading,
    loadingMore,
    mediaType,
    page,
    query,
    strictFranchise,
  ]);

  useEffect(() => {
    if (tab !== "search" || !hasMore || loading || loadingMore) return;
    const sentinel = sentinelRef.current;
    if (!sentinel) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadMore();
        }
      },
      {
        root: modalBodyRef.current,
        rootMargin: "140px",
      },
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [tab, hasMore, loading, loadingMore, loadMore, results.length]);

  function importFromSearch(result: UnifiedSearchResult) {
    if (addedIds.has(result.externalId)) return;

    const created = addItem({
      title: result.title,
      imageUrl: result.imageUrl,
      mediaType,
      collectionId,
      metadata: result.metadata,
      externalId: result.externalId,
    });

    setAddedIds((prev) => new Set(prev).add(result.externalId));
    setAddedCount((c) => c + 1);

    if (result.imageUrl) {
      void saveCoverFromUrl(result.imageUrl, created.id)
        .then((localImage) => {
          if (localImage) updateItem(created.id, { localImage });
        })
        .catch(() => {
          // Keep remote imageUrl fallback if local caching fails
        });
    }
  }

  function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (coverPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(coverPreviewUrl);
    }
    setCoverFile(file);
    setCoverPreviewUrl(URL.createObjectURL(file));
    setManualError("");
  }

  function clearManualCover() {
    if (coverPreviewUrl.startsWith("blob:")) {
      URL.revokeObjectURL(coverPreviewUrl);
    }
    setCoverFile(null);
    setCoverPreviewUrl("");
  }

  async function addManually() {
    if (!title.trim() || savingManual) return;
    setSavingManual(true);
    setManualError("");
    try {
      const itemId = crypto.randomUUID();
      let localImage: string | undefined;
      if (coverFile) {
        localImage = await saveCoverFromFile(coverFile, itemId);
      }

      addItem({
        id: itemId,
        title: title.trim(),
        imageUrl: "",
        localImage,
        mediaType,
        collectionId,
        metadata: {
          year: year ? parseInt(year, 10) || undefined : undefined,
          description: extraMeta.trim() || undefined,
        },
      });

      setTitle("");
      setYear("");
      setExtraMeta("");
      clearManualCover();
      setAddedCount((c) => c + 1);
    } catch (err: unknown) {
      setManualError(
        err instanceof Error ? err.message : t("addItem.coverError"),
      );
    } finally {
      setSavingManual(false);
    }
  }

  const mediaLabel = t(config.labelKey);

  return (
    <ModalShell labelledBy="add-item-title" onClose={onClose}>
      <div className="modal-header">
        <div>
          <div id="add-item-title" style={{ fontSize: 15, fontWeight: 700 }}>
            {t("addItem.title")}
          </div>
          <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
            {mediaLabel}
            {addedCount > 0 && (
              <span style={{ color: "#22c55e", marginLeft: 8 }}>
                · {t("addItem.addedCount", { count: addedCount })}
              </span>
            )}
          </div>
        </div>
        <button
          className="btn btn-ghost btn-icon btn-sm"
          onClick={onClose}
          aria-label={t("common.close")}
        >
          <X size={16} />
        </button>
      </div>

      <div className="modal-body" ref={modalBodyRef}>
        <div className="tabs">
          {canSearch && (
            <button
              className={`tab-btn ${tab === "search" ? "active" : ""}`}
              onClick={() => setTab("search")}
            >
              {t("addItem.tabSearch")}
            </button>
          )}
          <button
            className={`tab-btn ${tab === "manual" ? "active" : ""}`}
            onClick={() => setTab("manual")}
          >
            {t("addItem.tabManual")}
          </button>
        </div>

        {tab === "search" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {!config.requiresApiKey && (
              <div className="notice notice-info" style={{ fontSize: 11 }}>
                {t("addItem.freeSourceHint")}
              </div>
            )}

            <div className="input-group">
              <label className="input-label" htmlFor="item-search">
                {t("addItem.searchLabel", { label: mediaLabel })}
              </label>
              <div style={{ position: "relative" }}>
                <MagnifyingGlass
                  size={14}
                  style={{
                    position: "absolute",
                    left: 10,
                    top: "50%",
                    transform: "translateY(-50%)",
                    color: "var(--text-muted)",
                    pointerEvents: "none",
                  }}
                />
                <input
                  id="item-search"
                  className="input"
                  style={{ paddingLeft: 30 }}
                  placeholder={t("addItem.searchPlaceholder", {
                    label: mediaLabel.toLowerCase(),
                  })}
                  value={query}
                  onChange={(event) => {
                    const value = event.target.value;
                    setQuery(value);
                    resetPaginationState();
                    if (!value.trim()) {
                      setResults([]);
                      setLoading(false);
                      setError("");
                    }
                  }}
                  autoFocus
                />
              </div>
            </div>

            {config.searchApi === "game" && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  flexWrap: "wrap",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                  <span className="input-label">{t("addItem.provider")}:</span>
                  {(["igdb", "rawg"] as const).map((provider) => (
                    <button
                      key={provider}
                      type="button"
                      className={`tab-btn ${gameProvider === provider ? "active" : ""}`}
                      style={{ fontSize: 11, padding: "3px 8px" }}
                      onClick={() => {
                        resetPaginationState();
                        setGameProvider(provider);
                      }}
                    >
                      {provider.toUpperCase()}
                    </button>
                  ))}
                </div>

                {gameProvider === "igdb" && (
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: 6,
                      fontSize: 11,
                      color: "var(--text-secondary)",
                      cursor: "pointer",
                      userSelect: "none",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={strictFranchise}
                      onChange={(e) => {
                        resetPaginationState();
                        setStrictFranchise(e.target.checked);
                      }}
                      style={{ accentColor: "var(--accent)" }}
                    />
                    <span>{t("addItem.strictFranchise")}</span>
                  </label>
                )}
              </div>
            )}

            {error && <div className="notice notice-error">{error}</div>}

            {loading && (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                {[1, 2, 3].map((i) => (
                  <div key={i} className="skeleton" style={{ height: 60 }} />
                ))}
              </div>
            )}

            {!loading && results.length === 0 && query.trim() && !error && (
              <div className="empty-state" style={{ padding: "24px 0" }}>
                <div style={{ fontSize: 12, color: "var(--text-muted)" }}>
                  {t("addItem.noResults", { query })}
                </div>
              </div>
            )}

            <AnimatePresence>
              {results
                .filter((r) => !isAlreadyInCollection(r.externalId))
                .map((r, i) => {
                  const isAdded = addedIds.has(r.externalId);
                  return (
                    <motion.div
                      key={r.externalId}
                      className="search-result"
                      initial={{ opacity: 0, x: -10 }}
                      animate={{ opacity: 1, x: 0 }}
                      transition={{ delay: i < 10 ? i * 0.02 : 0 }}
                      onClick={() => importFromSearch(r)}
                      style={{
                        opacity: isAdded ? 0.55 : 1,
                        cursor: isAdded ? "default" : "pointer",
                      }}
                    >
                      <div
                        style={{
                          width: 36,
                          height: 50,
                          borderRadius: 4,
                          flexShrink: 0,
                          background: "var(--surface-2)",
                          overflow: "hidden",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          border: "1px solid var(--border)",
                        }}
                      >
                        {r.imageUrl ? (
                          <img
                            src={r.imageUrl}
                            alt={r.title}
                            style={{
                              width: "100%",
                              height: "100%",
                              objectFit: "cover",
                            }}
                          />
                        ) : (
                          <span
                            style={{ fontSize: 16, color: "var(--text-muted)" }}
                          >
                            ?
                          </span>
                        )}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            fontWeight: 600,
                            fontSize: 13,
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {r.title}
                        </div>
                        {r.year && (
                          <div className="muted" style={{ fontSize: 11 }}>
                            {r.year}
                          </div>
                        )}
                        {r.subtitle && (
                          <div
                            style={{
                              fontSize: 10,
                              color: "var(--text-secondary)",
                              marginTop: 2,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {r.subtitle}
                          </div>
                        )}
                      </div>

                      {isAdded ? (
                        <CheckCircle
                          size={18}
                          weight="fill"
                          style={{ color: "#22c55e", flexShrink: 0 }}
                        />
                      ) : (
                        <Plus
                          size={16}
                          weight="bold"
                          style={{ color: "var(--text-muted)", flexShrink: 0 }}
                        />
                      )}
                    </motion.div>
                  );
                })}
            </AnimatePresence>

            {!loading && (hasMore || loadingMore) && (
              <div
                ref={sentinelRef}
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  gap: 6,
                  padding: "8px 0 4px",
                }}
              >
                {loadingMore ? (
                  <>
                    <div
                      className="skeleton"
                      style={{ height: 54, width: "100%" }}
                    />
                    <span className="muted" style={{ fontSize: 11 }}>
                      {t("addItem.loadingMore")}
                    </span>
                  </>
                ) : (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void loadMore()}
                  >
                    {t("addItem.loadMore")}
                  </button>
                )}
              </div>
            )}
          </div>
        )}

        {tab === "manual" && (
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div className="input-group">
              <label className="input-label" htmlFor="manual-title">
                {t("addItem.manualTitle")}
              </label>
              <input
                id="manual-title"
                className="input"
                placeholder={t("addItem.manualTitlePlaceholder")}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                autoFocus
                onKeyDown={(e) => e.key === "Enter" && void addManually()}
              />
            </div>

            <div className="input-group">
              <span className="input-label">{t("addItem.manualCover")}</span>
              <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => fileInputRef.current?.click()}
                >
                  <UploadSimple size={14} />
                  {t("addItem.uploadCover")}
                </button>
                {coverPreviewUrl && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={clearManualCover}
                  >
                    <Trash size={13} />
                    {t("addItem.removeCover")}
                  </button>
                )}
                <input
                  ref={fileInputRef}
                  className="visually-hidden"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/gif"
                  onChange={handleFileSelected}
                />
              </div>
              {coverPreviewUrl && (
                <img
                  src={coverPreviewUrl}
                  alt="preview"
                  style={{
                    width: 80,
                    height: 112,
                    objectFit: "cover",
                    borderRadius: "var(--radius)",
                    border: "1px solid var(--border-accent)",
                    marginTop: 6,
                  }}
                />
              )}
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="manual-year">
                {t("addItem.manualYear")}
              </label>
              <input
                id="manual-year"
                className="input"
                placeholder="2024"
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
            </div>

            <div className="input-group">
              <label className="input-label" htmlFor="manual-description">
                {t("addItem.manualNotes")}
              </label>
              <textarea
                id="manual-description"
                className="input"
                placeholder={t("addItem.manualNotesPlaceholder")}
                value={extraMeta}
                onChange={(e) => setExtraMeta(e.target.value)}
                rows={3}
                style={{ resize: "vertical" }}
              />
            </div>

            {manualError && (
              <div className="notice notice-error">{manualError}</div>
            )}
          </div>
        )}
      </div>

      <div className="modal-footer">
        <button className="btn btn-ghost" onClick={onClose}>
          {addedCount > 0
            ? t("addItem.closeWithCount", { count: addedCount })
            : t("common.cancel")}
        </button>
        {tab === "manual" && (
          <button
            className="btn btn-primary"
            onClick={() => void addManually()}
            disabled={!title.trim() || savingManual}
          >
            <Plus size={14} weight="bold" />
            {savingManual ? t("common.saving") : t("common.add")}
          </button>
        )}
      </div>
    </ModalShell>
  );
}
