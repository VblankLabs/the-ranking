import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Plus, Sword, Trash, CaretRight } from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import { MediaTypeBadge } from "../components/MediaTypeBadge";
import { CreateCollectionModal } from "../components/CreateCollectionModal";
import { CoverImage } from "../components/CoverImage";
import { MEDIA_TYPE_CONFIG } from "../types";
import { useTranslation } from "../lib/i18n";

export function CollectionsPage() {
  const [showCreate, setShowCreate] = useState(false);
  const { collections, items, deleteCollection } = useStore();
  const navigate = useNavigate();
  const { t } = useTranslation();

  const getTopItems = (collectionId: string) =>
    items
      .filter((i) => i.collectionId === collectionId)
      .sort((a, b) => b.elo - a.elo)
      .slice(0, 3);

  const getItemCount = (collectionId: string) =>
    items.filter((i) => i.collectionId === collectionId).length;

  return (
    <div style={{ height: "100%", display: "flex", flexDirection: "column" }}>
      <div className="page-header">
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
          }}
        >
          <div>
            <div
              style={{
                fontSize: 20,
                fontWeight: 800,
                letterSpacing: "-0.03em",
              }}
            >
              {t("collections.title")}
            </div>
            <div className="muted" style={{ fontSize: 11, marginTop: 2 }}>
              {t("collections.summary", {
                collections: collections.length,
                items: items.length,
              })}
            </div>
          </div>
          <button
            className="btn btn-primary"
            onClick={() => setShowCreate(true)}
          >
            <Plus size={14} weight="bold" />
            {t("collections.new")}
          </button>
        </div>
      </div>

      <div className="overflow-scroll" style={{ flex: 1 }}>
        {collections.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">
              <svg width="48" height="48" viewBox="0 0 48 48" fill="none">
                <rect
                  x="8"
                  y="12"
                  width="32"
                  height="24"
                  rx="3"
                  stroke="currentColor"
                  strokeWidth="2"
                />
                <path
                  d="M16 20h16M16 26h10"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                />
              </svg>
            </div>
            <div style={{ fontWeight: 700, fontSize: 15 }}>
              {t("collections.emptyTitle")}
            </div>
            <div style={{ fontSize: 12 }}>{t("collections.emptyDesc")}</div>
            <button
              className="btn btn-primary"
              style={{ marginTop: 8 }}
              onClick={() => setShowCreate(true)}
            >
              <Plus size={14} weight="bold" />
              {t("collections.create")}
            </button>
          </div>
        ) : (
          <div style={{ padding: "1px 0" }}>
            <AnimatePresence>
              {collections.map((col, i) => {
                const count = getItemCount(col.id);
                const top = getTopItems(col.id);
                const config = MEDIA_TYPE_CONFIG[col.mediaType];
                return (
                  <motion.div
                    role="link"
                    tabIndex={0}
                    aria-label={t("collections.openAria", { name: col.name })}
                    key={col.id}
                    initial={{ opacity: 0, x: -20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -20 }}
                    transition={{
                      delay: Math.min(i * 0.05, 0.35),
                      type: "spring",
                      stiffness: 200,
                      damping: 22,
                    }}
                    style={{
                      display: "grid",
                      gridTemplateColumns: "4px 1fr",
                      borderBottom: "1px solid var(--border)",
                      cursor: "pointer",
                    }}
                    onClick={() => navigate(`/collection/${col.id}`)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter") navigate(`/collection/${col.id}`);
                    }}
                  >
                    <div style={{ background: config.color, opacity: 0.8 }} />
                    <div
                      style={{
                        padding: "16px 20px",
                        display: "flex",
                        alignItems: "center",
                        gap: 16,
                        transition: "background 0.12s",
                      }}
                      onMouseEnter={(e) =>
                        (e.currentTarget.style.background = "var(--surface)")
                      }
                      onMouseLeave={(e) =>
                        (e.currentTarget.style.background = "")
                      }
                    >
                      <div style={{ display: "flex", gap: 3, flexShrink: 0 }}>
                        {top.length > 0 ? (
                          top.map((item, j) => (
                            <div
                              key={item.id}
                              style={{
                                width: 40,
                                height: 56,
                                borderRadius: 4,
                                overflow: "hidden",
                                border: "1px solid var(--border)",
                                marginLeft: j > 0 ? -16 : 0,
                                zIndex: top.length - j,
                                position: "relative",
                                flexShrink: 0,
                                background: "var(--surface-2)",
                              }}
                            >
                              <CoverImage
                                item={item}
                                style={{
                                  width: "100%",
                                  height: "100%",
                                  objectFit: "cover",
                                }}
                                fallbackStyle={{
                                  width: "100%",
                                  height: "100%",
                                }}
                                placeholderSize={13}
                              />
                            </div>
                          ))
                        ) : (
                          <div
                            style={{
                              width: 40,
                              height: 56,
                              borderRadius: 4,
                              background: "var(--surface-2)",
                              border: "1px solid var(--border)",
                            }}
                          />
                        )}
                      </div>

                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: 8,
                            marginBottom: 4,
                          }}
                        >
                          <span
                            style={{
                              fontWeight: 700,
                              fontSize: 15,
                              letterSpacing: "-0.02em",
                            }}
                          >
                            {col.name}
                          </span>
                          <MediaTypeBadge type={col.mediaType} size="sm" />
                        </div>
                        {col.description && (
                          <div
                            className="muted"
                            style={{
                              fontSize: 11,
                              marginBottom: 4,
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {col.description}
                          </div>
                        )}
                        <div
                          style={{
                            display: "flex",
                            gap: 12,
                            alignItems: "center",
                          }}
                        >
                          <span className="mono muted" style={{ fontSize: 11 }}>
                            {count} {t("common.items")}
                          </span>
                          {count >= 2 && (
                            <button
                              className="btn btn-ghost btn-sm"
                              style={{ fontSize: 11, padding: "2px 8px" }}
                              onClick={(e) => {
                                e.stopPropagation();
                                navigate(`/collection/${col.id}/battle`);
                              }}
                            >
                              <Sword
                                size={11}
                                weight="bold"
                                style={{ color: "#4a9eff" }}
                              />
                              {t("collections.battle")}
                            </button>
                          )}
                        </div>
                      </div>

                      <div
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: 8,
                        }}
                      >
                        <button
                          aria-label={t("collections.deleteAria", {
                            name: col.name,
                          })}
                          className="btn btn-danger btn-icon btn-sm"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (
                              confirm(
                                t("collections.deleteConfirm", {
                                  name: col.name,
                                }),
                              )
                            ) {
                              deleteCollection(col.id);
                            }
                          }}
                        >
                          <Trash size={13} />
                        </button>
                        <CaretRight
                          size={14}
                          style={{ color: "var(--text-muted)" }}
                        />
                      </div>
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          </div>
        )}
      </div>

      <AnimatePresence>
        {showCreate && (
          <CreateCollectionModal onClose={() => setShowCreate(false)} />
        )}
      </AnimatePresence>
    </div>
  );
}
