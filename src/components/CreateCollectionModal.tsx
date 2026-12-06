import { useState } from "react";
import { Plus, X } from "@phosphor-icons/react";
import { useStore } from "../store/useStore";
import { MEDIA_TYPE_CONFIG, type MediaType } from "../types";
import { useTranslation } from "../lib/i18n";
import { ModalShell } from "./ModalShell";

interface Props {
  onClose: () => void;
}

const MEDIA_TYPES: MediaType[] = [
  "movie",
  "game",
  "tv",
  "anime",
  "music",
  "book",
  "custom",
];

export function CreateCollectionModal({ onClose }: Props) {
  const addCollection = useStore((state) => state.addCollection);
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedType, setSelectedType] = useState<MediaType>("movie");

  function handleCreate() {
    if (!name.trim()) return;
    addCollection(name, selectedType, description);
    onClose();
  }

  return (
    <ModalShell labelledBy="create-collection-title" onClose={onClose}>
      <div className="modal-header">
        <div id="create-collection-title" style={{ fontSize: 15, fontWeight: 700 }}>
          {t("createCollection.title")}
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
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          <div className="input-group">
            <label className="input-label" htmlFor="collection-name">
              {t("createCollection.nameLabel")}
            </label>
            <input
              id="collection-name"
              className="input"
              placeholder={t("createCollection.namePlaceholder")}
              value={name}
              onChange={(event) => setName(event.target.value)}
              onKeyDown={(event) => event.key === "Enter" && handleCreate()}
            />
          </div>
          <fieldset className="input-group media-type-fieldset">
            <legend className="input-label">
              {t("createCollection.mediaTypeLabel")}
            </legend>
            <div className="media-type-grid">
              {MEDIA_TYPES.map((type) => {
                const config = MEDIA_TYPE_CONFIG[type];
                const active = selectedType === type;
                return (
                  <button
                    key={type}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedType(type)}
                    style={{
                      borderColor: active ? config.color : undefined,
                      color: active ? config.color : undefined,
                      background: active ? `${config.color}18` : undefined,
                      display: "flex",
                      flexDirection: "column",
                      alignItems: "center",
                      gap: 2,
                    }}
                  >
                    <span>{t(config.labelKey)}</span>
                    {config.searchApi !== "none" && (
                      <span
                        style={{
                          fontSize: 9,
                          opacity: 0.72,
                          fontFamily: "var(--font-mono)",
                        }}
                      >
                        {config.requiresApiKey
                          ? t("createCollection.keyBadge")
                          : t("createCollection.freeBadge")}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <div className="input-group">
            <label className="input-label" htmlFor="collection-description">
              {t("createCollection.descLabel")}
            </label>
            <input
              id="collection-description"
              className="input"
              placeholder={t("createCollection.descPlaceholder")}
              value={description}
              onChange={(event) => setDescription(event.target.value)}
            />
          </div>
        </div>
      </div>
      <div className="modal-footer">
        <button className="btn btn-ghost" onClick={onClose}>
          {t("common.cancel")}
        </button>
        <button
          className="btn btn-primary"
          onClick={handleCreate}
          disabled={!name.trim()}
        >
          <Plus size={14} weight="bold" /> {t("collections.create")}
        </button>
      </div>
    </ModalShell>
  );
}
