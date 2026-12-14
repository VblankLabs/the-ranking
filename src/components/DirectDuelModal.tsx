import { useState } from "react";
import { MagnifyingGlass, Sword, X } from "@phosphor-icons/react";
import type { MediaItem } from "../types";
import { getEloTier } from "../lib/elo";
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

  const canStart = Boolean(leftId && rightId && leftId !== rightId);

  return (
    <ModalShell labelledBy="direct-duel-title" onClose={onClose}>
      <div className="modal-header">
        <div id="direct-duel-title" style={{ fontSize: 15, fontWeight: 700 }}>
          {t("duel.title")}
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
