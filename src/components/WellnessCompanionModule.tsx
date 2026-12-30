import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Bell,
  BellOff,
  Check,
  Download,
  Edit3,
  HeartHandshake,
  Headphones,
  Lock,
  Mic,
  MicOff,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Square,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Unlock,
  Volume2,
  Wind,
  X,
} from "lucide-react";
import type { LanguageMode } from "../types";
import {
  playBreathingChime,
  startAmbientSound,
  stopAmbientSound,
  type AmbientSoundId,
} from "../utils/ambientAudio";
import {
  startProsodyCapture,
  type AcousticProsodyMetrics,
  type ProsodyCaptureSession,
} from "../utils/voiceProsody";
import {
  assessCrisisRisk,
  buildLocalEmpathicReply,
  classifyTextEmotionLocal,
  clearEncryptedMoodVault,
  fuseMoodSignals,
  isMoodVaultPinProtected,
  loadEncryptedMoodVault,
  loadRecommendationFeedback,
  loadWellnessConsent,
  loadWellnessReminderConfig,
  maskPII,
  rankRecommendations,
  saveEncryptedMoodVault,
  saveRecommendationFeedback,
  saveWellnessConsent,
  saveWellnessReminderConfig,
  WELLNESS_MOOD_META,
  type CrisisAssessment,
  type FusedMoodResult,
  type WellnessConsentState,
  type WellnessEntry,
  type WellnessMood,
  type WellnessReminderConfig,
} from "../utils/wellnessEngine";

type WellnessSubTab = "checkin" | "calm" | "breathe" | "vault" | "pipeline";

interface BreathingPattern {
  id: "calm" | "box" | "sleep";
  label: string;
  inhale: number;
  hold: number;
  exhale: number;
  holdAfter?: number;
  description: string;
}

const BREATHING_PATTERNS: BreathingPattern[] = [
  {
    id: "calm",
    label: "4-4-6 Calm",
    inhale: 4,
    hold: 4,
    exhale: 6,
    description: "Gentle reset for stress and tension",
  },
  {
    id: "box",
    label: "4-4-4-4 Box",
    inhale: 4,
    hold: 4,
    exhale: 4,
    holdAfter: 4,
    description: "Steady focus and grounding",
  },
  {
    id: "sleep",
    label: "4-7-8 Rest",
    inhale: 4,
    hold: 7,
    exhale: 8,
    description: "Slows down anxious thoughts before rest",
  },
];

const QUICK_MOODS: WellnessMood[] = [
  "stress",
  "anxious",
  "sad",
  "tired",
  "happy",
  "neutral",
];

interface WellnessCompanionModuleProps {
  language: LanguageMode;
  isOffline: boolean;
  onSpeakResponse: (text: string, lang: "en" | "hi" | "ne") => void;
  onStopSpeaking: () => void;
  onNotifyStatus?: (label: string) => void;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string }; isFinal: boolean }> }) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function WellnessCompanionModule({
  language,
  isOffline,
  onSpeakResponse,
  onStopSpeaking,
  onNotifyStatus,
}: WellnessCompanionModuleProps) {
  const [subTab, setSubTab] = useState<WellnessSubTab>("checkin");
  const [consent, setConsent] = useState<WellnessConsentState>(loadWellnessConsent);
  const [inputText, setInputText] = useState<string>("");
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  // Voice prosody capture state
  const [isRecordingVoice, setIsRecordingVoice] = useState<boolean>(false);
  const [liveLevel, setLiveLevel] = useState<number>(0);
  const [livePitch, setLivePitch] = useState<number | null>(null);
  const [capturedTranscript, setCapturedTranscript] = useState<string>("");
  const [lastProsody, setLastProsody] = useState<AcousticProsodyMetrics | null>(null);
  const prosodySessionRef = useRef<ProsodyCaptureSession | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const transcriptRef = useRef<string>("");

  // Latest analysis output
  const [lastFused, setLastFused] = useState<FusedMoodResult | null>(null);
  const [lastCrisis, setLastCrisis] = useState<CrisisAssessment>({
    level: "none",
    groundingSteps: [],
    helplines: [],
  });
  const [lastReply, setLastReply] = useState<string>("");
  const [lastAction, setLastAction] = useState<string>("");
  const [lastLang, setLastLang] = useState<"en" | "hi" | "ne">("en");
  const [lastMaskCount, setLastMaskCount] = useState<number>(0);
  const [lastMaskKinds, setLastMaskKinds] = useState<string[]>([]);
  const [lastEngineUsed, setLastEngineUsed] = useState<"gemini" | "local" | null>(null);

  // Recommendations + ambient audio
  const [feedbackMap, setFeedbackMap] = useState<Record<string, number>>(
    loadRecommendationFeedback
  );
  const [playingSound, setPlayingSound] = useState<AmbientSoundId | null>(null);
  const [ambientVolume, setAmbientVolume] = useState<number>(0.32);

  // Breathing exercise
  const [patternId, setPatternId] = useState<"calm" | "box" | "sleep">("calm");
  const [breathingActive, setBreathingActive] = useState<boolean>(false);
  const [breathPhase, setBreathPhase] = useState<"inhale" | "hold" | "exhale" | "holdAfter">("inhale");
  const [breathSecondsLeft, setBreathSecondsLeft] = useState<number>(4);
  const [breathCycles, setBreathCycles] = useState<number>(0);
  const [chimeEnabled, setChimeEnabled] = useState<boolean>(true);

  // Smart wellness reminder scheduler
  const [reminderCfg, setReminderCfg] = useState<WellnessReminderConfig>(
    loadWellnessReminderConfig
  );
  const [reminderToast, setReminderToast] = useState<string | null>(null);

  // Encrypted local mood vault
  const [entries, setEntries] = useState<WellnessEntry[]>([]);
  const [vaultPinLocked, setVaultPinLocked] = useState<boolean>(false);
  const [vaultPinInput, setVaultPinInput] = useState<string>("");
  const [activeVaultPin, setActiveVaultPin] = useState<string | null>(null);
  const [vaultError, setVaultError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editMood, setEditMood] = useState<WellnessMood>("neutral");
  const [editNote, setEditNote] = useState<string>("");
  const [showPinSetup, setShowPinSetup] = useState<boolean>(false);
  const [newVaultPin, setNewVaultPin] = useState<string>("");

  // Load encrypted vault on mount
  useEffect(() => {
    void (async () => {
      const res = await loadEncryptedMoodVault(null);
      setEntries(res.entries);
      setVaultPinLocked(res.pinLocked);
      if (res.error) setVaultError(res.error);
    })();
    return () => {
      stopAmbientSound();
      prosodySessionRef.current?.cancel();
      recognitionRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    saveWellnessConsent(consent);
  }, [consent]);

  useEffect(() => {
    saveWellnessReminderConfig(reminderCfg);
  }, [reminderCfg]);

  // Breathing timer loop
  const activePattern = useMemo(
    () => BREATHING_PATTERNS.find((p) => p.id === patternId) ?? BREATHING_PATTERNS[0],
    [patternId]
  );

  useEffect(() => {
    if (!breathingActive) return;
    const timer = window.setInterval(() => {
      setBreathSecondsLeft((prev) => {
        if (prev > 1) return prev - 1;
        setBreathPhase((currentPhase) => {
          let nextPhase: "inhale" | "hold" | "exhale" | "holdAfter" = "inhale";
          if (currentPhase === "inhale") nextPhase = "hold";
          else if (currentPhase === "hold") nextPhase = "exhale";
          else if (currentPhase === "exhale") {
            nextPhase = activePattern.holdAfter ? "holdAfter" : "inhale";
            if (nextPhase === "inhale") {
              setBreathCycles((c) => c + 1);
            }
          } else {
            nextPhase = "inhale";
            setBreathCycles((c) => c + 1);
          }

          if (chimeEnabled) {
            playBreathingChime(nextPhase === "holdAfter" ? "hold" : nextPhase);
          }
          const nextDuration =
            nextPhase === "inhale"
              ? activePattern.inhale
              : nextPhase === "hold"
                ? activePattern.hold
                : nextPhase === "exhale"
                  ? activePattern.exhale
                  : activePattern.holdAfter ?? 4;
          setBreathSecondsLeft(nextDuration);
          return nextPhase;
        });
        return 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [breathingActive, activePattern, chimeEnabled]);

  // Smart wellness reminder scheduler with DND + work hours + adaptive cooldown
  useEffect(() => {
    if (!reminderCfg.enabled || reminderCfg.dndEnabled) return;
    const check = () => {
      const now = new Date();
      const hour = now.getHours();
      if (hour < reminderCfg.workStartHour || hour >= reminderCfg.workEndHour) {
        return;
      }
      if (
        reminderCfg.cooldownUntilIso &&
        Date.now() < Date.parse(reminderCfg.cooldownUntilIso)
      ) {
        return;
      }
      const lastMs = reminderCfg.lastTriggeredIso
        ? Date.parse(reminderCfg.lastTriggeredIso)
        : 0;
      const dueMs = reminderCfg.intervalMinutes * 60 * 1000;
      if (Date.now() - lastMs >= dueMs) {
        const msg =
          "Mindful break time: relax your shoulders, sip water, and take 3 slow breaths.";
        setReminderToast(msg);
        setReminderCfg((prev) => ({
          ...prev,
          lastTriggeredIso: new Date().toISOString(),
        }));
        if (typeof Notification !== "undefined" && Notification.permission === "granted") {
          new Notification("JASSI Wellness Reminder", { body: msg });
        }
      }
    };
    const timer = window.setInterval(check, 30000);
    return () => window.clearInterval(timer);
  }, [reminderCfg]);

  const persistEntries = useCallback(
    async (nextEntries: WellnessEntry[], pinOverride?: string | null) => {
      setEntries(nextEntries);
      const pinToUse =
        pinOverride !== undefined
          ? pinOverride
          : activeVaultPin ?? (isMoodVaultPinProtected() ? null : null);
      if (isMoodVaultPinProtected() && !pinToUse) {
        setVaultError("Unlock vault with your PIN to save new entries securely.");
        return;
      }
      try {
        await saveEncryptedMoodVault(nextEntries, pinToUse);
        setVaultError(null);
      } catch {
        setVaultError("Failed to encrypt local mood vault.");
      }
    },
    [activeVaultPin]
  );

  const speakWarmly = useCallback(
    (text: string, lang: "en" | "hi" | "ne", rate?: number, pitch?: number) => {
      if (typeof window !== "undefined" && "speechSynthesis" in window) {
        try {
          window.speechSynthesis.cancel();
          const utt = new SpeechSynthesisUtterance(text);
          utt.lang = lang === "hi" ? "hi-IN" : lang === "ne" ? "ne-NP" : "en-IN";
          utt.rate = rate ?? 0.94;
          utt.pitch = pitch ?? 1.04;
          const voices = window.speechSynthesis.getVoices();
          const preferred =
            voices.find(
              (v) =>
                v.lang.toLowerCase().startsWith(lang) &&
                /female|aria|zira|heera|kalpana|swara|neerja|samantha/i.test(v.name)
            ) || voices.find((v) => v.lang.toLowerCase().startsWith(lang));
          if (preferred) utt.voice = preferred;
          window.speechSynthesis.speak(utt);
          return;
        } catch {
          // fallback to parent TTS helper
        }
      }
      onSpeakResponse(text, lang);
    },
    [onSpeakResponse]
  );

  const livePiiPreview = useMemo(() => maskPII(inputText), [inputText]);

  const runWellnessPipeline = useCallback(
    async (opts: {
      rawText: string;
      inputMode: "text" | "voice" | "quick_checkin";
      prosody?: AcousticProsodyMetrics | null;
      explicitMood?: WellnessMood;
    }) => {
      if (!consent.moodAnalysisOptIn) {
        setAnalysisError("Please enable Mood Analysis Consent in the Privacy Gate first.");
        return;
      }

      const cleanText = opts.rawText.trim();
      if (!cleanText) return;

      setAnalysisError(null);
      setIsAnalyzing(true);
      onNotifyStatus?.("Wellness · Running Mood Fusion Pipeline");

      // Stage 1: Privacy & Consent Gate — PII masking
      const pii = maskPII(cleanText);
      setLastMaskCount(pii.maskedCount);
      setLastMaskKinds(pii.maskedKinds);

      // Stage 2: Safety & Crisis Guardrail
      const crisis = assessCrisisRisk(cleanText);
      setLastCrisis(crisis);

      // Stage 3: Local Text NLP
      let textScores = classifyTextEmotionLocal(pii.maskedText);
      if (opts.explicitMood) {
        textScores = {
          stress: opts.explicitMood === "stress" ? 0.8 : 0.04,
          anxious: opts.explicitMood === "anxious" ? 0.8 : 0.04,
          sad: opts.explicitMood === "sad" ? 0.8 : 0.04,
          tired: opts.explicitMood === "tired" ? 0.8 : 0.04,
          happy: opts.explicitMood === "happy" ? 0.8 : 0.04,
          neutral: opts.explicitMood === "neutral" ? 0.8 : 0.04,
        };
      }

      const recentMoods = entries.slice(0, 4).map((e) => e.primaryMood);
      const localLang: "en" | "hi" | "ne" =
        language === "hi" || language === "ne" || language === "en"
          ? language
          : /[\u0900-\u097F]/.test(cleanText)
            ? /(छ|छन्|छु|होइन|तपाईं|नेपाल|धेरै)/.test(cleanText)
              ? "ne"
              : "hi"
            : "en";

      let replyText = "";
      let suggestedAction = "";
      let detectedLang: "en" | "hi" | "ne" = localLang;
      let engineUsed: "gemini" | "local" = "local";
      let voiceRate = WELLNESS_MOOD_META[opts.explicitMood ?? "neutral"].voiceRate;
      let voicePitch = WELLNESS_MOOD_META[opts.explicitMood ?? "neutral"].voicePitch;

      // Stage 4: Online Gemini Empathic Analysis (if online & not forced text error)
      if (!isOffline) {
        try {
          const res = await fetch("/api/wellness-analyze", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              text: pii.maskedText,
              language,
              prosodySummary: opts.prosody?.available ? opts.prosody.summary : undefined,
              recentMoods,
              crisisLevel: crisis.level,
            }),
          });
          if (res.ok) {
            const data = (await res.json()) as {
              textScores?: Record<WellnessMood, number>;
              empathicReply?: string;
              suggestedAction?: string;
              detectedLanguage?: "en" | "hi" | "ne";
              voiceRate?: number;
              voicePitch?: number;
            };
            if (data.textScores && !opts.explicitMood) {
              textScores = data.textScores;
            }
            if (data.empathicReply) {
              replyText = data.empathicReply;
              suggestedAction = data.suggestedAction ?? "";
              detectedLang = data.detectedLanguage ?? localLang;
              voiceRate = data.voiceRate ?? voiceRate;
              voicePitch = data.voicePitch ?? voicePitch;
              engineUsed = "gemini";
            }
          }
        } catch {
          // Graceful offline fallback below
        }
      }

      // Stage 5: Multimodal Mood Fusion
      const fused = fuseMoodSignals({
        textScores,
        prosodyMetrics: consent.textOnlyMode ? null : opts.prosody,
        recentMoods,
      });

      if (!replyText) {
        const localFallback = buildLocalEmpathicReply(
          fused.primaryMood,
          detectedLang,
          crisis.level
        );
        replyText = localFallback.reply;
        suggestedAction = localFallback.suggestedAction;
        voiceRate = WELLNESS_MOOD_META[fused.primaryMood].voiceRate;
        voicePitch = WELLNESS_MOOD_META[fused.primaryMood].voicePitch;
        engineUsed = "local";
      }

      setLastFused(fused);
      setLastReply(replyText);
      setLastAction(suggestedAction);
      setLastLang(detectedLang);
      setLastEngineUsed(engineUsed);
      setIsAnalyzing(false);
      setInputText("");

      // Stage 6: Persist to Encrypted Local Mood Vault
      const newEntry: WellnessEntry = {
        id: `well-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestampIso: new Date().toISOString(),
        displayTime: new Date().toLocaleString([], {
          month: "short",
          day: "numeric",
          hour: "2-digit",
          minute: "2-digit",
        }),
        inputPreview:
          pii.maskedText.length > 120
            ? `${pii.maskedText.slice(0, 120)}…`
            : pii.maskedText,
        inputMode: opts.inputMode,
        primaryMood: fused.primaryMood,
        confidence: fused.confidence,
        prosodySummary: opts.prosody?.available ? opts.prosody.summary : undefined,
        empathicReply: replyText,
        suggestedAction,
        crisisLevel: crisis.level,
        language: detectedLang,
      };
      if (!vaultPinLocked) {
        await persistEntries([newEntry, ...entries].slice(0, 60));
      }

      onNotifyStatus?.(
        `Wellness · ${WELLNESS_MOOD_META[fused.primaryMood].label} (${Math.round(
          fused.confidence * 100
        )}%)`
      );
      speakWarmly(replyText, detectedLang, voiceRate, voicePitch);
    },
    [
      consent.moodAnalysisOptIn,
      consent.textOnlyMode,
      entries,
      isOffline,
      language,
      onNotifyStatus,
      persistEntries,
      speakWarmly,
      vaultPinLocked,
    ]
  );

  const stopVoiceCheckIn = useCallback(async () => {
    setIsRecordingVoice(false);
    recognitionRef.current?.stop();
    recognitionRef.current = null;
    const finalTranscript = transcriptRef.current.trim();
    const metrics = prosodySessionRef.current?.stop(finalTranscript) ?? null;
    prosodySessionRef.current = null;
    setLiveLevel(0);
    setLivePitch(null);
    if (metrics) setLastProsody(metrics);

    if (finalTranscript) {
      await runWellnessPipeline({
        rawText: finalTranscript,
        inputMode: "voice",
        prosody: metrics,
      });
    } else if (metrics?.available) {
      setAnalysisError(
        "Voice tone captured, but speech text was empty. Try typing or speaking a little closer."
      );
    }
  }, [runWellnessPipeline]);

  const startVoiceCheckIn = useCallback(async () => {
    if (!consent.moodAnalysisOptIn) {
      setAnalysisError("Enable Mood Analysis Consent first.");
      return;
    }
    if (!consent.voiceProsodyOptIn || consent.textOnlyMode) {
      setAnalysisError("Enable Voice Tone Opt-in (and turn off Text-Only Mode) to record voice tone.");
      return;
    }
    setAnalysisError(null);
    setCapturedTranscript("");
    transcriptRef.current = "";

    try {
      const session = await startProsodyCapture((lvl, pitch) => {
        setLiveLevel(lvl);
        setLivePitch(pitch ? Math.round(pitch) : null);
      });
      prosodySessionRef.current = session;
      setIsRecordingVoice(true);

      const SpeechRec =
        (window as unknown as { SpeechRecognition?: new () => SpeechRecognitionLike })
          .SpeechRecognition ||
        (
          window as unknown as {
            webkitSpeechRecognition?: new () => SpeechRecognitionLike;
          }
        ).webkitSpeechRecognition;
      if (SpeechRec) {
        const rec = new SpeechRec();
        rec.lang =
          language === "hi"
            ? "hi-IN"
            : language === "ne"
              ? "ne-NP"
              : "en-IN";
        rec.continuous = true;
        rec.interimResults = true;
        rec.onresult = (ev) => {
          let text = "";
          for (let i = 0; i < ev.results.length; i++) {
            text += ev.results[i][0].transcript + " ";
          }
          transcriptRef.current = text.trim();
          setCapturedTranscript(text.trim());
        };
        rec.onerror = () => {};
        rec.start();
        recognitionRef.current = rec;
      }
    } catch (err) {
      setIsRecordingVoice(false);
      setAnalysisError(
        err instanceof Error
          ? err.message
          : "Could not access microphone for voice prosody."
      );
    }
  }, [consent.moodAnalysisOptIn, consent.voiceProsodyOptIn, consent.textOnlyMode, language]);

  const handleToggleAmbient = (soundId: AmbientSoundId) => {
    if (playingSound === soundId) {
      stopAmbientSound();
      setPlayingSound(null);
    } else {
      const ok = startAmbientSound(soundId, ambientVolume);
      setPlayingSound(ok ? soundId : null);
    }
  };

  const handleFeedback = (recId: string, delta: 1 | -1) => {
    const next = saveRecommendationFeedback(recId, delta);
    setFeedbackMap({ ...next });
  };

  const rankedRecs = useMemo(
    () => rankRecommendations(lastFused?.primaryMood ?? "neutral", feedbackMap),
    [lastFused?.primaryMood, feedbackMap]
  );

  const moodDistribution = useMemo(() => {
    const counts: Record<WellnessMood, number> = {
      stress: 0,
      anxious: 0,
      sad: 0,
      tired: 0,
      happy: 0,
      neutral: 0,
    };
    for (const e of entries) {
      counts[e.primaryMood] = (counts[e.primaryMood] ?? 0) + 1;
    }
    return counts;
  }, [entries]);

  const handleUnlockVault = async () => {
    const res = await loadEncryptedMoodVault(vaultPinInput);
    if (res.error) {
      setVaultError(res.error);
      return;
    }
    setActiveVaultPin(vaultPinInput.trim());
    setVaultPinInput("");
    setVaultPinLocked(false);
    setEntries(res.entries);
    setVaultError(null);
  };

  const handleEnablePinEncryption = async () => {
    if (!/^\d{4,8}$/.test(newVaultPin.trim())) {
      setVaultError("PIN must be 4 to 8 digits.");
      return;
    }
    const cleanPin = newVaultPin.trim();
    await saveEncryptedMoodVault(entries, cleanPin);
    setActiveVaultPin(cleanPin);
    setNewVaultPin("");
    setShowPinSetup(false);
    setVaultError(null);
  };

  const handleExportVault = () => {
    const blob = new Blob(
      [JSON.stringify({ exportedAt: new Date().toISOString(), entries }, null, 2)],
      { type: "application/json" }
    );
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jassi-wellness-mood-vault.json";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const requestNotificationPermission = async () => {
    if (typeof Notification === "undefined") return;
    if (Notification.permission === "default") {
      await Notification.requestPermission();
    }
    setReminderCfg((prev) => ({ ...prev, enabled: true, dndEnabled: false }));
  };

  const handleSnoozeReminder = () => {
    setReminderToast(null);
    setReminderCfg((prev) => {
      const nextSnooze = prev.snoozeCount + 1;
      // Adaptive cooldown: after 2 consecutive snoozes, pause reminders for 2 hours
      const cooldownUntilIso =
        nextSnooze >= 2
          ? new Date(Date.now() + 2 * 60 * 60 * 1000).toISOString()
          : undefined;
      return {
        ...prev,
        snoozeCount: nextSnooze >= 2 ? 0 : nextSnooze,
        cooldownUntilIso,
      };
    });
  };

  const currentMoodMeta = WELLNESS_MOOD_META[lastFused?.primaryMood ?? "neutral"];
  const circleScale =
    !breathingActive
      ? "scale-100"
      : breathPhase === "inhale"
        ? "scale-125"
        : breathPhase === "hold" || breathPhase === "holdAfter"
          ? "scale-115"
          : "scale-90";

  return (
    <section
      aria-label="Smart Emotional Wellness Companion"
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-cyan-400/35 bg-black/95 shadow-[0_0_24px_rgba(34,211,238,0.08)]"
    >
      {/* Header + Sub-tabs */}
      <div className="shrink-0 border-b border-cyan-400/20 px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HeartHandshake className="h-4 w-4 text-cyan-300" />
            <h2 className="font-display text-xs font-semibold tracking-[0.14em] text-cyan-200 uppercase">
              Emotional Wellness Companion
            </h2>
          </div>
          <span className="inline-flex items-center gap-1 rounded-md border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-medium text-emerald-200">
            <ShieldCheck className="h-3 w-3" />
            AES-256 Local Vault
          </span>
        </div>

        <nav className="mt-2 flex flex-wrap gap-1">
          {(
            [
              { id: "checkin", label: "Check-in", icon: Sparkles },
              { id: "calm", label: "Calm & Recs", icon: Headphones },
              { id: "breathe", label: "Breathe", icon: Wind },
              { id: "vault", label: `Vault (${entries.length})`, icon: Lock },
              { id: "pipeline", label: "Pipeline", icon: Activity },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
                    : "border-cyan-400/20 bg-black text-slate-300 hover:border-cyan-300/60"
                }`}
              >
                <Icon className="h-3 w-3 text-cyan-300" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Live Wellness Break Toast */}
      {reminderToast && (
        <div className="flex shrink-0 items-center justify-between gap-2 border-b border-cyan-400/30 bg-cyan-950/50 px-3 py-2 text-[11px] text-cyan-100">
          <span>{reminderToast}</span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setReminderToast(null);
                setSubTab("breathe");
                setBreathingActive(true);
              }}
              className="cursor-pointer rounded bg-cyan-400 px-2 py-0.5 text-[10px] font-semibold text-black"
            >
              Breathe
            </button>
            <button
              type="button"
              onClick={handleSnoozeReminder}
              className="cursor-pointer rounded border border-cyan-400/40 px-2 py-0.5 text-[10px] text-cyan-200"
            >
              Snooze
            </button>
          </div>
        </div>
      )}

      {/* Main Scrollable Content */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {/* Privacy & Consent Gate */}
        <div className="rounded-xl border border-cyan-400/25 bg-cyan-950/15 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              Privacy & Consent Gate
            </span>
            <div className="flex flex-wrap items-center gap-2 text-[10px]">
              <label className="inline-flex cursor-pointer items-center gap-1 text-slate-200">
                <input
                  type="checkbox"
                  checked={consent.moodAnalysisOptIn}
                  onChange={(e) =>
                    setConsent((prev) => ({
                      ...prev,
                      moodAnalysisOptIn: e.target.checked,
                    }))
                  }
                  className="accent-cyan-400"
                />
                Mood Opt-in
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 text-slate-200">
                <input
                  type="checkbox"
                  checked={consent.voiceProsodyOptIn}
                  disabled={consent.textOnlyMode}
                  onChange={(e) =>
                    setConsent((prev) => ({
                      ...prev,
                      voiceProsodyOptIn: e.target.checked,
                    }))
                  }
                  className="accent-cyan-400"
                />
                Voice Tone
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 text-slate-200">
                <input
                  type="checkbox"
                  checked={consent.textOnlyMode}
                  onChange={(e) =>
                    setConsent((prev) => ({
                      ...prev,
                      textOnlyMode: e.target.checked,
                      voiceProsodyOptIn: e.target.checked
                        ? false
                        : prev.voiceProsodyOptIn,
                    }))
                  }
                  className="accent-cyan-400"
                />
                Text-Only
              </label>
            </div>
          </div>
          {!consent.moodAnalysisOptIn && (
            <p className="mt-1.5 text-[11px] text-amber-200">
              Turn on <strong>Mood Opt-in</strong> above to activate text/voice emotional analysis. Raw audio never leaves your device; emails, phones & secrets are masked automatically.
            </p>
          )}
        </div>

        {/* =================== TAB 1: CHECK-IN =================== */}
        {subTab === "checkin" && (
          <div className="space-y-3">
            {/* One-tap Quick Mood Cards */}
            <div>
              <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                Quick Mood Check-in
              </p>
              <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-6">
                {QUICK_MOODS.map((m) => {
                  const meta = WELLNESS_MOOD_META[m];
                  return (
                    <button
                      key={m}
                      type="button"
                      disabled={!consent.moodAnalysisOptIn || isAnalyzing}
                      onClick={() =>
                        void runWellnessPipeline({
                          rawText: `I am feeling ${meta.label.toLowerCase()} (${meta.labelHi}) right now.`,
                          inputMode: "quick_checkin",
                          explicitMood: m,
                        })
                      }
                      className={`flex cursor-pointer flex-col items-center gap-0.5 rounded-lg border px-1.5 py-2 transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${meta.accentBorder} ${meta.accentBg} hover:brightness-125`}
                    >
                      <span className="text-base">{meta.emoji}</span>
                      <span className={`text-[10px] font-medium ${meta.accentText}`}>
                        {meta.labelHi}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Text & Voice Check-in Box */}
            <div className="space-y-2 rounded-xl border border-cyan-400/25 bg-black p-2.5">
              <textarea
                rows={3}
                value={inputText}
                onChange={(e) => setInputText(e.target.value)}
                placeholder="Write how you feel in Hindi, Nepali, Hinglish, or English... (e.g., 'Aaj bahut stress aur thakan lag rahi hai')"
                className="w-full resize-none rounded-lg border border-cyan-400/25 bg-[#050b14] p-2 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
              />
              {livePiiPreview.maskedCount > 0 && (
                <p className="text-[10px] text-emerald-300">
                  PII Shield active: {livePiiPreview.maskedCount} sensitive item(s) masked ({livePiiPreview.maskedKinds.join(", ")}).
                </p>
              )}

              {/* Voice Prosody Live Strip */}
              {isRecordingVoice && (
                <div className="rounded-lg border border-emerald-400/40 bg-emerald-950/25 p-2">
                  <div className="flex items-center justify-between text-[11px] text-emerald-200">
                    <span className="inline-flex items-center gap-1.5 font-medium">
                      <Mic className="animate-mic-blink h-3.5 w-3.5" />
                      Analyzing tone on-device…
                    </span>
                    <span className="font-mono text-[10px]">
                      Pitch: {livePitch ? `${livePitch}Hz` : "—"}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-800">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-100"
                      style={{ width: `${Math.round(liveLevel * 100)}%` }}
                    />
                  </div>
                  {capturedTranscript && (
                    <p className="mt-1 text-[11px] text-slate-200">
                      “{capturedTranscript}”
                    </p>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={
                    !consent.moodAnalysisOptIn || !inputText.trim() || isAnalyzing
                  }
                  onClick={() =>
                    void runWellnessPipeline({
                      rawText: inputText,
                      inputMode: "text",
                    })
                  }
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-black hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>{isAnalyzing ? "Analyzing…" : "Check My Mood"}</span>
                </button>

                {!isRecordingVoice ? (
                  <button
                    type="button"
                    disabled={
                      !consent.moodAnalysisOptIn ||
                      !consent.voiceProsodyOptIn ||
                      consent.textOnlyMode ||
                      isAnalyzing
                    }
                    onClick={() => void startVoiceCheckIn()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-3 py-1.5 text-xs font-medium text-cyan-100 hover:border-cyan-300 disabled:cursor-not-allowed disabled:opacity-45"
                  >
                    <Mic className="h-3.5 w-3.5" />
                    <span>Voice Check-in</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void stopVoiceCheckIn()}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-rose-400/60 bg-rose-500/20 px-3 py-1.5 text-xs font-semibold text-rose-100"
                  >
                    <MicOff className="h-3.5 w-3.5" />
                    <span>Stop & Analyze</span>
                  </button>
                )}
              </div>

              {analysisError && (
                <p className="text-[11px] text-rose-300">{analysisError}</p>
              )}
            </div>

            {/* Safety & Crisis Guardrail Card */}
            {lastCrisis.level !== "none" && (
              <div
                role="alert"
                className="space-y-2 rounded-xl border border-rose-400/60 bg-rose-950/35 p-3"
              >
                <div className="flex items-center gap-2 text-rose-200">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <h3 className="text-xs font-semibold">
                    {lastCrisis.level === "critical"
                      ? "Immediate Support & Safety Guardrail"
                      : "Extra Support & Grounding Available"}
                  </h3>
                </div>
                <p className="text-[11px] text-rose-100">{lastCrisis.reason}</p>
                <div className="space-y-1">
                  {lastCrisis.helplines.map((h) => (
                    <div
                      key={h.number}
                      className="flex flex-wrap items-center justify-between gap-1 rounded-lg border border-rose-400/30 bg-black/50 px-2 py-1.5 text-[11px]"
                    >
                      <div>
                        <p className="font-semibold text-white">{h.name}</p>
                        <p className="text-[10px] text-slate-300">
                          {h.region} · {h.note}
                        </p>
                      </div>
                      <span className="font-mono font-bold text-rose-200">
                        {h.number}
                      </span>
                    </div>
                  ))}
                </div>
                <ul className="list-disc space-y-0.5 pl-4 text-[10px] text-rose-100/90">
                  {lastCrisis.groundingSteps.map((s) => (
                    <li key={s}>{s}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={() => {
                    setSubTab("breathe");
                    setBreathingActive(true);
                  }}
                  className="cursor-pointer rounded-lg bg-rose-400 px-2.5 py-1 text-[11px] font-semibold text-black"
                >
                  Start Grounding Breath Now
                </button>
              </div>
            )}

            {/* Multimodal Mood Fusion + Empathic Response */}
            {lastFused && (
              <div
                className={`space-y-2.5 rounded-xl border p-3 ${currentMoodMeta.accentBorder} ${currentMoodMeta.accentBg}`}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-xl">{currentMoodMeta.emoji}</span>
                    <div>
                      <p className={`text-xs font-semibold ${currentMoodMeta.accentText}`}>
                        {currentMoodMeta.label} ({currentMoodMeta.labelHi})
                      </p>
                      <p className="text-[10px] text-slate-300">
                        Confidence: {Math.round(lastFused.confidence * 100)}% ·{" "}
                        {lastEngineUsed === "gemini"
                          ? "Gemini NLP + Fusion"
                          : "Offline NLP + Fusion"}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        speakWarmly(
                          lastReply,
                          lastLang,
                          currentMoodMeta.voiceRate,
                          currentMoodMeta.voicePitch
                        )
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-400/40 bg-black/60 px-2 py-1 text-[10px] text-cyan-200"
                    >
                      <Volume2 className="h-3 w-3" />
                      Listen
                    </button>
                    <button
                      type="button"
                      onClick={onStopSpeaking}
                      className="inline-flex cursor-pointer items-center rounded-lg border border-slate-600 bg-black/60 p-1 text-slate-300"
                      aria-label="Stop speaking"
                    >
                      <Square className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-100">
                  {lastReply}
                </p>

                {lastAction && (
                  <p className="rounded-lg border border-cyan-400/25 bg-black/45 px-2.5 py-1.5 text-[11px] text-cyan-200">
                    Suggested next step: {lastAction}
                  </p>
                )}

                {lastFused.needsClarification && (
                  <p className="text-[10px] text-amber-200">
                    Confidence was gentle ({Math.round(lastFused.confidence * 100)}%) — feel free to tap a mood card above if this doesn’t match how you feel.
                  </p>
                )}

                {/* Fusion Breakdown Bars */}
                <div className="space-y-1 border-t border-white/10 pt-2">
                  <p className="text-[10px] text-slate-300">
                    {lastFused.rationale}
                  </p>
                  <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                    {QUICK_MOODS.map((m) => (
                      <div key={m} className="space-y-0.5">
                        <div className="flex justify-between text-[10px] text-slate-300">
                          <span>{WELLNESS_MOOD_META[m].label}</span>
                          <span>{Math.round(lastFused.scores[m] * 100)}%</span>
                        </div>
                        <div className="h-1.5 overflow-hidden rounded-full bg-black/60">
                          <div
                            className={`h-full rounded-full ${WELLNESS_MOOD_META[m].barColor}`}
                            style={{
                              width: `${Math.round(lastFused.scores[m] * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =================== TAB 2: CALM & RECOMMENDATIONS =================== */}
        {subTab === "calm" && (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] text-slate-300">
                Personalized for{" "}
                <strong className="text-cyan-200">
                  {currentMoodMeta.label}
                </strong>{" "}
                · 👍/👎 tunes future order
              </p>
              <label className="flex items-center gap-1.5 text-[10px] text-slate-400">
                Vol
                <input
                  type="range"
                  min={0.05}
                  max={0.7}
                  step={0.05}
                  value={ambientVolume}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setAmbientVolume(v);
                    if (playingSound) startAmbientSound(playingSound, v);
                  }}
                  className="w-16 accent-cyan-400"
                />
              </label>
            </div>

            <div className="space-y-2">
              {rankedRecs.map((rec) => {
                const isPlaying = rec.ambientSoundId === playingSound;
                const score = feedbackMap[rec.id] ?? 0;
                return (
                  <div
                    key={rec.id}
                    className="flex flex-col gap-2 rounded-xl border border-cyan-400/25 bg-[#050b14] p-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="inline-block rounded border border-cyan-400/30 bg-cyan-500/10 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-cyan-200 uppercase">
                          {rec.kind} · {rec.duration}
                        </span>
                        <h3 className="mt-1 text-xs font-semibold text-white">
                          {rec.title}
                        </h3>
                        <p className="text-[11px] text-slate-400">
                          {rec.subtitle}
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => handleFeedback(rec.id, 1)}
                          aria-label="Helpful"
                          className="cursor-pointer rounded border border-emerald-400/30 bg-black p-1 text-emerald-300 hover:bg-emerald-500/15"
                        >
                          <ThumbsUp className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFeedback(rec.id, -1)}
                          aria-label="Not helpful"
                          className="cursor-pointer rounded border border-slate-600 bg-black p-1 text-slate-400 hover:text-rose-300"
                        >
                          <ThumbsDown className="h-3 w-3" />
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center justify-between">
                      {rec.ambientSoundId ? (
                        <button
                          type="button"
                          onClick={() => handleToggleAmbient(rec.ambientSoundId!)}
                          className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold ${
                            isPlaying
                              ? "bg-amber-400 text-black"
                              : "bg-cyan-400/90 text-black hover:bg-cyan-300"
                          }`}
                        >
                          {isPlaying ? (
                            <>
                              <Pause className="h-3 w-3" /> Stop Audio
                            </>
                          ) : (
                            <>
                              <Play className="h-3 w-3" /> Play Offline
                            </>
                          )}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            rec.scriptText &&
                            speakWarmly(rec.scriptText, "en", 0.9, 1.03)
                          }
                          className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-medium text-cyan-100 hover:border-cyan-300"
                        >
                          <Volume2 className="h-3 w-3" /> Read Aloud
                        </button>
                      )}
                      {score !== 0 && (
                        <span className="text-[10px] text-slate-400">
                          Rating: {score > 0 ? `+${score}` : score}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* =================== TAB 3: BREATHE & BREAKS =================== */}
        {subTab === "breathe" && (
          <div className="space-y-3">
            <div className="flex flex-wrap gap-1.5">
              {BREATHING_PATTERNS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setPatternId(p.id);
                    setBreathingActive(false);
                    setBreathPhase("inhale");
                    setBreathSecondsLeft(p.inhale);
                  }}
                  className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                    patternId === p.id
                      ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
                      : "border-cyan-400/25 bg-black text-slate-300"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            {/* Animated Breathing Circle */}
            <div className="flex flex-col items-center gap-3 rounded-xl border border-cyan-400/25 bg-[#050b14] py-5">
              <div className="relative flex h-36 w-36 items-center justify-center">
                <div
                  className={`flex h-24 w-24 items-center justify-center rounded-full border-2 border-cyan-300/80 bg-cyan-500/20 shadow-[0_0_28px_rgba(34,211,238,0.3)] transition-transform duration-1000 ease-in-out ${circleScale}`}
                >
                  <div className="text-center">
                    <p className="text-[11px] font-semibold tracking-wider text-cyan-200 uppercase">
                      {breathPhase === "holdAfter" ? "Hold" : breathPhase}
                    </p>
                    <p className="font-mono text-2xl font-bold text-white">
                      {breathSecondsLeft}
                    </p>
                  </div>
                </div>
              </div>
              <p className="text-[11px] text-slate-400">
                {activePattern.description} · Rounds completed: {breathCycles}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (!breathingActive) {
                      setBreathPhase("inhale");
                      setBreathSecondsLeft(activePattern.inhale);
                      if (chimeEnabled) playBreathingChime("inhale");
                    }
                    setBreathingActive((prev) => !prev);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-1.5 text-xs font-semibold text-black hover:bg-cyan-300"
                >
                  {breathingActive ? (
                    <>
                      <Pause className="h-3.5 w-3.5" /> Pause
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5" /> Start Breathing
                    </>
                  )}
                </button>
                <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={chimeEnabled}
                    onChange={(e) => setChimeEnabled(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Gentle Chime
                </label>
              </div>
            </div>

            {/* Smart Wellness Reminder Scheduler */}
            <div className="space-y-2 rounded-xl border border-cyan-400/25 bg-black p-3">
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-200">
                  {reminderCfg.dndEnabled ? (
                    <BellOff className="h-3.5 w-3.5 text-amber-300" />
                  ) : (
                    <Bell className="h-3.5 w-3.5 text-cyan-300" />
                  )}
                  Smart Break Scheduler
                </span>
                <button
                  type="button"
                  onClick={() => void requestNotificationPermission()}
                  className={`cursor-pointer rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${
                    reminderCfg.enabled
                      ? "border-emerald-400/50 bg-emerald-500/20 text-emerald-200"
                      : "border-cyan-400/40 bg-black text-cyan-200"
                  }`}
                >
                  {reminderCfg.enabled ? "Active" : "Enable Alerts"}
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2 text-[11px]">
                <label className="space-y-0.5 text-slate-300">
                  Interval
                  <select
                    value={reminderCfg.intervalMinutes}
                    onChange={(e) =>
                      setReminderCfg((prev) => ({
                        ...prev,
                        intervalMinutes: Number(e.target.value),
                      }))
                    }
                    className="w-full rounded border border-cyan-400/30 bg-[#050b14] px-2 py-1 text-slate-100"
                  >
                    <option value={30}>Every 30 min</option>
                    <option value={50}>Every 50 min</option>
                    <option value={75}>Every 75 min</option>
                    <option value={90}>Every 90 min</option>
                  </select>
                </label>
                <label className="flex items-center gap-1.5 pt-4 text-slate-200">
                  <input
                    type="checkbox"
                    checked={reminderCfg.dndEnabled}
                    onChange={(e) =>
                      setReminderCfg((prev) => ({
                        ...prev,
                        dndEnabled: e.target.checked,
                      }))
                    }
                    className="accent-amber-400"
                  />
                  Do Not Disturb
                </label>
              </div>

              <p className="text-[10px] text-slate-400">
                Runs between {reminderCfg.workStartHour}:00–{reminderCfg.workEndHour}:00. Automatically pauses for 2 hours after 2 consecutive snoozes to prevent notification fatigue.
              </p>
            </div>
          </div>
        )}

        {/* =================== TAB 4: ENCRYPTED LOCAL MOOD VAULT =================== */}
        {subTab === "vault" && (
          <div className="space-y-3">
            {vaultPinLocked ? (
              <div className="space-y-2 rounded-xl border border-amber-400/45 bg-amber-950/25 p-4 text-center">
                <Lock className="mx-auto h-6 w-6 text-amber-300" />
                <p className="text-xs font-semibold text-amber-200">
                  Mood Vault is PIN-Encrypted
                </p>
                <div className="flex items-center justify-center gap-2">
                  <input
                    type="password"
                    inputMode="numeric"
                    placeholder="Enter PIN"
                    value={vaultPinInput}
                    onChange={(e) => setVaultPinInput(e.target.value)}
                    className="w-32 rounded border border-amber-400/40 bg-black px-2 py-1 text-center text-xs text-white"
                  />
                  <button
                    type="button"
                    onClick={() => void handleUnlockVault()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded bg-amber-400 px-3 py-1 text-xs font-semibold text-black"
                  >
                    <Unlock className="h-3.5 w-3.5" /> Unlock
                  </button>
                </div>
                {vaultError && (
                  <p className="text-[11px] text-rose-300">{vaultError}</p>
                )}
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] text-slate-300">
                    {entries.length} encrypted entry(s) stored locally
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setShowPinSetup((v) => !v)}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-cyan-400/35 bg-black px-2 py-1 text-[10px] text-cyan-200"
                    >
                      <Lock className="h-3 w-3" /> Set PIN
                    </button>
                    <button
                      type="button"
                      onClick={handleExportVault}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-cyan-400/35 bg-black px-2 py-1 text-[10px] text-cyan-200"
                    >
                      <Download className="h-3 w-3" /> Export
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        clearEncryptedMoodVault();
                        setEntries([]);
                      }}
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-rose-400/40 bg-black px-2 py-1 text-[10px] text-rose-300"
                    >
                      <Trash2 className="h-3 w-3" /> Clear
                    </button>
                  </div>
                </div>

                {showPinSetup && (
                  <div className="flex items-center gap-2 rounded-lg border border-cyan-400/30 bg-[#050b14] p-2">
                    <input
                      type="password"
                      inputMode="numeric"
                      placeholder="4–8 digit PIN"
                      value={newVaultPin}
                      onChange={(e) => setNewVaultPin(e.target.value)}
                      className="w-32 rounded border border-cyan-400/35 bg-black px-2 py-1 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={() => void handleEnablePinEncryption()}
                      className="cursor-pointer rounded bg-cyan-400 px-2.5 py-1 text-[11px] font-semibold text-black"
                    >
                      Encrypt with PIN
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowPinSetup(false)}
                      className="cursor-pointer p-1 text-slate-400"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                {entries.length > 0 && (
                  <div className="rounded-xl border border-cyan-400/20 bg-[#050b14] p-2.5">
                    <p className="mb-1.5 text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                      Mood Trend Overview
                    </p>
                    <div className="grid grid-cols-6 items-end gap-1.5 h-16">
                      {QUICK_MOODS.map((m) => {
                        const count = moodDistribution[m];
                        const max = Math.max(1, ...Object.values(moodDistribution));
                        const pct = Math.round((count / max) * 100);
                        return (
                          <div key={m} className="flex h-full flex-col items-center justify-end gap-0.5">
                            <div
                              className={`w-full rounded-t ${WELLNESS_MOOD_META[m].barColor} transition-all`}
                              style={{ height: `${Math.max(count ? 18 : 4, pct)}%` }}
                              title={`${WELLNESS_MOOD_META[m].label}: ${count}`}
                            />
                            <span className="text-[10px]">{WELLNESS_MOOD_META[m].emoji}</span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                {entries.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-cyan-400/25 p-5 text-center text-[11px] text-slate-400">
                    No mood entries yet. Complete a check-in to store encrypted history locally.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {entries.map((e) => {
                      const meta = WELLNESS_MOOD_META[e.primaryMood];
                      const isEditing = editingId === e.id;
                      return (
                        <div
                          key={e.id}
                          className="rounded-xl border border-cyan-400/20 bg-[#050b14] p-2.5"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] font-semibold text-white">
                                {meta.emoji} {meta.label}{" "}
                                <span className="font-normal text-slate-400">
                                  · {e.displayTime} · {e.inputMode}
                                </span>
                              </p>
                              <p className="mt-0.5 text-[11px] text-slate-300">
                                “{e.inputPreview}”
                              </p>
                              {e.userNote && !isEditing && (
                                <p className="mt-1 text-[10px] text-cyan-200">
                                  Note: {e.userNote}
                                </p>
                              )}
                            </div>
                            <div className="flex shrink-0 items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingId(e.id);
                                  setEditMood(e.primaryMood);
                                  setEditNote(e.userNote ?? "");
                                }}
                                aria-label="Edit entry"
                                className="cursor-pointer rounded border border-cyan-400/25 p-1 text-cyan-300"
                              >
                                <Edit3 className="h-3 w-3" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void persistEntries(
                                    entries.filter((item) => item.id !== e.id)
                                  )
                                }
                                aria-label="Delete entry"
                                className="cursor-pointer rounded border border-rose-400/30 p-1 text-rose-300"
                              >
                                <Trash2 className="h-3 w-3" />
                              </button>
                            </div>
                          </div>

                          {isEditing && (
                            <div className="mt-2 space-y-1.5 border-t border-cyan-400/15 pt-2">
                              <select
                                value={editMood}
                                onChange={(ev) =>
                                  setEditMood(ev.target.value as WellnessMood)
                                }
                                className="rounded border border-cyan-400/30 bg-black px-2 py-1 text-[11px] text-white"
                              >
                                {QUICK_MOODS.map((m) => (
                                  <option key={m} value={m}>
                                    {WELLNESS_MOOD_META[m].label}
                                  </option>
                                ))}
                              </select>
                              <input
                                type="text"
                                value={editNote}
                                onChange={(ev) => setEditNote(ev.target.value)}
                                placeholder="Add personal reflection note..."
                                className="w-full rounded border border-cyan-400/30 bg-black px-2 py-1 text-[11px] text-white"
                              />
                              <div className="flex gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => {
                                    void persistEntries(
                                      entries.map((item) =>
                                        item.id === e.id
                                          ? {
                                              ...item,
                                              primaryMood: editMood,
                                              userNote: editNote.trim(),
                                            }
                                          : item
                                      )
                                    );
                                    setEditingId(null);
                                  }}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded bg-cyan-400 px-2 py-0.5 text-[10px] font-semibold text-black"
                                >
                                  <Check className="h-3 w-3" /> Save
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingId(null)}
                                  className="cursor-pointer rounded border border-slate-600 px-2 py-0.5 text-[10px] text-slate-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* =================== TAB 5: LIVE ARCHITECTURE PIPELINE =================== */}
        {subTab === "pipeline" && (
          <div className="space-y-1.5">
            {[
              {
                stage: "1. Privacy & Consent Gate",
                status: consent.moodAnalysisOptIn
                  ? `Opt-in ON · ${lastMaskCount} PII masked${
                      lastMaskKinds.length ? ` (${lastMaskKinds.join(", ")})` : ""
                    }`
                  : "Waiting for user opt-in",
                ok: consent.moodAnalysisOptIn,
              },
              {
                stage: "2. Text Pipeline (NLP + Sentiment)",
                status: lastFused
                  ? `Multilingual (Hi/Ne/En/Hinglish) · ${lastEngineUsed}`
                  : "Ready (Gemini online + local offline fallback)",
                ok: Boolean(lastFused),
              },
              {
                stage: "3. Voice Pipeline (STT + Acoustic Prosody)",
                status: consent.textOnlyMode
                  ? "Bypassed (Text-Only Mode enabled)"
                  : lastProsody?.available
                    ? lastProsody.summary
                    : "On-device Web Audio ready (no raw audio stored)",
                ok: Boolean(lastProsody?.available),
              },
              {
                stage: "4. Multimodal Mood Fusion Engine",
                status: lastFused
                  ? `${currentMoodMeta.label} (${Math.round(
                      lastFused.confidence * 100
                    )}%) · ${lastFused.rationale}`
                  : "Weighted fusion: Text + Voice Prosody + Recent Context",
                ok: Boolean(lastFused),
              },
              {
                stage: "5. Safety & Crisis Guardrail",
                status:
                  lastCrisis.level === "none"
                    ? "Active · No severe distress detected"
                    : `Triggered (${lastCrisis.level.toUpperCase()}) · Helplines & grounding shown`,
                ok: true,
              },
              {
                stage: "6. Response, Recs & Scheduler",
                status: `Warm TTS · ${rankedRecs.length} ranked items · Alerts ${
                  reminderCfg.enabled ? (reminderCfg.dndEnabled ? "DND" : "ON") : "OFF"
                }`,
                ok: true,
              },
              {
                stage: "7. Encrypted Local Mood Vault",
                status: `AES-256-GCM · ${entries.length} records · ${
                  isMoodVaultPinProtected() ? "PIN Locked" : "Device Encrypted"
                }`,
                ok: true,
              },
            ].map((node) => (
              <div
                key={node.stage}
                className="flex items-start justify-between gap-2 rounded-lg border border-cyan-400/25 bg-[#050b14] px-2.5 py-2"
              >
                <div>
                  <p className="text-[11px] font-semibold text-cyan-200">
                    {node.stage}
                  </p>
                  <p className="text-[10px] text-slate-300">{node.status}</p>
                </div>
                <span
                  className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${
                    node.ok ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Non-diagnostic Medical Disclaimer Footer */}
      <footer className="shrink-0 border-t border-cyan-400/15 bg-black px-3 py-1.5 text-[10px] text-slate-400">
        Wellness companion only — not a medical or diagnostic tool. For urgent help: India Tele-MANAS <span className="font-mono text-cyan-300">14416</span> · Nepal <span className="font-mono text-cyan-300">1166</span>.
      </footer>
    </section>
  );
}
