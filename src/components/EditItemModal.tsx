import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { X, UploadSimple, Trash } from "@phosphor-icons/react";
import type { MediaItem } from "../types";
import { useStore } from "../store/useStore";
import {
  deleteCoverFile,
  saveCoverFromFile,
  useCoverSrc,
} from "../lib/api/covers";
import { useTranslation } from "../lib/i18n";
import { ModalShell } from "./ModalShell";

interface Props {
  item: MediaItem;
  onClose: () => void;
}

export function EditItemModal({ item, onClose }: Props) {
  const { t } = useTranslation();
  const updateItem = useStore((state) => state.updateItem);
  const existingCoverSrc = useCoverSrc(item);

  const [title, setTitle] = useState(item.title);
  const [year, setYear] = useState(
    item.metadata.year ? String(item.metadata.year) : "",
  );
  const [genre, setGenre] = useState(item.metadata.genre ?? "");
  const [creator, setCreator] = useState(
    item.metadata.director ??
      item.metadata.author ??
      item.metadata.artist ??
      item.metadata.developer ??
      "",
  );
  const [platform, setPlatform] = useState(
    item.metadata.platform ?? item.metadata.studio ?? "",
  );
  const [description, setDescription] = useState(item.metadata.description ?? "");

  const [newCoverFile, setNewCoverFile] = useState<File | null>(null);
  const [newPreviewUrl, setNewPreviewUrl] = useState("");
  const [removeCover, setRemoveCover] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (newPreviewUrl.startsWith("blob:")) {
        URL.revokeObjectURL(newPreviewUrl);
      }
    };
  }, [newPreviewUrl]);

  function handleFileSelected(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (newPreviewUrl.startsWith("blob:")) URL.revokeObjectURL(newPreviewUrl);
    setNewCoverFile(file);
    setNewPreviewUrl(URL.createObjectURL(file));
    setRemoveCover(false);
    setError("");
  }

  async function handleSave() {
    if (!title.trim() || saving) return;
    setSaving(true);
    setError("");
    try {
      let localImage = item.localImage;
      let imageUrl = item.imageUrl;

      if (newCoverFile) {
        localImage = await saveCoverFromFile(newCoverFile, item.id);
        imageUrl = "";
      } else if (removeCover) {
        if (item.localImage) await deleteCoverFile(item.localImage);
        localImage = undefined;
        imageUrl = "";
      }

      const nextMetadata: MediaItem["metadata"] = {
        ...item.metadata,
        year: year.trim() ? parseInt(year, 10) || undefined : undefined,
        genre: genre.trim() || undefined,
        description: description.trim() || undefined,
      };

      const creatorVal = creator.trim() || undefined;
      if (item.mediaType === "book") nextMetadata.author = creatorVal;
      else if (item.mediaType === "music") nextMetadata.artist = creatorVal;
      else if (item.mediaType === "game") nextMetadata.developer = creatorVal;
      else nextMetadata.director = creatorVal;

      const platformVal = platform.trim() || undefined;
      if (item.mediaType === "anime") nextMetadata.studio = platformVal;
      else nextMetadata.platform = platformVal;

      updateItem(item.id, {
        title: title.trim(),
        localImage,
        imageUrl,
        metadata: nextMetadata,
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : t("addItem.coverError"));
    } finally {
      setSaving(false);
    }
  }

  const displayedPreview = removeCover
    ? ""
    : newPreviewUrl || existingCoverSrc;

  return (
    <ModalShell labelledBy="edit-item-title" onClose={onClose}>
      <div className="modal-header">
        <div id="edit-item-title" style={{ fontSize: 15, fontWeight: 700 }}>
          {t("editItem.title")}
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
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
          <div className="input-group">
            <label className="input-label" htmlFor="edit-title">
              {t("addItem.manualTitle")}
            </label>
            <input
              id="edit-title"
              className="input"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div style={{ display: "flex", gap: 14, alignItems: "flex-start" }}>
            {displayedPreview ? (
              <img
                src={displayedPreview}
                alt={title}
                style={{
                  width: 72,
                  height: 102,
                  objectFit: "cover",
                  borderRadius: "var(--radius)",
                  border: "1px solid var(--border-accent)",
                  flexShrink: 0,
                }}
              />
            ) : (
              <div
                style={{
                  width: 72,
                  height: 102,
                  borderRadius: "var(--radius)",
                  border: "1px solid var(--border)",
                  background: "var(--surface-2)",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  color: "var(--text-muted)",
                  flexShrink: 0,
                }}
              >
                ?
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span className="input-label">{t("addItem.manualCover")}</span>
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <button
                  type="button"
                  className="btn btn-ghost btn-sm"
                  onClick={() => fileRef.current?.click()}
                >
                  <UploadSimple size={14} />
                  {t("editItem.changeCover")}
                </button>
                {displayedPreview && (
                  <button
                    type="button"
                    className="btn btn-danger btn-sm"
                    onClick={() => {
                      setNewCoverFile(null);
                      setNewPreviewUrl("");
                      setRemoveCover(true);
                    }}
                  >
                    <Trash size={13} />
                    {t("addItem.removeCover")}
                  </button>
                )}
              </div>
              <input
                ref={fileRef}
                className="visually-hidden"
                type="file"
                accept="image/png,image/jpeg,image/webp,image/gif"
                onChange={handleFileSelected}
              />
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 10,
            }}
          >
            <div className="input-group">
              <label className="input-label" htmlFor="edit-year">
                {t("addItem.manualYear")}
              </label>
              <input
                id="edit-year"
                className="input"
                type="number"
                value={year}
                onChange={(e) => setYear(e.target.value)}
              />
            </div>
            <div className="input-group">
              <label className="input-label" htmlFor="edit-genre">
                {t("editItem.genre")}
              </label>
              <input
                id="edit-genre"
                className="input"
                value={genre}
                onChange={(e) => setGenre(e.target.value)}
              />
            </div>
            <div className="input-group">
              <label className="input-label" htmlFor="edit-creator">
                {t("editItem.creator")}
              </label>
              <input
                id="edit-creator"
                className="input"
                value={creator}
                onChange={(e) => setCreator(e.target.value)}
              />
            </div>
            <div className="input-group">
              <label className="input-label" htmlFor="edit-platform">
                {t("editItem.platform")}
              </label>
              <input
                id="edit-platform"
                className="input"
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
              />
            </div>
          </div>

          <div className="input-group">
            <label className="input-label" htmlFor="edit-description">
              {t("addItem.manualNotes")}
            </label>
            <textarea
              id="edit-description"
              className="input"
              rows={3}
              style={{ resize: "vertical" }}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />
          </div>

          {error && <div className="notice notice-error">{error}</div>}
        </div>
      </div>

      <div className="modal-footer">
        <button className="btn btn-ghost" onClick={onClose}>
          {t("common.cancel")}
        </button>
        <button
          className="btn btn-primary"
          onClick={() => void handleSave()}
          disabled={!title.trim() || saving}
        >
          {saving ? t("common.saving") : t("common.save")}
        </button>
      </div>
    </ModalShell>
  );
}
