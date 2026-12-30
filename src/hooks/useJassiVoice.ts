import { useCallback, useEffect, useRef, useState } from "react";
import type { LanguageMode, MicStatus } from "../types";
import {
  clampVoiceSpeed,
  clampVoiceVolume,
  isDuplicateTranscript,
  isLikelySelfSpeakerEcho,
  isVoiceStopCommand,
  type EchoGuardState,
} from "../utils/voiceStateMachine";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionResultListLike {
  length: number;
  [index: number]: SpeechRecognitionResultLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: SpeechRecognitionResultListLike;
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
  message?: string;
}

interface SpeechRecognitionInstanceLike extends EventTarget {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onstart: ((ev: Event) => void) | null;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: ((ev: SpeechRecognitionErrorEventLike) => void) | null;
  onend: ((ev: Event) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionInstanceLike;

function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

function getSpeechLangCode(language: LanguageMode): string {
  switch (language) {
    case "hi":
      return "hi-IN";
    case "ne":
      return "ne-NP";
    case "en":
      return "en-IN";
    case "auto":
    default:
      // en-IN recognizes English + Hindi/Nepali proper nouns far more accurately than en-US on mobile/desktop Chrome
      return "en-IN";
  }
}

function extractWakePhraseCommand(text: string): {
  matched: boolean;
  command: string;
} {
  const strictWake =
    /(?:hey|hi|ok|okay|hello|हे|ओके)\s+(?:jassi|jessie|jacy|jasi|jassy|jc|chassi|जस्सी|जसी)[\s,!.?:;]*(.*)$/i;
  const m1 = text.match(strictWake);
  if (m1) {
    return { matched: true, command: (m1[1] || "").trim() };
  }

  const directCall = /^(?:jassi|जस्सी|जसी)[\s,!.?:;]*(.*)$/i;
  const m2 = text.trim().match(directCall);
  if (m2) {
    return { matched: true, command: (m2[1] || "").trim() };
  }

  return { matched: false, command: "" };
}

const SPEED_STORAGE_KEY = "jassi_voice_speed_v1";
const VOLUME_STORAGE_KEY = "jassi_voice_volume_v1";

function loadStoredNumber(
  key: string,
  fallback: number,
  clamp: (v: number) => number
): number {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return clamp(Number(raw));
  } catch {
    return fallback;
  }
}

function cleanTextForSpeech(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, " Code block omitted. ")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
    .replace(/[*_~#>]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function splitIntoSpeechChunks(text: string, maxLength = 180): string[] {
  const sentences = text.split(/(?<=[.!?।])\s+/);
  const chunks: string[] = [];
  let current = "";

  for (const sentence of sentences) {
    if (!sentence.trim()) continue;
    if ((current + " " + sentence).trim().length <= maxLength) {
      current = (current + " " + sentence).trim();
    } else {
      if (current) chunks.push(current);
      if (sentence.length <= maxLength) {
        current = sentence;
      } else {
        const words = sentence.split(" ");
        let part = "";
        for (const word of words) {
          if ((part + " " + word).trim().length <= maxLength) {
            part = (part + " " + word).trim();
          } else {
            if (part) chunks.push(part);
            part = word;
          }
        }
        current = part;
      }
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

const FEMALE_VOICE_HINTS =
  /female|swara|kalpana|lekha|aditi|heera|neerja|aria|jenny|samantha|victoria|karen|moira|raveena|tessa|zira|susan|hemkala|eva|olivia|emma|sonia|natasha|google हिन्दी|google us english|google uk english female|hi-in-x-hia|hi-in-x-hie|ne-np-x-nea|en-in-x-ena/i;

const MALE_VOICE_HINTS =
  /\bmale\b|madhur|hemant|prabhat|ravi|sagar|daniel|alex|david|mark|george|guy|andrew|brian|christopher|eric|roger|steffan|ryan|hi-in-x-hid|hi-in-x-hic|ne-np-x-neb/i;

function scoreFemaleVoice(
  voice: SpeechSynthesisVoice,
  preferredLangPrefixes: string[]
): number {
  const langLower = voice.lang.toLowerCase();
  const nameLower = voice.name.toLowerCase();

  let langScore = 0;
  for (let i = 0; i < preferredLangPrefixes.length; i++) {
    if (langLower.startsWith(preferredLangPrefixes[i])) {
      langScore = (preferredLangPrefixes.length - i) * 100;
      break;
    }
  }
  if (langScore === 0) return -1000;

  let genderScore = 0;
  if (FEMALE_VOICE_HINTS.test(nameLower)) genderScore += 60;
  if (MALE_VOICE_HINTS.test(nameLower)) genderScore -= 120;
  if (/natural|neural|online|google|apple/i.test(nameLower)) genderScore += 15;

  return langScore + genderScore;
}

function selectBestFemaleVoice(
  voices: SpeechSynthesisVoice[],
  responseLang: "en" | "hi" | "ne"
): SpeechSynthesisVoice | null {
  if (voices.length === 0) return null;

  // Prefer clear Hindi female voice for Hindi, Nepali female -> Hindi female fallback for Nepali,
  // and natural female voice (en-IN / en-US / en-GB) for English.
  const prefixes =
    responseLang === "hi"
      ? ["hi-in", "hi"]
      : responseLang === "ne"
        ? ["ne-np", "ne", "hi-in", "hi"]
        : ["en-in", "en-us", "en-gb", "en", "hi-in"];

  let best: SpeechSynthesisVoice | null = null;
  let bestScore = -9999;

  for (const voice of voices) {
    const score = scoreFemaleVoice(voice, prefixes);
    if (score > bestScore) {
      bestScore = score;
      best = voice;
    }
  }

  return bestScore > -500 ? best : null;
}

function playToneChime(freqStart: number, freqEnd: number) {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext })
        .webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(freqStart, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freqEnd, ctx.currentTime + 0.11);
    gain.gain.setValueAtTime(0.07, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.2);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.21);
    setTimeout(() => {
      ctx.close().catch(() => {});
    }, 300);
  } catch {
    // Ignore audio context chime errors
  }
}

interface UseJassiVoiceOptions {
  language: LanguageMode;
  voicePitch?: number;
  onFinalTranscript: (text: string) => void;
}

export function useJassiVoice({
  language,
  voicePitch = 1.07,
  onFinalTranscript,
}: UseJassiVoiceOptions) {
  const [micStatus, setMicStatus] = useState<MicStatus>("off");
  const [micPermission, setMicPermission] = useState<
    "granted" | "prompt" | "denied" | "unknown"
  >("unknown");
  const [micError, setMicError] = useState<string | null>(null);
  const [interimTranscript, setInterimTranscript] = useState<string>("");
  const [lastRecognizedSpeech, setLastRecognizedSpeech] = useState<string>("");
  const [handsFreeActive, setHandsFreeActive] = useState<boolean>(false);
  const [wakeModeEnabled, setWakeModeEnabled] = useState<boolean>(false);
  const [awaitingWakeCommand, setAwaitingWakeCommand] =
    useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);
  const [isMuted, setIsMuted] = useState<boolean>(false);
  const [voiceSpeed, setVoiceSpeedState] = useState<number>(() =>
    loadStoredNumber(SPEED_STORAGE_KEY, 0.98, clampVoiceSpeed)
  );
  const [voiceVolume, setVoiceVolumeState] = useState<number>(() =>
    loadStoredNumber(VOLUME_STORAGE_KEY, 1.0, clampVoiceVolume)
  );
  const [isSpeaking, setIsSpeaking] = useState<boolean>(false);
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [frequencyData, setFrequencyData] = useState<Uint8Array | null>(null);

  const speechSupported =
    typeof window !== "undefined" &&
    Boolean(getSpeechRecognitionConstructor());
  const ttsSupported =
    typeof window !== "undefined" && "speechSynthesis" in window;

  const recognitionRef = useRef<SpeechRecognitionInstanceLike | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const analyserRafRef = useRef<number>(0);
  const voicesRef = useRef<SpeechSynthesisVoice[]>([]);
  const activeUtteranceRef = useRef<SpeechSynthesisUtterance | null>(null);
  const ttsWatchdogRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const disableAudioMeterRef = useRef<boolean>(false);

  const handsFreeRef = useRef<boolean>(false);
  const wakeEnabledRef = useRef<boolean>(false);
  const awaitingWakeCommandRef = useRef<boolean>(false);
  const pausedForAiRef = useRef<boolean>(false);
  const userPausedRef = useRef<boolean>(false);
  const isSpeakingRef = useRef<boolean>(false);
  const isMutedRef = useRef<boolean>(false);
  const voiceSpeedRef = useRef<number>(voiceSpeed);
  const voiceVolumeRef = useRef<number>(voiceVolume);
  const voicePitchRef = useRef<number>(voicePitch);
  const networkRetryRef = useRef<number>(0);
  const pendingTranscriptRef = useRef<string>("");
  const echoGuardRef = useRef<EchoGuardState>({
    lastSpokenText: "",
    lastSpokenEndedAt: 0,
  });
  const languageRef = useRef<LanguageMode>(language);
  const onFinalTranscriptRef = useRef(onFinalTranscript);
  const ttsSessionRef = useRef<number>(0);
  const lastTranscriptRef = useRef<{ text: string; at: number }>({
    text: "",
    at: 0,
  });

  languageRef.current = language;
  isMutedRef.current = isMuted;
  voiceSpeedRef.current = voiceSpeed;
  voiceVolumeRef.current = voiceVolume;
  voicePitchRef.current = Math.min(1.25, Math.max(0.85, voicePitch));
  onFinalTranscriptRef.current = onFinalTranscript;

  const setVoiceSpeed = useCallback((nextSpeed: number) => {
    const clamped = clampVoiceSpeed(nextSpeed);
    voiceSpeedRef.current = clamped;
    setVoiceSpeedState(clamped);
    try {
      localStorage.setItem(SPEED_STORAGE_KEY, String(clamped));
    } catch {
      // ignore storage failures
    }
  }, []);

  const setVoiceVolume = useCallback((nextVolume: number) => {
    const clamped = clampVoiceVolume(nextVolume);
    voiceVolumeRef.current = clamped;
    setVoiceVolumeState(clamped);
    try {
      localStorage.setItem(VOLUME_STORAGE_KEY, String(clamped));
    } catch {
      // ignore storage failures
    }
  }, []);

  // Track browser microphone permission state transparently (never secret recording)
  useEffect(() => {
    if (
      typeof navigator === "undefined" ||
      !("permissions" in navigator) ||
      typeof navigator.permissions?.query !== "function"
    ) {
      return;
    }
    let mounted = true;
    let statusObj: PermissionStatus | null = null;
    navigator.permissions
      .query({ name: "microphone" as PermissionName })
      .then((res) => {
        if (!mounted) return;
        statusObj = res;
        setMicPermission(res.state);
        res.onchange = () => {
          if (mounted) setMicPermission(res.state);
        };
      })
      .catch(() => {
        // Ignore if Permissions API rejects microphone name
      });
    return () => {
      mounted = false;
      if (statusObj) statusObj.onchange = null;
    };
  }, []);

  // Load TTS voices reliably (including async Chrome voices)
  useEffect(() => {
    if (!ttsSupported) return;
    const syncVoices = () => {
      voicesRef.current = window.speechSynthesis.getVoices();
    };
    syncVoices();
    window.speechSynthesis.addEventListener?.("voiceschanged", syncVoices);
    return () => {
      window.speechSynthesis.removeEventListener?.("voiceschanged", syncVoices);
    };
  }, [ttsSupported]);

  const stopAudioMeter = useCallback(() => {
    if (analyserRafRef.current) {
      cancelAnimationFrame(analyserRafRef.current);
      analyserRafRef.current = 0;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // ignore
        }
      });
      mediaStreamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0);
    setFrequencyData(null);
  }, []);

  const startAudioMeter = useCallback(async () => {
    if (disableAudioMeterRef.current || mediaStreamRef.current) return;
    if (
      typeof navigator !== "undefined" &&
      /android|iphone|ipad|ipod|mobile/i.test(navigator.userAgent || "")
    ) {
      // On mobile browsers, SpeechRecognition needs exclusive mic focus;
      // VoiceWaveform animates smoothly using listening/speaking phase without getUserMedia lock.
      disableAudioMeterRef.current = true;
      return;
    }
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (!handsFreeRef.current && !wakeEnabledRef.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      mediaStreamRef.current = stream;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return;

      const ctx = new AudioCtx();
      audioCtxRef.current = ctx;
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 128;
      analyser.smoothingTimeConstant = 0.78;
      source.connect(analyser);

      const buffer = new Uint8Array(analyser.frequencyBinCount);
      let frameCount = 0;

      const sample = () => {
        if (!mediaStreamRef.current) return;
        analyser.getByteFrequencyData(buffer);
        let sum = 0;
        for (let i = 0; i < buffer.length; i++) {
          sum += buffer[i];
        }
        const avg = sum / (buffer.length * 255);
        frameCount++;
        if (frameCount % 2 === 0) {
          setAudioLevel(Math.min(1, avg * 2.5));
          setFrequencyData(new Uint8Array(buffer));
        }
        analyserRafRef.current = requestAnimationFrame(sample);
      };

      analyserRafRef.current = requestAnimationFrame(sample);
    } catch {
      // Waveform still animates cleanly using listening phase if getUserMedia conflicts
    }
  }, []);

  const teardownRecognition = useCallback(() => {
    const rec = recognitionRef.current;
    recognitionRef.current = null;
    if (rec) {
      rec.onstart = null;
      rec.onresult = null;
      rec.onerror = null;
      rec.onend = null;
      try {
        rec.abort();
      } catch {
        // ignore
      }
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    ttsSessionRef.current += 1;
    if (ttsWatchdogRef.current) {
      clearTimeout(ttsWatchdogRef.current);
      ttsWatchdogRef.current = null;
    }
    activeUtteranceRef.current = null;
    isSpeakingRef.current = false;
    setIsSpeaking(false);
    if (ttsSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // ignore
      }
    }
  }, [ttsSupported]);

  const stopAllListening = useCallback(() => {
    handsFreeRef.current = false;
    wakeEnabledRef.current = false;
    awaitingWakeCommandRef.current = false;
    pausedForAiRef.current = false;
    userPausedRef.current = false;
    pendingTranscriptRef.current = "";
    setHandsFreeActive(false);
    setWakeModeEnabled(false);
    setAwaitingWakeCommand(false);
    setIsPaused(false);
    setInterimTranscript("");
    teardownRecognition();
    stopAudioMeter();
    stopSpeaking();
    setMicStatus("off");
  }, [stopAudioMeter, stopSpeaking, teardownRecognition]);

  const launchRecognitionSession = useCallback(
    (mode: "direct" | "wake") => {
      if (pausedForAiRef.current || isSpeakingRef.current || userPausedRef.current) {
        return;
      }

      const SpeechRec = getSpeechRecognitionConstructor();
      if (!SpeechRec) {
        setMicError(
          "Speech recognition is not supported in this browser. Please use Chrome or Edge."
        );
        setMicStatus("error");
        handsFreeRef.current = false;
        wakeEnabledRef.current = false;
        setHandsFreeActive(false);
        setWakeModeEnabled(false);
        return;
      }

      teardownRecognition();

      const rec = new SpeechRec();
      rec.continuous = mode === "wake";
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      rec.lang = getSpeechLangCode(languageRef.current);

      rec.onstart = () => {
        networkRetryRef.current = 0;
        pendingTranscriptRef.current = "";
        setMicError(null);
        setMicPermission("granted");
        if (mode === "direct") {
          setMicStatus("listening");
        } else {
          setMicStatus(
            awaitingWakeCommandRef.current ? "listening" : "wake_standby"
          );
        }
      };

      const submitRecognizedTranscript = (rawText: string) => {
        const clean = rawText.trim();
        if (!clean) return false;
        const now = Date.now();
        setLastRecognizedSpeech(clean);
        if (isVoiceStopCommand(clean)) {
          pendingTranscriptRef.current = "";
          setInterimTranscript("");
          stopAllListening();
          return true;
        }
        if (isLikelySelfSpeakerEcho(clean, echoGuardRef.current, now)) {
          pendingTranscriptRef.current = "";
          setInterimTranscript("");
          return false;
        }
        if (isDuplicateTranscript(clean, lastTranscriptRef.current, now)) {
          pendingTranscriptRef.current = "";
          return false;
        }
        lastTranscriptRef.current = {
          text: clean.toLowerCase(),
          at: now,
        };
        pendingTranscriptRef.current = "";
        setInterimTranscript("");
        pausedForAiRef.current = true;
        teardownRecognition();
        onFinalTranscriptRef.current(clean);
        return true;
      };

      rec.onresult = (event: SpeechRecognitionEventLike) => {
        if (isSpeakingRef.current || pausedForAiRef.current) return;

        let interim = "";
        let finalText = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const text = result[0]?.transcript ?? "";
          if (result.isFinal) {
            finalText += " " + text;
          } else {
            interim += " " + text;
          }
        }

        const cleanInterim = interim.trim();
        const cleanFinal = finalText.trim();

        if (mode === "direct") {
          const preview = cleanFinal || cleanInterim;
          if (preview) {
            pendingTranscriptRef.current = preview;
            setInterimTranscript(preview);
          }
          if (cleanFinal) {
            submitRecognizedTranscript(cleanFinal);
          }
          return;
        }

        // Wake mode ("Hey Jassi")
        if (awaitingWakeCommandRef.current) {
          const preview = cleanFinal || cleanInterim;
          if (preview) {
            pendingTranscriptRef.current = preview;
            setInterimTranscript(preview);
          }
          if (cleanFinal) {
            setInterimTranscript("");
            awaitingWakeCommandRef.current = false;
            setAwaitingWakeCommand(false);
            const stripped = extractWakePhraseCommand(cleanFinal);
            const query =
              stripped.matched && stripped.command
                ? stripped.command
                : cleanFinal;
            pendingTranscriptRef.current = "";
            setLastRecognizedSpeech(cleanFinal);
            if (isVoiceStopCommand(cleanFinal) || isVoiceStopCommand(query)) {
              stopAllListening();
              return;
            }
            pausedForAiRef.current = true;
            teardownRecognition();
            if (query) {
              onFinalTranscriptRef.current(query);
            }
          }
          return;
        }

        const candidate = cleanFinal || cleanInterim;
        if (candidate) {
          if (cleanFinal && isVoiceStopCommand(cleanFinal)) {
            setInterimTranscript("");
            stopAllListening();
            return;
          }
          const wakeCheck = extractWakePhraseCommand(candidate);
          if (wakeCheck.matched) {
            if (cleanFinal && wakeCheck.command) {
              setInterimTranscript("");
              if (isVoiceStopCommand(wakeCheck.command)) {
                stopAllListening();
                return;
              }
              playToneChime(740, 1108.73);
              pausedForAiRef.current = true;
              teardownRecognition();
              onFinalTranscriptRef.current(wakeCheck.command);
            } else if (cleanFinal && !wakeCheck.command) {
              playToneChime(740, 1108.73);
              awaitingWakeCommandRef.current = true;
              setAwaitingWakeCommand(true);
              setMicStatus("listening");
              setInterimTranscript("");
            } else {
              setInterimTranscript(candidate);
            }
          }
        }
      };

      rec.onerror = (event: SpeechRecognitionErrorEventLike) => {
        const err = event.error;
        if (err === "aborted") return;

        if (err === "no-speech") {
          // In continuous hands-free mode or wake mode, silently keep listening!
          return;
        }

        if (err === "not-allowed" || err === "service-not-allowed") {
          pendingTranscriptRef.current = "";
          setMicPermission("denied");
          setMicError(
            "माइक्रोफ़ोन की अनुमति नहीं मिली है। कृपया ब्राउज़र सेटिंग्स में Microphone Allow करें।"
          );
          handsFreeRef.current = false;
          wakeEnabledRef.current = false;
          setHandsFreeActive(false);
          setWakeModeEnabled(false);
          awaitingWakeCommandRef.current = false;
          setAwaitingWakeCommand(false);
          stopAudioMeter();
          setMicStatus("error");
          return;
        }

        if (err === "audio-capture") {
          // If concurrent getUserMedia audio meter caused mic contention, release it and retry
          if (mediaStreamRef.current && !disableAudioMeterRef.current) {
            disableAudioMeterRef.current = true;
            stopAudioMeter();
            if (handsFreeRef.current || wakeEnabledRef.current) {
              setTimeout(() => {
                if (
                  (handsFreeRef.current || wakeEnabledRef.current) &&
                  !pausedForAiRef.current &&
                  !isSpeakingRef.current
                ) {
                  launchRecognitionSession(handsFreeRef.current ? "direct" : "wake");
                }
              }, 250);
              return;
            }
          }
          pendingTranscriptRef.current = "";
          setMicError(
            "कोई माइक्रोफ़ोन नहीं मिला या कोई दूसरा ऐप इसका उपयोग कर रहा है।"
          );
          handsFreeRef.current = false;
          wakeEnabledRef.current = false;
          setHandsFreeActive(false);
          setWakeModeEnabled(false);
          stopAudioMeter();
          setMicStatus("error");
          return;
        }

        if (err === "network") {
          const nextAttempt = networkRetryRef.current + 1;
          networkRetryRef.current = nextAttempt;
          if ((handsFreeRef.current || wakeEnabledRef.current) && nextAttempt <= 3) {
            const retryDelay = 600 * Math.pow(2, nextAttempt - 1);
            setMicError(
              `वॉइस नेटवर्क अस्थायी रूप से धीमा है — पुनः प्रयास (${nextAttempt}/3)…`
            );
            setTimeout(() => {
              if (
                (handsFreeRef.current || wakeEnabledRef.current) &&
                !pausedForAiRef.current &&
                !isSpeakingRef.current
              ) {
                launchRecognitionSession(handsFreeRef.current ? "direct" : "wake");
              }
            }, retryDelay);
            return;
          }
          setMicError(
            "इंटरनेट कनेक्शन टूट गया है। नेटवर्क जुड़ने पर START VOICE CHAT दबाकर फिर शुरू करें।"
          );
          handsFreeRef.current = false;
          wakeEnabledRef.current = false;
          setHandsFreeActive(false);
          setWakeModeEnabled(false);
          stopAudioMeter();
          setMicStatus("error");
          return;
        }
      };

      rec.onend = () => {
        recognitionRef.current = null;
        if (pausedForAiRef.current || isSpeakingRef.current) {
          return;
        }

        // If mobile Chrome ended recognition with unfinalized speech, submit it instead of silently discarding!
        const pending = pendingTranscriptRef.current.trim();
        if (pending.length >= 2 && handsFreeRef.current && mode === "direct") {
          if (submitRecognizedTranscript(pending)) {
            return;
          }
        } else if (
          pending.length >= 2 &&
          wakeEnabledRef.current &&
          awaitingWakeCommandRef.current
        ) {
          awaitingWakeCommandRef.current = false;
          setAwaitingWakeCommand(false);
          const stripped = extractWakePhraseCommand(pending);
          const query =
            stripped.matched && stripped.command ? stripped.command : pending;
          if (submitRecognizedTranscript(query)) {
            return;
          }
        }
        pendingTranscriptRef.current = "";
        setInterimTranscript("");

        // Automatically continue listening in hands-free conversation or wake mode
        if (handsFreeRef.current) {
          setTimeout(() => {
            if (
              handsFreeRef.current &&
              !pausedForAiRef.current &&
              !isSpeakingRef.current
            ) {
              launchRecognitionSession("direct");
            }
          }, 220);
        } else if (wakeEnabledRef.current) {
          setTimeout(() => {
            if (
              wakeEnabledRef.current &&
              !handsFreeRef.current &&
              !pausedForAiRef.current &&
              !isSpeakingRef.current
            ) {
              launchRecognitionSession("wake");
            }
          }, 250);
        } else {
          stopAudioMeter();
          setMicStatus((prev) => (prev === "error" ? "error" : "off"));
        }
      };

      recognitionRef.current = rec;
      try {
        rec.start();
      } catch {
        if (handsFreeRef.current || wakeEnabledRef.current) {
          setTimeout(() => {
            if (
              (handsFreeRef.current || wakeEnabledRef.current) &&
              !pausedForAiRef.current &&
              !isSpeakingRef.current
            ) {
              launchRecognitionSession(handsFreeRef.current ? "direct" : "wake");
            }
          }, 450);
        }
      }
    },
    [stopAllListening, stopAudioMeter, teardownRecognition]
  );

  const resumeConversationListening = useCallback(() => {
    pausedForAiRef.current = false;
    if (userPausedRef.current) {
      stopAudioMeter();
      setMicStatus("off");
      return;
    }
    if (handsFreeRef.current) {
      void startAudioMeter();
      launchRecognitionSession("direct");
    } else if (wakeEnabledRef.current) {
      void startAudioMeter();
      launchRecognitionSession("wake");
    } else {
      stopAudioMeter();
      setMicStatus("off");
    }
  }, [launchRecognitionSession, startAudioMeter, stopAudioMeter]);

  const togglePauseListening = useCallback(() => {
    if (!handsFreeRef.current && !wakeEnabledRef.current) return;
    if (userPausedRef.current) {
      userPausedRef.current = false;
      setIsPaused(false);
      resumeConversationListening();
    } else {
      userPausedRef.current = true;
      setIsPaused(true);
      teardownRecognition();
      stopAudioMeter();
      stopSpeaking();
      setMicStatus("off");
    }
  }, [resumeConversationListening, stopAudioMeter, stopSpeaking, teardownRecognition]);

  const toggleDirectListening = useCallback(() => {
    setMicError(null);
    if (isSpeakingRef.current) {
      stopSpeaking();
    }

    if (handsFreeRef.current) {
      stopAllListening();
      return;
    }

    if (!speechSupported) {
      setMicError(
        "Voice recognition is unavailable in this browser. Please use Chrome or Edge."
      );
      setMicStatus("error");
      return;
    }

    wakeEnabledRef.current = false;
    setWakeModeEnabled(false);
    userPausedRef.current = false;
    setIsPaused(false);
    handsFreeRef.current = true;
    pausedForAiRef.current = false;
    awaitingWakeCommandRef.current = false;
    setHandsFreeActive(true);
    setAwaitingWakeCommand(false);
    setMicStatus("requesting");
    void startAudioMeter();
    launchRecognitionSession("direct");
  }, [
    launchRecognitionSession,
    speechSupported,
    startAudioMeter,
    stopAllListening,
    stopSpeaking,
  ]);

  const toggleWakeMode = useCallback(() => {
    setMicError(null);
    if (wakeEnabledRef.current) {
      stopAllListening();
      return;
    }

    if (!speechSupported) {
      setMicError(
        'Wake phrase "Hey Jassi" requires browser Speech Recognition (Chrome/Edge).'
      );
      setMicStatus("error");
      return;
    }

    if (isSpeakingRef.current) {
      stopSpeaking();
    }

    handsFreeRef.current = false;
    setHandsFreeActive(false);
    userPausedRef.current = false;
    setIsPaused(false);
    wakeEnabledRef.current = true;
    pausedForAiRef.current = false;
    awaitingWakeCommandRef.current = false;
    setWakeModeEnabled(true);
    setAwaitingWakeCommand(false);
    setMicStatus("requesting");
    void startAudioMeter();
    launchRecognitionSession("wake");
  }, [
    launchRecognitionSession,
    speechSupported,
    startAudioMeter,
    stopAllListening,
    stopSpeaking,
  ]);

  const toggleMute = useCallback(() => {
    setIsMuted((prev) => {
      const next = !prev;
      isMutedRef.current = next;
      if (next) {
        stopSpeaking();
        // If AI finished speaking via mute while hands-free is on, resume listening immediately
        if (
          (handsFreeRef.current || wakeEnabledRef.current) &&
          !pausedForAiRef.current &&
          !userPausedRef.current
        ) {
          resumeConversationListening();
        }
      }
      return next;
    });
  }, [resumeConversationListening, stopSpeaking]);

  const speakText = useCallback(
    (
      rawText: string,
      responseLang: "en" | "hi" | "ne" = "en",
      autoResumeAfterSpeak = true
    ) => {
      const clean = cleanTextForSpeech(rawText);
      echoGuardRef.current = {
        lastSpokenText: clean,
        lastSpokenEndedAt: Date.now(),
      };

      // If muted, volume is 0, or TTS unsupported, resume hands-free listening shortly if requested
      if (
        isMutedRef.current ||
        voiceVolumeRef.current <= 0.01 ||
        !ttsSupported ||
        !clean
      ) {
        if (autoResumeAfterSpeak) {
          setTimeout(() => {
            resumeConversationListening();
          }, 350);
        }
        return;
      }

      stopSpeaking();
      teardownRecognition();
      stopAudioMeter();
      const sessionId = ++ttsSessionRef.current;

      const chunks = splitIntoSpeechChunks(clean);
      if (chunks.length === 0) {
        if (autoResumeAfterSpeak) {
          resumeConversationListening();
        }
        return;
      }

      const availableVoices =
        voicesRef.current.length > 0
          ? voicesRef.current
          : window.speechSynthesis.getVoices();

      const femaleVoice = selectBestFemaleVoice(availableVoices, responseLang);

      isSpeakingRef.current = true;
      setIsSpeaking(true);

      let index = 0;
      const speakNext = () => {
        if (ttsWatchdogRef.current) {
          clearTimeout(ttsWatchdogRef.current);
          ttsWatchdogRef.current = null;
        }
        if (ttsSessionRef.current !== sessionId || isMutedRef.current) {
          activeUtteranceRef.current = null;
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          echoGuardRef.current.lastSpokenEndedAt = Date.now();
          return;
        }
        if (index >= chunks.length) {
          activeUtteranceRef.current = null;
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          echoGuardRef.current.lastSpokenEndedAt = Date.now();
          if (autoResumeAfterSpeak) {
            // 550ms echo-decay buffer avoids picking up JASSI's own speaker reverb
            setTimeout(() => {
              if (ttsSessionRef.current === sessionId) {
                resumeConversationListening();
              }
            }, 550);
          }
          return;
        }

        const chunkText = chunks[index];
        const utterance = new SpeechSynthesisUtterance(chunkText);
        activeUtteranceRef.current = utterance;
        utterance.lang =
          femaleVoice?.lang ||
          (responseLang === "hi"
            ? "hi-IN"
            : responseLang === "ne"
              ? "ne-NP"
              : "en-IN");
        if (femaleVoice) {
          utterance.voice = femaleVoice;
        }
        // User-configurable speed, volume, and personality-tuned female pitch
        utterance.rate = voiceSpeedRef.current;
        utterance.volume = voiceVolumeRef.current;
        utterance.pitch = voicePitchRef.current;

        let settled = false;
        const advanceChunk = () => {
          if (settled) return;
          settled = true;
          if (ttsWatchdogRef.current) {
            clearTimeout(ttsWatchdogRef.current);
            ttsWatchdogRef.current = null;
          }
          index++;
          speakNext();
        };

        utterance.onend = advanceChunk;
        utterance.onerror = () => {
          if (settled) return;
          settled = true;
          if (ttsWatchdogRef.current) {
            clearTimeout(ttsWatchdogRef.current);
            ttsWatchdogRef.current = null;
          }
          activeUtteranceRef.current = null;
          isSpeakingRef.current = false;
          setIsSpeaking(false);
          echoGuardRef.current.lastSpokenEndedAt = Date.now();
          if (autoResumeAfterSpeak && ttsSessionRef.current === sessionId) {
            setTimeout(() => resumeConversationListening(), 550);
          }
        };

        // Watchdog guarantees Chromium never stalls voice conversation if onend fails to fire
        const maxChunkMs = Math.max(
          5500,
          Math.round((chunkText.length * 145) / Math.max(0.7, voiceSpeedRef.current))
        );
        ttsWatchdogRef.current = setTimeout(() => {
          if (!settled && ttsSessionRef.current === sessionId) {
            try {
              window.speechSynthesis.cancel();
            } catch {
              // ignore
            }
            advanceChunk();
          }
        }, maxChunkMs);

        try {
          if (window.speechSynthesis.paused) {
            window.speechSynthesis.resume();
          }
          window.speechSynthesis.speak(utterance);
        } catch {
          advanceChunk();
        }
      };

      speakNext();
    },
    [
      resumeConversationListening,
      stopSpeaking,
      teardownRecognition,
      ttsSupported,
    ]
  );

  // Restart recognition if user changes language mid-conversation
  useEffect(() => {
    if (pausedForAiRef.current || isSpeakingRef.current) return;
    if (handsFreeRef.current) {
      launchRecognitionSession("direct");
    } else if (wakeEnabledRef.current) {
      launchRecognitionSession("wake");
    }
  }, [language, launchRecognitionSession]);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      handsFreeRef.current = false;
      wakeEnabledRef.current = false;
      teardownRecognition();
      stopAudioMeter();
      if (ttsSupported) {
        try {
          window.speechSynthesis.cancel();
        } catch {
          // ignore
        }
      }
    };
  }, [stopAudioMeter, teardownRecognition, ttsSupported]);

  return {
    micStatus,
    micPermission,
    micError,
    interimTranscript,
    lastRecognizedSpeech,
    handsFreeActive,
    wakeModeEnabled,
    awaitingWakeCommand,
    isPaused,
    isMuted,
    voiceSpeed,
    voiceVolume,
    isSpeaking,
    audioLevel,
    frequencyData,
    speechSupported,
    ttsSupported,
    toggleDirectListening,
    togglePauseListening,
    toggleWakeMode,
    toggleMute,
    setVoiceSpeed,
    setVoiceVolume,
    stopAllListening,
    speakText,
    stopSpeaking,
    resumeConversationListening,
    clearMicError: () => setMicError(null),
  };
}
