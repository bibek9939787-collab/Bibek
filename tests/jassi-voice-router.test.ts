import assert from "node:assert/strict";
import test from "node:test";
import {
  parseConfirmationReply,
  routeVoiceCommand,
  stripWakePrefix,
} from "../src/utils/voiceCommandRouter.ts";
import { runOfflineAssistant } from "../src/utils/offlineAiEngine.ts";
import { isVoiceStopCommand } from "../src/utils/voiceStateMachine.ts";

test("Wake prefix stripping handles Hindi, Nepali, and English greetings", () => {
  assert.equal(stripWakePrefix("Hey Jassi, open YouTube."), "open YouTube.");
  assert.equal(stripWakePrefix("Jassi, aaj ka weather batao."), "aaj ka weather batao.");
  assert.equal(stripWakePrefix("हे जस्सी, हिंदी में बोलो"), "हिंदी में बोलो");
  assert.equal(stripWakePrefix("Ok jessie, speak slower."), "speak slower.");
});

test("Confirmation parser accurately distinguishes confirm and cancel replies", () => {
  assert.equal(parseConfirmationReply("Yes"), "confirm");
  assert.equal(parseConfirmationReply("Confirm"), "confirm");
  assert.equal(parseConfirmationReply("हाँ करो"), "confirm");
  assert.equal(parseConfirmationReply("हो"), "confirm");
  assert.equal(parseConfirmationReply("No"), "cancel");
  assert.equal(parseConfirmationReply("Cancel"), "cancel");
  assert.equal(parseConfirmationReply("नहीं"), "cancel");
  assert.equal(parseConfirmationReply("होइन"), "cancel");
  assert.equal(parseConfirmationReply("tell me a joke"), null);
});

test("Feature 1: Voice Assistant commands", () => {
  assert.equal(routeVoiceCommand("Hey Jassi, listen to me.").action.type, "voice_listen");
  assert.equal(routeVoiceCommand("Stop voice chat.").action.type, "voice_stop");
  assert.equal(isVoiceStopCommand("Stop voice chat"), true);
  assert.equal(isVoiceStopCommand("voice chat band karo"), true);
  assert.equal(routeVoiceCommand("Pause listening.").action.type, "voice_pause");
  assert.equal(routeVoiceCommand("Mute").action.type, "voice_mute");
  assert.equal(routeVoiceCommand("Resume listening").action.type, "voice_resume");
  const slower = routeVoiceCommand("Speak slower.");
  assert.equal(slower.feature, 1);
  assert.deepEqual(slower.action, { type: "voice_speed", delta: "slower" });
  const faster = routeVoiceCommand("Speak faster.");
  assert.deepEqual(faster.action, { type: "voice_speed", delta: "faster" });
});

test("Feature 2: Real-Time Internet commands", () => {
  const weather = routeVoiceCommand("Jassi, aaj ka weather batao.");
  assert.equal(weather.feature, 2);
  assert.equal(weather.action.type, "internet_weather");
  assert.equal(weather.requiresConfirmation, false);

  const cityWeather = routeVoiceCommand("Kathmandu ka weather batao");
  assert.deepEqual(cityWeather.action, { type: "internet_weather", city: "Kathmandu" });

  const news = routeVoiceCommand("Latest news sunao.");
  assert.equal(news.feature, 2);
  assert.equal(news.action.type, "internet_news");

  const search = routeVoiceCommand("Jassi, search the internet.");
  assert.equal(search.feature, 2);
  assert.equal(search.action.type, "internet_search");

  const nepalTime = routeVoiceCommand("Nepal ka current time batao.");
  assert.equal(nepalTime.feature, 2);
  assert.equal(nepalTime.action.type, "internet_time");
  if (nepalTime.action.type === "internet_time") {
    assert.equal(nepalTime.action.timeZone, "Asia/Kathmandu");
  }
});

test("Feature 3: Android Phone Control commands require explicit confirmation", () => {
  const yt = routeVoiceCommand("Hey Jassi, open YouTube.");
  assert.equal(yt.feature, 3);
  assert.equal(yt.requiresConfirmation, true);
  assert.deepEqual(yt.action, { type: "device_open_app", appName: "YouTube" });

  const settings = routeVoiceCommand("Open settings.");
  assert.equal(settings.feature, 3);
  assert.equal(settings.requiresConfirmation, true);
  assert.equal(settings.action.type, "device_open_setting");

  const wifi = routeVoiceCommand("Turn on Wi-Fi settings.");
  assert.equal(wifi.feature, 3);
  assert.equal(wifi.requiresConfirmation, true);
  if (wifi.action.type === "device_open_setting") {
    assert.equal(wifi.action.setting, "wifi");
  }

  const alarm = routeVoiceCommand("Set an alarm for 6:30 AM.");
  assert.equal(alarm.feature, 3);
  assert.equal(alarm.requiresConfirmation, true);
  if (alarm.action.type === "device_set_alarm") {
    assert.equal(alarm.action.hour, 6);
    assert.equal(alarm.action.minute, 30);
  }
});

test("Feature 4: Smart Reminders commands ask confirmation before save or delete", () => {
  const study = routeVoiceCommand("Remind me to study at 6 PM.");
  assert.equal(study.feature, 4);
  assert.equal(study.requiresConfirmation, true);
  assert.equal(study.action.type, "reminder_create");
  if (study.action.type === "reminder_create") {
    assert.equal(study.action.dueTime, "18:00");
    assert.equal(study.action.dailyStudy, true);
  }

  const hw = routeVoiceCommand("Tomorrow remind me about homework.");
  assert.equal(hw.feature, 4);
  assert.equal(hw.requiresConfirmation, true);
  assert.equal(hw.action.type, "reminder_create");
  if (hw.action.type === "reminder_create") {
    assert.match(hw.action.dueTime, /Tomorrow/i);
  }

  const hindiRem = routeVoiceCommand("Jassi, mujhe kal padhai ka reminder dena.");
  assert.equal(hindiRem.feature, 4);
  assert.equal(hindiRem.requiresConfirmation, true);
  if (hindiRem.action.type === "reminder_create") {
    assert.equal(hindiRem.action.dailyStudy, true);
    assert.match(hindiRem.action.dueTime, /Tomorrow/i);
  }

  const show = routeVoiceCommand("Show my reminders.");
  assert.equal(show.action.type, "reminder_show");

  const del = routeVoiceCommand("Delete my completed reminder.");
  assert.equal(del.feature, 4);
  assert.equal(del.requiresConfirmation, true);
  assert.equal(del.action.type, "reminder_delete_completed");
});

test("Feature 5: Personal AI Personality & Language", () => {
  const hi = routeVoiceCommand("Jassi, Hindi mein baat karo.");
  assert.equal(hi.feature, 5);
  assert.deepEqual(hi.action, { type: "personality_set_language", targetLanguage: "hi" });

  const ne = routeVoiceCommand("Speak in Nepali.");
  assert.deepEqual(ne.action, { type: "personality_set_language", targetLanguage: "ne" });

  const voiceChange = routeVoiceCommand("Change your voice.");
  assert.equal(voiceChange.action.type, "personality_change_voice");

  const style = routeVoiceCommand("Use a friendly speaking style.");
  assert.deepEqual(style.action, { type: "personality_set_style", style: "friendly" });

  const remLang = routeVoiceCommand("Remember my language preference.");
  assert.equal(remLang.action.type, "personality_remember_language");
});

test("Feature 6: Offline AI & real local math evaluation", () => {
  const off = routeVoiceCommand("Jassi, switch to offline mode.");
  assert.equal(off.feature, 6);
  assert.deepEqual(off.action, { type: "offline_toggle", enabled: true });

  const calc = routeVoiceCommand("Jassi, 250 plus 350 calculate karo.");
  assert.equal(calc.feature, 6);
  assert.equal(calc.action.type, "offline_calculate");
  if (calc.action.type === "offline_calculate") {
    const out = runOfflineAssistant({
      query: calc.action.expression,
      language: "auto",
      notes: [],
      reminders: [],
    });
    assert.match(out.reply, /600/);
  }

  assert.equal(routeVoiceCommand("Open my saved notes.").action.type, "offline_open_notes");
  assert.equal(routeVoiceCommand("Check internet connection.").action.type, "offline_check_connection");
});

test("Feature 7: Document & Image Analysis", () => {
  const img = routeVoiceCommand("Analyze this image.");
  assert.equal(img.feature, 7);
  assert.equal(img.action.type, "doc_analyze");

  const pdf = routeVoiceCommand("Jassi, read this PDF.");
  assert.equal(pdf.feature, 7);
  if (pdf.action.type === "doc_analyze") {
    assert.equal(pdf.action.task, "ocr");
    assert.equal(pdf.action.preferPickerIfEmpty, true);
  }

  const diag = routeVoiceCommand("Explain this diagram.");
  if (diag.action.type === "doc_analyze") assert.equal(diag.action.task, "diagram");

  const sum = routeVoiceCommand("Summarize my uploaded document.");
  if (sum.action.type === "doc_analyze") assert.equal(sum.action.task, "summarize");
});

test("Feature 8: Coding Assistant", () => {
  assert.equal(routeVoiceCommand("Jassi, coding assistant kholo.").action.type, "coding_open");

  const web = routeVoiceCommand("Create an HTML website.");
  assert.equal(web.feature, 8);
  assert.equal(web.action.type, "coding_generate");
  if (web.action.type === "coding_generate") {
    assert.equal(web.action.language, "html");
    assert.equal(web.action.isWebsite, true);
  }

  const py = routeVoiceCommand("Write Python code.");
  assert.equal(py.feature, 8);
  if (py.action.type === "coding_generate") assert.equal(py.action.language, "python");

  assert.equal(routeVoiceCommand("Find errors in my code.").action.type, "coding_find_errors");
  assert.equal(routeVoiceCommand("Explain this JavaScript.").action.type, "coding_explain");
});

test("Feature 9: AI Image Generator", () => {
  assert.equal(routeVoiceCommand("Jassi, image generator kholo.").action.type, "imagegen_open");

  const nature = routeVoiceCommand("Create a beautiful nature image.");
  assert.equal(nature.feature, 9);
  assert.equal(nature.action.type, "imagegen_create");

  const robot = routeVoiceCommand("Generate a futuristic robot picture.");
  assert.equal(robot.feature, 9);
  assert.equal(robot.action.type, "imagegen_create");

  const save = routeVoiceCommand("Save this generated image.");
  assert.equal(save.feature, 9);
  assert.equal(save.action.type, "imagegen_save");

  const unclear = routeVoiceCommand("Create an image");
  assert.equal(unclear.action.type, "clarify");
});

test("Extended Device Control + Feature 10 (Wellness) + Feature 11 (Visual AI)", () => {
  const torch = routeVoiceCommand("Turn on flashlight.");
  assert.equal(torch.feature, 3);
  assert.equal(torch.requiresConfirmation, true);
  assert.equal(torch.action.type, "device_open_setting");
  if (torch.action.type === "device_open_setting") {
    assert.equal(torch.action.setting, "flashlight");
  }

  const bt = routeVoiceCommand("Open Bluetooth settings.");
  assert.equal(bt.feature, 3);
  assert.equal(bt.requiresConfirmation, true);

  const stress = routeVoiceCommand("Aaj bahut stress lag raha hai.");
  assert.equal(stress.feature, 10);
  assert.equal(stress.action.type, "wellness_open");

  const breathe = routeVoiceCommand("Start breathing exercise.");
  assert.equal(breathe.feature, 10);
  assert.equal(breathe.action.type, "wellness_breathe");

  const vault = routeVoiceCommand("Open mood vault.");
  assert.equal(vault.feature, 10);
  assert.equal(vault.action.type, "wellness_vault");

  const qr = routeVoiceCommand("Scan QR code.");
  assert.equal(qr.feature, 11);
  assert.equal(qr.action.type, "vision_qr");

  const cam = routeVoiceCommand("Open visual AI camera.");
  assert.equal(cam.feature, 11);
  assert.equal(cam.action.type, "vision_open");

  const tr = routeVoiceCommand("Translate with camera.");
  assert.equal(tr.feature, 11);
  assert.equal(tr.action.type, "vision_translate");
});

test("Live /api/voice-route endpoint responds cleanly for complex multilingual phrasing", async () => {
  const baseUrl = process.env.TEST_BASE_URL || "http://127.0.0.1:3000";
  const res = await fetch(`${baseUrl}/api/voice-route`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      transcript: "Jassi, kal subah padhai ka reminder set karna hai 7 baje",
      language: "auto",
    }),
  });
  assert.equal(res.status, 200);
  const data = (await res.json()) as { feature?: number; actionType?: string };
  assert.equal(typeof data.actionType, "string");
});
