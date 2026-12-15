import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowLeft,
  ArrowCounterClockwise,
  CheckCircle,
  GitBranch,
  Shuffle,
  Trophy,
  X,
} from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import type { MediaItem } from "../types";
import {
  createTournament,
  getActiveTournamentMatch,
  getAvailableBracketSizes,
  recordTournamentWinner,
  type BracketSize,
  type TournamentSeeding,
  type TournamentState,
} from "../lib/tournament";
import { useTranslation } from "../lib/i18n";
import { ArenaCard, ArenaVsDivider } from "../components/ArenaCard";
import { CoverImage } from "../components/CoverImage";

interface RoundTransition {
  winnerId: string;
  loserId: string;
  winnerTitle: string;
  winnerDelta?: number;
  loserDelta?: number;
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
  const [showBracket, setShowBracket] = useState(false);
  const [transition, setTransition] = useState<RoundTransition | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const itemsById = new Map(items.map((item) => [item.id, item]));
  const activeMatch = tournament ? getActiveTournamentMatch(tournament) : null;
  const leftItem = activeMatch?.itemAId
    ? itemsById.get(activeMatch.itemAId)
    : undefined;
  const rightItem = activeMatch?.itemBId
    ? itemsById.get(activeMatch.itemBId)
    : undefined;

  function triggerPick(winner: MediaItem, loser: MediaItem) {
    if (!tournament || transition) return;

    let winnerDelta: number | undefined;
    let loserDelta: number | undefined;

    if (updateElo) {
      const match = recordMatch(winner.id, loser.id);
      winnerDelta = match.winnerEloAfter - match.winnerEloBefore;
      loserDelta = match.loserEloAfter - match.loserEloBefore;
    }

    setTransition({
      winnerId: winner.id,
      loserId: loser.id,
      winnerTitle: winner.title,
      winnerDelta,
      loserDelta,
    });

    timerRef.current = setTimeout(() => {
      setTournament((prev) =>
        prev ? recordTournamentWinner(prev, winner.id) : prev,
      );
      setTransition(null);
    }, 620);
  }

  const keyHandlerRef = useRef<(event: KeyboardEvent) => void>(() => {});

  useEffect(() => {
    keyHandlerRef.current = (event: KeyboardEvent) => {
      if (!tournament) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if (event.key === "Escape") {
        if (showBracket) {
          event.preventDefault();
          setShowBracket(false);
          return;
        }
        navigate(`/collection/${id}`);
        return;
      }

      if (event.ctrlKey || event.metaKey || event.altKey) return;

      if (event.key.toLowerCase() === "b") {
        event.preventDefault();
        setShowBracket((open) => !open);
        return;
      }

      if (showBracket || transition || !leftItem || !rightItem) return;

      if (event.key === "ArrowLeft" || event.key === "1") {
        event.preventDefault();
        triggerPick(leftItem, rightItem);
      } else if (event.key === "ArrowRight" || event.key === "2") {
        event.preventDefault();
        triggerPick(rightItem, leftItem);
      }
    };
  });

  const isTournamentActive = Boolean(tournament);
  useEffect(() => {
    if (!isTournamentActive) return;
    const listener = (event: KeyboardEvent) => keyHandlerRef.current(event);
    window.addEventListener("keydown", listener);
    return () => window.removeEventListener("keydown", listener);
  }, [isTournamentActive]);

  if (!collection) {
    return <div className="empty-state">{t("collection.notFound")}</div>;
  }

  if (availableSizes.length === 0) {
    return (
      <div className="empty-state" style={{ height: "100dvh" }}>
        <Trophy size={38} style={{ color: "var(--accent)", opacity: 0.7 }} />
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
    if (timerRef.current) clearTimeout(timerRef.current);
    setTransition(null);
    setShowBracket(false);
    const effectiveSize = availableSizes.includes(size)
      ? size
      : availableSizes[availableSizes.length - 1];
    setTournament(createTournament(items, effectiveSize, seeding));
  }

  if (!tournament) {
    const effectiveSize = availableSizes.includes(size)
      ? size
      : availableSizes[availableSizes.length - 1];
    const previewEntrants = items.slice(0, Math.min(5, effectiveSize));

    return (
      <div className="tournament-shell">
        <div className="arena-header">
          <button
            className="btn btn-ghost btn-icon btn-sm"
            onClick={() => navigate(`/collection/${id}`)}
            aria-label={t("common.back")}
          >
            <ArrowLeft size={14} />
          </button>
          <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 10 }}>
            <span style={{ fontWeight: 700, fontSize: 13 }}>
              {collection.name}
            </span>
            <span className="mode-banner">
              <Trophy size={12} weight="fill" />
              {t("tournament.title")}
            </span>
          </div>
        </div>

        <div className="tournament-setup-wrap">
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ type: "spring", stiffness: 260, damping: 24 }}
            className="tournament-setup-card"
          >
            <div className="tournament-setup-hero">
              <div className="tournament-poster-fan">
                {previewEntrants.map((item, idx) => {
                  const center = (previewEntrants.length - 1) / 2;
                  const angle = (idx - center) * 5;
                  return (
                    <motion.div
                      key={item.id}
                      initial={{ opacity: 0, y: 12, rotate: angle }}
                      animate={{ opacity: 1, y: 0, rotate: angle }}
                      transition={{ delay: idx * 0.05 }}
                      className="tournament-fan-card"
                      style={{ zIndex: 10 - Math.round(Math.abs(idx - center)) }}
                    >
                      <CoverImage
                        item={item}
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                        }}
                        fallbackStyle={{ width: "100%", height: "100%" }}
                        placeholderSize={14}
                      />
                    </motion.div>
                  );
                })}
              </div>

              <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }}>
                <Trophy
                  size={20}
                  weight="fill"
                  style={{ color: "var(--accent)" }}
                />
                <h1 style={{ fontSize: 22, fontWeight: 900, letterSpacing: "-0.03em" }}>
                  {t("tournament.title")}
                </h1>
              </div>
              <p className="muted" style={{ fontSize: 12 }}>
                {t("tournament.subtitle")}
              </p>
            </div>

            <div className="input-group">
              <span className="input-label">{t("tournament.sizeLabel")}</span>
              <div className="tournament-size-grid">
                {availableSizes.map((s) => {
                  const rounds = Math.log2(s);
                  const active = effectiveSize === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      className={`tournament-size-btn ${active ? "active" : ""}`}
                      onClick={() => setSize(s)}
                    >
                      <span className="mono" style={{ fontSize: 20, fontWeight: 900 }}>
                        {s}
                      </span>
                      <span className="muted" style={{ fontSize: 10 }}>
                        {t("tournament.roundsSummary", {
                          rounds,
                          matches: s - 1,
                        })}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="input-group">
              <span className="input-label">
                {t("tournament.seedingLabel")}
              </span>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
                <button
                  type="button"
                  className={`tab-btn ${seeding === "elo" ? "active" : ""}`}
                  style={{ padding: "9px 12px", justifyContent: "center" }}
                  onClick={() => setSeeding("elo")}
                >
                  <Trophy size={13} /> {t("tournament.seedElo")}
                </button>
                <button
                  type="button"
                  className={`tab-btn ${seeding === "random" ? "active" : ""}`}
                  style={{ padding: "9px 12px", justifyContent: "center" }}
                  onClick={() => setSeeding("random")}
                >
                  <Shuffle size={13} /> {t("tournament.seedRandom")}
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

            <button
              className="btn btn-primary"
              style={{ justifyContent: "center", padding: "11px 16px", fontSize: 14 }}
              onClick={startTournament}
            >
              <Trophy size={16} weight="bold" />
              {t("tournament.start")}
            </button>
          </motion.div>
        </div>
      </div>
    );
  }

  const champion = tournament.championId
    ? itemsById.get(tournament.championId)
    : undefined;
  const progressPct = Math.round(
    (tournament.completedMatches / tournament.totalMatches) * 100,
  );

  // Build champion path to victory
  const championDefeated: Array<{ round: string; opponent: MediaItem }> = [];
  if (champion) {
    tournament.rounds.forEach((round, rIdx) => {
      for (const match of round) {
        if (match.winnerId === champion.id) {
          const oppId =
            match.itemAId === champion.id ? match.itemBId : match.itemAId;
          const opp = oppId ? itemsById.get(oppId) : undefined;
          if (opp) {
            championDefeated.push({
              round: getRoundTitle(rIdx, tournament.rounds.length),
              opponent: opp,
            });
          }
        }
      }
    });
  }

  return (
    <div className="tournament-shell">
      {/* Header */}
      <div className="arena-header">
        <button
          className="btn btn-ghost btn-icon btn-sm"
          onClick={() => navigate(`/collection/${id}`)}
          aria-label={t("common.back")}
        >
          <ArrowLeft size={14} />
        </button>

        <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 10 }}>
          <span
            style={{
              fontWeight: 700,
              fontSize: 13,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
            }}
          >
            {collection.name}
          </span>
          <span className="mode-banner">
            <Trophy size={12} weight="fill" />
            {tournament.championId
              ? t("tournament.champion")
              : getRoundTitle(tournament.activeRound, tournament.rounds.length)}
          </span>
        </div>

        <span className="mono muted" style={{ fontSize: 11, whiteSpace: "nowrap" }}>
          {t("tournament.matchProgress", {
            current: Math.min(
              tournament.completedMatches + 1,
              tournament.totalMatches,
            ),
            total: tournament.totalMatches,
          })}
        </span>

        <button
          className={`btn btn-sm ${showBracket ? "btn-primary" : "btn-ghost"}`}
          onClick={() => setShowBracket((open) => !open)}
        >
          <GitBranch size={13} weight="bold" />
          {showBracket
            ? t("tournament.hideBracket")
            : t("tournament.viewBracket")}
        </button>

        <button
          className="btn btn-ghost btn-sm"
          onClick={() => {
            if (timerRef.current) clearTimeout(timerRef.current);
            setTransition(null);
            setShowBracket(false);
            setTournament(null);
          }}
        >
          <ArrowCounterClockwise size={13} />
          {t("tournament.playAgain")}
        </button>
      </div>

      {/* Compact Animated Round Progress Strip — never crushes the arena */}
      <div className="tournament-round-strip">
        <div className="round-steps">
          {tournament.rounds.map((round, rIdx) => {
            const done =
              Boolean(tournament.championId) || rIdx < tournament.activeRound;
            const active =
              !tournament.championId && rIdx === tournament.activeRound;
            const completedInRound = round.filter((m) => m.winnerId).length;
            return (
              <button
                key={rIdx}
                type="button"
                className={`round-step-pill ${active ? "active" : ""} ${done ? "done" : ""}`}
                onClick={() => setShowBracket(true)}
              >
                {done && <CheckCircle size={12} weight="fill" />}
                <span>{getRoundTitle(rIdx, tournament.rounds.length)}</span>
                <span className="mono" style={{ opacity: 0.7 }}>
                  {completedInRound}/{round.length}
                </span>
              </button>
            );
          })}
        </div>
        <div className="tournament-progress-bar">
          <motion.div
            className="tournament-progress-fill"
            animate={{ width: `${progressPct}%` }}
            transition={{ type: "spring", stiffness: 180, damping: 24 }}
          />
        </div>
      </div>

      {/* Main Content: Champion Spotlight or 3D Holographic Arena */}
      {champion ? (
        <div className="champion-stage">
          <motion.div
            initial={{ opacity: 0, scale: 0.92, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 22 }}
            className="champion-card"
          >
            <motion.div
              animate={{ scale: [1, 1.12, 1], opacity: [0.35, 0.65, 0.35] }}
              transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
              className="champion-aura"
            />
            <motion.div
              initial={{ rotate: -15, scale: 0.5 }}
              animate={{ rotate: 0, scale: 1 }}
              transition={{ type: "spring", stiffness: 260, damping: 16 }}
            >
              <Trophy
                size={46}
                weight="fill"
                style={{ color: "var(--accent)" }}
              />
            </motion.div>
            <div className="label" style={{ color: "var(--accent)", fontSize: 11 }}>
              {t("tournament.champion")}
            </div>
            <div
              style={{
                fontSize: "clamp(22px, 3vw, 34px)",
                fontWeight: 900,
                letterSpacing: "-0.04em",
                textAlign: "center",
              }}
            >
              {champion.title}
            </div>
            <CoverImage
              item={champion}
              style={{
                width: 146,
                height: 210,
                objectFit: "cover",
                borderRadius: 14,
                border: "2px solid var(--accent)",
                boxShadow: "0 20px 50px -15px rgba(232,160,69,0.55)",
              }}
              fallbackStyle={{
                width: 146,
                height: 210,
                borderRadius: 14,
                border: "2px solid var(--accent)",
              }}
            />
            <div className="muted" style={{ fontSize: 12 }}>
              {t("tournament.championDesc", {
                rounds: tournament.rounds.length,
              })}
            </div>

            {championDefeated.length > 0 && (
              <div className="champion-path">
                <div className="label" style={{ marginBottom: 6 }}>
                  {t("tournament.pathToVictory")}
                </div>
                <div className="champion-path-pills">
                  {championDefeated.map((step, idx) => (
                    <span key={idx} className="champion-path-pill">
                      <span className="muted">{step.round}:</span>{" "}
                      <b>{step.opponent.title}</b>
                    </span>
                  ))}
                </div>
              </div>
            )}

            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", justifyContent: "center" }}>
              <button
                className="btn btn-primary"
                onClick={() => navigate(`/collection/${id}`)}
              >
                {t("calibrate.backToCollection")}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => setShowBracket(true)}
              >
                <GitBranch size={14} />
                {t("tournament.viewBracket")}
              </button>
              <button
                className="btn btn-ghost"
                onClick={() => {
                  if (timerRef.current) clearTimeout(timerRef.current);
                  setTransition(null);
                  setShowBracket(false);
                  setTournament(null);
                }}
              >
                <ArrowCounterClockwise size={14} />
                {t("tournament.playAgain")}
              </button>
            </div>
          </motion.div>
        </div>
      ) : (
        leftItem &&
        rightItem && (
          <>
            <AnimatePresence mode="wait">
              <motion.div
                key={`${activeMatch?.id ?? "match"}`}
                initial={{ opacity: 0, scale: 0.985 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.985 }}
                transition={{ duration: 0.2 }}
                className="battle-layout"
                style={{ flex: 1, overflow: "hidden" }}
              >
                <ArenaCard
                  item={leftItem}
                  opponentElo={rightItem.elo}
                  onPick={() => triggerPick(leftItem, rightItem)}
                  disabled={Boolean(transition)}
                  won={transition?.winnerId === leftItem.id}
                  lost={transition?.loserId === leftItem.id}
                  delta={
                    transition
                      ? transition.winnerId === leftItem.id
                        ? transition.winnerDelta
                        : transition.loserDelta
                      : undefined
                  }
                  shortcutHint="← / 1"
                />

                <ArenaVsDivider
                  interactive={false}
                  disabled={Boolean(transition)}
                />

                <ArenaCard
                  item={rightItem}
                  opponentElo={leftItem.elo}
                  onPick={() => triggerPick(rightItem, leftItem)}
                  disabled={Boolean(transition)}
                  won={transition?.winnerId === rightItem.id}
                  lost={transition?.loserId === rightItem.id}
                  delta={
                    transition
                      ? transition.winnerId === rightItem.id
                        ? transition.winnerDelta
                        : transition.loserDelta
                      : undefined
                  }
                  shortcutHint="→ / 2"
                />
              </motion.div>
            </AnimatePresence>

            <AnimatePresence mode="wait">
              {transition ? (
                <motion.div
                  key="t-result"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="battle-hints"
                >
                  <span style={{ color: "#22c55e", fontWeight: 700 }}>
                    {transition.winnerTitle}
                  </span>
                  <span className="muted">{t("tournament.advances")}</span>
                </motion.div>
              ) : (
                <motion.div
                  key="t-hints"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  className="battle-hints"
                >
                  <span>
                    <kbd className="kbd">←</kbd> / <kbd className="kbd">1</kbd>{" "}
                    {t("battle.hintLeft")}
                  </span>
                  <span>
                    <kbd className="kbd">→</kbd> / <kbd className="kbd">2</kbd>{" "}
                    {t("battle.hintRight")}
                  </span>
                  <span>
                    <kbd className="kbd">B</kbd> {t("tournament.viewBracket")}
                  </span>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        )
      )}

      {/* Animated Full Bracket Drawer Overlay */}
      <AnimatePresence>
        {showBracket && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="bracket-drawer-backdrop"
            onMouseDown={(e) =>
              e.target === e.currentTarget && setShowBracket(false)
            }
          >
            <motion.div
              initial={{ opacity: 0, y: 24, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 18, scale: 0.97 }}
              transition={{ type: "spring", stiffness: 280, damping: 26 }}
              className="bracket-drawer"
              role="dialog"
              aria-modal="true"
              aria-label={t("tournament.viewBracket")}
            >
              <div className="modal-header">
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <GitBranch
                    size={16}
                    weight="bold"
                    style={{ color: "var(--accent)" }}
                  />
                  <span style={{ fontSize: 15, fontWeight: 700 }}>
                    {collection.name} — {t("tournament.title")} ({tournament.size})
                  </span>
                </div>
                <button
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={() => setShowBracket(false)}
                  aria-label={t("common.close")}
                >
                  <X size={16} />
                </button>
              </div>

              <div className="bracket-tree">
                {tournament.rounds.map((round, rIdx) => (
                  <div key={rIdx} className="bracket-column">
                    <div className="bracket-round-title">
                      {getRoundTitle(rIdx, tournament.rounds.length)}
                    </div>
                    <div className="bracket-matches-col">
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
                            {[
                              { item: itemA, slotId: match.itemAId },
                              { item: itemB, slotId: match.itemBId },
                            ].map((slot, sIdx) => {
                              const statusClass = match.winnerId
                                ? match.winnerId === slot.slotId
                                  ? "winner"
                                  : "loser"
                                : "";
                              return (
                                <div
                                  key={sIdx}
                                  className={`bracket-slot ${statusClass}`}
                                >
                                  <div
                                    style={{
                                      display: "flex",
                                      alignItems: "center",
                                      gap: 6,
                                      minWidth: 0,
                                    }}
                                  >
                                    {slot.item ? (
                                      <CoverImage
                                        item={slot.item}
                                        style={{
                                          width: 18,
                                          height: 24,
                                          objectFit: "cover",
                                          borderRadius: 3,
                                          flexShrink: 0,
                                        }}
                                        fallbackStyle={{
                                          width: 18,
                                          height: 24,
                                          borderRadius: 3,
                                          flexShrink: 0,
                                        }}
                                        placeholderSize={9}
                                      />
                                    ) : (
                                      <div
                                        style={{
                                          width: 18,
                                          height: 24,
                                          borderRadius: 3,
                                          background: "var(--surface)",
                                          border: "1px dashed var(--border)",
                                          flexShrink: 0,
                                        }}
                                      />
                                    )}
                                    <span
                                      style={{
                                        overflow: "hidden",
                                        textOverflow: "ellipsis",
                                        whiteSpace: "nowrap",
                                      }}
                                    >
                                      {slot.item?.title ?? "TBD"}
                                    </span>
                                  </div>
                                  {slot.item && (
                                    <span
                                      className="mono muted"
                                      style={{ fontSize: 10, flexShrink: 0 }}
                                    >
                                      {slot.item.elo}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
