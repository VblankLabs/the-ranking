import type { CSSProperties } from "react";
import type { MediaItem } from "../types";
import { useCoverSrc } from "../lib/api/covers";

interface CoverImageProps {
  item: Pick<MediaItem, "title" | "imageUrl" | "localImage">;
  className?: string;
  style?: CSSProperties;
  fallbackStyle?: CSSProperties;
  placeholderSize?: number;
}

export function CoverImage({
  item,
  className,
  style,
  fallbackStyle,
  placeholderSize = 18,
}: CoverImageProps) {
  const src = useCoverSrc(item);

  if (src) {
    return (
      <img
        src={src}
        alt={item.title}
        className={className}
        style={style}
        loading="lazy"
      />
    );
  }

  return (
    <div
      className={className}
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        background: "var(--surface-2)",
        ...fallbackStyle,
      }}
    >
      <span style={{ fontSize: placeholderSize, color: "var(--text-muted)" }}>
        ?
      </span>
    </div>
  );
}
