import { useState, useCallback, useEffect, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowLeft,
  ArrowCounterClockwise,
  ArrowUUpLeft,
  CheckCircle,
  Crosshair,
  Sword,
} from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import type { MediaItem } from "../types";
import { getEloTier, getRankingMaturity } from "../lib/elo";
import {
  advancePlacement,
  computeCalibratedElo,
  createPlacementSession,
  getPlacementMidIndex,
  getPlacementOpponentId,
  undoPlacementStep,
  type PlacementSession,
} from "../lib/placement";
import { useTranslation } from "../lib/i18n";
import { ArenaCard, ArenaVsDivider } from "../components/ArenaCard";
import { CoverImage } from "../components/CoverImage";
import { DirectDuelModal } from "../components/DirectDuelModal";

type BattleState = "idle" | "choosing" | "result";

interface MatchResult {
  winner: MediaItem;
  loser: MediaItem;
  winnerDelta: number;
  loserDelta: number;
}

interface UndoEntry {
  matchId: string;
  leftId: string;
  rightId: string;
}

export function BattlePage() {
  const { id } = useParams<{ id: string }>();
  const [searchParams] = useSearchParams();
  const calibrateId = searchParams.get("calibrate");
  const directLeft = searchParams.get("left");
  const directRight = searchParams.get("right");
  const modeKey = `${id ?? "none"}:${calibrateId ?? ""}:${directLeft ?? ""}:${directRight ?? ""}`;

  return (
    <BattleArena
      key={modeKey}
      id={id!}
      calibrateId={calibrateId}
      directLeft={directLeft}
      directRight={directRight}
    />
  );
}

function BattleArena({
  id,
  calibrateId,
  directLeft,
  directRight,
}: {
  id: string;
  calibrateId: string | null;
  directLeft: string | null;
  directRight: string | null;
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const {
    getCollection,
    getItemsByCollection,
    getRandomMatchup,
    recordMatch,
    recordDraw,
    undoMatch,
    setCalibratedElo,
  } = useStore();
  const collection = getCollection(id);
  const collectionItems = getItemsByCollection(id);
  const maturity = getRankingMaturity(collectionItems);

  const isDirectDuel = Boolean(
    !calibrateId && directLeft && directRight && directLeft !== directRight,
  );

  const [placement, setPlacement] = useState<PlacementSession | null>(() => {
    if (!calibrateId) return null;
    return createPlacementSession(
      calibrateId,
      useStore.getState().getItemsByCollection(id),
    );
  });
  const [calibrationDone, setCalibrationDone] = useState<{
    rank: number;
    elo: number;
    steps: number;
  } | null>(null);
  const [directFinished, setDirectFinished] = useState(false);
  const [showDirectPicker, setShowDirectPicker] = useState(false);

  const resolveInitialMatchup = useCallback((): [MediaItem, MediaItem] | null => {
    const state = useStore.getState();
    if (calibrateId) {
      const session = createPlacementSession(
        calibrateId,
        state.getItemsByCollection(id),
      );
      if (!session) return null;
      const target = state.getItem(calibrateId);
      const opponentId = getPlacementOpponentId(session);
      const opponent = opponentId ? state.getItem(opponentId) : undefined;
      return target && opponent ? [target, opponent] : null;
    }
    if (directLeft && directRight && directLeft !== directRight) {
      const leftItem = state.getItem(directLeft);
      const rightItem = state.getItem(directRight);
      if (
        leftItem &&
        rightItem &&
        leftItem.collectionId === id &&
        rightItem.collectionId === id
      ) {
        return [leftItem, rightItem];
      }
    }
    return state.getRandomMatchup(id);
  }, [calibrateId, directLeft, directRight, id]);

  const [matchup, setMatchup] = useState<[MediaItem, MediaItem] | null>(() =>
    resolveInitialMatchup(),
  );
  const [battleState, setBattleState] = useState<BattleState>("choosing");
  const [result, setResult] = useState<MatchResult | null>(null);
  const [pickedSide, setPickedSide] = useState<"left" | "right" | "draw" | null>(
    null,
  );
  const [undoStack, setUndoStack] = useState<UndoEntry[]>([]);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsubscribe = useStore.persist.onFinishHydration(() => {
      if (calibrateId) {
        const nextPlacement = createPlacementSession(
          calibrateId,
          useStore.getState().getItemsByCollection(id),
        );
        setPlacement((current) => current ?? nextPlacement);
      }
      setMatchup((current) => current ?? resolveInitialMatchup());
    });
    return () => {
      unsubscribe();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [calibrateId, id, resolveInitialMatchup]);

  const nextMatchup = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setMatchup(getRandomMatchup(id));
    setBattleState("choosing");
    setResult(null);
    setPickedSide(null);
  }, [id, getRandomMatchup]);

  const rematchDirect = useCallback(() => {
    if (!directLeft || !directRight) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    const fresh = useStore.getState();
    const l = fresh.getItem(directLeft);
    const r = fresh.getItem(directRight);
    if (l && r) {
      setMatchup([l, r]);
      setDirectFinished(false);
      setBattleState("choosing");
      setResult(null);
      setPickedSide(null);
    }
  }, [directLeft, directRight]);

  const finalizeCalibrationStep = useCallback(
    (
      session: PlacementSession,
      outcome: "target_win" | "target_loss" | "draw",
      matchId: string,
    ) => {
      const next = advancePlacement(session, outcome, matchId);
      setPlacement(next);

      const nextOpponentId = getPlacementOpponentId(next);
      if (!nextOpponentId) {
        const state = useStore.getState();
        const itemsById = new Map(state.items.map((item) => [item.id, item]));
        const calibrated = computeCalibratedElo(next, itemsById);
        setCalibratedElo(next.targetId, calibrated.elo);
        timerRef.current = setTimeout(() => {
          setCalibrationDone({
            rank: calibrated.rank,
            elo: calibrated.elo,
            steps: next.history.length,
          });
          setBattleState("choosing");
          setResult(null);
          setPickedSide(null);
        }, 650);
        return;
      }

      timerRef.current = setTimeout(() => {
        const state = useStore.getState();
        const target = state.getItem(next.targetId);
        const opp = state.getItem(nextOpponentId);
        if (target && opp) {
          setMatchup([target, opp]);
        }
        setBattleState("choosing");
        setResult(null);
        setPickedSide(null);
      }, 650);
    },
    [setCalibratedElo],
  );

  const pick = useCallback(
    (winnerId: string, side: "left" | "right") => {
      if (!matchup || battleState !== "choosing") return;
      const loserId = side === "left" ? matchup[1].id : matchup[0].id;
      const match = recordMatch(winnerId, loserId);

      const winner = side === "left" ? matchup[0] : matchup[1];
      const loser = side === "left" ? matchup[1] : matchup[0];

      setUndoStack((stack) => [
        ...stack.slice(-49),
        { matchId: match.id, leftId: matchup[0].id, rightId: matchup[1].id },
      ]);

      setResult({
        winner,
        loser,
        winnerDelta: match.winnerEloAfter - match.winnerEloBefore,
        loserDelta: match.loserEloAfter - match.loserEloBefore,
      });
      setPickedSide(side);
      setBattleState("result");

      if (placement) {
        const outcome =
          winnerId === placement.targetId ? "target_win" : "target_loss";
        finalizeCalibrationStep(placement, outcome, match.id);
        return;
      }

      if (isDirectDuel) {
        timerRef.current = setTimeout(() => {
          setDirectFinished(true);
        }, 700);
        return;
      }

      timerRef.current = setTimeout(() => nextMatchup(), 650);
    },
    [
      matchup,
      battleState,
      recordMatch,
      placement,
      finalizeCalibrationStep,
      isDirectDuel,
      nextMatchup,
    ],
  );

  const pickDraw = useCallback(() => {
    if (!matchup || battleState !== "choosing") return;
    const match = recordDraw(matchup[0].id, matchup[1].id);

    setUndoStack((stack) => [
      ...stack.slice(-49),
      { matchId: match.id, leftId: matchup[0].id, rightId: matchup[1].id },
    ]);

    setResult({
      winner: matchup[0],
      loser: matchup[1],
      winnerDelta: match.winnerEloAfter - match.winnerEloBefore,
      loserDelta: match.loserEloAfter - match.loserEloBefore,
    });
    setPickedSide("draw");
    setBattleState("result");

    if (placement) {
      finalizeCalibrationStep(placement, "draw", match.id);
      return;
    }

    if (isDirectDuel) {
      timerRef.current = setTimeout(() => {
        setDirectFinished(true);
      }, 700);
      return;
    }

    timerRef.current = setTimeout(() => nextMatchup(), 650);
  }, [
    matchup,
    battleState,
    recordDraw,
    placement,
    finalizeCalibrationStep,
    isDirectDuel,
    nextMatchup,
  ]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }

    if (placement) {
      const reverted = undoPlacementStep(placement);
      if (reverted) {
        setPlacement(reverted.nextSession);
        setCalibrationDone(null);
      }
    }

    const last = undoStack[undoStack.length - 1];
    const ok = undoMatch(last.matchId);
    setUndoStack((stack) => stack.slice(0, -1));
    setDirectFinished(false);

    if (ok) {
      const freshState = useStore.getState();
      const restoredLeft = freshState.getItem(last.leftId);
      const restoredRight = freshState.getItem(last.rightId);
      if (restoredLeft && restoredRight) {
        setMatchup([restoredLeft, restoredRight]);
      } else {
        setMatchup(freshState.getRandomMatchup(id));
      }
      setBattleState("choosing");
      setResult(null);
      setPickedSide(null);
    }
  }, [undoStack, placement, undoMatch, id]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (showDirectPicker) return;
      const target = event.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "z") {
        event.preventDefault();
        handleUndo();
        return;
      }

      if (event.key === "Backspace") {
        event.preventDefault();
        handleUndo();
        return;
      }

      if (event.key === "Escape") {
        event.preventDefault();
        navigate(`/collection/${id}`);
        return;
      }

      if (
        calibrationDone ||
        directFinished ||
        !matchup ||
        battleState !== "choosing"
      ) {
        return;
      }

      if (event.key === "ArrowLeft" || event.key === "1") {
        event.preventDefault();
        pick(matchup[0].id, "left");
      } else if (event.key === "ArrowRight" || event.key === "2") {
        event.preventDefault();
        pick(matchup[1].id, "right");
      } else if (event.key === "ArrowDown") {
        event.preventDefault();
        pickDraw();
      } else if (event.key === " ") {
        if (target?.closest('button, [role="button"], a')) return;
        event.preventDefault();
        pickDraw();
      } else if (event.key.toLowerCase() === "s" && !placement && !isDirectDuel) {
        event.preventDefault();
        nextMatchup();
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    matchup,
    battleState,
    calibrationDone,
    directFinished,
    placement,
    isDirectDuel,
    pick,
    pickDraw,
    nextMatchup,
    handleUndo,
    navigate,
    id,
    showDirectPicker,
  ]);

  if (!collection)
    return <div className="empty-state">{t("collection.notFound")}</div>;

  if (calibrationDone && calibrateId) {
    const placedItem = useStore.getState().getItem(calibrateId);
    const tier = getEloTier(calibrationDone.elo);
    return (
      <div className="champion-stage" style={{ height: "100dvh" }}>
        <motion.div
          initial={{ opacity: 0, scale: 0.92, y: 16 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ type: "spring", stiffness: 240, damping: 22 }}
          className="champion-card"
        >
          <motion.div
            animate={{ scale: [1, 1.12, 1], opacity: [0.3, 0.55, 0.3] }}
            transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}
            className="champion-aura"
            style={{
              background: `radial-gradient(circle, ${tier.color}40 0%, transparent 70%)`,
            }}
          />
          <CheckCircle size={44} weight="fill" style={{ color: "#22c55e" }} />
          <div style={{ fontWeight: 900, fontSize: 22, letterSpacing: "-0.03em" }}>
            {t("calibrate.completeTitle")}
          </div>
          {placedItem && (
            <CoverImage
              item={placedItem}
              style={{
                width: 128,
                height: 184,
                objectFit: "cover",
                borderRadius: 12,
                border: `2px solid ${tier.color}`,
                boxShadow: `0 18px 46px -14px ${tier.color}65`,
              }}
              fallbackStyle={{
                width: 128,
                height: 184,
                borderRadius: 12,
                border: `2px solid ${tier.color}`,
              }}
            />
          )}
          <div className="muted" style={{ fontSize: 13 }}>
            {t("calibrate.completeDesc", {
              title: placedItem?.title ?? "",
              steps: calibrationDone.steps,
            })}
          </div>
          <div
            className="mono"
            style={{
              fontSize: 18,
              fontWeight: 900,
              color: tier.color,
            }}
          >
            {t("calibrate.newRank", {
              rank: calibrationDone.rank,
              elo: calibrationDone.elo,
            })}
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button
              className="btn btn-primary"
              onClick={() => navigate(`/collection/${id}`)}
            >
              <ArrowLeft size={14} />
              {t("calibrate.backToCollection")}
            </button>
          </div>
        </motion.div>
      </div>
    );
  }

  if (!matchup) {
    return (
      <div className="empty-state" style={{ height: "100dvh" }}>
        <div style={{ fontWeight: 700, fontSize: 15 }}>
          {t("battle.notEnoughTitle")}
        </div>
        <div style={{ fontSize: 12 }}>{t("battle.notEnoughDesc")}</div>
        <button
          className="btn btn-ghost"
          style={{ marginTop: 8 }}
          onClick={() => navigate(`/collection/${id}`)}
        >
          <ArrowLeft size={13} />
          {t("common.back")}
        </button>
      </div>
    );
  }

  const [rawLeft, rawRight] = matchup;
  const left = directFinished
    ? (collectionItems.find((i) => i.id === rawLeft.id) ?? rawLeft)
    : rawLeft;
  const right = directFinished
    ? (collectionItems.find((i) => i.id === rawRight.id) ?? rawRight)
    : rawRight;
  const maturityLabel = t(`maturity.${maturity.level}`);
  const placementTotalPeers = placement ? placement.sortedPeerIds.length : 0;
  const placementMid = placement ? getPlacementMidIndex(placement) : null;
  const rangeLeftPct =
    placement && placementTotalPeers > 0
      ? (placement.low / placementTotalPeers) * 100
      : 0;
  const rangeWidthPct =
    placement && placementTotalPeers > 0
      ? Math.max(
          8,
          ((Math.max(placement.high, placement.low) - placement.low + 1) /
            placementTotalPeers) *
            100,
        )
      : 100;

  return (
    <div
      style={{
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <div className="arena-header">
        <button
          className="btn btn-ghost btn-icon btn-sm"
          onClick={() => navigate(`/collection/${id}`)}
          aria-label={t("common.back")}
        >
          <ArrowLeft size={14} />
        </button>
        <div
          style={{
            flex: 1,
            minWidth: 0,
            display: "flex",
            alignItems: "center",
            gap: 10,
          }}
        >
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
          {placement ? (
            <span className="mode-banner">
              <Crosshair size={12} weight="bold" />
              {t("calibrate.badge")} ·{" "}
              {t("calibrate.step", {
                step: placement.step,
                total: placement.estimatedTotal,
              })}
            </span>
          ) : isDirectDuel ? (
            <span className="mode-banner">
              <Sword size={12} weight="bold" />
              {t("duel.badge")}
            </span>
          ) : (
            <span className="muted" style={{ fontSize: 11 }}>
              — {t("battle.mode")}
            </span>
          )}
        </div>

        {!placement && (
          <div className="maturity-pill" title={t("maturity.label")}>
            <span className="mono">{maturity.percentage}%</span>
            <div className="maturity-track">
              <div
                className={`maturity-fill ${maturity.level}`}
                style={{ width: `${maturity.percentage}%` }}
              />
            </div>
            <span className="muted">{maturityLabel}</span>
          </div>
        )}

        <div
          className="label"
          style={{
            fontSize: 9,
            color: directFinished ? "#22c55e" : undefined,
          }}
        >
          {directFinished
            ? t("duel.completed")
            : battleState === "choosing"
              ? t("battle.chooseWinner")
              : t("battle.updatingElo")}
        </div>
        <button
          className="btn btn-ghost btn-sm"
          onClick={handleUndo}
          disabled={undoStack.length === 0}
          title={`${t("battle.undo")} (Ctrl+Z)`}
        >
          <ArrowUUpLeft size={13} />
          {t("battle.undo")}
          {undoStack.length > 0 && (
            <span className="mono" style={{ fontSize: 10, opacity: 0.7 }}>
              ({undoStack.length})
            </span>
          )}
        </button>
        {!placement && !isDirectDuel && (
          <button className="btn btn-ghost btn-sm" onClick={nextMatchup}>
            <ArrowCounterClockwise size={13} />
            {t("battle.skip")}
          </button>
        )}
      </div>

      {/* Live Binary Search Range Bar when calibrating */}
      {placement && (
        <div className="calibration-bar">
          <span className="mono muted" style={{ fontSize: 10 }}>
            {t("calibrate.rangeLabel")}: #1
          </span>
          <div className="calibration-track">
            <motion.div
              className="calibration-window"
              animate={{
                left: `${rangeLeftPct}%`,
                width: `${Math.min(100 - rangeLeftPct, rangeWidthPct)}%`,
              }}
              transition={{ type: "spring", stiffness: 220, damping: 24 }}
            />
          </div>
          <span className="mono" style={{ fontSize: 11, color: "var(--accent)" }}>
            #{placement.low + 1}..#{Math.max(placement.low, placement.high) + 1}{" "}
            <span className="muted">/ #{placementTotalPeers + 1}</span>
          </span>
        </div>
      )}

      <div className="battle-layout" style={{ flex: 1, overflow: "hidden" }}>
        <ArenaCard
          item={left}
          opponentElo={right.elo}
          onPick={() => pick(left.id, "left")}
          disabled={battleState === "result"}
          won={pickedSide === "left" && battleState === "result"}
          lost={pickedSide === "right" && battleState === "result"}
          draw={pickedSide === "draw" && battleState === "result"}
          delta={
            result
              ? pickedSide === "draw"
                ? result.winnerDelta
                : pickedSide === "left"
                  ? result.winnerDelta
                  : -Math.abs(result.loserDelta)
              : undefined
          }
          topBadge={
            placement
              ? { label: t("calibrate.targetBadge"), accent: "#e8a045" }
              : undefined
          }
          shortcutHint="← / 1"
        />

        <ArenaVsDivider
          onDraw={pickDraw}
          disabled={battleState === "result"}
          ariaLabel={t("battle.drawAria")}
        />

        <ArenaCard
          item={right}
          opponentElo={left.elo}
          onPick={() => pick(right.id, "right")}
          disabled={battleState === "result"}
          won={pickedSide === "right" && battleState === "result"}
          lost={pickedSide === "left" && battleState === "result"}
          draw={pickedSide === "draw" && battleState === "result"}
          delta={
            result
              ? pickedSide === "draw"
                ? result.loserDelta
                : pickedSide === "right"
                  ? result.winnerDelta
                  : -Math.abs(result.loserDelta)
              : undefined
          }
          topBadge={
            placement && placementMid !== null
              ? {
                  label: t("calibrate.benchmarkBadge", {
                    rank: placementMid + 1,
                  }),
                  accent: "#4a9eff",
                }
              : undefined
          }
          shortcutHint="→ / 2"
        />
      </div>

      <AnimatePresence mode="wait">
        {directFinished ? (
          <motion.div
            key="direct-done"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="battle-hints"
          >
            <button className="btn btn-primary btn-sm" onClick={rematchDirect}>
              <ArrowCounterClockwise size={13} weight="bold" />
              {t("duel.rematch")}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => setShowDirectPicker(true)}
            >
              <Sword size={13} weight="bold" />
              {t("duel.another")}
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => navigate(`/collection/${id}`)}
            >
              <ArrowLeft size={13} />
              {t("calibrate.backToCollection")}
            </button>
          </motion.div>
        ) : battleState === "choosing" ? (
          <motion.div
            key="instruction"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="battle-hints"
          >
            <span>
              <kbd className="kbd">←</kbd> / <kbd className="kbd">1</kbd>{" "}
              {t("battle.hintLeft")}
            </span>
            <span>
              <kbd className="kbd">Space</kbd> {t("battle.hintDraw")}
            </span>
            <span>
              <kbd className="kbd">→</kbd> / <kbd className="kbd">2</kbd>{" "}
              {t("battle.hintRight")}
            </span>
            {!placement && !isDirectDuel && (
              <span>
                <kbd className="kbd">S</kbd> {t("battle.hintSkip")}
              </span>
            )}
            <span>
              <kbd className="kbd">Ctrl+Z</kbd> {t("battle.hintUndo")}
            </span>
          </motion.div>
        ) : (
          battleState === "result" &&
          result && (
            <motion.div
              key="result"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              style={{
                textAlign: "center",
                padding: "12px 10px",
                borderTop: "1px solid var(--border)",
                fontSize: 11,
                color: "var(--text-secondary)",
              }}
            >
              {pickedSide === "draw" ? (
                <span className="muted">{t("battle.drawStatus")}</span>
              ) : (
                <>
                  <span
                    style={{
                      color: "#22c55e",
                      fontWeight: 700,
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    {result.winner.title}
                  </span>
                  <span className="muted"> {t("battle.wonStatus")}</span>
                </>
              )}
            </motion.div>
          )
        )}
      </AnimatePresence>

      <AnimatePresence>
        {showDirectPicker && (
          <DirectDuelModal
            items={collectionItems}
            onClose={() => setShowDirectPicker(false)}
            onStart={(leftId, rightId) => {
              setShowDirectPicker(false);
              navigate(
                `/collection/${id}/battle?left=${encodeURIComponent(leftId)}&right=${encodeURIComponent(rightId)}`,
              );
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
