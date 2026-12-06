import { useEffect, useState } from "react";
import { DownloadSimple, X } from "@phosphor-icons/react";
import {
  MEDIA_TYPE_CONFIG,
  type Collection,
  type MediaItem,
} from "../types";
import {
  renderRankingCanvas,
  type ExportLayout,
} from "../lib/exportImage";
import { useTranslation } from "../lib/i18n";
import { ModalShell } from "./ModalShell";

interface Props {
  collection: Collection;
  items: MediaItem[];
  onClose: () => void;
}

export function ExportImageModal({ collection, items, onClose }: Props) {
  const { t } = useTranslation();
  const [layout, setLayout] = useState<ExportLayout>("top10");
  const [preview, setPreview] = useState<{
    layout: ExportLayout;
    url: string;
  } | null>(null);

  const mediaLabel = t(MEDIA_TYPE_CONFIG[collection.mediaType].labelKey);
  const rendering = !preview || preview.layout !== layout;
  const previewUrl = preview?.layout === layout ? preview.url : "";

  useEffect(() => {
    let cancelled = false;
    void renderRankingCanvas(collection, items, layout, mediaLabel).then(
      (canvas) => {
        if (cancelled) return;
        setPreview({ layout, url: canvas.toDataURL("image/png") });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [collection, items, layout, mediaLabel]);

  function handleDownload() {
    if (!previewUrl) return;
    const slug =
      collection.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "") || "ranking";
    const anchor = document.createElement("a");
    anchor.href = previewUrl;
    anchor.download = `${slug}-${layout}.png`;
    anchor.click();
  }

  return (
    <ModalShell labelledBy="export-image-title" onClose={onClose}>
      <div className="modal-header">
        <div id="export-image-title" style={{ fontSize: 15, fontWeight: 700 }}>
          {t("export.title")}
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
        <div className="tabs">
          <button
            className={`tab-btn ${layout === "top10" ? "active" : ""}`}
            onClick={() => setLayout("top10")}
          >
            {t("export.layoutTop")}
          </button>
          <button
            className={`tab-btn ${layout === "tierlist" ? "active" : ""}`}
            onClick={() => setLayout("tierlist")}
          >
            {t("export.layoutTier")}
          </button>
        </div>

        <div className="export-preview-frame">
          {rendering ? (
            <div className="muted" style={{ fontSize: 12, padding: 32 }}>
              {t("export.rendering")}
            </div>
          ) : (
            previewUrl && (
              <img
                src={previewUrl}
                alt={collection.name}
                style={{
                  width: "100%",
                  height: "auto",
                  display: "block",
                  borderRadius: 8,
                }}
              />
            )
          )}
        </div>

        <p className="muted" style={{ fontSize: 11, marginTop: 8 }}>
          {t("export.offlineNote")}
        </p>
      </div>

      <div className="modal-footer">
        <button className="btn btn-ghost" onClick={onClose}>
          {t("common.close")}
        </button>
        <button
          className="btn btn-primary"
          disabled={rendering || !previewUrl}
          onClick={handleDownload}
        >
          <DownloadSimple size={14} weight="bold" />
          {t("export.download")}
        </button>
      </div>
    </ModalShell>
  );
}
