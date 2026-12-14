import { useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  Trophy,
  Minus,
  PencilSimple,
  Crosshair,
} from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import { getEloTier, getTotalMatches } from "../lib/elo";
import { MediaTypeBadge } from "../components/MediaTypeBadge";
import { EditItemModal } from "../components/EditItemModal";
import { useCoverSrc } from "../lib/api/covers";
import { useTranslation } from "../lib/i18n";
import type { EloMatch } from "../types";

function getItemEloAfter(match: EloMatch, itemId: string, title: string): number {
  if (match.itemAId === itemId) return match.winnerEloAfter;
  if (match.itemBId === itemId) return match.loserEloAfter;
  if (match.winnerId === itemId) return match.winnerEloAfter;
  if (match.loserId === itemId) return match.loserEloAfter;
  return match.winnerTitle === title ? match.winnerEloAfter : match.loserEloAfter;
}

function getDrawOpponent(match: EloMatch, itemId: string, title: string): string {
  if (match.itemAId === itemId) return match.itemBTitle ?? match.loserTitle;
  if (match.itemBId === itemId) return match.itemATitle ?? match.winnerTitle;
  return match.winnerTitle === title ? match.loserTitle : match.winnerTitle;
}

function getDrawDelta(match: EloMatch, itemId: string, title: string): number {
  if (match.itemAId === itemId) return match.winnerEloAfter - match.winnerEloBefore;
  if (match.itemBId === itemId) return match.loserEloAfter - match.loserEloBefore;
  return match.winnerTitle === title
    ? match.winnerEloAfter - match.winnerEloBefore
    : match.loserEloAfter - match.loserEloBefore;
}

export function ItemDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t, lang } = useTranslation();
  const [showEdit, setShowEdit] = useState(false);
  const { getItem, getCollection, getItemsByCollection, getMatchesForItem } =
    useStore();
  const item = getItem(id!);
  const coverSrc = useCoverSrc(item);

  if (!item) {
    return (
      <div className="empty-state" style={{ height: "100dvh" }}>
        <div>{t("item.notFound")}</div>
        <button className="btn btn-ghost btn-sm" onClick={() => navigate("/")}>
          {t("common.back")}
        </button>
      </div>
    );
  }

  const collection = getCollection(item.collectionId);
  const tier = getEloTier(item.elo);
  const totalMatches = getTotalMatches(item);
  const itemMatches = getMatchesForItem(item.id);
  const decisiveMatches = item.wins + item.losses;
  const wr =
    decisiveMatches > 0 ? Math.round((item.wins / decisiveMatches) * 100) : 0;

  const history = itemMatches.slice(0, 20).reverse();
  const eloPoints = history.map((m) => getItemEloAfter(m, item.id, item.title));
  if (eloPoints.length === 0) eloPoints.push(item.elo);
  const eloMin = Math.min(...eloPoints) - 20;
  const eloMax = Math.max(...eloPoints) + 20;
  const range = Math.max(1, eloMax - eloMin);

  const visibleMetadata = Object.entries(item.metadata).filter(
    ([key, value]) =>
      value !== undefined && value !== "" && key !== "description",
  );

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div className="page-header" style={{ paddingBottom: 0, flexShrink: 0 }}>
        <div
          style={{
            display: "flex",
            alignItems: "flex-start",
            gap: 14,
            paddingBottom: 14,
          }}
        >
          <button
            className="btn btn-ghost btn-icon btn-sm"
            onClick={() => navigate(`/collection/${item.collectionId}`)}
            aria-label={t("common.back")}
          >
            <ArrowLeft size={14} />
          </button>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div
              style={{
                display: "flex",
                gap: 8,
                alignItems: "center",
                marginBottom: 2,
              }}
            >
              <MediaTypeBadge type={item.mediaType} size="sm" />
              {collection && (
                <span className="muted" style={{ fontSize: 11 }}>
                  {collection.name}
                </span>
              )}
            </div>
            <div
              style={{
                fontSize: 20,
                fontWeight: 800,
                letterSpacing: "-0.03em",
                lineHeight: 1.1,
              }}
            >
              {item.title}
            </div>
            {item.metadata?.year && (
              <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
                {item.metadata.year}
              </div>
            )}
          </div>
          <div style={{ display: "flex", gap: 6 }}>
            {getItemsByCollection(item.collectionId).length >= 2 && (
              <button
                className="btn btn-ghost btn-sm"
                onClick={() =>
                  navigate(
                    `/collection/${item.collectionId}/battle?calibrate=${encodeURIComponent(item.id)}`,
                  )
                }
              >
                <Crosshair size={13} />
                {t("calibrate.action")}
              </button>
            )}
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setShowEdit(true)}
            >
              <PencilSimple size={13} />
              {t("common.edit")}
            </button>
          </div>
        </div>
      </div>

      <div className="overflow-scroll" style={{ flex: 1 }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "220px 1fr",
            gap: 0,
            minHeight: 300,
          }}
        >
          <div
            style={{
              padding: "20px 20px 20px 24px",
              borderRight: "1px solid var(--border)",
            }}
          >
            {coverSrc ? (
              <motion.img
                src={coverSrc}
                alt={item.title}
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ type: "spring", stiffness: 200, damping: 24 }}
                style={{
                  width: "100%",
                  aspectRatio: "2/3",
                  objectFit: "cover",
                  borderRadius: "var(--radius-lg)",
                  border: "1px solid var(--border-accent)",
                }}
              />
            ) : (
              <div
                style={{
                  width: "100%",
                  aspectRatio: "2/3",
                  background: "var(--surface-2)",
                  borderRadius: "var(--radius-lg)",
                  border: "1px solid var(--border)",
                }}
              />
            )}

            {item.metadata?.description && (
              <div
                className="muted"
                style={{ fontSize: 11, marginTop: 12, lineHeight: 1.6 }}
              >
                {String(item.metadata.description).slice(0, 240)}
                {String(item.metadata.description).length > 240 ? "…" : ""}
              </div>
            )}
          </div>

          <div style={{ padding: "20px 24px" }}>
            <div style={{ marginBottom: 20 }}>
              <div className="label" style={{ marginBottom: 6 }}>
                {t("item.eloRating")}
              </div>
              <div
                style={{
                  fontFamily: "var(--font-mono)",
                  fontSize: 52,
                  fontWeight: 900,
                  letterSpacing: "-0.04em",
                  color: tier.color,
                  lineHeight: 1,
                }}
              >
                {item.elo}
              </div>
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 4,
                  marginTop: 6,
                  padding: "3px 10px",
                  borderRadius: 4,
                  background: `${tier.color}18`,
                  border: `1px solid ${tier.color}35`,
                  color: tier.color,
                  fontFamily: "var(--font-mono)",
                  fontSize: 11,
                  fontWeight: 800,
                  letterSpacing: "0.08em",
                }}
              >
                TIER {tier.label}
              </div>
            </div>

            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(4, 1fr)",
                gap: "0px",
                borderTop: "1px solid var(--border)",
              }}
            >
              {[
                { label: t("item.wins"), value: item.wins, color: "#22c55e" },
                {
                  label: t("item.draws"),
                  value: item.draws || 0,
                  color: "#3b82f6",
                },
                {
                  label: t("item.losses"),
                  value: item.losses,
                  color: "#f43f5e",
                },
                {
                  label: t("item.matches"),
                  value: totalMatches,
                  color: "var(--text-primary)",
                },
              ].map(({ label, value, color }, i) => (
                <div
                  key={label}
                  style={{
                    padding: "14px 12px",
                    borderRight: i < 3 ? "1px solid var(--border)" : "none",
                  }}
                >
                  <div className="stat-label">{label}</div>
                  <motion.div
                    className="stat-value mono"
                    style={{ color, fontSize: 18 }}
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 * i }}
                  >
                    {value}
                  </motion.div>
                </div>
              ))}
            </div>

            <div
              style={{
                padding: "14px 0",
                borderTop: "1px solid var(--border)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginBottom: 6,
                }}
              >
                <div className="label">{t("item.winRate")}</div>
                <div
                  className="mono"
                  style={{
                    fontSize: 12,
                    color: wr >= 50 ? "#22c55e" : "#f43f5e",
                  }}
                >
                  {wr}%
                </div>
              </div>
              <div className="prob-bar" style={{ height: 6 }}>
                <motion.div
                  className="prob-fill"
                  initial={{ width: 0 }}
                  animate={{ width: `${wr}%` }}
                  transition={{
                    delay: 0.4,
                    duration: 1,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  style={{ background: wr >= 50 ? "#22c55e" : "#f43f5e" }}
                />
              </div>
            </div>

            {eloPoints.length > 1 && (
              <div
                style={{
                  padding: "14px 0",
                  borderTop: "1px solid var(--border)",
                }}
              >
                <div className="label" style={{ marginBottom: 10 }}>
                  {t("item.eloHistory")}
                </div>
                <div
                  style={{
                    display: "flex",
                    alignItems: "flex-end",
                    gap: 3,
                    height: 48,
                  }}
                >
                  {eloPoints.map((elo, i) => {
                    const h = Math.max(
                      4,
                      Math.round(((elo - eloMin) / range) * 48),
                    );
                    const isUp = i > 0 && elo >= eloPoints[i - 1];
                    return (
                      <motion.div
                        key={i}
                        initial={{ height: 0 }}
                        animate={{ height: h }}
                        transition={{
                          delay: i * 0.03,
                          type: "spring",
                          stiffness: 200,
                          damping: 18,
                        }}
                        style={{
                          flex: 1,
                          background: isUp ? "#22c55e" : "#f43f5e",
                          borderRadius: "2px 2px 0 0",
                          opacity: 0.7,
                          minWidth: 4,
                        }}
                        title={String(elo)}
                      />
                    );
                  })}
                </div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    marginTop: 4,
                  }}
                >
                  <span className="mono muted" style={{ fontSize: 9 }}>
                    {eloMin + 20}
                  </span>
                  <span className="mono muted" style={{ fontSize: 9 }}>
                    {eloMax - 20}
                  </span>
                </div>
              </div>
            )}

            {visibleMetadata.length > 0 && (
              <div
                style={{
                  padding: "14px 0",
                  borderTop: "1px solid var(--border)",
                }}
              >
                <div className="label" style={{ marginBottom: 10 }}>
                  {t("item.metadata")}
                </div>
                <div
                  style={{ display: "flex", flexDirection: "column", gap: 6 }}
                >
                  {visibleMetadata.map(([key, value]) => (
                    <div
                      key={key}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        fontSize: 12,
                      }}
                    >
                      <span
                        className="muted"
                        style={{ textTransform: "capitalize", fontSize: 11 }}
                      >
                        {key}
                      </span>
                      <span className="mono" style={{ fontSize: 11 }}>
                        {String(value)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>

        {itemMatches.length > 0 && (
          <div style={{ borderTop: "1px solid var(--border)" }}>
            <div style={{ padding: "12px 24px 0" }}>
              <div className="label">
                {t("item.matchHistory", { count: itemMatches.length })}
              </div>
            </div>
            {itemMatches.slice(0, 30).map((match, i) => {
              const won = match.winnerId === item.id;
              const isDraw =
                match.result === "draw" || match.winnerId === "draw";

              const opponent = isDraw
                ? getDrawOpponent(match, item.id, item.title)
                : won
                  ? match.loserTitle
                  : match.winnerTitle;
              const delta = isDraw
                ? getDrawDelta(match, item.id, item.title)
                : won
                  ? match.winnerEloAfter - match.winnerEloBefore
                  : match.loserEloAfter - match.loserEloBefore;

              return (
                <motion.div
                  key={match.id}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ delay: Math.min(i * 0.02, 0.3) }}
                  style={{
                    display: "grid",
                    gridTemplateColumns: "24px 1fr auto auto",
                    gap: 10,
                    alignItems: "center",
                    padding: "8px 24px",
                    borderBottom: "1px solid var(--border)",
                    fontSize: 12,
                  }}
                >
                  <div style={{ fontWeight: 900, fontSize: 16 }}>
                    {isDraw ? (
                      <span style={{ color: "#3b82f6" }}>=</span>
                    ) : won ? (
                      <Trophy size={13} style={{ color: "#22c55e" }} />
                    ) : (
                      <Minus size={13} style={{ color: "#f43f5e" }} />
                    )}
                  </div>
                  <div
                    style={{
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <span className="muted" style={{ fontSize: 11 }}>
                      vs{" "}
                    </span>
                    <span style={{ fontWeight: 500 }}>{opponent}</span>
                  </div>
                  <div
                    className="mono"
                    style={{
                      fontSize: 11,
                      color:
                        isDraw && delta === 0
                          ? "var(--text-muted)"
                          : delta >= 0
                            ? "#22c55e"
                            : "#f43f5e",
                    }}
                  >
                    {delta > 0 ? `+${delta}` : delta === 0 ? "0" : delta}
                  </div>
                  <div className="mono muted" style={{ fontSize: 10 }}>
                    {new Date(match.timestamp).toLocaleDateString(
                      lang === "es" ? "es-ES" : "en-US",
                      {
                        day: "numeric",
                        month: "short",
                      },
                    )}
                  </div>
                </motion.div>
              );
            })}
          </div>
        )}
      </div>

      <AnimatePresence>
        {showEdit && (
          <EditItemModal item={item} onClose={() => setShowEdit(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}
