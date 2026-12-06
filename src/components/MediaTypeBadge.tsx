import { MEDIA_TYPE_CONFIG, type MediaType } from "../types";
import { useTranslation } from "../lib/i18n";

interface Props {
  type: MediaType;
  size?: "sm" | "md";
}

export function MediaTypeBadge({ type, size = "md" }: Props) {
  const { t } = useTranslation();
  const config = MEDIA_TYPE_CONFIG[type];
  const fontSize = size === "sm" ? 9 : 10;

  return (
    <span
      className="badge"
      style={{
        color: config.color,
        background: `${config.color}15`,
        border: `1px solid ${config.color}35`,
        fontSize,
      }}
    >
      {t(config.labelKey)}
    </span>
  );
}
