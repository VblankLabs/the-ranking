import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowCounterClockwise,
  Trophy,
} from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import type { MediaItem } from "../types";
import { getEloTier } from "../lib/elo";
import {
  createTournament,
  getActiveTournamentMatch,
  getAvailableBracketSizes,
  recordTournamentWinner,
  type BracketSize,
  type TournamentSeeding,
  type TournamentState,
} from "../lib/tournament";
import { useCoverSrc } from "../lib/api/covers";
import { useTranslation } from "../lib/i18n";
import { CoverImage } from "../components/CoverImage";

function TournamentCard({
  item,
  shortcut,
  onPick,
}: {
  item: MediaItem;
  shortcut: string;
  onPick: () => void;
}) {
  const coverSrc = useCoverSrc(item);
  const tier = getEloTier(item.elo);

  return (
    <motion.button
      type="button"
      onClick={onPick}
      whileHover={{ scale: 1.015 }}
      whileTap={{ scale: 0.99 }}
      style={{
        position: "relative",
        flex: 1,
        height: "100%",
        borderRadius: 16,
        overflow: "hidden",
        border: "1px solid var(--border-accent)",
        background: "var(--surface)",
        cursor: "pointer",
        textAlign: "left",
        padding: 0,
      }}
    >
      {coverSrc && (
        <div style={{ position: "absolute", inset: 0 }}>
          <img
            src={coverSrc}
            alt={item.title}
            style={{
              width: "100%",
              height: "100%",
              objectFit: "cover",
              opacity: 0.65,
            }}
          />
          <div
            style={{
              position: "absolute",
              inset: 0,
              background:
                "linear-gradient(to top, rgba(6,6,10,0.96) 0%, rgba(6,6,10,0.4) 45%, rgba(6,6,10,0.05) 85%)",
            }}
          />
        </div>
      )}

      <div
        style={{
          position: "absolute",
          top: 14,
          left: 14,
        }}
      >
        <kbd className="kbd">{shortcut}</kbd>
      </div>

      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          justifyContent: "flex-end",
          padding: "24px 28px",
          color: coverSrc ? "#f0f0f6" : "var(--text-primary)",
        }}
      >
        {item.metadata.year && (
          <div
            className="mono"
            style={{
              fontSize: 10,
              opacity: 0.72,
              marginBottom: 4,
            }}
          >
            {item.metadata.year}
          </div>
        )}
        <div
          style={{
            fontSize: 26,
            fontWeight: 800,
            letterSpacing: "-0.03em",
            lineHeight: 1.1,
            marginBottom: 12,
          }}
        >
          {item.title}
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 16 }}>
          <span
            className="mono"
            style={{ fontSize: 20, fontWeight: 800, color: tier.color }}
          >
            {item.elo}
          </span>
          <span
            className="mono"
            style={{
              fontSize: 11,
              fontWeight: 700,
              color: tier.color,
              padding: "2px 8px",
              borderRadius: 4,
              background: `${tier.color}20`,
              border: `1px solid ${tier.color}44`,
            }}
          >
            TIER {tier.label}
          </span>
        </div>
      </div>
    </motion.button>
  );
}

export function TournamentPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { getCollection, getItemsByCollection, recordMatch } = useStore();

  const collection = getCollection(id!);
  const items = getItemsByCollection(id!);
  const availableSizes = getAvailableBracketSizes(items.length);

  const [size, setSize] = useState<BracketSize>(
    availableSizes[availableSizes.length - 1] ?? 4,
  );
  const [seeding, setSeeding] = useState<TournamentSeeding>("elo");
  const [updateElo, setUpdateElo] = useState(true);
  const [tournament, setTournament] = useState<TournamentState | null>(null);

  const itemsById = new Map(items.map((item) => [item.id, item]));
  const activeMatch = tournament ? getActiveTournamentMatch(tournament) : null;
  const leftItem = activeMatch?.itemAId
    ? itemsById.get(activeMatch.itemAId)
    : undefined;
  const rightItem = activeMatch?.itemBId
    ? itemsById.get(activeMatch.itemBId)
    : undefined;

  function handlePick(winnerId: string, loserId: string) {
    if (updateElo) {
      recordMatch(winnerId, loserId);
    }
    setTournament((prev) =>
      prev ? recordTournamentWinner(prev, winnerId) : prev,
    );
  }

  useEffect(() => {
    if (!leftItem || !rightItem) return;
    const currentLeft = leftItem;
    const currentRight = rightItem;
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        navigate(`/collection/${id}`);
        return;
      }
      if (event.key === "ArrowLeft" || event.key === "1") {
        event.preventDefault();
        if (updateElo) recordMatch(currentLeft.id, currentRight.id);
        setTournament((prev) =>
          prev ? recordTournamentWinner(prev, currentLeft.id) : prev,
        );
      } else if (event.key === "ArrowRight" || event.key === "2") {
        event.preventDefault();
        if (updateElo) recordMatch(currentRight.id, currentLeft.id);
        setTournament((prev) =>
          prev ? recordTournamentWinner(prev, currentRight.id) : prev,
        );
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [leftItem, rightItem, updateElo, recordMatch, navigate, id]);

  if (!collection) {
    return <div className="empty-state">{t("collection.notFound")}</div>;
  }

  if (availableSizes.length === 0) {
    return (
      <div className="empty-state" style={{ height: "100dvh" }}>
        <Trophy size={36} style={{ color: "var(--accent)", opacity: 0.6 }} />
        <div style={{ fontWeight: 700, fontSize: 15 }}>
          {t("tournament.notEnough")}
        </div>
        <button
          className="btn btn-ghost"
          onClick={() => navigate(`/collection/${id}`)}
        >
          <ArrowLeft size={14} />
          {t("common.back")}
        </button>
      </div>
    );
  }

  function getRoundTitle(roundIndex: number, totalRounds: number): string {
    const remainingFromEnd = totalRounds - 1 - roundIndex;
    if (remainingFromEnd === 0) return t("tournament.final");
    if (remainingFromEnd === 1) return t("tournament.semifinals");
    if (remainingFromEnd === 2) return t("tournament.quarterfinals");
    if (remainingFromEnd === 3) return t("tournament.roundOf16");
    return t("tournament.round", { n: roundIndex + 1 });
  }

  function startTournament() {
    const effectiveSize = availableSizes.includes(size)
      ? size
      : availableSizes[availableSizes.length - 1];
    setTournament(createTournament(items, effectiveSize, seeding));
  }

  if (!tournament) {
    return (
      <div className="tournament-shell">
        <div
          style={{
            padding: "12px 20px",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            gap: 12,
          }}
        >
          <button
            className="btn btn-ghost btn-icon btn-sm"
            onClick={() => navigate(`/collection/${id}`)}
            aria-label={t("common.back")}
          >
            <ArrowLeft size={14} />
          </button>
          <span style={{ fontWeight: 700, fontSize: 14 }}>
            {collection.name} — {t("tournament.title")}
          </span>
        </div>

        <div
          style={{
            flex: 1,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
          }}
        >
          <div
            className="settings-section"
            style={{ width: "100%", maxWidth: 480, display: "grid", gap: 18 }}
          >
            <div>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 8,
                  marginBottom: 4,
                }}
              >
                <Trophy
                  size={20}
                  weight="fill"
                  style={{ color: "var(--accent)" }}
                />
                <h1 style={{ fontSize: 18, fontWeight: 800 }}>
                  {t("tournament.title")}
                </h1>
              </div>
              <p className="muted" style={{ fontSize: 12 }}>
                {t("tournament.subtitle")}
              </p>
            </div>

            <div className="input-group">
              <span className="input-label">{t("tournament.sizeLabel")}</span>
              <div style={{ display: "flex", gap: 6 }}>
                {availableSizes.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={`tab-btn ${size === s ? "active" : ""}`}
                    onClick={() => setSize(s)}
                  >
                    {s} {t("common.items")}
                  </button>
                ))}
              </div>
            </div>

            <div className="input-group">
              <span className="input-label">
                {t("tournament.seedingLabel")}
              </span>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className={`tab-btn ${seeding === "elo" ? "active" : ""}`}
                  onClick={() => setSeeding("elo")}
                >
                  {t("tournament.seedElo")}
                </button>
                <button
                  type="button"
                  className={`tab-btn ${seeding === "random" ? "active" : ""}`}
                  onClick={() => setSeeding("random")}
                >
                  {t("tournament.seedRandom")}
                </button>
              </div>
            </div>

            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                fontSize: 12,
                color: "var(--text-secondary)",
                cursor: "pointer",
              }}
            >
              <input
                type="checkbox"
                checked={updateElo}
                onChange={(e) => setUpdateElo(e.target.checked)}
                style={{ accentColor: "var(--accent)" }}
              />
              <span>{t("tournament.updateEloLabel")}</span>
            </label>

            <button className="btn btn-primary" onClick={startTournament}>
              <Trophy size={15} weight="bold" />
              {t("tournament.start")}
            </button>
          </div>
        </div>
      </div>
    );
  }

  const champion = tournament.championId
    ? itemsById.get(tournament.championId)
    : undefined;

  return (
    <div className="tournament-shell">
      <div
        style={{
          padding: "12px 20px",
          borderBottom: "1px solid var(--border)",
          display: "flex",
          alignItems: "center",
          gap: 12,
          flexShrink: 0,
        }}
      >
        <button
          className="btn btn-ghost btn-icon btn-sm"
          onClick={() => navigate(`/collection/${id}`)}
          aria-label={t("common.back")}
        >
          <ArrowLeft size={14} />
        </button>
        <div style={{ flex: 1, display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontWeight: 700, fontSize: 13 }}>
            {collection.name}
          </span>
          <span className="mode-banner">
            <Trophy size={12} weight="fill" />
            {tournament.championId
              ? t("tournament.champion")
              : getRoundTitle(tournament.activeRound, tournament.rounds.length)}
          </span>
        </div>
        <span className="mono muted" style={{ fontSize: 11 }}>
          {t("tournament.matchProgress", {
            current: Math.min(
              tournament.completedMatches + 1,
              tournament.totalMatches,
            ),
            total: tournament.totalMatches,
          })}
        </span>
        <button
          className="btn btn-ghost btn-sm"
          onClick={() => setTournament(null)}
        >
          <ArrowCounterClockwise size={13} />
          {t("tournament.playAgain")}
        </button>
      </div>

      {/* Live Visual Bracket */}
      <div className="tournament-bracket">
        {tournament.rounds.map((round, rIdx) => (
          <div key={rIdx} className="bracket-round">
            <div className="bracket-round-title">
              {getRoundTitle(rIdx, tournament.rounds.length)}
            </div>
            {round.map((match, mIdx) => {
              const isActive =
                !tournament.championId &&
                tournament.activeRound === rIdx &&
                tournament.activeMatch === mIdx;
              const itemA = match.itemAId
                ? itemsById.get(match.itemAId)
                : undefined;
              const itemB = match.itemBId
                ? itemsById.get(match.itemBId)
                : undefined;
              return (
                <div
                  key={match.id}
                  className={`bracket-match ${isActive ? "active" : ""}`}
                >
                  <div
                    className={`bracket-slot ${
                      match.winnerId
                        ? match.winnerId === match.itemAId
                          ? "winner"
                          : "loser"
                        : ""
                    }`}
                  >
                    <span>{itemA?.title ?? "TBD"}</span>
                  </div>
                  <div
                    className={`bracket-slot ${
                      match.winnerId
                        ? match.winnerId === match.itemBId
                          ? "winner"
                          : "loser"
                        : ""
                    }`}
                  >
                    <span>{itemB?.title ?? "TBD"}</span>
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </div>

      {champion ? (
        <div className="empty-state" style={{ flex: 1, gap: 14 }}>
          <Trophy size={48} weight="fill" style={{ color: "var(--accent)" }} />
          <div
            className="label"
            style={{ color: "var(--accent)", fontSize: 11 }}
          >
            {t("tournament.champion")}
          </div>
          <div style={{ fontSize: 28, fontWeight: 900 }}>{champion.title}</div>
          <CoverImage
            item={champion}
            style={{
              width: 132,
              height: 188,
              objectFit: "cover",
              borderRadius: 12,
              border: "2px solid var(--accent)",
            }}
            fallbackStyle={{
              width: 132,
              height: 188,
              borderRadius: 12,
              border: "2px solid var(--accent)",
            }}
          />
          <div className="muted" style={{ fontSize: 12 }}>
            {t("tournament.championDesc", { rounds: tournament.rounds.length })}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              className="btn btn-primary"
              onClick={() => navigate(`/collection/${id}`)}
            >
              {t("calibrate.backToCollection")}
            </button>
            <button
              className="btn btn-ghost"
              onClick={() => setTournament(null)}
            >
              <ArrowCounterClockwise size={14} />
              {t("tournament.playAgain")}
            </button>
          </div>
        </div>
      ) : (
        leftItem &&
        rightItem && (
          <>
            <div
              className="battle-layout"
              style={{ flex: 1, overflow: "hidden", gap: 16 }}
            >
              <TournamentCard
                item={leftItem}
                shortcut="← / 1"
                onPick={() => handlePick(leftItem.id, rightItem.id)}
              />
              <div className="vs-orb">
                <span className="vs-text">VS</span>
              </div>
              <TournamentCard
                item={rightItem}
                shortcut="→ / 2"
                onPick={() => handlePick(rightItem.id, leftItem.id)}
              />
            </div>
            <div className="battle-hints">{t("tournament.pickHint")}</div>
          </>
        )
      )}
    </div>
  );
}
