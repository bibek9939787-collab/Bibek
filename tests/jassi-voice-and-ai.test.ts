import assert from "node:assert/strict";
import test from "node:test";
import {
  clampVoiceSpeed,
  clampVoiceVolume,
  createInitialVoiceSession,
  isLikelySelfSpeakerEcho,
  isVoiceStopCommand,
  reduceVoiceSession,
  retryWithExponentialBackoff,
} from "../src/utils/voiceStateMachine.ts";

const BASE_URL = "http://127.0.0.1:3000";

test("1. Multiple consecutive voice questions & automatic listening restart after each spoken answer", () => {
  let state = createInitialVoiceSession();

  // Press START VOICE -> permission granted -> listening
  state = reduceVoiceSession(state, { type: "START_VOICE" });
  assert.equal(state.mode, "requesting");
  assert.equal(state.handsFreeActive, true);

  state = reduceVoiceSession(state, { type: "PERMISSION_GRANTED" });
  assert.equal(state.mode, "listening");

  // Consecutive Question 1
  state = reduceVoiceSession(state, {
    type: "SPEECH_RECOGNIZED",
    text: "What is photosynthesis?",
    nowMs: 1_000,
  });
  assert.equal(state.mode, "thinking");
  assert.equal(state.questionCount, 1);

  state = reduceVoiceSession(state, {
    type: "AI_RESPONSE_READY",
    replyText: "Photosynthesis is how plants convert sunlight into energy.",
  });
  assert.equal(state.mode, "speaking");

  state = reduceVoiceSession(state, { type: "TTS_FINISHED", nowMs: 5_000 });
  assert.equal(state.mode, "listening");
  assert.equal(state.handsFreeActive, true);

  // Consecutive Question 2 (after echo window) without tapping START VOICE again
  state = reduceVoiceSession(state, {
    type: "SPEECH_RECOGNIZED",
    text: "Which gas is released during it?",
    nowMs: 8_500,
  });
  assert.equal(state.mode, "thinking");
  assert.equal(state.questionCount, 2);

  state = reduceVoiceSession(state, {
    type: "AI_RESPONSE_READY",
    replyText: "Oxygen gas is released as a byproduct.",
  });
  assert.equal(state.mode, "speaking");

  state = reduceVoiceSession(state, { type: "TTS_FINISHED", nowMs: 12_000 });
  assert.equal(state.mode, "listening");

  // Consecutive Question 3
  state = reduceVoiceSession(state, {
    type: "SPEECH_RECOGNIZED",
    text: "Answer in Hindi",
    nowMs: 16_000,
  });
  assert.equal(state.questionCount, 3);
  assert.equal(state.mode, "thinking");
});

test("2. Self-speaker echo guard prevents JASSI from answering her own speaker output", () => {
  let state = createInitialVoiceSession();
  state = reduceVoiceSession(state, { type: "START_VOICE" });
  state = reduceVoiceSession(state, { type: "PERMISSION_GRANTED" });
  state = reduceVoiceSession(state, {
    type: "SPEECH_RECOGNIZED",
    text: "Tell me about Mars",
    nowMs: 1_000,
  });
  state = reduceVoiceSession(state, {
    type: "AI_RESPONSE_READY",
    replyText: "Mars is the fourth planet from the Sun and has red iron oxide dust.",
  });
  state = reduceVoiceSession(state, { type: "TTS_FINISHED", nowMs: 4_000 });

  assert.equal(
    isLikelySelfSpeakerEcho(
      "fourth planet from the sun and has red iron oxide",
      { lastSpokenText: state.lastSpokenText, lastSpokenEndedAt: state.lastSpokenEndedAt },
      5_000
    ),
    true
  );

  // Mic picks up JASSI's own speaker tail 800ms after TTS ended -> must ignore
  state = reduceVoiceSession(state, {
    type: "SPEECH_RECOGNIZED",
    text: "Mars is the fourth planet from the Sun",
    nowMs: 4_800,
  });
  assert.equal(state.questionCount, 1);
  assert.equal(state.mode, "listening");
});

test("3. STOP VOICE and spoken stop phrases immediately end continuous voice loop", () => {
  let state = createInitialVoiceSession();
  state = reduceVoiceSession(state, { type: "START_VOICE" });
  state = reduceVoiceSession(state, { type: "PERMISSION_GRANTED" });
  assert.equal(state.mode, "listening");

  // Manual STOP VOICE
  state = reduceVoiceSession(state, { type: "STOP_VOICE" });
  assert.equal(state.mode, "off");
  assert.equal(state.handsFreeActive, false);

  // Late TTS finish must NOT re-enable listening after STOP VOICE
  state = reduceVoiceSession(state, { type: "TTS_FINISHED", nowMs: 2_000 });
  assert.equal(state.mode, "off");

  // Spoken stop phrases ("band ho jao jassi", "stop listening")
  assert.equal(isVoiceStopCommand("band ho jao jassi"), true);
  assert.equal(isVoiceStopCommand("please stop listening"), true);

  state = reduceVoiceSession(state, { type: "START_VOICE" });
  state = reduceVoiceSession(state, { type: "PERMISSION_GRANTED" });
  state = reduceVoiceSession(state, {
    type: "SPEECH_RECOGNIZED",
    text: "band ho jao jassi",
    nowMs: 5_000,
  });
  assert.equal(state.mode, "off");
  assert.equal(state.handsFreeActive, false);
});

test("4. MUTE SPEAKER, RESUME SPEAKER, and female voice speed/volume clamping", () => {
  let state = createInitialVoiceSession();
  state = reduceVoiceSession(state, { type: "START_VOICE" });
  state = reduceVoiceSession(state, { type: "PERMISSION_GRANTED" });
  state = reduceVoiceSession(state, { type: "MUTE_SPEAKER" });
  assert.equal(state.isMuted, true);

  state = reduceVoiceSession(state, {
    type: "SPEECH_RECOGNIZED",
    text: "Hi Jassi",
    nowMs: 1_000,
  });
  state = reduceVoiceSession(state, {
    type: "AI_RESPONSE_READY",
    replyText: "Hello Boss!",
  });
  // When muted, AI skips speaking and immediately keeps listening
  assert.equal(state.mode, "listening");

  state = reduceVoiceSession(state, { type: "RESUME_SPEAKER" });
  assert.equal(state.isMuted, false);

  assert.equal(clampVoiceSpeed(0.2), 0.7);
  assert.equal(clampVoiceSpeed(2.5), 1.4);
  assert.equal(clampVoiceSpeed(1.15), 1.15);
  assert.equal(clampVoiceVolume(-0.5), 0);
  assert.equal(clampVoiceVolume(1.8), 1);
  assert.equal(clampVoiceVolume(0.75), 0.75);
});

test("5. Microphone permission denial halts voice mode cleanly with clear error", () => {
  let state = createInitialVoiceSession();
  state = reduceVoiceSession(state, { type: "START_VOICE" });
  state = reduceVoiceSession(state, { type: "PERMISSION_DENIED" });

  assert.equal(state.mode, "error");
  assert.equal(state.handsFreeActive, false);
  assert.ok(state.errorMessage?.toLowerCase().includes("permission"));
});

test("6. Network disconnection recovers during transient glitches and shuts down cleanly after max retries", () => {
  let state = createInitialVoiceSession();
  state = reduceVoiceSession(state, { type: "START_VOICE" });
  state = reduceVoiceSession(state, { type: "PERMISSION_GRANTED" });

  // Attempts 1-3 remain active so continuous voice can recover
  for (let i = 1; i <= 3; i++) {
    state = reduceVoiceSession(state, { type: "NETWORK_ERROR", maxRetries: 3 });
    assert.equal(state.handsFreeActive, true);
    assert.equal(state.networkRetryCount, i);
  }

  // Attempt 4 exceeds retry budget -> transitions to disconnected error
  state = reduceVoiceSession(state, { type: "NETWORK_ERROR", maxRetries: 3 });
  assert.equal(state.mode, "error");
  assert.equal(state.handsFreeActive, false);
  assert.ok(state.errorMessage?.toLowerCase().includes("network disconnected"));
});

test("7. Live backend health, multi-turn conversation context, and Gemini 503 recovery behavior", async () => {
  const healthRes = await fetch(`${BASE_URL}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthJson = (await healthRes.json()) as { ok: boolean; assistant: string };
  assert.equal(healthJson.ok, true);
  assert.equal(healthJson.assistant, "JASSI AI");

  // Consecutive Turn 1 -> Turn 2 context test against live Gemini backend
  const turn1Res = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "Remember my project code name is CyanFalcon99.",
      language: "en",
      history: [],
    }),
  });
  assert.equal(turn1Res.status, 200);
  const turn1Data = (await turn1Res.json()) as { reply: string };
  assert.ok(turn1Data.reply.length > 0);

  const turn2Res = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "What is my project code name?",
      language: "en",
      history: [
        { role: "user", text: "Remember my project code name is CyanFalcon99." },
        { role: "assistant", text: turn1Data.reply },
      ],
    }),
  });
  assert.equal(turn2Res.status, 200);
  const turn2Data = (await turn2Res.json()) as { reply: string };
  assert.ok(
    turn2Data.reply.toLowerCase().includes("cyanfalcon99"),
    `Expected context memory reply to contain CyanFalcon99, got: ${turn2Data.reply}`
  );
});

test("8. Exponential backoff recovers from Gemini 503 UNAVAILABLE and fails fast on 403", async () => {
  let attempts = 0;
  const recovered = await retryWithExponentialBackoff(
    async () => {
      attempts += 1;
      if (attempts <= 2) {
        const err = new Error("503 Service Unavailable") as Error & {
          status?: number;
        };
        err.status = 503;
        throw err;
      }
      return "Recovered after 503";
    },
    { maxRetries: 3, baseDelayMs: 10 }
  );
  assert.equal(recovered, "Recovered after 503");
  assert.equal(attempts, 3);

  let authAttempts = 0;
  await assert.rejects(
    () =>
      retryWithExponentialBackoff(
        async () => {
          authAttempts += 1;
          const err = new Error("Forbidden") as Error & { status?: number };
          err.status = 403;
          throw err;
        },
        { maxRetries: 3, baseDelayMs: 10 }
      ),
    /Forbidden/
  );
  assert.equal(authAttempts, 1);
});

test("9. Live Gemini /api/chat replies in Hindi with auto language detection and recovers after duplicate guard", async () => {
  const hiRes = await fetch(`${BASE_URL}/api/chat`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      message: "भारत की राजधानी क्या है? कृपया एक वाक्य में हिंदी में बताइए।",
      language: "auto",
      history: [],
    }),
  });
  assert.equal(hiRes.status, 200);
  const hiData = (await hiRes.json()) as {
    reply: string;
    detectedLanguage: string;
  };
  assert.ok(hiData.reply.length > 0);
  assert.equal(hiData.detectedLanguage, "hi");
  assert.ok(
    hiData.reply.includes("दिल्ली") || hiData.reply.toLowerCase().includes("delhi"),
    `Expected capital reply in Hindi, got: ${hiData.reply}`
  );

  // Verify duplicate transcript within 2.5s leaves session in listening state rather than stalling
  let state = createInitialVoiceSession();
  state = reduceVoiceSession(state, { type: "START_VOICE" });
  state = reduceVoiceSession(state, { type: "PERMISSION_GRANTED" });
  state = reduceVoiceSession(state, {
    type: "SPEECH_RECOGNIZED",
    text: "Hello Jassi",
    nowMs: 1_000,
  });
  state = reduceVoiceSession(state, {
    type: "AI_RESPONSE_READY",
    replyText: "Hello Boss!",
  });
  state = reduceVoiceSession(state, { type: "TTS_FINISHED", nowMs: 2_000 });
  const afterDup = reduceVoiceSession(state, {
    type: "SPEECH_RECOGNIZED",
    text: "Hello Jassi",
    nowMs: 2_200,
  });
  assert.equal(afterDup.mode, "listening");
  assert.equal(afterDup.handsFreeActive, true);
});

test("10. Live Gemini /api/chat creator identity answers ONLY Bibek Mahato in Hindi", async () => {
  const queries = [
    "Who created you?",
    "तुम्हें किसने बनाया?",
    "तुम्हारा मालिक कौन है?",
  ];

  for (const q of queries) {
    const res = await fetch(`${BASE_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        message: q,
        language: "auto",
        history: [],
      }),
    });
    assert.equal(res.status, 200);
    const data = (await res.json()) as { reply: string };
    assert.ok(
      data.reply.includes("Bibek Mahato"),
      `Expected reply for "${q}" to include Bibek Mahato, got: ${data.reply}`
    );
    assert.ok(
      data.reply.includes("मुझे Bibek Mahato ने बनाया है"),
      `Expected reply for "${q}" to answer "मुझे Bibek Mahato ने बनाया है।", got: ${data.reply}`
    );
    for (const forbidden of ["Lavkush", "Alok", "Jasmin", "Ankita", "Chandani", "Dipika"]) {
      assert.equal(
        data.reply.includes(forbidden),
        false,
        `Reply must NOT mention ${forbidden}, got: ${data.reply}`
      );
    }
  }
});


