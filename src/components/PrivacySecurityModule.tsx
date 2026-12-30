import { useEffect, useState } from "react";
import {
  Check,
  Download,
  Fingerprint,
  KeyRound,
  Lock,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
} from "lucide-react";
import type { PrivacySettings } from "../types";
import {
  clearEncryptedVault,
  clearPinRecord,
  hasPinConfigured,
  isBiometricPlatformAvailable,
  savePinHash,
  verifyPin,
} from "../utils/secureVault";

interface PrivacySecurityModuleProps {
  settings: PrivacySettings;
  isLocked: boolean;
  onUpdateSettings: (next: PrivacySettings) => void;
  onUnlockWithPin: (pin: string) => Promise<boolean>;
  onLockNow: () => void;
  onPinConfigured: (pin: string) => Promise<void>;
  onExportAllData: () => void;
  onDeleteAllData: () => void;
}

export function PrivacySecurityModule({
  settings,
  isLocked,
  onUpdateSettings,
  onUnlockWithPin,
  onLockNow,
  onPinConfigured,
  onExportAllData,
  onDeleteAllData,
}: PrivacySecurityModuleProps) {
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [unlockPin, setUnlockPin] = useState("");
  const [biometricSupported, setBiometricSupported] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [confirmDeleteAll, setConfirmDeleteAll] = useState(false);

  const pinConfigured = hasPinConfigured();

  useEffect(() => {
    void isBiometricPlatformAvailable().then(setBiometricSupported);
  }, []);

  const handleSetPin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setStatusMessage(null);

    if (!/^\d{4,8}$/.test(newPin.trim())) {
      setErrorMessage("PIN must be 4 to 8 numeric digits.");
      return;
    }
    if (newPin.trim() !== confirmPin.trim()) {
      setErrorMessage("PIN and confirmation do not match.");
      return;
    }

    try {
      await savePinHash(newPin.trim());
      await onPinConfigured(newPin.trim());
      onUpdateSettings({ ...settings, pinEnabled: true });
      setNewPin("");
      setConfirmPin("");
      setStatusMessage(
        "PIN saved securely with PBKDF2 SHA-256 and AES-GCM vault encryption enabled."
      );
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to configure PIN."
      );
    }
  };

  const handleRemovePin = () => {
    clearPinRecord();
    clearEncryptedVault();
    onUpdateSettings({
      ...settings,
      pinEnabled: false,
      biometricEnabled: false,
    });
    setStatusMessage("PIN lock disabled and encrypted vault cleared.");
    setErrorMessage(null);
  };

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    const ok = await verifyPin(unlockPin.trim());
    if (!ok) {
      setErrorMessage("Incorrect PIN. Please try again.");
      return;
    }
    const unlocked = await onUnlockWithPin(unlockPin.trim());
    if (unlocked) {
      setUnlockPin("");
      setStatusMessage("Vault unlocked.");
    } else {
      setErrorMessage("Could not decrypt vault with that PIN.");
    }
  };

  return (
    <section
      aria-label="Privacy and Security"
      className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/10 text-cyan-300">
            <ShieldCheck className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-cyan-200">
              Advanced Privacy &amp; Security
            </h2>
            <p className="text-xs text-slate-400">
              PBKDF2 PIN protection, AES-GCM encrypted storage, biometric guard &amp; data control
            </p>
          </div>
        </div>

        {settings.pinEnabled && !isLocked && (
          <button
            type="button"
            onClick={onLockNow}
            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-500/15 px-3 py-1 text-xs font-semibold text-amber-200 hover:bg-amber-500/25"
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Lock Vault Now</span>
          </button>
        )}
      </div>

      {statusMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3.5 py-2.5 text-xs text-emerald-200">
          <Check className="h-4 w-4 shrink-0 text-emerald-300" />
          <span>{statusMessage}</span>
        </div>
      )}

      {errorMessage && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200"
        >
          <ShieldAlert className="h-4 w-4 shrink-0 text-rose-300" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Unlock Box when currently locked */}
      {settings.pinEnabled && isLocked && (
        <form
          onSubmit={handleUnlockSubmit}
          className="space-y-2.5 rounded-xl border border-amber-400/50 bg-amber-950/20 p-4"
        >
          <div className="flex items-center gap-2 text-sm font-semibold text-amber-200">
            <Lock className="h-4 w-4" />
            <span>Vault is Locked — Enter PIN to Decrypt Notes &amp; Private Chat</span>
          </div>
          <div className="flex gap-2">
            <input
              type="password"
              inputMode="numeric"
              value={unlockPin}
              onChange={(e) => setUnlockPin(e.target.value)}
              placeholder="Enter 4–8 digit PIN…"
              className="min-h-[42px] flex-1 rounded-xl border border-amber-400/40 bg-[#080d18] px-3.5 text-sm text-white focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-400 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-300"
            >
              <Unlock className="h-4 w-4" />
              <span>Unlock</span>
            </button>
          </div>
        </form>
      )}

      {/* PIN Setup / Change Form */}
      <form
        onSubmit={handleSetPin}
        className="space-y-2.5 rounded-xl border border-cyan-500/20 bg-[#080d18] p-4"
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-sm font-semibold text-cyan-200">
            <KeyRound className="h-4 w-4" />
            <span>{pinConfigured ? "Change PIN Lock" : "Set 4–8 Digit PIN Lock"}</span>
          </div>
          {pinConfigured && (
            <button
              type="button"
              onClick={handleRemovePin}
              className="cursor-pointer text-xs font-medium text-rose-300 hover:text-rose-200"
            >
              Disable PIN
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <input
            type="password"
            inputMode="numeric"
            value={newPin}
            onChange={(e) => setNewPin(e.target.value)}
            placeholder="New PIN (4–8 digits)"
            maxLength={8}
            className="min-h-[40px] rounded-xl border border-cyan-500/25 bg-[#04070e] px-3 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
          />
          <input
            type="password"
            inputMode="numeric"
            value={confirmPin}
            onChange={(e) => setConfirmPin(e.target.value)}
            placeholder="Confirm PIN"
            maxLength={8}
            className="min-h-[40px] rounded-xl border border-cyan-500/25 bg-[#04070e] px-3 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          className="inline-flex min-h-[40px] cursor-pointer items-center justify-center rounded-xl bg-cyan-400 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-300"
        >
          {pinConfigured ? "Update Encrypted PIN" : "Enable PIN & AES-GCM Vault"}
        </button>
      </form>

      {/* Privacy & Biometric Toggles */}
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 rounded-xl border border-cyan-500/15 bg-[#080d18] p-3">
          <div>
            <p className="text-xs font-semibold text-slate-100">
              Protect Saved Notes with PIN
            </p>
            <p className="text-[11px] text-slate-400">
              Encrypts and hides notes until unlocked
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.lockSavedNotes}
            onChange={(e) =>
              onUpdateSettings({ ...settings, lockSavedNotes: e.target.checked })
            }
            className="h-4 w-4 cursor-pointer accent-cyan-400"
          />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-cyan-500/15 bg-[#080d18] p-3">
          <div>
            <p className="text-xs font-semibold text-slate-100">
              Protect Private Conversations
            </p>
            <p className="text-[11px] text-slate-400">
              Requires PIN unlock before showing saved chat transcripts
            </p>
          </div>
          <input
            type="checkbox"
            checked={settings.lockPrivateChats}
            onChange={(e) =>
              onUpdateSettings({ ...settings, lockPrivateChats: e.target.checked })
            }
            className="h-4 w-4 cursor-pointer accent-cyan-400"
          />
        </div>

        <div className="flex items-center justify-between gap-3 rounded-xl border border-cyan-500/15 bg-[#080d18] p-3">
          <div className="flex items-center gap-2">
            <Fingerprint className="h-4 w-4 text-cyan-300" />
            <div>
              <p className="text-xs font-semibold text-slate-100">
                Biometric Hardware Unlock (Android BiometricPrompt / Web Platform Auth)
              </p>
              <p className="text-[11px] text-slate-400">
                {biometricSupported
                  ? "Platform authenticator detected on this browser"
                  : "Available natively on Android via BiometricPrompt; use PIN on unsupported browsers"}
              </p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={settings.biometricEnabled}
            disabled={!settings.pinEnabled}
            onChange={(e) =>
              onUpdateSettings({
                ...settings,
                biometricEnabled: e.target.checked,
              })
            }
            className="h-4 w-4 cursor-pointer accent-cyan-400 disabled:opacity-40"
          />
        </div>
      </div>

      {/* Security Boundaries & Data Export / Delete */}
      <div className="rounded-xl border border-slate-800 bg-[#04070e] p-3.5 text-xs text-slate-300">
        <p className="font-semibold text-cyan-200">Verified Privacy Boundaries</p>
        <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[11px] text-slate-400">
          <li>Gemini API keys remain strictly on the Node/Express server or Android Firebase AI Logic.</li>
          <li>Microphone never records secretly; recording begins only after explicit user action.</li>
          <li>Passwords, PINs, OTPs, and API keys are automatically rejected from AI Memory.</li>
        </ul>
      </div>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={onExportAllData}
          className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 py-2 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25"
        >
          <Download className="h-4 w-4" />
          <span>Export My Data (.json)</span>
        </button>

        <button
          type="button"
          onClick={() => setConfirmDeleteAll(true)}
          className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-rose-500/45 bg-rose-950/30 px-3 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-950/50"
        >
          <Trash2 className="h-4 w-4" />
          <span>Delete All Stored Data</span>
        </button>
      </div>

      {confirmDeleteAll && (
        <div
          role="dialog"
          aria-label="Confirm delete all user data"
          className="rounded-xl border border-rose-500/60 bg-rose-950/40 p-3.5"
        >
          <p className="text-xs font-semibold text-rose-200">
            Permanently delete all local notes, reminders, chats, AI memories, and PIN vault?
          </p>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={() => {
                onDeleteAllData();
                setConfirmDeleteAll(false);
                setStatusMessage("All local user data has been wiped.");
              }}
              className="cursor-pointer rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white"
            >
              Confirm Permanent Delete
            </button>
            <button
              type="button"
              onClick={() => setConfirmDeleteAll(false)}
              className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300"
            >
              Cancel
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
