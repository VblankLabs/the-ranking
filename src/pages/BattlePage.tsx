import { useState, useCallback, useEffect, useRef } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  motion,
  AnimatePresence,
  useMotionValue,
  useTransform,
  useSpring,
} from "framer-motion";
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
import {
  getEloTier,
  getRankingMaturity,
  getTotalMatches,
  getWinProbability,
} from "../lib/elo";
import {
  advancePlacement,
  computeCalibratedElo,
  createPlacementSession,
  getPlacementOpponentId,
  undoPlacementStep,
  type PlacementSession,
} from "../lib/placement";
import { useCoverSrc } from "../lib/api/covers";
import { useTranslation } from "../lib/i18n";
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

function VsSeparator({
  onDraw,
  disabled,
  ariaLabel,
}: {
  onDraw: () => void;
  disabled: boolean;
  ariaLabel: string;
}) {
  return (
    <div className="vs-orb">
      <motion.div
        animate={{ opacity: [0.3, 1, 0.3] }}
        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
        style={{
          width: 2,
          flex: 1,
          background:
            "linear-gradient(to bottom, transparent, var(--border-accent), transparent)",
        }}
      />
      <motion.button
        type="button"
        aria-label={ariaLabel}
        disabled={disabled}
        onClick={!disabled ? onDraw : undefined}
        whileHover={
          !disabled
            ? {
                scale: 1.25,
                backgroundColor: "#3b82f6",
                color: "#fff",
                borderColor: "#60a5fa",
                zIndex: 50,
                rotate: 0,
              }
            : {}
        }
        animate={{ scale: [1, 1.08, 1], rotate: 180 }}
        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
        style={{
          fontFamily: "var(--font-mono)",
          fontSize: 12,
          fontWeight: 800,
          letterSpacing: "0.2em",
          color: "var(--text-muted)",
          border: "1px solid var(--border-accent)",
          backgroundColor: "transparent",
          borderRadius: 4,
          padding: "16px 8px",
          writingMode: "vertical-rl",
          cursor: disabled ? "default" : "pointer",
          zIndex: 40,
        }}
      >
        VS
      </motion.button>
      <motion.div
        animate={{ opacity: [0.3, 1, 0.3] }}
        transition={{
          duration: 2,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 1,
        }}
        style={{
          width: 2,
          flex: 1,
          background:
            "linear-gradient(to bottom, transparent, var(--border-accent), transparent)",
        }}
      />
    </div>
  );
}

function BattleItemCard({
  item,
  onPick,
  opponentElo,
  disabled,
  won,
  lost,
  draw,
  delta,
}: {
  item: MediaItem;
  side: "left" | "right";
  onPick: () => void;
  opponentElo: number;
  disabled: boolean;
  won: boolean;
  lost: boolean;
  draw: boolean;
  delta?: number;
}) {
  const { t } = useTranslation();
  const coverSrc = useCoverSrc(item);
  const mouseX = useMotionValue(0);
  const mouseY = useMotionValue(0);
  const rotateX = useTransform(mouseY, [-100, 100], [8, -8]);
  const rotateY = useTransform(mouseX, [-100, 100], [-8, 8]);
  const springRotX = useSpring(rotateX, { stiffness: 150, damping: 20 });
  const springRotY = useSpring(rotateY, { stiffness: 150, damping: 20 });

  const tier = getEloTier(item.elo);
  const prob = getWinProbability(item.elo, opponentElo);

  const shineX = useTransform(mouseX, [-200, 200], [100, -100]);
  const shineY = useTransform(mouseY, [-200, 200], [100, -100]);

  return (
    <div
      style={{
        flex: 1,
        position: "relative",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
      <motion.div
        role="button"
        tabIndex={disabled ? -1 : 0}
        aria-disabled={disabled}
        aria-label={t("battle.pickAria", { title: item.title })}
        style={{
          flex: 1,
          position: "relative",
          perspective: 1200,
          cursor: disabled ? "default" : "pointer",
        }}
        onMouseMove={(e) => {
          if (disabled) return;
          const rect = e.currentTarget.getBoundingClientRect();
          const x = e.clientX - rect.left - rect.width / 2;
          const y = e.clientY - rect.top - rect.height / 2;
          mouseX.set(x);
          mouseY.set(y);
        }}
        onMouseLeave={() => {
          mouseX.set(0);
          mouseY.set(0);
        }}
        onClick={!disabled ? onPick : undefined}
        onKeyDown={(event) => {
          if (!disabled && (event.key === "Enter" || event.key === " ")) {
            event.preventDefault();
            event.stopPropagation();
            onPick();
          }
        }}
        whileHover={!disabled ? { scale: 1.015, zIndex: 10 } : {}}
        animate={
          won
            ? { scale: 1.04, zIndex: 10 }
            : draw
              ? { scale: 1.02, opacity: 1, filter: "blur(0px)", zIndex: 5 }
              : lost
                ? { scale: 0.92, opacity: 0.3, filter: "blur(2px)" }
                : { scale: 1, opacity: 1, filter: "blur(0px)", zIndex: 1 }
        }
        transition={{ type: "spring", stiffness: 350, damping: 25 }}
      >
        <motion.div
          style={{
            height: "100%",
            rotateX: springRotX,
            rotateY: springRotY,
            transformStyle: "preserve-3d",
            position: "relative",
            borderRadius: 16,
            overflow: "hidden",
            background: "var(--surface)",
            boxShadow: won
              ? `0 20px 60px -15px ${tier.color}60`
              : "0 10px 40px -20px rgba(0,0,0,0.8)",
          }}
        >
          {coverSrc && (
            <div style={{ position: "absolute", inset: 0, overflow: "hidden" }}>
              <motion.img
                src={coverSrc}
                alt={item.title}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  opacity: lost ? 0.2 : 0.65,
                  filter: lost ? "grayscale(1)" : "none",
                  transform: "scale(1.05)",
                }}
                animate={{ opacity: lost ? 0.15 : 0.65 }}
              />
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: lost
                    ? "linear-gradient(to top, rgba(6,6,10,0.98) 0%, rgba(6,6,10,0.9) 100%)"
                    : draw
                      ? "linear-gradient(to top, rgba(6,6,10,0.98) 0%, rgba(6,6,10,0.6) 40%, rgba(6,6,10,0.1) 80%)"
                      : "linear-gradient(to top, rgba(6,6,10,0.98) 0%, rgba(6,6,10,0.4) 40%, rgba(6,6,10,0) 80%)",
                }}
              />
            </div>
          )}

          {!disabled && (
            <motion.div
              style={{
                position: "absolute",
                inset: 0,
                opacity: 0.6,
                mixBlendMode: "color-dodge",
                pointerEvents: "none",
                background:
                  "radial-gradient(circle 400px at center, rgba(255,255,255,0.2) 0%, transparent 60%)",
                x: shineX,
                y: shineY,
              }}
            />
          )}

          <AnimatePresence>
            {won && (
              <motion.div
                initial={{ opacity: 0.8 }}
                animate={{ opacity: 0 }}
                transition={{ duration: 0.6, ease: "easeOut" }}
                style={{
                  position: "absolute",
                  inset: 0,
                  background: "white",
                  pointerEvents: "none",
                  mixBlendMode: "overlay",
                }}
              />
            )}
          </AnimatePresence>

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
            <div style={{ marginBottom: 16 }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  marginBottom: 4,
                  color: coverSrc ? "rgba(240,240,246,0.7)" : "var(--text-secondary)",
                }}
              >
                {item.metadata?.year ?? ""}
              </div>
              <div
                style={{
                  fontSize: 28,
                  fontWeight: 800,
                  letterSpacing: "-0.04em",
                  lineHeight: 1.1,
                  color: won || draw ? tier.color : coverSrc ? "#f0f0f6" : "var(--text-primary)",
                }}
              >
                {item.title}
              </div>
            </div>

            <div
              style={{
                display: "flex",
                gap: 20,
                borderTop: "1px solid rgba(255,255,255,0.12)",
                paddingTop: 14,
              }}
            >
              <div>
                <div className="stat-label">ELO</div>
                <div
                  className="stat-value mono"
                  style={{ color: tier.color, fontSize: 24 }}
                >
                  {item.elo}
                </div>
              </div>
              <div>
                <div className="stat-label">Tier</div>
                <div className="stat-value mono" style={{ color: tier.color }}>
                  {tier.label}
                </div>
              </div>
              <div>
                <div className="stat-label">{t("battle.winProb")}</div>
                <div className="stat-value mono" style={{ fontSize: 16 }}>
                  {prob}%
                </div>
              </div>
              <div>
                <div className="stat-label">W-D-L</div>
                <div className="stat-value mono" style={{ fontSize: 16 }}>
                  {item.wins}-{item.draws || 0}-{item.losses}
                </div>
              </div>
              <div>
                <div className="stat-label">{t("item.matches")}</div>
                <div className="stat-value mono" style={{ fontSize: 16 }}>
                  {getTotalMatches(item)}
                </div>
              </div>
            </div>

            <div style={{ marginTop: 10 }}>
              <div className="prob-bar">
                <motion.div
                  className="prob-fill"
                  initial={{ width: 0 }}
                  animate={{ width: `${prob}%` }}
                  transition={{
                    delay: 0.3,
                    duration: 0.8,
                    ease: [0.16, 1, 0.3, 1],
                  }}
                  style={{ background: tier.color }}
                />
              </div>
            </div>
          </div>

          <AnimatePresence>
            {(won || draw) && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                style={{
                  position: "absolute",
                  inset: 0,
                  border: `2px solid ${draw ? "var(--text-secondary)" : tier.color}`,
                  borderRadius: 0,
                  pointerEvents: "none",
                  boxShadow: draw ? "none" : `inset 0 0 60px ${tier.color}20`,
                }}
              />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {delta !== undefined && (
              <motion.div
                key="delta"
                initial={{ opacity: 0, y: 0 }}
                animate={{ opacity: [0, 1, 1, 0], y: won ? -60 : 60 }}
                transition={{ duration: 0.7, ease: "easeOut" }}
                style={{
                  position: "absolute",
                  top: "50%",
                  left: "50%",
                  transform: "translate(-50%, -50%)",
                  fontFamily: "var(--font-mono)",
                  fontSize: 32,
                  fontWeight: 900,
                  color: won || (draw && delta > 0) ? "#22c55e" : "#f43f5e",
                  textShadow:
                    won || (draw && delta > 0)
                      ? "0 0 30px #22c55e60"
                      : "0 0 30px #f43f5e60",
                  pointerEvents: "none",
                  zIndex: 20,
                }}
              >
                {delta > 0 ? `+${delta}` : delta < 0 ? `-${Math.abs(delta)}` : "0"}
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </motion.div>
    </div>
  );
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
    return createPlacementSession(calibrateId, useStore.getState().getItemsByCollection(id));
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

      if (calibrationDone || directFinished || !matchup || battleState !== "choosing") {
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
  ]);

  if (!collection)
    return <div className="empty-state">{t("collection.notFound")}</div>;

  if (calibrationDone && calibrateId) {
    const placedItem = useStore.getState().getItem(calibrateId);
    return (
      <div className="empty-state" style={{ height: "100dvh", gap: 14 }}>
        <CheckCircle size={42} weight="fill" style={{ color: "#22c55e" }} />
        <div style={{ fontWeight: 800, fontSize: 20 }}>
          {t("calibrate.completeTitle")}
        </div>
        {placedItem && (
          <CoverImage
            item={placedItem}
            style={{
              width: 112,
              height: 162,
              objectFit: "cover",
              borderRadius: 10,
              border: "1px solid var(--border-accent)",
            }}
            fallbackStyle={{
              width: 112,
              height: 162,
              borderRadius: 10,
              border: "1px solid var(--border)",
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
            fontSize: 16,
            fontWeight: 800,
            color: "var(--accent)",
          }}
        >
          {t("calibrate.newRank", {
            rank: calibrationDone.rank,
            elo: calibrationDone.elo,
          })}
        </div>
        <button
          className="btn btn-primary"
          onClick={() => navigate(`/collection/${id}`)}
        >
          <ArrowLeft size={14} />
          {t("calibrate.backToCollection")}
        </button>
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

  const [left, right] = matchup;
  const maturityLabel = t(`maturity.${maturity.level}`);

  return (
    <div
      style={{
        height: "100dvh",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
      }}
    >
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
        <div style={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 10 }}>
          <span style={{ fontWeight: 700, fontSize: 13 }}>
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

        <div className="label" style={{ fontSize: 9 }}>
          {battleState === "choosing"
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

      <div className="battle-layout" style={{ flex: 1, overflow: "hidden" }}>
        <BattleItemCard
          item={left}
          side="left"
          onPick={() => pick(left.id, "left")}
          opponentElo={right.elo}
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
        />

        <VsSeparator
          onDraw={pickDraw}
          disabled={battleState === "result"}
          ariaLabel={t("battle.drawAria")}
        />

        <BattleItemCard
          item={right}
          side="right"
          onPick={() => pick(right.id, "right")}
          opponentElo={left.elo}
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
            <button
              className="btn btn-primary btn-sm"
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
