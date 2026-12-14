import { useState } from "react";
import { motion } from "framer-motion";
import {
  ArrowsLeftRight,
  MagnifyingGlass,
  Shuffle,
  Sword,
  X,
} from "@phosphor-icons/react";
import type { MediaItem } from "../types";
import { getEloTier, getWinProbability } from "../lib/elo";
import { useTranslation } from "../lib/i18n";
import { CoverImage } from "./CoverImage";
import { ModalShell } from "./ModalShell";

interface Props {
  items: MediaItem[];
  onStart: (leftId: string, rightId: string) => void;
  onClose: () => void;
}

export function DirectDuelModal({ items, onStart, onClose }: Props) {
  const { t } = useTranslation();
  const [query, setQuery] = useState("");
  const [leftId, setLeftId] = useState<string>(items[0]?.id ?? "");
  const [rightId, setRightId] = useState<string>(items[1]?.id ?? "");

  const normalized = query.trim().toLowerCase();
  const filtered = normalized
    ? items.filter((item) => item.title.toLowerCase().includes(normalized))
    : items;

  const leftItem = items.find((item) => item.id === leftId);
  const rightItem = items.find((item) => item.id === rightId);
  const canStart = Boolean(leftItem && rightItem && leftId !== rightId);

  function handleSwap() {
    setLeftId(rightId);
    setRightId(leftId);
  }

  function handleRandomPair() {
    if (items.length < 2) return;
    const firstIdx = Math.floor(Math.random() * items.length);
    let secondIdx = Math.floor(Math.random() * (items.length - 1));
    if (secondIdx >= firstIdx) secondIdx += 1;
    setLeftId(items[firstIdx].id);
    setRightId(items[secondIdx].id);
  }

  const leftProb =
    leftItem && rightItem
      ? getWinProbability(leftItem.elo, rightItem.elo)
      : 50;

  return (
    <ModalShell labelledBy="direct-duel-title" onClose={onClose}>
      <div className="modal-header">
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Sword size={16} weight="bold" style={{ color: "var(--accent)" }} />
          <div id="direct-duel-title" style={{ fontSize: 15, fontWeight: 700 }}>
            {t("duel.title")}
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

      <div className="modal-body">
        {/* Live Matchup Preview Banner */}
        {leftItem && rightItem && (
          <motion.div
            layout
            className="duel-preview-banner"
          >
            <div className="duel-preview-side">
              <CoverImage
                item={leftItem}
                style={{
                  width: 34,
                  height: 48,
                  objectFit: "cover",
                  borderRadius: 5,
                  flexShrink: 0,
                  border: "1px solid var(--border-accent)",
                }}
                fallbackStyle={{
                  width: 34,
                  height: 48,
                  borderRadius: 5,
                  flexShrink: 0,
                }}
                placeholderSize={12}
              />
              <div style={{ minWidth: 0 }}>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: 12,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {leftItem.title}
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: 10,
                    color: getEloTier(leftItem.elo).color,
                  }}
                >
                  {leftItem.elo} · {leftProb}%
                </div>
              </div>
            </div>

            <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4 }}>
              <span
                className="mono"
                style={{ fontSize: 10, fontWeight: 900, color: "var(--accent)" }}
              >
                VS
              </span>
              <div style={{ display: "flex", gap: 4 }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={handleSwap}
                  title={t("duel.swap")}
                  aria-label={t("duel.swap")}
                >
                  <ArrowsLeftRight size={12} />
                </button>
                <button
                  type="button"
                  className="btn btn-ghost btn-icon btn-sm"
                  onClick={handleRandomPair}
                  title={t("duel.random")}
                  aria-label={t("duel.random")}
                >
                  <Shuffle size={12} />
                </button>
              </div>
            </div>

            <div className="duel-preview-side right">
              <div style={{ minWidth: 0, textAlign: "right" }}>
                <div
                  style={{
                    fontWeight: 700,
                    fontSize: 12,
                    overflow: "hidden",
                    textOverflow: "ellipsis",
                    whiteSpace: "nowrap",
                  }}
                >
                  {rightItem.title}
                </div>
                <div
                  className="mono"
                  style={{
                    fontSize: 10,
                    color: getEloTier(rightItem.elo).color,
                  }}
                >
                  {100 - leftProb}% · {rightItem.elo}
                </div>
              </div>
              <CoverImage
                item={rightItem}
                style={{
                  width: 34,
                  height: 48,
                  objectFit: "cover",
                  borderRadius: 5,
                  flexShrink: 0,
                  border: "1px solid var(--border-accent)",
                }}
                fallbackStyle={{
                  width: 34,
                  height: 48,
                  borderRadius: 5,
                  flexShrink: 0,
                }}
                placeholderSize={12}
              />
            </div>
          </motion.div>
        )}

        <div className="input-group" style={{ marginBottom: 12 }}>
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
              className="input"
              style={{ paddingLeft: 30 }}
              placeholder={t("duel.searchPlaceholder")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
        </div>

        <div className="duel-picker-grid">
          <div>
            <div className="input-label" style={{ marginBottom: 6 }}>
              {t("duel.pickA")}
            </div>
            <div className="duel-picker-list">
              {filtered.map((item) => {
                const tier = getEloTier(item.elo);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`duel-picker-row ${leftId === item.id ? "selected" : ""}`}
                    disabled={rightId === item.id}
                    onClick={() => setLeftId(item.id)}
                  >
                    <CoverImage
                      item={item}
                      style={{
                        width: 24,
                        height: 34,
                        objectFit: "cover",
                        borderRadius: 3,
                        flexShrink: 0,
                      }}
                      fallbackStyle={{
                        width: 24,
                        height: 34,
                        borderRadius: 3,
                        flexShrink: 0,
                      }}
                      placeholderSize={11}
                    />
                    <span
                      style={{
                        flex: 1,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {item.title}
                    </span>
                    <span
                      className="mono"
                      style={{ fontSize: 10, color: tier.color }}
                    >
                      {item.elo}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="input-label" style={{ marginBottom: 6 }}>
              {t("duel.pickB")}
            </div>
            <div className="duel-picker-list">
              {filtered.map((item) => {
                const tier = getEloTier(item.elo);
                return (
                  <button
                    key={item.id}
                    type="button"
                    className={`duel-picker-row ${rightId === item.id ? "selected" : ""}`}
                    disabled={leftId === item.id}
                    onClick={() => setRightId(item.id)}
                  >
                    <CoverImage
                      item={item}
                      style={{
                        width: 24,
                        height: 34,
                        objectFit: "cover",
                        borderRadius: 3,
                        flexShrink: 0,
                      }}
                      fallbackStyle={{
                        width: 24,
                        height: 34,
                        borderRadius: 3,
                        flexShrink: 0,
                      }}
                      placeholderSize={11}
                    />
                    <span
                      style={{
                        flex: 1,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {item.title}
                    </span>
                    <span
                      className="mono"
                      style={{ fontSize: 10, color: tier.color }}
                    >
                      {item.elo}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      <div className="modal-footer">
        <button className="btn btn-ghost" onClick={onClose}>
          {t("common.cancel")}
        </button>
        <button
          className="btn btn-primary"
          disabled={!canStart}
          onClick={() => canStart && onStart(leftId, rightId)}
        >
          <Sword size={14} weight="bold" />
          {t("duel.start")}
        </button>
      </div>
    </ModalShell>
  );
}
