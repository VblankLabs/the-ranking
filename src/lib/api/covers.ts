import { useEffect, useState } from "react";
import { convertFileSrc, invoke, isTauri } from "@tauri-apps/api/core";
import type { MediaItem } from "../../types";

const pathCache = new Map<string, string>();
const dataUrlCache = new Map<string, string>();

export async function saveCoverFromUrl(
  url: string,
  itemId: string,
): Promise<string | undefined> {
  if (!url.trim() || !isTauri()) return undefined;
  const filename = await invoke<string>("save_cover_from_url", {
    url: url.trim(),
    itemId,
  });
  pathCache.delete(filename);
  dataUrlCache.delete(filename);
  return filename;
}

export async function saveCoverFromFile(
  file: File,
  itemId: string,
): Promise<string> {
  const buffer = await file.arrayBuffer();
  const bytes = Array.from(new Uint8Array(buffer));
  if (!isTauri()) {
    return await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result ?? ""));
      reader.onerror = () => reject(new Error("Could not read image file"));
      reader.readAsDataURL(file);
    });
  }
  const filename = await invoke<string>("save_cover_from_bytes", {
    bytes,
    itemId,
  });
  pathCache.delete(filename);
  dataUrlCache.delete(filename);
  return filename;
}

export async function resolveCoverAssetSrc(
  filename: string,
): Promise<string | null> {
  if (!filename) return null;
  if (filename.startsWith("data:")) return filename;
  if (!isTauri()) return null;

  const cached = pathCache.get(filename);
  if (cached) return cached;

  const fullPath = await invoke<string | null>("get_cover_path", { filename });
  if (!fullPath) return null;
  const assetUrl = convertFileSrc(fullPath);
  pathCache.set(filename, assetUrl);
  return assetUrl;
}

export async function readCoverDataUrl(
  filename?: string,
): Promise<string | null> {
  if (!filename) return null;
  if (filename.startsWith("data:")) return filename;
  if (!isTauri()) return null;

  const cached = dataUrlCache.get(filename);
  if (cached) return cached;

  const dataUrl = await invoke<string | null>("read_cover_data_url", {
    filename,
  });
  if (dataUrl) dataUrlCache.set(filename, dataUrl);
  return dataUrl;
}

export async function deleteCoverFile(filename?: string): Promise<void> {
  if (!filename || filename.startsWith("data:") || !isTauri()) return;
  pathCache.delete(filename);
  dataUrlCache.delete(filename);
  try {
    await invoke("delete_cover", { filename });
  } catch {
    // Ignore cleanup errors for already-removed covers
  }
}

export async function cleanupUnusedCovers(
  activeFilenames: string[],
): Promise<void> {
  if (!isTauri()) return;
  const keep = activeFilenames.filter(
    (name) => Boolean(name) && !name.startsWith("data:"),
  );
  try {
    await invoke("cleanup_unused_covers", { activeFilenames: keep });
  } catch {
    // Non-fatal background disk hygiene
  }
}

export function useCoverSrc(
  item: Pick<MediaItem, "localImage" | "imageUrl"> | null | undefined,
): string {
  const localImage = item?.localImage;
  const fallbackUrl = item?.imageUrl ?? "";
  const [resolved, setResolved] = useState<{
    key: string;
    src: string;
  } | null>(null);

  const needsAsyncResolve =
    Boolean(localImage) &&
    !localImage!.startsWith("data:") &&
    isTauri() &&
    !pathCache.has(localImage!);

  useEffect(() => {
    if (!needsAsyncResolve || !localImage) return;
    let cancelled = false;

    void resolveCoverAssetSrc(localImage)
      .then((assetUrl) => {
        if (!cancelled) {
          setResolved({ key: localImage, src: assetUrl || fallbackUrl });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setResolved({ key: localImage, src: fallbackUrl });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [needsAsyncResolve, localImage, fallbackUrl]);

  if (!localImage) return fallbackUrl;
  if (localImage.startsWith("data:")) return localImage;
  if (!isTauri()) return fallbackUrl;
  const cached = pathCache.get(localImage);
  if (cached) return cached;
  if (resolved && resolved.key === localImage) return resolved.src;
  return fallbackUrl;
}
