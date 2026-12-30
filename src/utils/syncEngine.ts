import type {
  ChatMessage,
  NoteItem,
  ReminderItem,
  SyncBundle,
  SyncConflict,
  SyncPreferencesSnapshot,
} from "../types";

const DEVICE_ID_KEY = "jassi_ai_device_id_v1";
const SYNC_ENABLED_KEY = "jassi_ai_sync_enabled_v1";
const LAST_SYNC_AT_KEY = "jassi_ai_last_sync_at_v1";

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(DEVICE_ID_KEY);
    if (existing) return existing;
    const generated = `dev-${Date.now().toString(36)}-${Math.random()
      .toString(36)
      .slice(2, 7)}`;
    localStorage.setItem(DEVICE_ID_KEY, generated);
    return generated;
  } catch {
    return "dev-local";
  }
}

export function loadSyncEnabled(): boolean {
  try {
    return localStorage.getItem(SYNC_ENABLED_KEY) === "true";
  } catch {
    return false;
  }
}

export function saveSyncEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(SYNC_ENABLED_KEY, enabled ? "true" : "false");
  } catch {
    // ignore
  }
}

export function loadLastSyncAt(): string | null {
  try {
    return localStorage.getItem(LAST_SYNC_AT_KEY);
  } catch {
    return null;
  }
}

export function saveLastSyncAt(iso: string): void {
  try {
    localStorage.setItem(LAST_SYNC_AT_KEY, iso);
  } catch {
    // ignore
  }
}

export function buildSyncBundle(params: {
  deviceLabel: string;
  notes: NoteItem[];
  reminders: ReminderItem[];
  preferences: SyncPreferencesSnapshot;
  chats: ChatMessage[];
}): SyncBundle {
  return {
    version: 1,
    deviceId: getOrCreateDeviceId(),
    deviceLabel: params.deviceLabel || "JASSI Web Workstation",
    exportedAtIso: new Date().toISOString(),
    notes: params.notes.map((n) => ({
      ...n,
      updatedAtIso: n.updatedAtIso || new Date().toISOString(),
    })),
    reminders: params.reminders.map((r) => ({
      ...r,
      updatedAtIso: r.updatedAtIso || new Date().toISOString(),
    })),
    preferences: params.preferences,
    chats: params.chats.slice(-40),
  };
}

export interface ReconcileResult {
  mergedNotes: NoteItem[];
  mergedReminders: ReminderItem[];
  mergedPreferences: SyncPreferencesSnapshot;
  mergedChats: ChatMessage[];
  conflicts: SyncConflict[];
}

function noteSignature(note: NoteItem): string {
  return JSON.stringify({
    title: note.title,
    content: note.content,
    category: note.category || "General",
    pinned: Boolean(note.pinned),
    todos: note.todos || [],
  });
}

function reminderSignature(rem: ReminderItem): string {
  return JSON.stringify({
    title: rem.title,
    dueTime: rem.dueTime,
    completed: rem.completed,
  });
}

export function reconcileSyncBundles(
  local: SyncBundle,
  incoming: SyncBundle
): ReconcileResult {
  const conflicts: SyncConflict[] = [];

  // 1. Reconcile Notes
  const localNotesMap = new Map(local.notes.map((n) => [n.id, n]));
  const mergedNotesMap = new Map(local.notes.map((n) => [n.id, n]));

  for (const incNote of incoming.notes) {
    const locNote = localNotesMap.get(incNote.id);
    if (!locNote) {
      mergedNotesMap.set(incNote.id, incNote);
      continue;
    }
    if (noteSignature(locNote) === noteSignature(incNote)) {
      continue;
    }
    // Real edit conflict on the same note ID across two devices
    conflicts.push({
      id: `conflict-note-${incNote.id}`,
      kind: "note",
      title: `Note edited on both devices: "${locNote.title}"`,
      localSummary: `${locNote.title}: ${locNote.content.slice(0, 90)}`,
      incomingSummary: `${incNote.title}: ${incNote.content.slice(0, 90)}`,
      localUpdatedAt: locNote.updatedAtIso || local.exportedAtIso,
      incomingUpdatedAt: incNote.updatedAtIso || incoming.exportedAtIso,
      localItem: locNote,
      incomingItem: incNote,
    });
  }

  // 2. Reconcile Reminders
  const localRemMap = new Map(local.reminders.map((r) => [r.id, r]));
  const mergedRemMap = new Map(local.reminders.map((r) => [r.id, r]));

  for (const incRem of incoming.reminders) {
    const locRem = localRemMap.get(incRem.id);
    if (!locRem) {
      mergedRemMap.set(incRem.id, incRem);
      continue;
    }
    if (reminderSignature(locRem) === reminderSignature(incRem)) {
      continue;
    }
    conflicts.push({
      id: `conflict-rem-${incRem.id}`,
      kind: "reminder",
      title: `Reminder conflict: "${locRem.title}"`,
      localSummary: `${locRem.title} (${locRem.dueTime}) [${locRem.completed ? "Done" : "Pending"}]`,
      incomingSummary: `${incRem.title} (${incRem.dueTime}) [${incRem.completed ? "Done" : "Pending"}]`,
      localUpdatedAt: locRem.updatedAtIso || local.exportedAtIso,
      incomingUpdatedAt: incRem.updatedAtIso || incoming.exportedAtIso,
      localItem: locRem,
      incomingItem: incRem,
    });
  }

  // 3. Reconcile Preferences
  let mergedPreferences = local.preferences;
  const prefDiff =
    local.preferences.language !== incoming.preferences.language ||
    local.preferences.voiceSpeed !== incoming.preferences.voiceSpeed ||
    local.preferences.voiceVolume !== incoming.preferences.voiceVolume;
  if (prefDiff) {
    conflicts.push({
      id: "conflict-preferences",
      kind: "preference",
      title: "Voice & Language Preferences differ between devices",
      localSummary: `Lang: ${local.preferences.language}, Speed: ${local.preferences.voiceSpeed}x, Vol: ${Math.round(
        local.preferences.voiceVolume * 100
      )}%`,
      incomingSummary: `Lang: ${incoming.preferences.language}, Speed: ${incoming.preferences.voiceSpeed}x, Vol: ${Math.round(
        incoming.preferences.voiceVolume * 100
      )}%`,
      localUpdatedAt: local.preferences.updatedAtIso,
      incomingUpdatedAt: incoming.preferences.updatedAtIso,
      localItem: local.preferences,
      incomingItem: incoming.preferences,
    });
  } else if (
    Date.parse(incoming.preferences.updatedAtIso) >
    Date.parse(local.preferences.updatedAtIso)
  ) {
    mergedPreferences = incoming.preferences;
  }

  // 4. Reconcile Chats by unique message ID preserving chronological order
  const chatMap = new Map<string, ChatMessage>();
  for (const msg of local.chats) {
    chatMap.set(msg.id, msg);
  }
  for (const msg of incoming.chats) {
    if (!chatMap.has(msg.id)) {
      chatMap.set(msg.id, msg);
    }
  }

  return {
    mergedNotes: Array.from(mergedNotesMap.values()),
    mergedReminders: Array.from(mergedRemMap.values()),
    mergedPreferences,
    mergedChats: Array.from(chatMap.values()).slice(-40),
    conflicts,
  };
}
