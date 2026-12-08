import { CloudBackupSession } from "../features/cloud-backup-session.js";

export const KEY_FIELDS = Object.freeze([
  { id: "apiKeyInput", storageKey: "openai_api_key" },
  { id: "sonioxKeyInput", storageKey: "soniox_api_key" },
  { id: "mistralKeyInput", storageKey: "mistral_api_key" },
  { id: "requestyKeyInput", storageKey: "requesty_api_key" },
  { id: "bedrockBackendUrlInput", storageKey: "bedrock_backend_url" },
  { id: "bedrockBackendSecretInput", storageKey: "bedrock_backend_secret" },
]);

const credentialKeys = new Set([
  ...KEY_FIELDS.map(({ storageKey }) => storageKey),
  "user_api_key", "lemonfox_api_key", "deepgram_api_key", "gemini_api_key",
  "vertex_backend_url", "vertex_backend_secret",
]);
const clearedAtKey = "whisper_session_credentials_cleared_v1";

function storedCredentialKeys(storage) {
  return Object.keys(storage).filter(key => {
    const scoped = /^whisper_workspace_runtime::[^:]+::(.+)$/.exec(key);
    return credentialKeys.has(scoped ? scoped[1] : key);
  });
}

export function hasSessionCredentials(storage = sessionStorage) {
  return storedCredentialKeys(storage).some(key => storage.getItem(key)?.trim()) ||
    CloudBackupSession.providers.some(provider => CloudBackupSession.getPassword(provider));
}

export function getCredentialClearMarker() {
  return sessionStorage.getItem(clearedAtKey);
}

export function clearSessionCredentials() {
  for (const key of storedCredentialKeys(sessionStorage)) sessionStorage.removeItem(key);
  CloudBackupSession.lockAll();
  if (hasSessionCredentials()) throw new Error("Could not clear all session credentials.");
  sessionStorage.setItem(clearedAtKey, String(Date.now()));
}
