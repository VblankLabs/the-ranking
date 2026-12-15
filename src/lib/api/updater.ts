import { invoke, isTauri } from "@tauri-apps/api/core";
import { getVersion } from "@tauri-apps/api/app";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  canInstallDirectly: boolean;
  releaseUrl: string;
  downloadUrl: string | null;
  releaseNotes: string;
}

export interface UpdateInstallProgress {
  phase: "idle" | "downloading" | "installing" | "restarting" | "error";
  downloadedBytes: number;
  totalBytes: number;
  percent: number;
  error?: string;
}

const RELEASES_BASE = "https://github.com/VblankLabs/the-ranking/releases";

let startupChecked = false;
let cachedUpdate: UpdateInfo | null = null;
let pendingNativeUpdate: Update | null = null;
let currentProgress: UpdateInstallProgress = {
  phase: "idle",
  downloadedBytes: 0,
  totalBytes: 0,
  percent: 0,
};

const listeners = new Set<(progress: UpdateInstallProgress) => void>();

function emitProgress(next: UpdateInstallProgress) {
  currentProgress = next;
  for (const listener of listeners) {
    listener(next);
  }
}

export function subscribeUpdateProgress(
  listener: (progress: UpdateInstallProgress) => void,
): () => void {
  listeners.add(listener);
  listener(currentProgress);
  return () => {
    listeners.delete(listener);
  };
}

export function getUpdateProgress(): UpdateInstallProgress {
  return currentProgress;
}

export async function checkForUpdates(
  force = false,
): Promise<UpdateInfo | null> {
  if (!isTauri()) return null;
  if (!force && startupChecked) return cachedUpdate;

  try {
    const update = await check();
    if (update) {
      pendingNativeUpdate = update;
      const version = update.version.replace(/^v/i, "");
      const info: UpdateInfo = {
        currentVersion: update.currentVersion.replace(/^v/i, ""),
        latestVersion: version,
        updateAvailable: true,
        canInstallDirectly: true,
        releaseUrl: `${RELEASES_BASE}/tag/v${version}`,
        downloadUrl: null,
        releaseNotes: update.body ?? "",
      };
      startupChecked = true;
      cachedUpdate = info;
      return info;
    }

    pendingNativeUpdate = null;
    const currentVersion = (await getVersion()).replace(/^v/i, "");
    const info: UpdateInfo = {
      currentVersion,
      latestVersion: currentVersion,
      updateAvailable: false,
      canInstallDirectly: true,
      releaseUrl: `${RELEASES_BASE}/latest`,
      downloadUrl: null,
      releaseNotes: "",
    };
    startupChecked = true;
    cachedUpdate = info;
    return info;
  } catch {
    // Graceful fallback to GitHub Releases metadata if latest.json is unavailable
    pendingNativeUpdate = null;
    const fallback = await invoke<Omit<UpdateInfo, "canInstallDirectly">>(
      "check_for_updates",
    );
    const info: UpdateInfo = {
      ...fallback,
      canInstallDirectly: false,
    };
    startupChecked = true;
    cachedUpdate = info;
    return info;
  }
}

export async function installPendingUpdate(): Promise<void> {
  if (!isTauri()) return;
  if (
    currentProgress.phase === "downloading" ||
    currentProgress.phase === "installing" ||
    currentProgress.phase === "restarting"
  ) {
    return;
  }

  try {
    const update = pendingNativeUpdate ?? (await check());
    if (!update) {
      throw new Error("No hay una actualización directa disponible.");
    }
    pendingNativeUpdate = update;

    let downloadedBytes = 0;
    let totalBytes = 0;

    emitProgress({
      phase: "downloading",
      downloadedBytes: 0,
      totalBytes: 0,
      percent: 0,
    });

    await update.downloadAndInstall((event) => {
      if (event.event === "Started") {
        totalBytes = event.data.contentLength ?? 0;
        downloadedBytes = 0;
        emitProgress({
          phase: "downloading",
          downloadedBytes,
          totalBytes,
          percent: 0,
        });
      } else if (event.event === "Progress") {
        downloadedBytes += event.data.chunkLength;
        const percent =
          totalBytes > 0
            ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100))
            : 0;
        emitProgress({
          phase: "downloading",
          downloadedBytes,
          totalBytes,
          percent,
        });
      } else if (event.event === "Finished") {
        emitProgress({
          phase: "installing",
          downloadedBytes: totalBytes || downloadedBytes,
          totalBytes,
          percent: 100,
        });
      }
    });

    emitProgress({
      phase: "restarting",
      downloadedBytes: totalBytes || downloadedBytes,
      totalBytes,
      percent: 100,
    });
    await relaunch();
  } catch (reason: unknown) {
    const error = reason instanceof Error ? reason.message : String(reason);
    emitProgress({
      phase: "error",
      downloadedBytes: 0,
      totalBytes: 0,
      percent: 0,
      error,
    });
    throw reason;
  }
}

export function getCachedUpdate(): UpdateInfo | null {
  return cachedUpdate;
}
