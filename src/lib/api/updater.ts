import { invoke, isTauri } from "@tauri-apps/api/core";

export interface UpdateInfo {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
  downloadUrl: string | null;
  releaseNotes: string;
}

let startupChecked = false;
let cachedUpdate: UpdateInfo | null = null;

export async function checkForUpdates(force = false): Promise<UpdateInfo | null> {
  if (!isTauri()) return null;
  if (!force && startupChecked) return cachedUpdate;
  const info = await invoke<UpdateInfo>("check_for_updates");
  startupChecked = true;
  cachedUpdate = info;
  return info;
}

export function getCachedUpdate(): UpdateInfo | null {
  return cachedUpdate;
}
