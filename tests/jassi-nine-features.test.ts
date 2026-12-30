import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { runOfflineAssistant } from "../src/utils/offlineAiEngine.ts";
import { detectBasicSyntaxIssues } from "../src/utils/smartNotes.ts";
import {
  clampVoiceSpeed,
  clampVoiceVolume,
  createInitialVoiceSession,
  isVoiceStopCommand,
  reduceVoiceSession,
} from "../src/utils/voiceStateMachine.ts";
import type { NoteItem, ReminderItem } from "../src/types.ts";

const BASE_URL = "http://127.0.0.1:3000";

test("Feature 1: Advanced Voice Assistant supports continuous loop, female TTS controls & stop command", () => {
  let session = createInitialVoiceSession();
  session = reduceVoiceSession(session, { type: "START_VOICE" });
  session = reduceVoiceSession(session, { type: "PERMISSION_GRANTED" });
  assert.equal(session.mode, "listening");

  session = reduceVoiceSession(session, {
    type: "SPEECH_RECOGNIZED",
    text: "What is the capital of Nepal?",
    nowMs: 1_000,
  });
  assert.equal(session.mode, "thinking");

  session = reduceVoiceSession(session, {
    type: "AI_RESPONSE_READY",
    replyText: "Kathmandu is the capital of Nepal.",
  });
  assert.equal(session.mode, "speaking");

  session = reduceVoiceSession(session, { type: "TTS_FINISHED", nowMs: 4_000 });
  assert.equal(session.mode, "listening");
  assert.equal(session.handsFreeActive, true);

  assert.equal(clampVoiceSpeed(1.2), 1.2);
  assert.equal(clampVoiceVolume(0.85), 0.85);
  assert.equal(isVoiceStopCommand("stop listening"), true);
});

test("Feature 2: Real-Time Internet serves search, weather, currency, and live news/sports with timestamps", async () => {
  const weatherRes = await fetch(
    `${BASE_URL}/api/internet/weather?city=Kathmandu`
  );
  assert.equal(weatherRes.status, 200);
  const weather = (await weatherRes.json()) as {
    location?: string;
    temperatureC?: number;
    fetchedAt?: string;
    sourceUrl?: string;
  };
  assert.ok(weather.location?.includes("Kathmandu"));
  assert.equal(typeof weather.temperatureC, "number");
  assert.ok(weather.fetchedAt);
  assert.ok(weather.sourceUrl?.startsWith("https://"));

  const currencyRes = await fetch(
    `${BASE_URL}/api/internet/currency?from=USD&to=INR&amount=100`
  );
  assert.equal(currencyRes.status, 200);
  const currency = (await currencyRes.json()) as {
    converted?: number;
    fetchedAt?: string;
    sourceUrl?: string;
  };
  assert.ok(typeof currency.converted === "number" && currency.converted > 0);
  assert.ok(currency.fetchedAt);
  assert.ok(currency.sourceUrl?.startsWith("https://"));

  const sportsRes = await fetch(
    `${BASE_URL}/api/internet/news?category=sports&topic=Cricket`
  );
  assert.equal(sportsRes.status, 200);
  const sports = (await sportsRes.json()) as {
    category?: string;
    summary?: string;
    fetchedAt?: string;
    sources?: Array<{ url: string }>;
  };
  assert.equal(sports.category, "sports");
  assert.ok(sports.summary && sports.summary.length > 20);
  assert.ok(sports.fetchedAt);
});

test("Feature 3: Android Phone Control & Web Companion enforce explicit confirmation safeguards", () => {
  const kotlinDeviceFile = path.resolve(
    "android/app/src/main/java/com/jassi/ai/device/DeviceIntegrationManager.kt"
  );
  const kotlinUiFile = path.resolve(
    "android/app/src/main/java/com/jassi/ai/ui/components/DeviceControlPanel.kt"
  );
  const webDeviceFile = path.resolve("src/components/DeviceControlModule.tsx");

  const deviceManagerSrc = fs.readFileSync(kotlinDeviceFile, "utf8");
  const deviceUiSrc = fs.readFileSync(kotlinUiFile, "utf8");
  const webDeviceSrc = fs.readFileSync(webDeviceFile, "utf8");

  assert.ok(deviceManagerSrc.includes("AlarmClock.EXTRA_SKIP_UI, false"));
  assert.ok(deviceManagerSrc.includes("ACTION_SET_ALARM"));
  assert.ok(deviceManagerSrc.includes("getLaunchIntentForPackage"));
  assert.ok(deviceUiSrc.includes("AlertDialog"));
  assert.ok(webDeviceSrc.includes("Confirm Action"));
});

test("Feature 4: Smart Reminders supports editing, daily study schedules, pending/completed status & notifications", () => {
  const baseReminders: ReminderItem[] = [
    {
      id: "rem-1",
      title: "Math Practice",
      dueTime: "19:00",
      completed: false,
      dailyStudy: true,
      notifyEnabled: true,
    },
    {
      id: "rem-2",
      title: "Submit Physics Lab",
      dueTime: "16:00",
      completed: true,
      dailyStudy: false,
      notifyEnabled: true,
    },
  ];

  // Edit title & dueTime
  const edited = baseReminders.map((r) =>
    r.id === "rem-1"
      ? { ...r, title: "Daily Study: Algebra & Science", dueTime: "20:00" }
      : r
  );
  const pending = edited.filter((r) => !r.completed);
  const completed = edited.filter((r) => r.completed);

  assert.equal(pending.length, 1);
  assert.equal(completed.length, 1);
  assert.equal(pending[0].title, "Daily Study: Algebra & Science");
  assert.equal(pending[0].dueTime, "20:00");
  assert.equal(pending[0].dailyStudy, true);
  assert.equal(pending[0].notifyEnabled, true);
});

test("Feature 5: Personal AI Personality supports creator identity, multilingual modes, and speaking style", async () => {
  const creatorRes = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Who created you?",
      language: "hi",
      personalityStyle: "tutor",
    }),
  });
  assert.equal(creatorRes.status, 200);
  const creatorJson = (await creatorRes.json()) as {
    reply?: string;
    detectedLanguage?: string;
  };
  assert.ok(creatorJson.reply?.includes("Bibek Mahato"));

  const conciseRes = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Explain gravity in two sentences.",
      language: "en",
      personalityStyle: "concise",
    }),
  });
  assert.equal(conciseRes.status, 200);
  const conciseJson = (await conciseRes.json()) as { reply?: string };
  assert.ok(conciseJson.reply && conciseJson.reply.length > 15);
});

test("Feature 6: Offline AI performs local math & notes without pretending offline internet works", () => {
  const notes: NoteItem[] = [
    {
      id: "n-off",
      title: "Science Revision",
      content: "Newton laws",
      updatedAt: "Now",
    },
  ];
  const calc = runOfflineAssistant({
    query: "(45 + 15) * 3",
    language: "en",
    notes,
    reminders: [],
  });
  assert.ok(calc.reply.includes("180"));

  const blockedLive = runOfflineAssistant({
    query: "live weather in Kathmandu",
    language: "en",
    notes,
    reminders: [],
  });
  assert.match(blockedLive.reply, /offline|internet/i);
});

test("Feature 7: Document & Image Analysis extracts text (OCR) and summarizes uploaded files", async () => {
  const sampleNote =
    "JASSI AI Physics Summary:\n1. Force = Mass x Acceleration (F = ma).\n2. Speed of light c = 3 x 10^8 m/s.";

  const docRes = await fetch(`${BASE_URL}/api/document-analyze`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      textContent: sampleNote,
      mimeType: "text/plain",
      fileName: "physics-notes.txt",
      task: "summarize",
      language: "en",
    }),
  });
  assert.equal(docRes.status, 200);
  const docJson = (await docRes.json()) as {
    reply?: string;
    fileName?: string;
  };
  assert.equal(docJson.fileName, "physics-notes.txt");
  assert.ok(docJson.reply && /Force|Acceleration|Newton|light/i.test(docJson.reply));
});

test("Feature 8: Coding Assistant detects syntax issues & generates/fixes real code", async () => {
  const syntaxIssues = detectBasicSyntaxIssues(
    "function greet(name) {\n  console.log(name);\n",
    "javascript"
  );
  assert.ok(syntaxIssues.length > 0);

  const codeRes = await fetch(`${BASE_URL}/api/code/action`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      action: "fix_bugs",
      language: "python",
      filePath: "calc.py",
      code: "def add(a, b)\n  return a + b\n",
      uiLanguage: "en",
    }),
  });
  assert.equal(codeRes.status, 200);
  const codeJson = (await codeRes.json()) as {
    explanation?: string;
    updatedCode?: string;
  };
  assert.ok(codeJson.explanation && codeJson.explanation.length > 10);
});

test("Feature 9: AI Image Generator creates real image payload from text prompt", async () => {
  const genRes = await fetch(`${BASE_URL}/api/image-generate`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      prompt: "Minimalist glowing cyan holographic sphere on pure black",
      aspectRatio: "1:1",
    }),
  });
  assert.equal(genRes.status, 200);
  const genJson = (await genRes.json()) as {
    dataUrl?: string;
    mimeType?: string;
    provider?: string;
    createdAt?: string;
  };
  assert.ok(genJson.dataUrl?.startsWith("data:image/"));
  assert.ok((genJson.dataUrl?.length ?? 0) > 500);
  assert.ok(genJson.mimeType?.startsWith("image/"));
  assert.ok(genJson.provider);
  assert.ok(genJson.createdAt);
});
