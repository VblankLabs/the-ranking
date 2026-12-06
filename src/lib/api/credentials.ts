import { invoke } from "@tauri-apps/api/core";

export interface CredentialStatus {
  tmdbConfigured: boolean;
  rawgConfigured: boolean;
  igdbConfigured: boolean;
}

export interface CredentialUpdates {
  tmdbKey?: string;
  rawgKey?: string;
  igdbClientId?: string;
  igdbClientSecret?: string;
}

export function getCredentialStatus(): Promise<CredentialStatus> {
  return invoke("credential_status");
}

export function saveCredentials(
  updates: CredentialUpdates,
): Promise<CredentialStatus> {
  return invoke("save_api_credentials", { updates });
}

export function clearCredentials(
  provider: "tmdb" | "rawg" | "igdb",
): Promise<CredentialStatus> {
  return invoke("clear_api_credentials", { provider });
}
