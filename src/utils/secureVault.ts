import type { PrivacySettings } from "../types";

const PRIVACY_SETTINGS_KEY = "jassi_ai_privacy_settings_v1";
const PIN_RECORD_KEY = "jassi_ai_pin_record_v1";
const ENCRYPTED_VAULT_KEY = "jassi_ai_encrypted_vault_v1";

export const DEFAULT_PRIVACY_SETTINGS: PrivacySettings = {
  pinEnabled: false,
  biometricEnabled: false,
  lockSavedNotes: true,
  lockPrivateChats: true,
  requireMicTapToRecord: true,
};

interface StoredPinRecord {
  saltBase64: string;
  hashBase64: string;
}

export interface EncryptedVaultPayload {
  ivBase64: string;
  saltBase64: string;
  ciphertextBase64: string;
  updatedAtIso: string;
}

function bytesToBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToBytes(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return copy.buffer;
}

async function deriveAesKeyFromPin(
  pin: string,
  salt: Uint8Array,
  usages: KeyUsage[]
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pin),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: toArrayBuffer(salt),
      iterations: 100_000,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    usages
  );
}

export async function hashPinWithSalt(
  pin: string,
  salt?: Uint8Array
): Promise<StoredPinRecord> {
  const activeSalt = salt ?? crypto.getRandomValues(new Uint8Array(16));
  const encoder = new TextEncoder();
  const baseKey = await crypto.subtle.importKey(
    "raw",
    encoder.encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: toArrayBuffer(activeSalt),
      iterations: 100_000,
      hash: "SHA-256",
    },
    baseKey,
    256
  );
  return {
    saltBase64: bytesToBase64(activeSalt),
    hashBase64: bytesToBase64(new Uint8Array(bits)),
  };
}

export async function savePinHash(pin: string): Promise<void> {
  const clean = pin.trim();
  if (!/^\d{4,8}$/.test(clean)) {
    throw new Error("PIN must be 4 to 8 digits.");
  }
  const record = await hashPinWithSalt(clean);
  localStorage.setItem(PIN_RECORD_KEY, JSON.stringify(record));
}

export function hasPinConfigured(): boolean {
  try {
    return Boolean(localStorage.getItem(PIN_RECORD_KEY));
  } catch {
    return false;
  }
}

export async function verifyPin(pin: string): Promise<boolean> {
  try {
    const raw = localStorage.getItem(PIN_RECORD_KEY);
    if (!raw) return false;
    const record = JSON.parse(raw) as StoredPinRecord;
    const saltBytes = base64ToBytes(record.saltBase64);
    const derived = await hashPinWithSalt(pin.trim(), saltBytes);
    return derived.hashBase64 === record.hashBase64;
  } catch {
    return false;
  }
}

export function clearPinRecord(): void {
  localStorage.removeItem(PIN_RECORD_KEY);
}

export async function encryptSensitiveJson(
  pin: string,
  data: unknown
): Promise<EncryptedVaultPayload> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await deriveAesKeyFromPin(pin, salt, ["encrypt"]);
  const plaintext = new TextEncoder().encode(JSON.stringify(data));
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    key,
    plaintext
  );
  return {
    ivBase64: bytesToBase64(iv),
    saltBase64: bytesToBase64(salt),
    ciphertextBase64: bytesToBase64(new Uint8Array(ciphertext)),
    updatedAtIso: new Date().toISOString(),
  };
}

export async function decryptSensitiveJson<T>(
  pin: string,
  payload: EncryptedVaultPayload
): Promise<T> {
  const iv = base64ToBytes(payload.ivBase64);
  const salt = base64ToBytes(payload.saltBase64);
  const cipherBytes = base64ToBytes(payload.ciphertextBase64);
  const key = await deriveAesKeyFromPin(pin, salt, ["decrypt"]);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(cipherBytes)
  );
  const jsonText = new TextDecoder().decode(decrypted);
  return JSON.parse(jsonText) as T;
}

export async function saveEncryptedVault(
  pin: string,
  vaultData: unknown
): Promise<void> {
  const encrypted = await encryptSensitiveJson(pin, vaultData);
  localStorage.setItem(ENCRYPTED_VAULT_KEY, JSON.stringify(encrypted));
}

export async function loadEncryptedVault<T>(pin: string): Promise<T | null> {
  try {
    const raw = localStorage.getItem(ENCRYPTED_VAULT_KEY);
    if (!raw) return null;
    const payload = JSON.parse(raw) as EncryptedVaultPayload;
    return await decryptSensitiveJson<T>(pin, payload);
  } catch {
    return null;
  }
}

export function clearEncryptedVault(): void {
  localStorage.removeItem(ENCRYPTED_VAULT_KEY);
}

export function loadPrivacySettings(): PrivacySettings {
  try {
    const raw = localStorage.getItem(PRIVACY_SETTINGS_KEY);
    if (!raw) return DEFAULT_PRIVACY_SETTINGS;
    return { ...DEFAULT_PRIVACY_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PRIVACY_SETTINGS;
  }
}

export function savePrivacySettings(settings: PrivacySettings): void {
  try {
    localStorage.setItem(PRIVACY_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export async function isBiometricPlatformAvailable(): Promise<boolean> {
  try {
    if (
      typeof window === "undefined" ||
      typeof PublicKeyCredential === "undefined" ||
      typeof PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable !==
        "function"
    ) {
      return false;
    }
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}
