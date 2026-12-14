import {
  motion,
  AnimatePresence,
  useMotionValue,
  useTransform,
  useSpring,
} from "framer-motion";
import type { MediaItem } from "../types";
import { getEloTier, getTotalMatches, getWinProbability } from "../lib/elo";
import { useCoverSrc } from "../lib/api/covers";
import { useTranslation } from "../lib/i18n";

export function ArenaVsDivider({
  onDraw,
  disabled,
  ariaLabel,
  interactive = true,
}: {
  onDraw?: () => void;
  disabled: boolean;
  ariaLabel?: string;
  interactive?: boolean;
}) {
  const canClick = interactive && Boolean(onDraw) && !disabled;

  return (
    <div className="vs-orb">
      <motion.div
        animate={{ opacity: [0.25, 0.9, 0.25] }}
        transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
        className="vs-line"
      />
      {interactive && onDraw ? (
        <motion.button
          type="button"
          aria-label={ariaLabel}
          disabled={disabled}
          onClick={canClick ? onDraw : undefined}
          whileHover={
            canClick
              ? {
                  scale: 1.14,
                  backgroundColor: "#3b82f6",
                  color: "#fff",
                  borderColor: "#60a5fa",
                  boxShadow: "0 0 22px rgba(59, 130, 246, 0.55)",
                  zIndex: 50,
                }
              : {}
          }
          animate={{ scale: [1, 1.06, 1] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          className="vs-badge-btn"
          style={{ cursor: canClick ? "pointer" : "default" }}
        >
          VS
        </motion.button>
      ) : (
        <motion.div
          animate={{ scale: [1, 1.06, 1] }}
          transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          className="vs-badge-static"
        >
          VS
        </motion.div>
      )}
      <motion.div
        animate={{ opacity: [0.25, 0.9, 0.25] }}
        transition={{
          duration: 2,
          repeat: Infinity,
          ease: "easeInOut",
          delay: 1,
        }}
        className="vs-line"
      />
    </div>
  );
}

export interface ArenaCardProps {
  item: MediaItem;
  opponentElo: number;
  onPick: () => void;
  disabled: boolean;
  won: boolean;
  lost: boolean;
  draw?: boolean;
  delta?: number;
  topBadge?: { label: string; accent?: string };
  shortcutHint?: string;
}

export function ArenaCard({
  item,
  opponentElo,
  onPick,
  disabled,
  won,
  lost,
  draw = false,
  delta,
  topBadge,
  shortcutHint,
}: ArenaCardProps) {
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
        minWidth: 0,
        minHeight: 0,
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
          minHeight: 0,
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
            ? { scale: 1.035, zIndex: 10 }
            : draw
              ? { scale: 1.015, opacity: 1, filter: "blur(0px)", zIndex: 5 }
              : lost
                ? { scale: 0.94, opacity: 0.45, filter: "blur(1.2px)" }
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
            border: "1px solid var(--border-accent)",
            boxShadow: won
              ? `0 20px 60px -15px ${tier.color}65`
              : "0 10px 40px -20px rgba(0,0,0,0.75)",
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
                  opacity: lost ? 0.32 : 0.68,
                  filter: lost ? "grayscale(0.85)" : "none",
                  transform: "scale(1.05)",
                }}
                animate={{ opacity: lost ? 0.28 : 0.68 }}
              />
              <div
                style={{
                  position: "absolute",
                  inset: 0,
                  background: lost
                    ? "linear-gradient(to top, rgba(6,6,10,0.98) 0%, rgba(6,6,10,0.9) 100%)"
                    : draw
                      ? "linear-gradient(to top, rgba(6,6,10,0.98) 0%, rgba(6,6,10,0.6) 40%, rgba(6,6,10,0.12) 80%)"
                      : "linear-gradient(to top, rgba(6,6,10,0.98) 0%, rgba(6,6,10,0.45) 42%, rgba(6,6,10,0.08) 82%)",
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

          {/* Top overlay badges (Shortcut + Mode role) */}
          {(topBadge || shortcutHint) && (
            <div className="arena-card-top">
              {topBadge ? (
                <span
                  className="arena-role-badge"
                  style={
                    topBadge.accent
                      ? {
                          color: topBadge.accent,
                          borderColor: `${topBadge.accent}55`,
                          background: "rgba(6,6,10,0.72)",
                        }
                      : undefined
                  }
                >
                  {topBadge.label}
                </span>
              ) : (
                <span />
              )}
              {shortcutHint && <kbd className="kbd">{shortcutHint}</kbd>}
            </div>
          )}

          <AnimatePresence>
            {won && (
              <motion.div
                initial={{ opacity: 0.85 }}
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
            className={`arena-card-content ${coverSrc ? "has-cover" : ""}`}
            style={{
              position: "absolute",
              inset: 0,
              display: "flex",
              flexDirection: "column",
              justifyContent: "flex-end",
              padding: "clamp(16px, 2.2vw, 24px) clamp(16px, 2.4vw, 28px)",
              color: coverSrc ? "#f4f5f9" : "var(--text-primary)",
            }}
          >
            <div style={{ marginBottom: 12 }}>
              <div
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                  marginBottom: 4,
                  color: coverSrc
                    ? "rgba(244,245,249,0.72)"
                    : "var(--text-secondary)",
                }}
              >
                {item.metadata?.year ?? ""}
              </div>
              <div
                style={{
                  fontSize: "clamp(18px, 2.4vw, 28px)",
                  fontWeight: 800,
                  letterSpacing: "-0.04em",
                  lineHeight: 1.1,
                  color:
                    won || draw
                      ? tier.color
                      : coverSrc
                        ? "#f4f5f9"
                        : "var(--text-primary)",
                }}
              >
                {item.title}
              </div>
            </div>

            <div
              className="arena-stats-grid"
              style={{
                borderTop: coverSrc
                  ? "1px solid rgba(255,255,255,0.16)"
                  : "1px solid var(--border)",
              }}
            >
              <div>
                <div className="stat-label">ELO</div>
                <div
                  className="stat-value mono arena-stat-elo"
                  style={{ color: tier.color }}
                >
                  {item.elo}
                </div>
              </div>
              <div>
                <div className="stat-label">Tier</div>
                <div
                  className="stat-value mono arena-stat-tier"
                  style={{ color: tier.color }}
                >
                  {tier.label}
                </div>
              </div>
              <div>
                <div className="stat-label">{t("battle.winProb")}</div>
                <div className="stat-value mono arena-stat-num">{prob}%</div>
              </div>
              <div>
                <div className="stat-label">W-D-L</div>
                <div className="stat-value mono arena-stat-num">
                  {item.wins}-{item.draws || 0}-{item.losses}
                </div>
              </div>
              <div>
                <div className="stat-label">{t("item.matches")}</div>
                <div className="stat-value mono arena-stat-num">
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
                    delay: 0.2,
                    duration: 0.7,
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
                  borderRadius: 16,
                  pointerEvents: "none",
                  boxShadow: draw ? "none" : `inset 0 0 60px ${tier.color}25`,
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
                  fontSize: 34,
                  fontWeight: 900,
                  color: won || (draw && delta > 0) ? "#22c55e" : "#f43f5e",
                  textShadow:
                    won || (draw && delta > 0)
                      ? "0 0 30px #22c55e70"
                      : "0 0 30px #f43f5e70",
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
