import { useRef, useState } from "react";
import {
  AlertTriangle,
  Check,
  CloudOff,
  CloudUpload,
  Download,
  GitMerge,
  Info,
  Smartphone,
  Upload,
} from "lucide-react";
import type {
  ChatMessage,
  LanguageMode,
  NoteItem,
  ReminderItem,
  SyncBundle,
  SyncConflict,
} from "../types";
import {
  buildSyncBundle,
  getOrCreateDeviceId,
  reconcileSyncBundles,
} from "../utils/syncEngine";

interface SyncCenterModuleProps {
  syncEnabled: boolean;
  lastSyncAt: string | null;
  onToggleSync: (enabled: boolean) => void;
  notes: NoteItem[];
  reminders: ReminderItem[];
  chats: ChatMessage[];
  language: LanguageMode;
  voiceSpeed: number;
  voiceVolume: number;
  manualOfflineMode: boolean;
  onApplySyncedState: (params: {
    notes: NoteItem[];
    reminders: ReminderItem[];
    chats: ChatMessage[];
    language: LanguageMode;
    voiceSpeed: number;
    voiceVolume: number;
    syncedAtIso: string;
  }) => void;
}

export function SyncCenterModule({
  syncEnabled,
  lastSyncAt,
  onToggleSync,
  notes,
  reminders,
  chats,
  language,
  voiceSpeed,
  voiceVolume,
  manualOfflineMode,
  onApplySyncedState,
}: SyncCenterModuleProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [deviceLabel, setDeviceLabel] = useState("My Computer / Browser");
  const [pendingConflicts, setPendingConflicts] = useState<SyncConflict[]>([]);
  const [stagingNotes, setStagingNotes] = useState<NoteItem[] | null>(null);
  const [stagingReminders, setStagingReminders] = useState<
    ReminderItem[] | null
  >(null);
  const [stagingChats, setStagingChats] = useState<ChatMessage[] | null>(null);
  const [stagingPrefs, setStagingPrefs] = useState<{
    language: LanguageMode;
    voiceSpeed: number;
    voiceVolume: number;
  } | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);

  const localDeviceId = getOrCreateDeviceId();

  const buildCurrentBundle = (): SyncBundle =>
    buildSyncBundle({
      deviceLabel,
      notes,
      reminders,
      preferences: {
        language,
        voiceSpeed,
        voiceVolume,
        offlineModeManual: manualOfflineMode,
        updatedAtIso: new Date().toISOString(),
      },
      chats,
    });

  const handleExportSyncBundle = () => {
    const bundle = buildCurrentBundle();
    const blob = new Blob([JSON.stringify(bundle, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `jassi-sync-${bundle.deviceId}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    setSyncMessage(
      `Exported signed sync snapshot from ${bundle.deviceLabel} (${bundle.notes.length} notes, ${bundle.reminders.length} reminders, ${bundle.chats.length} messages).`
    );
  };

  const processIncomingBundle = (incoming: SyncBundle) => {
    if (!syncEnabled) {
      setSyncError("Enable Synchronization above before importing another device's snapshot.");
      return;
    }
    setSyncError(null);
    const localBundle = buildCurrentBundle();
    const reconciled = reconcileSyncBundles(localBundle, incoming);

    if (reconciled.conflicts.length === 0) {
      const nowIso = new Date().toISOString();
      onApplySyncedState({
        notes: reconciled.mergedNotes,
        reminders: reconciled.mergedReminders,
        chats: reconciled.mergedChats,
        language: reconciled.mergedPreferences.language,
        voiceSpeed: reconciled.mergedPreferences.voiceSpeed,
        voiceVolume: reconciled.mergedPreferences.voiceVolume,
        syncedAtIso: nowIso,
      });
      setSyncMessage(
        `Synced cleanly with "${incoming.deviceLabel}" — ${reconciled.mergedNotes.length} notes & ${reconciled.mergedReminders.length} reminders merged with zero conflicts.`
      );
      return;
    }

    // Hold staged merge and ask user to resolve each conflict explicitly
    setStagingNotes(reconciled.mergedNotes);
    setStagingReminders(reconciled.mergedReminders);
    setStagingChats(reconciled.mergedChats);
    setStagingPrefs({
      language: reconciled.mergedPreferences.language,
      voiceSpeed: reconciled.mergedPreferences.voiceSpeed,
      voiceVolume: reconciled.mergedPreferences.voiceVolume,
    });
    setPendingConflicts(reconciled.conflicts);
    setSyncMessage(
      `Detected ${reconciled.conflicts.length} edit conflict(s) with "${incoming.deviceLabel}". Choose how to resolve each below.`
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await file.text();
      const parsed = JSON.parse(raw) as SyncBundle;
      if (parsed.version !== 1 || !Array.isArray(parsed.notes)) {
        throw new Error("Invalid JASSI sync snapshot format.");
      }
      processIncomingBundle(parsed);
    } catch (err: unknown) {
      setSyncError(
        err instanceof Error ? err.message : "Could not read sync file."
      );
    } finally {
      e.target.value = "";
    }
  };

  const resolveConflict = (
    conflict: SyncConflict,
    choice: "local" | "incoming" | "both"
  ) => {
    let nextNotes = stagingNotes ?? notes;
    let nextReminders = stagingReminders ?? reminders;
    let nextPrefs = stagingPrefs ?? { language, voiceSpeed, voiceVolume };

    if (conflict.kind === "note") {
      const loc = conflict.localItem as NoteItem;
      const inc = conflict.incomingItem as NoteItem;
      if (choice === "incoming") {
        nextNotes = nextNotes.map((n) => (n.id === inc.id ? inc : n));
      } else if (choice === "both") {
        const copyNote: NoteItem = {
          ...inc,
          id: `${inc.id}-copy-${Date.now().toString(36)}`,
          title: `${inc.title} (Synced Copy)`,
        };
        nextNotes = [copyNote, ...nextNotes];
      } else {
        nextNotes = nextNotes.map((n) => (n.id === loc.id ? loc : n));
      }
      setStagingNotes(nextNotes);
    } else if (conflict.kind === "reminder") {
      const loc = conflict.localItem as ReminderItem;
      const inc = conflict.incomingItem as ReminderItem;
      if (choice === "incoming") {
        nextReminders = nextReminders.map((r) => (r.id === inc.id ? inc : r));
      } else if (choice === "both") {
        nextReminders = [
          {
            ...inc,
            id: `${inc.id}-copy-${Date.now().toString(36)}`,
            title: `${inc.title} (Synced)`,
          },
          ...nextReminders,
        ];
      } else {
        nextReminders = nextReminders.map((r) => (r.id === loc.id ? loc : r));
      }
      setStagingReminders(nextReminders);
    } else if (conflict.kind === "preference") {
      const incPref = conflict.incomingItem as {
        language: LanguageMode;
        voiceSpeed: number;
        voiceVolume: number;
      };
      if (choice === "incoming") {
        nextPrefs = {
          language: incPref.language,
          voiceSpeed: incPref.voiceSpeed,
          voiceVolume: incPref.voiceVolume,
        };
        setStagingPrefs(nextPrefs);
      }
    }

    const remaining = pendingConflicts.filter((c) => c.id !== conflict.id);
    setPendingConflicts(remaining);

    if (remaining.length === 0) {
      const nowIso = new Date().toISOString();
      onApplySyncedState({
        notes: nextNotes,
        reminders: nextReminders,
        chats: stagingChats ?? chats,
        language: nextPrefs.language,
        voiceSpeed: nextPrefs.voiceSpeed,
        voiceVolume: nextPrefs.voiceVolume,
        syncedAtIso: nowIso,
      });
      setStagingNotes(null);
      setStagingReminders(null);
      setStagingChats(null);
      setStagingPrefs(null);
      setSyncMessage("All conflicts resolved and multi-device state applied!");
    }
  };

  return (
    <section
      aria-label="Multi-Device Synchronization"
      className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/10 text-cyan-300">
            {syncEnabled ? (
              <CloudUpload className="h-4.5 w-4.5" />
            ) : (
              <CloudOff className="h-4.5 w-4.5" />
            )}
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-cyan-200">
              Multi-Device Synchronization
            </h2>
            <p className="text-xs text-slate-400">
              Sync chats, notes, reminders, preferences &amp; resolve two-device edit conflicts
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleSync(!syncEnabled)}
          className={`min-h-[36px] cursor-pointer rounded-xl border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            syncEnabled
              ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-100"
              : "border-slate-700 bg-[#080d18] text-slate-300 hover:border-cyan-400/50"
          }`}
        >
          {syncEnabled ? "Sync: Enabled" : "Sync: Disabled"}
        </button>
      </div>

      {/* Firebase Project Status Banner (Honest Disclosure After User Declined Provisioning) */}
      <div className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-950/25 px-3.5 py-3 text-xs text-amber-100">
        <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
        <div className="space-y-1">
          <p className="font-semibold text-amber-200">
            Firebase Cloud Auto-Sync Not Configured (Setup Skipped)
          </p>
          <p className="text-[11px] leading-relaxed text-amber-100/85">
            Automatic Firebase Authentication &amp; Firestore cloud sync requires configuring a Firebase project first. Until you connect your Firebase project, you can use the <strong>Cross-Device Sync Snapshot Export / Import &amp; Conflict Resolver</strong> below between your Android phone and computer.
          </p>
        </div>
      </div>

      {syncMessage && (
        <div className="flex items-center gap-2 rounded-xl border border-cyan-500/40 bg-cyan-950/30 px-3.5 py-2.5 text-xs text-cyan-100">
          <Check className="h-4 w-4 shrink-0 text-cyan-300" />
          <span>{syncMessage}</span>
        </div>
      )}

      {syncError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-xl border border-rose-500/45 bg-rose-950/35 px-3.5 py-2.5 text-xs text-rose-200"
        >
          <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" />
          <span>{syncError}</span>
        </div>
      )}

      {/* Device Identity & Snapshot Actions */}
      <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#080d18] p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-cyan-200">
            <Smartphone className="h-4 w-4" />
            <span>Device ID: <code className="text-slate-300">{localDeviceId}</code></span>
          </div>
          <span className="text-[11px] text-slate-400">
            Last Sync: {lastSyncAt ? new Date(lastSyncAt).toLocaleString() : "Never"}
          </span>
        </div>

        <input
          type="text"
          value={deviceLabel}
          onChange={(e) => setDeviceLabel(e.target.value)}
          placeholder="Device name (e.g. Bibek Laptop or Android Phone)"
          className="min-h-[38px] w-full rounded-lg border border-cyan-500/25 bg-[#04070e] px-3 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
        />

        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!syncEnabled}
            onClick={handleExportSyncBundle}
            className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-cyan-400 px-3 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
          >
            <Download className="h-4 w-4" />
            <span>Export Sync Snapshot</span>
          </button>

          <button
            type="button"
            disabled={!syncEnabled}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex min-h-[40px] flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-cyan-400/45 bg-cyan-500/15 px-3 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25 disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Upload className="h-4 w-4" />
            <span>Import &amp; Merge Device File</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={(e) => void handleImportFile(e)}
            className="hidden"
          />
        </div>
      </div>

      {/* Conflict Resolution Panel */}
      {pendingConflicts.length > 0 && (
        <div className="space-y-2.5 rounded-xl border border-amber-400/60 bg-amber-950/20 p-4">
          <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
            <GitMerge className="h-4 w-4" />
            <span>Resolve Multi-Device Conflicts ({pendingConflicts.length})</span>
          </div>

          {pendingConflicts.map((conflict) => (
            <div
              key={conflict.id}
              className="space-y-2 rounded-lg border border-cyan-500/25 bg-[#080d18] p-3 text-xs"
            >
              <p className="font-semibold text-cyan-100">{conflict.title}</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <div className="rounded border border-slate-800 bg-[#04070e] p-2">
                  <p className="text-[10px] font-semibold text-cyan-300">
                    THIS DEVICE
                  </p>
                  <p className="mt-0.5 text-slate-200">{conflict.localSummary}</p>
                </div>
                <div className="rounded border border-slate-800 bg-[#04070e] p-2">
                  <p className="text-[10px] font-semibold text-amber-300">
                    INCOMING DEVICE
                  </p>
                  <p className="mt-0.5 text-slate-200">
                    {conflict.incomingSummary}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => resolveConflict(conflict, "local")}
                  className="cursor-pointer rounded-lg border border-cyan-500/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-100"
                >
                  Keep This Device
                </button>
                <button
                  type="button"
                  onClick={() => resolveConflict(conflict, "incoming")}
                  className="cursor-pointer rounded-lg border border-amber-400/40 bg-amber-500/15 px-2.5 py-1 text-[11px] font-medium text-amber-100"
                >
                  Use Incoming
                </button>
                {conflict.kind !== "preference" && (
                  <button
                    type="button"
                    onClick={() => resolveConflict(conflict, "both")}
                    className="cursor-pointer rounded-lg border border-emerald-400/40 bg-emerald-500/15 px-2.5 py-1 text-[11px] font-medium text-emerald-100"
                  >
                    Keep Both
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Firebase Setup Instructions (For Enabling Live Cloud Sync Later) */}
      <div className="rounded-xl border border-slate-800 bg-[#04070e] p-3.5 text-xs text-slate-300">
        <p className="font-semibold text-cyan-200">
          Firebase Cloud Sync Setup Instructions (Optional)
        </p>
        <ol className="mt-1.5 list-decimal space-y-1 pl-4 text-[11px] text-slate-400">
          <li>Create a Firebase project in Firebase Console and enable <strong>Google Sign-In</strong> under Authentication.</li>
          <li>Create a <strong>Cloud Firestore</strong> database and deploy owner-only access rules (<code className="text-cyan-300">allow read, write: if request.auth != null &amp;&amp; request.auth.uid == userId;</code>) for <code className="text-cyan-300">/users/&#123;userId&#125;/...</code>.</li>
          <li>For Android, place <code className="text-cyan-300">google-services.json</code> in <code className="text-cyan-300">android/app/</code> and enable <code className="text-cyan-300">firebase-auth</code> &amp; <code className="text-cyan-300">firebase-firestore</code>.</li>
        </ol>
      </div>
    </section>
  );
}
