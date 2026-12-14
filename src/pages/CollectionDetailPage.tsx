import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  Plus,
  Sword,
  ArrowLeft,
  Trash,
  ChartLine,
  PencilSimple,
  UploadSimple,
  Image as ImageIcon,
  Sparkle,
  MagnifyingGlass,
  X,
  Crosshair,
  Trophy,
  ArrowsLeftRight,
} from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import { MEDIA_TYPE_CONFIG, type MediaItem } from "../types";
import { MediaTypeBadge } from "../components/MediaTypeBadge";
import { AddItemModal } from "../components/AddItemModal";
import { EditItemModal } from "../components/EditItemModal";
import { ImportItemsModal } from "../components/ImportItemsModal";
import { ExportImageModal } from "../components/ExportImageModal";
import { DirectDuelModal } from "../components/DirectDuelModal";
import { CoverImage } from "../components/CoverImage";
import {
  getEloTier,
  getRankingMaturity,
  getTotalMatches,
} from "../lib/elo";
import { searchMediaDatabase } from "../lib/api/search";
import { saveCoverFromUrl } from "../lib/api/covers";
import { useTranslation } from "../lib/i18n";

type TierFilter = "all" | "S" | "A" | "B" | "C" | "D" | "F";

const TIER_FILTERS: TierFilter[] = ["all", "S", "A", "B", "C", "D", "F"];

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function CollectionDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, lang } = useTranslation();

  const [showAdd, setShowAdd] = useState(false);
  const [showImport, setShowImport] = useState(false);
  const [showExport, setShowExport] = useState(false);
  const [showDirectDuel, setShowDirectDuel] = useState(false);
  const [editingItem, setEditingItem] = useState<MediaItem | null>(null);
  const [sortBy, setSortBy] = useState<"elo" | "matches" | "recent">("elo");
  const [tierFilter, setTierFilter] = useState<TierFilter>("all");
  const [searchText, setSearchText] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [editName, setEditName] = useState("");
  const [editDesc, setEditDesc] = useState("");

  // Enrichment state
  const [enrichProgress, setEnrichProgress] = useState<{
    current: number;
    total: number;
  } | null>(null);
  const [enrichNotice, setEnrichNotice] = useState("");
  const enrichCancelRef = useRef(false);

  useEffect(() => {
    return () => {
      enrichCancelRef.current = true;
    };
  }, []);

  const {
    getCollection,
    getItemsByCollection,
    deleteItem,
    updateCollection,
    updateItem,
    gameApiProvider,
  } = useStore();
  const collection = getCollection(id!);
  const rawItems = getItemsByCollection(id!);

  function startEditing() {
    if (!collection) return;
    setEditName(collection.name);
    setEditDesc(collection.description || "");
    setIsEditing(true);
  }

  function saveEdit() {
    if (!editName.trim()) return;
    updateCollection(id!, {
      name: editName.trim(),
      description: editDesc.trim(),
    });
    setIsEditing(false);
  }

  if (!collection) {
    return (
      <div className="empty-state">
        <div>{t("collection.notFound")}</div>
        <button className="btn btn-ghost" onClick={() => navigate("/")}>
          {t("common.back")}
        </button>
      </div>
    );
  }

  const config = MEDIA_TYPE_CONFIG[collection.mediaType];
  const maturity = getRankingMaturity(rawItems);
  const missingCoverItems = rawItems.filter(
    (item) => !item.localImage && !item.imageUrl,
  );
  const canEnrich = config.searchApi !== "none" && missingCoverItems.length > 0;

  async function enrichMissingCovers() {
    if (!collection || enrichProgress) return;
    const targets = rawItems.filter((item) => !item.localImage && !item.imageUrl);
    if (targets.length === 0) return;

    enrichCancelRef.current = false;
    setEnrichNotice("");
    setEnrichProgress({ current: 0, total: targets.length });
    let updated = 0;
    let missingKeyAborted = false;

    for (let i = 0; i < targets.length; i++) {
      if (enrichCancelRef.current) break;
      const target = targets[i];
      setEnrichProgress({ current: i + 1, total: targets.length });

      try {
        const matches = await searchMediaDatabase(
          collection.mediaType,
          target.title,
          { language: lang, gameProvider: gameApiProvider },
        );
        if (enrichCancelRef.current) break;
        const best =
          matches.find(
            (m) =>
              target.metadata.year &&
              m.year === target.metadata.year &&
              Boolean(m.imageUrl),
          ) ?? matches.find((m) => Boolean(m.imageUrl));

        if (best && best.imageUrl) {
          let localImage: string | undefined;
          try {
            localImage = await saveCoverFromUrl(best.imageUrl, target.id);
          } catch {
            // Fallback to imageUrl if local download fails
          }
          if (enrichCancelRef.current) break;
          updateItem(target.id, {
            imageUrl: best.imageUrl,
            localImage,
            externalId: target.externalId ?? best.externalId,
            metadata: {
              ...best.metadata,
              ...target.metadata,
            },
          });
          updated += 1;
        }
      } catch (err: unknown) {
        const message = err instanceof Error ? err.message : String(err);
        if (message.toLowerCase().includes("ajustes") || message.includes("401")) {
          missingKeyAborted = true;
          setEnrichNotice(t("collection.enrichNoKey"));
          break;
        }
      }

      if (i < targets.length - 1 && !enrichCancelRef.current) {
        await sleep(config.searchApi === "jikan" ? 450 : 200);
      }
    }

    setEnrichProgress(null);
    if (!missingKeyAborted && !enrichCancelRef.current) {
      setEnrichNotice(
        t("collection.enrichDone", { updated, total: targets.length }),
      );
      window.setTimeout(() => setEnrichNotice(""), 4000);
    }
  }

  const normalizedQuery = searchText.trim().toLowerCase();
  const filtered = rawItems.filter((item) => {
    if (
      normalizedQuery &&
      !item.title.toLowerCase().includes(normalizedQuery)
    ) {
      return false;
    }
    if (tierFilter !== "all" && getEloTier(item.elo).label !== tierFilter) {
      return false;
    }
    return true;
  });

  const sorted = [...filtered].sort((a, b) => {
    if (sortBy === "elo") return b.elo - a.elo;
    if (sortBy === "matches") return getTotalMatches(b) - getTotalMatches(a);
    return b.createdAt - a.createdAt;
  });

  // Preserve global rank position by ELO even when filtered
  const rankById = new Map(rawItems.map((item, idx) => [item.id, idx + 1]));

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div className="page-header">
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 10,
            marginBottom: 10,
            flexWrap: "wrap",
          }}
        >
          <button
            className="btn btn-ghost btn-icon btn-sm"
            onClick={() => navigate("/")}
            style={{ marginTop: 4 }}
            aria-label={t("common.back")}
          >
            <ArrowLeft size={14} />
          </button>

          <div style={{ flex: 1, minWidth: 200 }}>
            {isEditing ? (
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  gap: 8,
                  maxWidth: 400,
                }}
              >
                <input
                  className="input"
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") saveEdit();
                    if (e.key === "Escape") setIsEditing(false);
                  }}
                  autoFocus
                  placeholder={t("collection.namePlaceholder")}
                  style={{ fontSize: 18, fontWeight: 800, padding: "8px 12px" }}
                />
                <textarea
                  className="input"
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Escape") setIsEditing(false);
                  }}
                  placeholder={t("collection.descPlaceholder")}
                  rows={2}
                  style={{ resize: "vertical" }}
                />
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    className="btn btn-primary btn-sm"
                    onClick={saveEdit}
                    disabled={!editName.trim()}
                  >
                    {t("common.save")}
                  </button>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => setIsEditing(false)}
                  >
                    {t("common.cancel")}
                  </button>
                </div>
              </div>
            ) : (
              <div
                className="group"
                style={{ cursor: "pointer", display: "inline-block" }}
                onClick={startEditing}
                title={t("collection.clickToEdit")}
              >
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    style={{
                      fontSize: 18,
                      fontWeight: 800,
                      letterSpacing: "-0.03em",
                      borderBottom: "1px dashed transparent",
                      transition: "border-color 0.2s",
                    }}
                    className="hover-dashed"
                  >
                    {collection.name}
                  </span>
                  <MediaTypeBadge type={collection.mediaType} />
                </div>
                {collection.description && (
                  <div
                    className="muted"
                    style={{
                      fontSize: 12,
                      marginTop: 4,
                      lineHeight: 1.4,
                      maxWidth: 600,
                    }}
                  >
                    {collection.description}
                  </div>
                )}
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    marginTop: 6,
                    flexWrap: "wrap",
                  }}
                >
                  <span className="muted" style={{ fontSize: 11 }}>
                    <span className="mono">{rawItems.length}</span>{" "}
                    {t("common.items")}
                  </span>
                  {rawItems.length >= 2 && (
                    <div
                      className="maturity-pill"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <span className="mono">{maturity.percentage}%</span>
                      <div className="maturity-track">
                        <div
                          className={`maturity-fill ${maturity.level}`}
                          style={{ width: `${maturity.percentage}%` }}
                        />
                      </div>
                      <span className="muted">
                        {t(`maturity.${maturity.level}`)}
                      </span>
                      {maturity.recommendedRemaining > 0 && (
                        <span className="mono muted" style={{ fontSize: 10 }}>
                          ·{" "}
                          {t("maturity.remaining", {
                            count: maturity.recommendedRemaining,
                          })}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          <div
            style={{
              display: "flex",
              gap: 6,
              marginTop: 4,
              flexWrap: "wrap",
            }}
          >
            {canEnrich &&
              (enrichProgress ? (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => {
                    enrichCancelRef.current = true;
                  }}
                >
                  <X size={13} />
                  {t("collection.enriching", enrichProgress)}
                </button>
              ) : (
                <button
                  className="btn btn-ghost btn-sm"
                  onClick={() => void enrichMissingCovers()}
                >
                  <Sparkle size={13} />
                  {t("collection.enrich", { count: missingCoverItems.length })}
                </button>
              ))}

            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setShowImport(true)}
            >
              <UploadSimple size={13} />
              {t("collection.import")}
            </button>

            {rawItems.length >= 1 && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setShowExport(true)}
              >
                <ImageIcon size={13} />
                {t("collection.exportPng")}
              </button>
            )}

            {rawItems.length >= 2 && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={() => setShowDirectDuel(true)}
              >
                <ArrowsLeftRight size={13} />
                {t("duel.action")}
              </button>
            )}

            {rawItems.length >= 4 && (
              <button
                className="btn btn-ghost btn-sm"
                style={{
                  borderColor: "rgba(232,160,69,0.35)",
                  color: "var(--accent)",
                }}
                onClick={() => navigate(`/collection/${id}/tournament`)}
              >
                <Trophy size={13} weight="bold" />
                {t("tournament.action")}
              </button>
            )}

            {rawItems.length >= 2 && (
              <button
                className="btn btn-ghost"
                style={{
                  fontSize: 12,
                  borderColor: "rgba(74,158,255,0.3)",
                  color: "#4a9eff",
                }}
                onClick={() => navigate(`/collection/${id}/battle`)}
              >
                <Sword size={13} weight="bold" />
                {t("collections.battle")}
              </button>
            )}
            <button
              className="btn btn-primary"
              onClick={() => setShowAdd(true)}
            >
              <Plus size={13} weight="bold" />
              {t("common.add")}
            </button>
          </div>
        </div>

        {enrichNotice && (
          <div className="notice notice-info" style={{ marginBottom: 10 }}>
            {enrichNotice}
          </div>
        )}

        <div className="filter-bar">
          <div style={{ display: "flex", gap: 4 }}>
            {(["elo", "matches", "recent"] as const).map((s) => (
              <button
                key={s}
                className={`tab-btn ${sortBy === s ? "active" : ""}`}
                style={{ fontSize: 11, padding: "4px 10px" }}
                onClick={() => setSortBy(s)}
              >
                {s === "elo"
                  ? t("collection.sortElo")
                  : s === "matches"
                    ? t("collection.sortMatches")
                    : t("collection.sortRecent")}
              </button>
            ))}
          </div>

          <div className="filter-search">
            <MagnifyingGlass
              size={13}
              style={{
                position: "absolute",
                left: 9,
                top: "50%",
                transform: "translateY(-50%)",
                color: "var(--text-muted)",
                pointerEvents: "none",
              }}
            />
            <input
              className="input"
              style={{ paddingLeft: 28, height: 28, fontSize: 12 }}
              placeholder={t("collection.searchPlaceholder")}
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", gap: 3 }}>
            {TIER_FILTERS.map((tier) => (
              <button
                key={tier}
                className={`tab-btn ${tierFilter === tier ? "active" : ""}`}
                style={{ fontSize: 10, padding: "4px 8px" }}
                onClick={() => setTierFilter(tier)}
              >
                {tier === "all" ? t("common.all") : tier}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="overflow-scroll" style={{ flex: 1 }}>
        {rawItems.length === 0 ? (
          <div className="empty-state">
            <div style={{ fontWeight: 700, fontSize: 15 }}>
              {t("collection.emptyTitle")}
            </div>
            <div style={{ fontSize: 12 }}>{t("collection.emptyDesc")}</div>
            <div style={{ display: "flex", gap: 8, marginTop: 8 }}>
              <button
                className="btn btn-primary"
                onClick={() => setShowAdd(true)}
              >
                <Plus size={14} weight="bold" />
                {t("collection.addItem")}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => setShowImport(true)}
              >
                <UploadSimple size={14} />
                {t("collection.import")}
              </button>
            </div>
          </div>
        ) : sorted.length === 0 ? (
          <div className="empty-state">
            <div style={{ fontSize: 13 }}>{t("collection.noFilterMatch")}</div>
          </div>
        ) : (
          <AnimatePresence>
            {sorted.map((item, i) => {
              const tier = getEloTier(item.elo);
              const matches = getTotalMatches(item);
              const decisiveMatches = item.wins + item.losses;
              const wr =
                decisiveMatches > 0
                  ? Math.round((item.wins / decisiveMatches) * 100)
                  : 0;
              const displayRank =
                sortBy === "elo" ? (rankById.get(item.id) ?? i + 1) : i + 1;
              const rankClass =
                displayRank === 1
                  ? "top-1"
                  : displayRank === 2
                    ? "top-2"
                    : displayRank === 3
                      ? "top-3"
                      : "";
              return (
                <motion.div
                  key={item.id}
                  className="rank-row"
                  role="link"
                  tabIndex={0}
                  aria-label={t("collection.openItemAria", {
                    title: item.title,
                  })}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -16 }}
                  transition={{
                    delay: Math.min(i * 0.03, 0.35),
                    type: "spring",
                    stiffness: 250,
                    damping: 24,
                  }}
                  onClick={() => navigate(`/item/${item.id}`)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") navigate(`/item/${item.id}`);
                  }}
                >
                  <div className={`rank-num ${rankClass}`}>#{displayRank}</div>

                  <div style={{ position: "relative", width: 48, height: 64 }}>
                    <CoverImage item={item} className="poster-thumb" />
                    {displayRank <= 3 && (
                      <div
                        style={{
                          position: "absolute",
                          top: -3,
                          right: -3,
                          width: 14,
                          height: 14,
                          borderRadius: "50%",
                          background:
                            displayRank === 1
                              ? "var(--tier-s)"
                              : displayRank === 2
                                ? "#9ca3af"
                                : "#cd7f32",
                          border: "1.5px solid var(--bg)",
                          fontSize: 7,
                          fontWeight: 800,
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          color: "#06060a",
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        {displayRank}
                      </div>
                    )}
                  </div>

                  <div style={{ minWidth: 0 }}>
                    <div
                      style={{
                        fontWeight: 600,
                        fontSize: 13,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {item.title}
                    </div>
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        alignItems: "center",
                        marginTop: 2,
                      }}
                    >
                      <span className="muted mono" style={{ fontSize: 10 }}>
                        {matches} {t("common.matches")}
                      </span>
                      {(item.draws || 0) > 0 && (
                        <span className="mono muted" style={{ fontSize: 10 }}>
                          {item.wins}-{item.draws || 0}-{item.losses}
                        </span>
                      )}
                      {decisiveMatches > 0 && (
                        <span
                          className="mono"
                          style={{
                            fontSize: 10,
                            color: wr >= 50 ? "#22c55e" : "#f43f5e",
                          }}
                        >
                          {wr}% WR
                        </span>
                      )}
                    </div>
                  </div>

                  <div
                    style={{
                      fontFamily: "var(--font-mono)",
                      fontSize: 16,
                      fontWeight: 800,
                      color: tier.color,
                      letterSpacing: "-0.03em",
                      textAlign: "right",
                      minWidth: 52,
                    }}
                  >
                    {item.elo}
                    <div
                      style={{
                        fontSize: 9,
                        fontWeight: 700,
                        letterSpacing: "0.08em",
                        color: tier.color,
                        opacity: 0.8,
                      }}
                    >
                      {tier.label}
                    </div>
                  </div>

                  <div style={{ display: "flex", gap: 4 }}>
                    {rawItems.length >= 2 && (
                      <button
                        aria-label={`${t("calibrate.action")}: ${item.title}`}
                        title={t("calibrate.action")}
                        className="btn btn-ghost btn-icon btn-sm"
                        onClick={(e) => {
                          e.stopPropagation();
                          navigate(
                            `/collection/${id}/battle?calibrate=${encodeURIComponent(item.id)}`,
                          );
                        }}
                      >
                        <Crosshair size={12} />
                      </button>
                    )}
                    <button
                      aria-label={t("collection.editItemAria", {
                        title: item.title,
                      })}
                      className="btn btn-ghost btn-icon btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        setEditingItem(item);
                      }}
                    >
                      <PencilSimple size={12} />
                    </button>
                    <button
                      aria-label={t("collection.statsAria", {
                        title: item.title,
                      })}
                      className="btn btn-ghost btn-icon btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        navigate(`/item/${item.id}`);
                      }}
                    >
                      <ChartLine size={12} />
                    </button>
                    <button
                      aria-label={t("collection.deleteItemAria", {
                        title: item.title,
                      })}
                      className="btn btn-danger btn-icon btn-sm"
                      onClick={(e) => {
                        e.stopPropagation();
                        if (
                          confirm(
                            t("collection.deleteItemConfirm", {
                              title: item.title,
                            }),
                          )
                        ) {
                          deleteItem(item.id);
                        }
                      }}
                    >
                      <Trash size={12} />
                    </button>
                  </div>
                </motion.div>
              );
            })}
          </AnimatePresence>
        )}
      </div>

      <AnimatePresence>
        {showAdd && (
          <AddItemModal
            collectionId={id!}
            mediaType={collection.mediaType}
            onClose={() => setShowAdd(false)}
          />
        )}
        {showImport && (
          <ImportItemsModal
            collectionId={id!}
            mediaType={collection.mediaType}
            onClose={() => setShowImport(false)}
          />
        )}
        {showExport && (
          <ExportImageModal
            collection={collection}
            items={rawItems}
            onClose={() => setShowExport(false)}
          />
        )}
        {showDirectDuel && (
          <DirectDuelModal
            items={rawItems}
            onClose={() => setShowDirectDuel(false)}
            onStart={(leftId, rightId) => {
              setShowDirectDuel(false);
              navigate(
                `/collection/${id}/battle?left=${encodeURIComponent(leftId)}&right=${encodeURIComponent(rightId)}`,
              );
            }}
          />
        )}
        {editingItem && (
          <EditItemModal
            item={editingItem}
            onClose={() => setEditingItem(null)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
