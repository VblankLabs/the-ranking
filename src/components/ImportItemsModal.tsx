import { useMemo, useRef, useState, type ChangeEvent } from "react";
import { UploadSimple, X, Plus } from "@phosphor-icons/react";
import type { MediaType } from "../types";
import { useStore } from "../store/useStore";
import { parseImportInput } from "../lib/importers";
import { useTranslation } from "../lib/i18n";
import { ModalShell } from "./ModalShell";

interface Props {
  collectionId: string;
  mediaType: MediaType;
  onClose: () => void;
}

export function ImportItemsModal({ collectionId, mediaType, onClose }: Props) {
  const { t } = useTranslation();
  const { getItemsByCollection, addItemsBulk } = useStore();
  const existingTitles = getItemsByCollection(collectionId).map((i) => i.title);

  const [tab, setTab] = useState<"text" | "csv">("text");
  const [textInput, setTextInput] = useState("");
  const [csvContent, setCsvContent] = useState("");
  const [csvFilename, setCsvFilename] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  const parsed = useMemo(() => {
    const source = tab === "text" ? textInput : csvContent;
    if (!source.trim()) return null;
    return parseImportInput(source, existingTitles, tab === "text" ? "text" : "auto");
  }, [tab, textInput, csvContent, existingTitles]);

  async function handleCsvFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setCsvFilename(file.name);
    setCsvContent(await file.text());
  }

  function handleImport() {
    if (!parsed || parsed.items.length === 0) return;
    addItemsBulk(
      parsed.items.map((entry) => ({
        title: entry.title,
        imageUrl: "",
        mediaType,
        collectionId,
        metadata: entry.metadata,
      })),
    );
    onClose();
  }

  const formatLabel = parsed
    ? parsed.format === "letterboxd"
      ? t("import.formatLetterboxd")
      : parsed.format === "csv"
        ? t("import.formatCsv")
        : t("import.formatText")
    : "";

  return (
    <ModalShell labelledBy="import-items-title" onClose={onClose}>
      <div className="modal-header">
        <div id="import-items-title" style={{ fontSize: 15, fontWeight: 700 }}>
          {t("import.title")}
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
            className={`tab-btn ${tab === "text" ? "active" : ""}`}
            onClick={() => setTab("text")}
          >
            {t("import.tabText")}
          </button>
          <button
            className={`tab-btn ${tab === "csv" ? "active" : ""}`}
            onClick={() => setTab("csv")}
          >
            {t("import.tabCsv")}
          </button>
        </div>

        {tab === "text" ? (
          <div className="input-group">
            <label className="input-label" htmlFor="bulk-text-input">
              {t("import.textLabel")}
            </label>
            <textarea
              id="bulk-text-input"
              className="input mono"
              rows={8}
              style={{ resize: "vertical", fontSize: 12 }}
              placeholder={t("import.textPlaceholder")}
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
            />
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <p className="muted" style={{ fontSize: 12 }}>
              {t("import.csvLabel")}
            </p>
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <button
                type="button"
                className="btn btn-ghost"
                onClick={() => fileRef.current?.click()}
              >
                <UploadSimple size={15} />
                {t("import.chooseCsv")}
              </button>
              {csvFilename && (
                <span className="mono muted" style={{ fontSize: 11 }}>
                  {csvFilename}
                </span>
              )}
              <input
                ref={fileRef}
                className="visually-hidden"
                type="file"
                accept=".csv,text/csv,text/plain"
                onChange={(e) => void handleCsvFile(e)}
              />
            </div>
          </div>
        )}

        {parsed && (
          <div className="import-preview">
            <div className="import-preview-header">
              <span>{t("import.detected", { format: formatLabel })}</span>
              <span className="mono">
                {t("import.previewSummary", {
                  count: parsed.items.length,
                  skipped: parsed.skippedDuplicates,
                })}
              </span>
            </div>

            {parsed.items.length === 0 ? (
              <div className="muted" style={{ fontSize: 12, padding: 10 }}>
                {t("import.emptyError")}
              </div>
            ) : (
              <div className="import-preview-list">
                {parsed.items.slice(0, 12).map((entry, idx) => (
                  <div key={`${entry.title}-${idx}`} className="import-preview-row">
                    <span className="import-preview-title">{entry.title}</span>
                    {entry.metadata.year && (
                      <span className="mono muted">{entry.metadata.year}</span>
                    )}
                  </div>
                ))}
                {parsed.items.length > 12 && (
                  <div className="muted mono" style={{ fontSize: 10, padding: "6px 8px" }}>
                    +{parsed.items.length - 12}…
                  </div>
                )}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="modal-footer">
        <button className="btn btn-ghost" onClick={onClose}>
          {t("common.cancel")}
        </button>
        <button
          className="btn btn-primary"
          disabled={!parsed || parsed.items.length === 0}
          onClick={handleImport}
        >
          <Plus size={14} weight="bold" />
          {t("import.action", { count: parsed?.items.length ?? 0 })}
        </button>
      </div>
    </ModalShell>
  );
}
