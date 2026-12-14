import { useEffect, useState } from "react";
import { DownloadSimple, X } from "@phosphor-icons/react";
import {
  MEDIA_TYPE_CONFIG,
  type Collection,
  type MediaItem,
} from "../types";
import {
  MAX_TIERLIST_ITEMS,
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

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), "image/png");
  });
}

export function ExportImageModal({ collection, items, onClose }: Props) {
  const { t } = useTranslation();
  const [layout, setLayout] = useState<ExportLayout>("top10");
  const [preview, setPreview] = useState<{
    layout: ExportLayout;
    url: string;
  } | null>(null);

  const mediaLabel = t(MEDIA_TYPE_CONFIG[collection.mediaType].labelKey);
  const itemsLabel = t("export.canvasItems");
  const matchesLabel = t("export.canvasMatches");
  const footerText = t("export.canvasFooter");

  const rendering = !preview || preview.layout !== layout;
  const previewUrl = preview?.layout === layout ? preview.url : "";

  useEffect(() => {
    let cancelled = false;
    let createdUrl: string | null = null;

    void renderRankingCanvas(collection, items, layout, {
      mediaLabel,
      itemsLabel,
      matchesLabel,
      footerText,
    }).then(async (canvas) => {
      if (cancelled) return;
      const blob = await canvasToBlob(canvas);
      if (cancelled) return;
      if (blob) {
        createdUrl = URL.createObjectURL(blob);
        setPreview({ layout, url: createdUrl });
      } else {
        setPreview({ layout, url: canvas.toDataURL("image/png") });
      }
    });

    return () => {
      cancelled = true;
      if (createdUrl) {
        URL.revokeObjectURL(createdUrl);
      }
    };
  }, [collection, items, layout, mediaLabel, itemsLabel, matchesLabel, footerText]);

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

        {layout === "tierlist" && items.length > MAX_TIERLIST_ITEMS && (
          <p className="muted" style={{ fontSize: 11, marginTop: 8 }}>
            {t("export.tierTruncated", {
              shown: MAX_TIERLIST_ITEMS,
              total: items.length,
            })}
          </p>
        )}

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
