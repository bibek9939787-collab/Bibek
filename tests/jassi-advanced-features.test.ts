import assert from "node:assert/strict";
import test from "node:test";
import { runOfflineAssistant } from "../src/utils/offlineAiEngine.ts";
import {
  autoCategorizeNote,
  detectBasicSyntaxIssues,
  sortSmartNotes,
} from "../src/utils/smartNotes.ts";
import {
  clearEncryptedVault,
  clearPinRecord,
  decryptSensitiveJson,
  encryptSensitiveJson,
  hasPinConfigured,
  loadEncryptedVault,
  saveEncryptedVault,
  savePinHash,
  verifyPin,
} from "../src/utils/secureVault.ts";
import {
  buildSyncBundle,
  reconcileSyncBundles,
} from "../src/utils/syncEngine.ts";
import type { NoteItem, ReminderItem, SyncBundle } from "../src/types.ts";

const BASE_URL = "http://127.0.0.1:3000";

function installMemoryLocalStorage() {
  const store = new Map<string, string>();
  const mockStorage: Storage = {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key: string) {
      return store.has(key) ? (store.get(key) ?? null) : null;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key: string) {
      store.delete(key);
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
  };
  Object.defineProperty(globalThis, "localStorage", {
    value: mockStorage,
    configurable: true,
    writable: true,
  });
  return store;
}

test("1. Offline AI Mode executes local math, conversions, notes, reminders, and refuses to fake live online info", () => {
  const existingNotes: NoteItem[] = [
    {
      id: "n-1",
      title: "Python Study Plan",
      content: "Review functions and loops",
      updatedAt: "10:00 AM",
      category: "Coding",
      pinned: true,
    },
  ];
  const existingReminders: ReminderItem[] = [
    {
      id: "r-1",
      title: "Submit assignment",
      dueTime: "5:00 PM",
      completed: false,
    },
  ];

  // Arithmetic
  const calc = runOfflineAssistant({
    query: "25 * 14 + 90",
    language: "en",
    notes: existingNotes,
    reminders: existingReminders,
  });
  assert.ok(calc.reply.includes("440"), `Expected 440, got: ${calc.reply}`);

  // Percentage
  const pct = runOfflineAssistant({
    query: "15% of 800",
    language: "en",
    notes: existingNotes,
    reminders: existingReminders,
  });
  assert.ok(pct.reply.includes("120"), `Expected 120, got: ${pct.reply}`);

  // Square root & unit conversions
  const sq = runOfflineAssistant({
    query: "sqrt 144",
    language: "en",
    notes: existingNotes,
    reminders: existingReminders,
  });
  assert.ok(sq.reply.includes("12"));

  const temp = runOfflineAssistant({
    query: "100 C to F",
    language: "en",
    notes: existingNotes,
    reminders: existingReminders,
  });
  assert.ok(temp.reply.includes("212°F"));

  // Offline note & reminder creation commands
  const noteCmd = runOfflineAssistant({
    query: "add note Buy robotics sensors tomorrow",
    language: "en",
    notes: existingNotes,
    reminders: existingReminders,
  });
  assert.ok(noteCmd.createdNote);
  assert.equal(noteCmd.createdNote?.content, "Buy robotics sensors tomorrow");

  const remCmd = runOfflineAssistant({
    query: "remind me to call Bibek Mahato at 7 PM",
    language: "en",
    notes: existingNotes,
    reminders: existingReminders,
  });
  assert.ok(remCmd.createdReminder);
  assert.equal(remCmd.createdReminder?.title, "call Bibek Mahato at 7 PM");

  // Creator identity works offline too
  const creator = runOfflineAssistant({
    query: "Who created you?",
    language: "auto",
    notes: existingNotes,
    reminders: existingReminders,
  });
  assert.ok(creator.reply.includes("Bibek Mahato"));

  // Never pretend online weather or news is available offline
  const weatherOffline = runOfflineAssistant({
    query: "What is the weather in Kathmandu today?",
    language: "en",
    notes: existingNotes,
    reminders: existingReminders,
  });
  assert.equal(weatherOffline.requiresOnline, true);
  assert.ok(weatherOffline.reply.toLowerCase().includes("offline mode"));
});

test("2. Smart Notes auto-categorization, pin sorting, and offline static code diagnostics", () => {
  assert.equal(
    autoCategorizeNote("Kotlin Coroutines", "Fix API bug in Android Studio"),
    "Coding"
  );
  assert.equal(
    autoCategorizeNote("Physics Exam", "Revise mechanics formula chapter 3"),
    "Study"
  );
  assert.equal(
    autoCategorizeNote("Weekly List", "Buy milk and fresh vegetables"),
    "Shopping"
  );

  const sorted = sortSmartNotes([
    {
      id: "1",
      title: "Unpinned newer",
      content: "a",
      updatedAt: "11:00",
      updatedAtIso: "2026-12-17T11:00:00.000Z",
      pinned: false,
    },
    {
      id: "2",
      title: "Pinned older",
      content: "b",
      updatedAt: "09:00",
      updatedAtIso: "2026-12-17T09:00:00.000Z",
      pinned: true,
    },
  ]);
  assert.equal(sorted[0].id, "2");

  // Offline static syntax checks
  const pyIssues = detectBasicSyntaxIssues(
    "def greet(name)\n  print(name)",
    "python"
  );
  assert.ok(pyIssues.some((d) => d.severity === "error" && d.line === 1));

  const jsIssues = detectBasicSyntaxIssues(
    "function test() {\n  return eval('2+2');\n",
    "javascript"
  );
  assert.ok(jsIssues.some((d) => d.message.includes("curly braces")));
  assert.ok(jsIssues.some((d) => d.message.includes("eval()")));

  const htmlIssues = detectBasicSyntaxIssues("just plain text", "html");
  assert.ok(htmlIssues.some((d) => d.severity === "warning"));
});

test("3. Privacy Vault enforces PBKDF2 PIN verification and AES-GCM encryption of sensitive notes/chats", async () => {
  installMemoryLocalStorage();
  clearPinRecord();
  clearEncryptedVault();

  assert.equal(hasPinConfigured(), false);
  await savePinHash("2468");
  assert.equal(hasPinConfigured(), true);

  assert.equal(await verifyPin("2468"), true);
  assert.equal(await verifyPin("9999"), false);

  const secretPayload = {
    notes: [
      {
        id: "sec-1",
        title: "Private Robotics Blueprint",
        content: "Top secret motor driver calibration constants 42-99-11",
      },
    ],
    chats: [{ id: "c-1", role: "user", text: "Private chat line" }],
  };

  const encrypted = await encryptSensitiveJson("2468", secretPayload);
  assert.ok(encrypted.ciphertextBase64.length > 20);
  // Plaintext note must not appear unencrypted inside ciphertext
  assert.equal(
    encrypted.ciphertextBase64.includes("Private Robotics Blueprint"),
    false
  );

  const decrypted = await decryptSensitiveJson<typeof secretPayload>(
    "2468",
    encrypted
  );
  assert.equal(decrypted.notes[0].title, "Private Robotics Blueprint");
  assert.equal(decrypted.chats[0].text, "Private chat line");

  // Wrong PIN must fail AES-GCM decryption
  await assert.rejects(() => decryptSensitiveJson("0000", encrypted));

  // Encrypted localStorage vault persistence round-trip
  await saveEncryptedVault("2468", secretPayload);
  const loadedOk = await loadEncryptedVault<typeof secretPayload>("2468");
  assert.equal(loadedOk?.notes[0].content, secretPayload.notes[0].content);
  const loadedWrong = await loadEncryptedVault<typeof secretPayload>("1111");
  assert.equal(loadedWrong, null);
});

test("4. Multi-Device Synchronization merges unique records and surfaces edit conflicts across two devices", () => {
  installMemoryLocalStorage();

  const phoneBundle = buildSyncBundle({
    deviceLabel: "Bibek Phone",
    notes: [
      {
        id: "shared-note-1",
        title: "Project Roadmap",
        content: "Phone edit: add voice coding first",
        updatedAt: "09:00 AM",
        updatedAtIso: "2026-12-17T09:00:00.000Z",
        category: "Work",
      },
      {
        id: "phone-only-note",
        title: "Grocery",
        content: "Buy coffee beans",
        updatedAt: "09:10 AM",
        updatedAtIso: "2026-12-17T09:10:00.000Z",
        category: "Shopping",
      },
    ],
    reminders: [
      {
        id: "shared-rem-1",
        title: "Team Sync",
        dueTime: "6:00 PM",
        completed: false,
        updatedAtIso: "2026-12-17T09:00:00.000Z",
      },
    ],
    preferences: {
      language: "en",
      voiceSpeed: 1.0,
      voiceVolume: 0.9,
      offlineModeManual: false,
      updatedAtIso: "2026-12-17T09:00:00.000Z",
    },
    chats: [
      {
        id: "m-1",
        role: "user",
        text: "Hello from phone",
        timestamp: "09:00 AM",
      },
    ],
  });

  const laptopBundle: SyncBundle = {
    version: 1,
    deviceId: "dev-laptop-2",
    deviceLabel: "Bibek Laptop",
    exportedAtIso: "2026-12-17T10:30:00.000Z",
    notes: [
      {
        id: "shared-note-1",
        title: "Project Roadmap",
        content: "Laptop edit: add Android BiometricPrompt first",
        updatedAt: "09:00 AM",
        updatedAtIso: "2026-12-17T10:30:00.000Z",
        category: "Work",
      },
      {
        id: "laptop-only-note",
        title: "Kotlin snippet",
        content: "fun main() = println(\"JASSI\")",
        updatedAt: "10:15 AM",
        updatedAtIso: "2026-12-17T10:15:00.000Z",
        category: "Coding",
      },
    ],
    reminders: [
      {
        id: "shared-rem-1",
        title: "Team Sync",
        dueTime: "7:30 PM",
        completed: true,
        updatedAtIso: "2026-12-17T10:30:00.000Z",
      },
    ],
    preferences: {
      language: "hi",
      voiceSpeed: 1.15,
      voiceVolume: 0.9,
      offlineModeManual: false,
      updatedAtIso: "2026-12-17T10:30:00.000Z",
    },
    chats: [
      {
        id: "m-1",
        role: "user",
        text: "Hello from phone",
        timestamp: "09:00 AM",
      },
      {
        id: "m-2",
        role: "assistant",
        text: "Namaste Boss from laptop",
        timestamp: "10:30 AM",
      },
    ],
  };

  const reconciled = reconcileSyncBundles(phoneBundle, laptopBundle);

  // Non-conflicting notes and chat messages merge cleanly without loss
  assert.ok(reconciled.mergedNotes.some((n) => n.id === "phone-only-note"));
  assert.ok(reconciled.mergedNotes.some((n) => n.id === "laptop-only-note"));
  assert.equal(reconciled.mergedChats.length, 2);

  // All 3 real cross-device conflicts must be flagged for explicit resolution
  assert.equal(reconciled.conflicts.length, 3);
  assert.ok(reconciled.conflicts.some((c) => c.kind === "note"));
  assert.ok(reconciled.conflicts.some((c) => c.kind === "reminder"));
  assert.ok(reconciled.conflicts.some((c) => c.kind === "preference"));
});

test("5. Live Gemini Coding Studio generates real source code and detects/fixes bugs", async () => {
  const genRes = await fetch(`${BASE_URL}/api/code/generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: "Create a clean Python function to check if a number is prime",
      category: "ai_tool",
      primaryLanguage: "python",
      uiLanguage: "en",
    }),
  });
  assert.equal(genRes.status, 200);
  const genJson = (await genRes.json()) as {
    projectName: string;
    files: Array<{ path: string; language: string; content: string }>;
  };
  assert.ok(genJson.projectName.length > 0);
  assert.ok(genJson.files.length >= 1);
  assert.ok(
    genJson.files.some(
      (f) => f.content.includes("def ") && f.language === "python"
    )
  );

  const fixRes = await fetch(`${BASE_URL}/api/code/action`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "fix_bugs",
      filePath: "sum.js",
      codeLanguage: "javascript",
      code: "function sumArray(arr) {\n  let total = 0;\n  for (let i = 0; i <= arr.length; i++) {\n    total += arr[i];\n  }\n  return total;\n}",
      uiLanguage: "en",
    }),
  });
  assert.equal(fixRes.status, 200);
  const fixJson = (await fixRes.json()) as {
    explanation: string;
    updatedCode?: string;
  };
  assert.ok(fixJson.explanation.length > 10);
  assert.ok(
    fixJson.updatedCode?.includes("< arr.length"),
    `Expected fixed loop condition '< arr.length', got: ${fixJson.updatedCode}`
  );
});
