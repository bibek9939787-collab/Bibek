export interface EchoGuardState {
  lastSpokenText: string;
  lastSpokenEndedAt: number;
}

export const VOICE_STOP_PHRASES = [
  "stop voice chat",
  "stop voice",
  "stop listening",
  "band ho jao jassi",
  "jassi band karo",
  "voice chat band karo",
  "goodbye jassi",
  "बंद हो जाओ जस्सी",
  "जस्सी बंद करो",
  "वॉइस चैट बंद करो",
] as const;

export function isVoiceStopCommand(text: string): boolean {
  const lower = text.trim().toLowerCase();
  if (!lower) return false;
  return VOICE_STOP_PHRASES.some((phrase) => lower.includes(phrase));
}

export function normalizeForComparison(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Prevents JASSI from answering her own speaker output if room echo leaks into the mic
 * shortly after speech playback ends.
 */
export function isLikelySelfSpeakerEcho(
  transcript: string,
  guard: EchoGuardState,
  nowMs: number,
  echoWindowMs = 2600
): boolean {
  if (!guard.lastSpokenText || nowMs - guard.lastSpokenEndedAt > echoWindowMs) {
    return false;
  }

  const cleanTranscript = normalizeForComparison(transcript);
  const cleanSpoken = normalizeForComparison(guard.lastSpokenText);
  if (!cleanTranscript || !cleanSpoken) return false;

  if (cleanTranscript.length >= 8 && cleanSpoken.includes(cleanTranscript)) {
    return true;
  }

  const spokenWords = new Set(
    cleanSpoken.split(" ").filter((w) => w.length >= 3)
  );
  const heardWords = cleanTranscript.split(" ").filter((w) => w.length >= 3);
  if (heardWords.length < 3 || spokenWords.size === 0) return false;

  let overlap = 0;
  for (const word of heardWords) {
    if (spokenWords.has(word)) overlap++;
  }
  return overlap / heardWords.length >= 0.7;
}

export function isDuplicateTranscript(
  transcript: string,
  lastTranscript: { text: string; at: number },
  nowMs: number,
  windowMs = 2500
): boolean {
  const normalized = transcript.trim().toLowerCase();
  if (!normalized) return true;
  return (
    normalized === lastTranscript.text && nowMs - lastTranscript.at < windowMs
  );
}

export type VoiceModeState =
  | "off"
  | "requesting"
  | "listening"
  | "wake_standby"
  | "thinking"
  | "speaking"
  | "error";

export interface ContinuousVoiceSession {
  mode: VoiceModeState;
  handsFreeActive: boolean;
  wakeModeEnabled: boolean;
  isMuted: boolean;
  voiceSpeed: number;
  voiceVolume: number;
  networkRetryCount: number;
  errorMessage: string | null;
  lastSpokenText: string;
  lastSpokenEndedAt: number;
  lastTranscript: { text: string; at: number };
  questionCount: number;
}

export function createInitialVoiceSession(): ContinuousVoiceSession {
  return {
    mode: "off",
    handsFreeActive: false,
    wakeModeEnabled: false,
    isMuted: false,
    voiceSpeed: 0.98,
    voiceVolume: 1.0,
    networkRetryCount: 0,
    errorMessage: null,
    lastSpokenText: "",
    lastSpokenEndedAt: 0,
    lastTranscript: { text: "", at: 0 },
    questionCount: 0,
  };
}

export function clampVoiceSpeed(speed: number): number {
  if (!Number.isFinite(speed)) return 0.98;
  return Math.min(1.4, Math.max(0.7, Math.round(speed * 100) / 100));
}

export function clampVoiceVolume(volume: number): number {
  if (!Number.isFinite(volume)) return 1.0;
  return Math.min(1.0, Math.max(0.0, Math.round(volume * 100) / 100));
}

export type VoiceSessionEvent =
  | { type: "START_VOICE" }
  | { type: "STOP_VOICE" }
  | { type: "PERMISSION_GRANTED" }
  | { type: "PERMISSION_DENIED" }
  | { type: "SPEECH_RECOGNIZED"; text: string; nowMs: number }
  | { type: "AI_RESPONSE_READY"; replyText: string }
  | { type: "TTS_FINISHED"; nowMs: number }
  | { type: "MUTE_SPEAKER" }
  | { type: "RESUME_SPEAKER" }
  | { type: "NETWORK_ERROR"; maxRetries?: number };

export function reduceVoiceSession(
  state: ContinuousVoiceSession,
  event: VoiceSessionEvent
): ContinuousVoiceSession {
  switch (event.type) {
    case "START_VOICE":
      return {
        ...state,
        mode: "requesting",
        handsFreeActive: true,
        wakeModeEnabled: false,
        networkRetryCount: 0,
        errorMessage: null,
      };

    case "STOP_VOICE":
      return {
        ...state,
        mode: "off",
        handsFreeActive: false,
        wakeModeEnabled: false,
        networkRetryCount: 0,
        errorMessage: null,
      };

    case "PERMISSION_GRANTED":
      if (!state.handsFreeActive && !state.wakeModeEnabled) return state;
      return {
        ...state,
        mode: state.handsFreeActive ? "listening" : "wake_standby",
        networkRetryCount: 0,
        errorMessage: null,
      };

    case "PERMISSION_DENIED":
      return {
        ...state,
        mode: "error",
        handsFreeActive: false,
        wakeModeEnabled: false,
        errorMessage:
          "Microphone permission denied. Please allow Microphone access to use START VOICE.",
      };

    case "SPEECH_RECOGNIZED": {
      if (!state.handsFreeActive && !state.wakeModeEnabled) return state;
      if (state.mode === "speaking" || state.mode === "thinking") return state;

      if (isVoiceStopCommand(event.text)) {
        return reduceVoiceSession(state, { type: "STOP_VOICE" });
      }

      if (
        isLikelySelfSpeakerEcho(
          event.text,
          {
            lastSpokenText: state.lastSpokenText,
            lastSpokenEndedAt: state.lastSpokenEndedAt,
          },
          event.nowMs
        )
      ) {
        return state;
      }

      if (
        isDuplicateTranscript(event.text, state.lastTranscript, event.nowMs)
      ) {
        return state;
      }

      return {
        ...state,
        mode: "thinking",
        networkRetryCount: 0,
        lastTranscript: {
          text: event.text.trim().toLowerCase(),
          at: event.nowMs,
        },
        questionCount: state.questionCount + 1,
      };
    }

    case "AI_RESPONSE_READY":
      if (state.isMuted) {
        return {
          ...state,
          mode: state.handsFreeActive
            ? "listening"
            : state.wakeModeEnabled
              ? "wake_standby"
              : "off",
          lastSpokenText: event.replyText,
        };
      }
      return {
        ...state,
        mode: "speaking",
        lastSpokenText: event.replyText,
      };

    case "TTS_FINISHED":
      if (state.handsFreeActive) {
        return {
          ...state,
          mode: "listening",
          lastSpokenEndedAt: event.nowMs,
        };
      }
      if (state.wakeModeEnabled) {
        return {
          ...state,
          mode: "wake_standby",
          lastSpokenEndedAt: event.nowMs,
        };
      }
      return {
        ...state,
        mode: "off",
        lastSpokenEndedAt: event.nowMs,
      };

    case "MUTE_SPEAKER":
      return {
        ...state,
        isMuted: true,
        mode:
          state.mode === "speaking"
            ? state.handsFreeActive
              ? "listening"
              : state.wakeModeEnabled
                ? "wake_standby"
                : "off"
            : state.mode,
      };

    case "RESUME_SPEAKER":
      return {
        ...state,
        isMuted: false,
      };

    case "NETWORK_ERROR": {
      const limit = event.maxRetries ?? 3;
      const nextRetry = state.networkRetryCount + 1;
      if (state.handsFreeActive && nextRetry <= limit) {
        return {
          ...state,
          networkRetryCount: nextRetry,
          errorMessage: `Temporary network issue. Reconnecting (${nextRetry}/${limit})…`,
        };
      }
      return {
        ...state,
        mode: "error",
        handsFreeActive: false,
        wakeModeEnabled: false,
        networkRetryCount: nextRetry,
        errorMessage:
          "Network disconnected. Please check your internet connection and tap START VOICE again.",
      };
    }
  }
}

export function isTransient503OrNetworkError(err: unknown): boolean {
  const obj = err as { status?: number; message?: string; name?: string };
  const status = obj?.status;
  const msg = (obj?.message || "").toLowerCase();
  return (
    status === 503 ||
    status === 502 ||
    status === 500 ||
    status === 429 ||
    obj?.name === "TypeError" ||
    msg.includes("503") ||
    msg.includes("unavailable") ||
    msg.includes("high demand") ||
    msg.includes("network") ||
    msg.includes("fetch")
  );
}

export async function retryWithExponentialBackoff<T>(
  operation: (attempt: number) => Promise<T>,
  options: { maxRetries?: number; baseDelayMs?: number } = {}
): Promise<T> {
  const maxRetries = options.maxRetries ?? 3;
  const baseDelayMs = options.baseDelayMs ?? 400;
  let lastError: unknown;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await operation(attempt);
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      if (status === 400 || status === 401 || status === 403) {
        throw err;
      }
      if (attempt < maxRetries && isTransient503OrNetworkError(err)) {
        const delayMs = baseDelayMs * Math.pow(2, attempt);
        await new Promise((resolve) => setTimeout(resolve, delayMs));
        continue;
      }
      throw err;
    }
  }

  throw lastError;
}
