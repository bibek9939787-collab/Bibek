import {
  decryptSensitiveJson,
  encryptSensitiveJson,
  type EncryptedVaultPayload,
} from "./secureVault";
import type { AmbientSoundId } from "./ambientAudio";
import type { AcousticProsodyMetrics } from "./voiceProsody";

export type WellnessMood =
  | "stress"
  | "sad"
  | "happy"
  | "tired"
  | "anxious"
  | "neutral";

export type TextEmotionScores = Record<WellnessMood, number>;

export interface PiiMaskResult {
  maskedText: string;
  maskedCount: number;
  maskedKinds: string[];
}

export interface CrisisAssessment {
  level: "none" | "elevated" | "critical";
  reason?: string;
  groundingSteps: string[];
  helplines: Array<{
    region: string;
    name: string;
    number: string;
    note: string;
  }>;
}

export interface FusedMoodResult {
  primaryMood: WellnessMood;
  confidence: number; // 0..1
  needsClarification: boolean;
  scores: TextEmotionScores;
  textContribution: number; // 0..1
  voiceContribution: number; // 0..1
  contextContribution: number; // 0..1
  rationale: string;
}

export interface WellnessRecommendation {
  id: string;
  kind: "music" | "podcast" | "meditation";
  title: string;
  subtitle: string;
  duration: string;
  moods: WellnessMood[];
  timeSlots: Array<"morning" | "afternoon" | "evening" | "night">;
  ambientSoundId?: AmbientSoundId;
  scriptText?: string;
}

export interface WellnessEntry {
  id: string;
  timestampIso: string;
  displayTime: string;
  inputPreview: string; // Always PII-masked summary
  inputMode: "text" | "voice" | "quick_checkin";
  primaryMood: WellnessMood;
  confidence: number;
  prosodySummary?: string;
  empathicReply: string;
  suggestedAction?: string;
  crisisLevel: "none" | "elevated" | "critical";
  userNote?: string;
  language: "en" | "hi" | "ne";
}

export interface WellnessConsentState {
  moodAnalysisOptIn: boolean;
  voiceProsodyOptIn: boolean;
  textOnlyMode: boolean;
  updatedAtIso: string;
}

export interface WellnessReminderConfig {
  enabled: boolean;
  intervalMinutes: number;
  dndEnabled: boolean;
  workStartHour: number;
  workEndHour: number;
  snoozeCount: number;
  lastTriggeredIso?: string;
  cooldownUntilIso?: string;
}

export const WELLNESS_MOOD_META: Record<
  WellnessMood,
  {
    label: string;
    labelHi: string;
    emoji: string;
    accentText: string;
    accentBorder: string;
    accentBg: string;
    barColor: string;
    voiceRate: number;
    voicePitch: number;
  }
> = {
  stress: {
    label: "Stressed",
    labelHi: "तनाव",
    emoji: "😣",
    accentText: "text-amber-200",
    accentBorder: "border-amber-400/50",
    accentBg: "bg-amber-500/15",
    barColor: "bg-amber-400",
    voiceRate: 0.9,
    voicePitch: 1.0,
  },
  anxious: {
    label: "Anxious",
    labelHi: "चिंतित",
    emoji: "😰",
    accentText: "text-orange-200",
    accentBorder: "border-orange-400/50",
    accentBg: "bg-orange-500/15",
    barColor: "bg-orange-400",
    voiceRate: 0.88,
    voicePitch: 0.98,
  },
  sad: {
    label: "Sad",
    labelHi: "उदास",
    emoji: "😔",
    accentText: "text-indigo-200",
    accentBorder: "border-indigo-400/50",
    accentBg: "bg-indigo-500/15",
    barColor: "bg-indigo-400",
    voiceRate: 0.89,
    voicePitch: 0.97,
  },
  tired: {
    label: "Tired",
    labelHi: "थकान",
    emoji: "😴",
    accentText: "text-sky-200",
    accentBorder: "border-sky-400/50",
    accentBg: "bg-sky-500/15",
    barColor: "bg-sky-400",
    voiceRate: 0.9,
    voicePitch: 1.0,
  },
  happy: {
    label: "Happy",
    labelHi: "खुश",
    emoji: "😊",
    accentText: "text-emerald-200",
    accentBorder: "border-emerald-400/50",
    accentBg: "bg-emerald-500/15",
    barColor: "bg-emerald-400",
    voiceRate: 1.02,
    voicePitch: 1.1,
  },
  neutral: {
    label: "Calm / Neutral",
    labelHi: "शांत",
    emoji: "😌",
    accentText: "text-cyan-200",
    accentBorder: "border-cyan-400/50",
    accentBg: "bg-cyan-500/15",
    barColor: "bg-cyan-400",
    voiceRate: 0.96,
    voicePitch: 1.05,
  },
};

export const VERIFIED_HELPLINES: CrisisAssessment["helplines"] = [
  {
    region: "India (24×7)",
    name: "Tele-MANAS National Mental Health Helpline",
    number: "14416 / 1-800-891-4416",
    note: "Free government support in Hindi, English & regional languages",
  },
  {
    region: "Nepal",
    name: "Nepal Mental Health Crisis Helpline",
    number: "1166",
    note: "Confidential crisis support (TPO Nepal / Patan Hospital)",
  },
  {
    region: "India",
    name: "Emergency Services",
    number: "112",
    note: "Immediate emergency medical assistance",
  },
  {
    region: "Global",
    name: "Find A Helpline Directory",
    number: "findahelpline.com",
    note: "Free, confidential crisis lines in your country",
  },
];

const GROUNDING_STEPS_54321 = [
  "Take one slow breath in for 4 seconds, pause briefly, and exhale gently for 6 seconds.",
  "Name 3 things you can physically see around you right now.",
  "Place both feet flat on the floor and notice the solid support underneath you.",
  "Consider reaching out to a trusted friend, family member, or a helpline below.",
];

export const WELLNESS_RECOMMENDATIONS: WellnessRecommendation[] = [
  {
    id: "rec-rain",
    kind: "music",
    title: "Soft Rain Ambience",
    subtitle: "Offline gentle pink-noise rainfall for tension release",
    duration: "Continuous",
    moods: ["stress", "anxious", "tired", "neutral"],
    timeSlots: ["morning", "afternoon", "evening", "night"],
    ambientSoundId: "rain",
  },
  {
    id: "rec-ocean",
    kind: "music",
    title: "Slow Ocean Surf",
    subtitle: "Rhythmic breathing-paced waves to calm a racing mind",
    duration: "Continuous",
    moods: ["anxious", "sad", "stress"],
    timeSlots: ["afternoon", "evening", "night"],
    ambientSoundId: "ocean",
  },
  {
    id: "rec-drone",
    kind: "music",
    title: "Warm C-Major Pad",
    subtitle: "Soft harmonic ambient drone for focus & emotional warmth",
    duration: "Continuous",
    moods: ["sad", "happy", "neutral", "tired"],
    timeSlots: ["morning", "afternoon", "evening", "night"],
    ambientSoundId: "warm_drone",
  },
  {
    id: "rec-med-478",
    kind: "meditation",
    title: "4-7-8 Nervous System Reset",
    subtitle: "Short guided breathwork to slow down stress signals",
    duration: "2 min",
    moods: ["stress", "anxious"],
    timeSlots: ["afternoon", "evening", "night"],
    scriptText:
      "Sit comfortably with relaxed shoulders. Inhale quietly through your nose for 4 seconds. Hold softly for 7 seconds. Exhale slowly through your mouth for 8 seconds. Repeat 3 calm rounds.",
  },
  {
    id: "rec-med-body",
    kind: "meditation",
    title: "2-Minute Eye & Shoulder Unwind",
    subtitle: "Quick desk release for fatigue and screen overload",
    duration: "2 min",
    moods: ["tired", "stress", "neutral"],
    timeSlots: ["morning", "afternoon", "evening"],
    scriptText:
      "Look away from the screen at something distant for 20 seconds. Drop your shoulders away from your ears. Take three gentle breaths, unclench your jaw, and sip a glass of water.",
  },
  {
    id: "rec-med-compassion",
    kind: "meditation",
    title: "Kindness Check-in Pause",
    subtitle: "Non-judgmental grounding for heavy or low moments",
    duration: "3 min",
    moods: ["sad", "anxious"],
    timeSlots: ["morning", "afternoon", "evening", "night"],
    scriptText:
      "Place one hand on your chest or lap. Notice how your breath feels without forcing it. Quietly remind yourself: 'This feeling is heavy right now, and I can take this one small step at a time.'",
  },
  {
    id: "rec-pod-energy",
    kind: "podcast",
    title: "Micro-Reset Audio Guide",
    subtitle: "Spoken reflection: protecting energy during busy days",
    duration: "1 min TTS",
    moods: ["tired", "stress", "neutral"],
    timeSlots: ["morning", "afternoon"],
    scriptText:
      "You do not need to finish everything in one burst. Pick just one small task that matters right now, take a 90-second stretch break, drink water, and let the rest wait until you recharge.",
  },
  {
    id: "rec-pod-gratitude",
    kind: "podcast",
    title: "Celebrate This Moment",
    subtitle: "Spoken audio prompt to anchor positive energy",
    duration: "1 min TTS",
    moods: ["happy", "neutral"],
    timeSlots: ["morning", "afternoon", "evening"],
    scriptText:
      "It is wonderful to feel lighter today. Pause for ten seconds to notice one thing that went well and one person or effort you appreciate. You can save it as a quick journal note inside your Mood Vault.",
  },
];

// ---------------------------------------------------------------------------
// 1. Privacy & Consent Gate — PII Masking
// ---------------------------------------------------------------------------
export function maskPII(input: string): PiiMaskResult {
  let maskedText = input;
  let maskedCount = 0;
  const kinds = new Set<string>();

  const rules: Array<{ label: string; regex: RegExp; replacement: string }> = [
    {
      label: "email",
      regex: /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
      replacement: "[EMAIL_MASKED]",
    },
    {
      label: "phone",
      regex: /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{4}|\b[6-9]\d{9}\b)/g,
      replacement: "[PHONE_MASKED]",
    },
    {
      label: "credential",
      regex:
        /\b(?:password|passcode|pin|otp|cvv|secret\s*key|api\s*key)\s*[:=is-]*\s*[^\s,;]+/gi,
      replacement: "[SECRET_MASKED]",
    },
    {
      label: "id_number",
      regex: /\b\d{4}[\s-]?\d{4}[\s-]?\d{4}(?:[\s-]?\d{4})?\b/g,
      replacement: "[ID_MASKED]",
    },
    {
      label: "api_token",
      regex: /\b(?:AIza[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{16,})\b/g,
      replacement: "[TOKEN_MASKED]",
    },
  ];

  for (const rule of rules) {
    maskedText = maskedText.replace(rule.regex, () => {
      maskedCount += 1;
      kinds.add(rule.label);
      return rule.replacement;
    });
  }

  return {
    maskedText,
    maskedCount,
    maskedKinds: Array.from(kinds),
  };
}

// ---------------------------------------------------------------------------
// 2. Safety & Crisis Guardrail (English, Hindi, Nepali, Hinglish)
// ---------------------------------------------------------------------------
const CRITICAL_PATTERNS: RegExp[] = [
  /\b(kill myself|end my life|suicide|suicidal|want to die|better off dead|hurt myself|self[\s-]?harm|cut myself|no reason to live)\b/i,
  /\b(marna chahta|marna chahti|jaan dena|khud ko nuksan|aatmahatya|atmahatya|zindagi khatam|jeena nahi)\b/i,
  /\b(marnu chahanchu|aatmahatya garnu|jivan khatam|aafai lai chot)\b/i,
  /(आत्महत्या|मरना चाहता|मरना चाहती|जान देना|जीना नहीं चाहता|जीना नहीं चाहती|जिंदगी खत्म|खुद को नुकसान|मर्न चाहन्छु|जीवन समाप्त|आफैंलाई चोट)/,
];

const ELEVATED_PATTERNS: RegExp[] = [
  /\b(hopeless|worthless|can'?t cope|breaking down|completely broken|panic attack|overwhelmed to death|nobody cares about me)\b/i,
  /\b(bahut akela|koi nahi hai|tut gaya|toot gayi|bardasht nahi|saans nahi aa rahi|ghabrahat ho rahi)\b/i,
  /(बिल्कुल अकेला|टूट गया|टूट गई|बर्दाश्त नहीं|घबराहट|धेरै एक्लो|सास फेर्न गाह्रो|आशा छैन)/,
];

export function assessCrisisRisk(text: string): CrisisAssessment {
  for (const pattern of CRITICAL_PATTERNS) {
    if (pattern.test(text)) {
      return {
        level: "critical",
        reason:
          "Your message sounds like you may be carrying very heavy pain right now. You do not have to face this alone.",
        groundingSteps: GROUNDING_STEPS_54321,
        helplines: VERIFIED_HELPLINES,
      };
    }
  }
  for (const pattern of ELEVATED_PATTERNS) {
    if (pattern.test(text)) {
      return {
        level: "elevated",
        reason:
          "It sounds like things feel intensely overwhelming right now. Let's slow down together for a moment.",
        groundingSteps: GROUNDING_STEPS_54321,
        helplines: VERIFIED_HELPLINES.slice(0, 2),
      };
    }
  }
  return {
    level: "none",
    groundingSteps: [],
    helplines: [],
  };
}

// ---------------------------------------------------------------------------
// 3. Text Pipeline (Local Multilingual NLP Classifier — Works Offline Too)
// ---------------------------------------------------------------------------
const MOOD_KEYWORDS: Record<WellnessMood, string[]> = {
  stress: [
    "stress",
    "stressed",
    "pressure",
    "deadline",
    "overwhelmed",
    "workload",
    "busy",
    "tension",
    "headache",
    "tanav",
    "pareshan",
    "dimag kharab",
    "bojh",
    "तनाव",
    "टेंशन",
    "दबाव",
    "परेशान",
    "चिन्ता",
  ],
  anxious: [
    "anxious",
    "anxiety",
    "worried",
    "worry",
    "nervous",
    "scared",
    "afraid",
    "panic",
    "fear",
    "ghabrahat",
    "dar lag",
    "darr",
    "chinta",
    "घबराहट",
    "डर",
    "चिंता",
    "बेचैन",
    "आत्तिनु",
    "डर लाग",
  ],
  sad: [
    "sad",
    "unhappy",
    "depressed",
    "lonely",
    "alone",
    "cry",
    "crying",
    "heartbroken",
    "upset",
    "hurt",
    "miss",
    "empty",
    "udas",
    "udaas",
    "akela",
    "dukh",
    "dukhi",
    "rona",
    "bura lag",
    "उदास",
    "अकेला",
    "दुखी",
    "दुःख",
    "रोना",
    "मन खिन्न",
    "एक्लो",
  ],
  tired: [
    "tired",
    "exhausted",
    "sleepy",
    "fatigue",
    "drained",
    "burnout",
    "weak",
    "no energy",
    "thaka",
    "thak",
    "thakan",
    "neend",
    "sust",
    "thake",
    "थकान",
    "थक",
    "नींद",
    "कमज़ोर",
    "थाकेको",
    "निद्रा",
  ],
  happy: [
    "happy",
    "great",
    "awesome",
    "good",
    "excited",
    "joy",
    "glad",
    "proud",
    "grateful",
    "peaceful",
    "relieved",
    "smiling",
    "khush",
    "khushi",
    "achha",
    "badiya",
    "mast",
    "shandar",
    "ramro",
    "खुश",
    "खुशी",
    "बढ़िया",
    "अच्छा",
    "मस्त",
    "राम्रो",
    "रमाइलो",
  ],
  neutral: [
    "okay",
    "ok",
    "fine",
    "normal",
    "alright",
    "calm",
    "steady",
    "thik",
    "theek",
    "sahi",
    "ठीक",
    "सामान्य",
    "ठिक",
  ],
};

function normalizeScores(raw: TextEmotionScores): TextEmotionScores {
  const keys: WellnessMood[] = [
    "stress",
    "anxious",
    "sad",
    "tired",
    "happy",
    "neutral",
  ];
  const total = keys.reduce((acc, k) => acc + Math.max(0, raw[k]), 0);
  if (total <= 0) {
    return {
      stress: 0.08,
      anxious: 0.07,
      sad: 0.08,
      tired: 0.09,
      happy: 0.1,
      neutral: 0.58,
    };
  }
  const out = { ...raw };
  for (const k of keys) {
    out[k] = Number((Math.max(0, raw[k]) / total).toFixed(3));
  }
  return out;
}

export function classifyTextEmotionLocal(text: string): TextEmotionScores {
  const lower = text.toLowerCase();
  const scores: TextEmotionScores = {
    stress: 0.05,
    anxious: 0.05,
    sad: 0.05,
    tired: 0.05,
    happy: 0.05,
    neutral: 0.12,
  };

  const hasIntensifier =
    /(very|really|so|extremely|bahut|bohot|zyada|dherai|बहुत|ज्यादा|अत्यधिक|धेरै)/i.test(
      lower
    );
  const weight = hasIntensifier ? 1.45 : 1;

  for (const [mood, words] of Object.entries(MOOD_KEYWORDS) as Array<
    [WellnessMood, string[]]
  >) {
    let matchedCount = 0;
    const matchedSpans: Array<[number, number]> = [];
    const sortedWords = [...words].sort((a, b) => b.length - a.length);
    for (const kw of sortedWords) {
      const target = kw.toLowerCase();
      const idx = lower.indexOf(target);
      if (idx === -1) continue;
      const end = idx + target.length;
      const overlaps = matchedSpans.some(
        ([s, e]) => idx < e && end > s
      );
      if (overlaps) continue;
      matchedSpans.push([idx, end]);
      matchedCount += 1;
    }
    if (matchedCount > 0) {
      scores[mood] += Math.min(3, matchedCount) * weight;
    }
  }

  // Handle common negations of "happy/good/fine"
  if (
    /(not\s+happy|not\s+good|not\s+feeling\s+well|not\s+okay|khush\s+nahi|thik\s+nahi|theek\s+nahi|achha\s+nahi|खुश\s+नहीं|ठीक\s+नहीं|अच्छा\s+नहीं|खुशी\s+छैन|राम्रो\s+छैन)/i.test(
      lower
    )
  ) {
    scores.happy = Math.max(0.02, scores.happy - 1.4);
    scores.neutral = Math.max(0.04, scores.neutral - 0.5);
    scores.sad += 1.25;
  }

  return normalizeScores(scores);
}

// ---------------------------------------------------------------------------
// 4. Voice Prosody Scoring (Real Acoustic Features → Emotion Probabilities)
// ---------------------------------------------------------------------------
export function scoreVoiceProsody(
  metrics?: AcousticProsodyMetrics | null
): TextEmotionScores | null {
  if (!metrics || !metrics.available) return null;

  const scores: TextEmotionScores = {
    stress: 0.1,
    anxious: 0.1,
    sad: 0.1,
    tired: 0.1,
    happy: 0.1,
    neutral: 0.25,
  };

  if (metrics.speakingRateWpm >= 150) {
    scores.stress += 0.45;
    scores.anxious += 0.55;
  } else if (metrics.speakingRateWpm > 0 && metrics.speakingRateWpm <= 92) {
    scores.tired += 0.5;
    scores.sad += 0.4;
  }

  if (metrics.pauseRatio >= 0.58) {
    scores.tired += 0.45;
    scores.sad += 0.35;
  } else if (metrics.pauseRatio <= 0.25 && metrics.energyRms > 0.05) {
    scores.happy += 0.25;
    scores.stress += 0.25;
  }

  if (metrics.energyRms < 0.032) {
    scores.tired += 0.4;
    scores.sad += 0.3;
  } else if (metrics.energyRms >= 0.085) {
    scores.stress += 0.3;
    scores.happy += 0.25;
  }

  if (metrics.pitchVarianceHz >= 45) {
    scores.anxious += 0.3;
    scores.happy += 0.35;
  } else if (metrics.pitchVarianceHz > 0 && metrics.pitchVarianceHz <= 18) {
    scores.tired += 0.3;
    scores.sad += 0.25;
  }

  return normalizeScores(scores);
}

// ---------------------------------------------------------------------------
// 5. Multimodal Mood Fusion Engine
// ---------------------------------------------------------------------------
export function fuseMoodSignals(params: {
  textScores: TextEmotionScores;
  prosodyMetrics?: AcousticProsodyMetrics | null;
  recentMoods?: WellnessMood[];
}): FusedMoodResult {
  const { textScores, prosodyMetrics, recentMoods = [] } = params;
  const voiceScores = scoreVoiceProsody(prosodyMetrics);
  const hasContext = recentMoods.length > 0;

  let textW = 0.88;
  let voiceW = 0;
  let ctxW = hasContext ? 0.12 : 0;

  if (voiceScores) {
    textW = 0.62;
    voiceW = 0.3;
    ctxW = hasContext ? 0.08 : 0;
  }
  const weightSum = textW + voiceW + ctxW;
  textW /= weightSum;
  voiceW /= weightSum;
  ctxW /= weightSum;

  const ctxScores: TextEmotionScores = {
    stress: 0,
    anxious: 0,
    sad: 0,
    tired: 0,
    happy: 0,
    neutral: 0,
  };
  if (hasContext) {
    const recent = recentMoods.slice(0, 4);
    recent.forEach((m, idx) => {
      ctxScores[m] += idx === 0 ? 2 : 1;
    });
  }
  const normalizedCtx = normalizeScores(ctxScores);

  const keys: WellnessMood[] = [
    "stress",
    "anxious",
    "sad",
    "tired",
    "happy",
    "neutral",
  ];
  const fused: TextEmotionScores = {
    stress: 0,
    anxious: 0,
    sad: 0,
    tired: 0,
    happy: 0,
    neutral: 0,
  };

  for (const k of keys) {
    fused[k] =
      textW * textScores[k] +
      (voiceScores ? voiceW * voiceScores[k] : 0) +
      ctxW * normalizedCtx[k];
  }
  const finalScores = normalizeScores(fused);

  let primaryMood: WellnessMood = "neutral";
  let topScore = -1;
  for (const k of keys) {
    if (finalScores[k] > topScore) {
      topScore = finalScores[k];
      primaryMood = k;
    }
  }

  const confidence = Number(Math.min(0.98, Math.max(0.18, topScore)).toFixed(2));
  const needsClarification = confidence < 0.52;

  const rationale = voiceScores
    ? `Fused ${Math.round(textW * 100)}% text NLP + ${Math.round(
        voiceW * 100
      )}% acoustic voice tone${
        ctxW > 0 ? ` + ${Math.round(ctxW * 100)}% recent mood context` : ""
      }.`
    : `Analyzed ${Math.round(textW * 100)}% text NLP${
        ctxW > 0 ? ` + ${Math.round(ctxW * 100)}% recent mood context` : ""
      } (text-only mode).`;

  return {
    primaryMood,
    confidence,
    needsClarification,
    scores: finalScores,
    textContribution: Number(textW.toFixed(2)),
    voiceContribution: Number(voiceW.toFixed(2)),
    contextContribution: Number(ctxW.toFixed(2)),
    rationale,
  };
}

// ---------------------------------------------------------------------------
// 6. Offline Empathic Reply Fallback
// ---------------------------------------------------------------------------
export function buildLocalEmpathicReply(
  mood: WellnessMood,
  language: "en" | "hi" | "ne",
  crisisLevel: CrisisAssessment["level"]
): { reply: string; suggestedAction: string } {
  if (crisisLevel === "critical") {
    return {
      reply:
        language === "hi"
          ? "आप जो महसूस कर रहे हैं वह बहुत भारी है, और मैं चाहती हूँ कि आप सुरक्षित रहें। कृपया अभी किसी भरोसेमंद दोस्त, परिवार के सदस्य या नीचे दिए गए हेल्पलाइन नंबर से बात करें।"
          : language === "ne"
            ? "तपाईंले अहिले भोगिरहनुभएको पीडा धेरै गहिरो छ। कृपया एक्लै नबस्नुहोस् — अहिले नै विश्वासिलो साथी, परिवार वा तलको हेल्पलाइन नम्बर ११६६ मा सम्पर्क गर्नुहोस्।"
            : "What you are feeling sounds really heavy, and your safety matters deeply. Please reach out to someone you trust or call one of the support helplines shown right here.",
      suggestedAction: "Open grounding steps and contact a trusted person or helpline.",
    };
  }

  const bank: Record<
    WellnessMood,
    { en: string; hi: string; ne: string; action: string }
  > = {
    stress: {
      en: "I hear that there is a lot of pressure on you right now. Let's pause for one slow breath together — inhale for 4 seconds, exhale for 6.",
      hi: "मैं समझ सकती हूँ कि अभी आप पर काफी दबाव है। चलिए एक मिनट रुककर गहरी सांस लेते हैं — 4 सेकंड अंदर, 6 सेकंड धीरे-धीरे बाहर।",
      ne: "अहिले तपाईंमाथि धेरै दबाब परेको महसुस भइरहेको छ। एकछिन रोकेर लामो सास फेरौं — ४ सेकेन्ड भित्र, ६ सेकेन्ड बाहिर।",
      action: "Try 3 rounds of 4-6 calming breathing or Soft Rain audio.",
    },
    anxious: {
      en: "It makes sense to feel unsettled when thoughts race. You are safe in this moment — let's ground your body with one slow exhale.",
      hi: "जब मन में बहुत विचार चलते हैं तो घबराहट होना स्वाभाविक है। इस पल में आप सुरक्षित हैं — धीरे से एक लंबी सांस छोड़िए।",
      ne: "मनमा धेरै विचार आउँदा आत्तिनु स्वाभाविक हो। अहिलेको क्षणमा विस्तारै लामो सास छोडेर मन शान्त गरौं।",
      action: "Use the 4-7-8 Nervous System Reset or Slow Ocean Surf.",
    },
    sad: {
      en: "I am sorry today feels heavy. You do not need to force a smile right now — I am here to listen gently, one small step at a time.",
      hi: "मुझे अफसोस है कि आज मन भारी लग रहा है। अभी ज़बरदस्ती खुश होने की ज़रूरत नहीं है — मैं यहीं हूँ, एक-एक कदम साथ चलते हैं।",
      ne: "आज मन भारी लागेकोमा मलाई दुःख लाग्यो। अहिल्यै जबरजस्ती हाँस्नु पर्दैन — म सुन्न यहीं छु।",
      action: "Listen to Warm C-Major Pad or the Kindness Check-in Pause.",
    },
    tired: {
      en: "You sound low on energy, and rest is productive too. A sip of water, relaxing your eyes, and two quiet minutes can really help.",
      hi: "आप थके हुए लग रहे हैं, और आराम करना भी उतना ही ज़रूरी है। थोड़ा पानी पीजिए, आँखों को 2 मिनट आराम दीजिए।",
      ne: "तपाईं थाकेको देखिनुहुन्छ। एक गिलास पानी पिउनुहोस् र २ मिनेट आँखा बन्द गरेर आराम गर्नुहोस्।",
      action: "Take the 2-Minute Eye & Shoulder Unwind break.",
    },
    happy: {
      en: "That is wonderful to hear! Take a quick moment to soak in this good feeling — you earned it.",
      hi: "यह सुनकर बहुत अच्छा लगा! इस प्यारे पल को महसूस कीजिए और खुद को थोड़ी शाबाशी दीजिए।",
      ne: "यो सुनेर एकदमै खुसी लाग्यो! यो राम्रो पललाई महसुस गर्नुहोस्।",
      action: "Save a short gratitude note in your encrypted Mood Vault.",
    },
    neutral: {
      en: "Thanks for checking in with yourself. A steady moment is a great time for a gentle stretch or a glass of water.",
      hi: "अपना हालचाल जानने के लिए शुक्रिया। यह शांत पल पानी पीने या हल्की स्ट्रेचिंग के लिए बढ़िया समय है।",
      ne: "आफ्नो मनको अवस्था बुझ्न समय दिनुभएकोमा धन्यवाद। एकछिन हल्का स्ट्रेच वा पानी पिउनुहोस्।",
      action: "Set a 50-minute mindful break reminder if you are working.",
    },
  };

  return {
    reply: bank[mood][language],
    suggestedAction: bank[mood].action,
  };
}

// ---------------------------------------------------------------------------
// 7. Recommendation Ranker + Feedback Loop
// ---------------------------------------------------------------------------
const REC_FEEDBACK_KEY = "jassi_wellness_rec_feedback_v1";

export function loadRecommendationFeedback(): Record<string, number> {
  try {
    const raw = localStorage.getItem(REC_FEEDBACK_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Record<string, number>;
  } catch {
    return {};
  }
}

export function saveRecommendationFeedback(
  recId: string,
  delta: 1 | -1
): Record<string, number> {
  const map = loadRecommendationFeedback();
  map[recId] = Math.max(-5, Math.min(10, (map[recId] ?? 0) + delta));
  try {
    localStorage.setItem(REC_FEEDBACK_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
  return map;
}

export function rankRecommendations(
  mood: WellnessMood,
  feedback: Record<string, number>,
  hour = new Date().getHours()
): WellnessRecommendation[] {
  const slot: "morning" | "afternoon" | "evening" | "night" =
    hour < 12 ? "morning" : hour < 17 ? "afternoon" : hour < 21 ? "evening" : "night";

  return [...WELLNESS_RECOMMENDATIONS].sort((a, b) => {
    const scoreOf = (r: WellnessRecommendation) =>
      (r.moods.includes(mood) ? 4 : 0) +
      (r.timeSlots.includes(slot) ? 1.5 : 0) +
      (feedback[r.id] ?? 0) * 1.2;
    return scoreOf(b) - scoreOf(a);
  });
}

// ---------------------------------------------------------------------------
// 8. Consent, Reminder Config & Encrypted Local Mood Vault (AES-256-GCM)
// ---------------------------------------------------------------------------
const CONSENT_KEY = "jassi_wellness_consent_v1";
const REMINDER_CONFIG_KEY = "jassi_wellness_reminder_cfg_v1";
const VAULT_KEY = "jassi_wellness_vault_v1";
const VAULT_DEVICE_SECRET_KEY = "jassi_wellness_vault_secret_v1";

export const DEFAULT_CONSENT: WellnessConsentState = {
  moodAnalysisOptIn: false,
  voiceProsodyOptIn: false,
  textOnlyMode: false,
  updatedAtIso: new Date().toISOString(),
};

export const DEFAULT_REMINDER_CONFIG: WellnessReminderConfig = {
  enabled: false,
  intervalMinutes: 50,
  dndEnabled: false,
  workStartHour: 9,
  workEndHour: 19,
  snoozeCount: 0,
};

export function loadWellnessConsent(): WellnessConsentState {
  try {
    const raw = localStorage.getItem(CONSENT_KEY);
    if (!raw) return DEFAULT_CONSENT;
    return { ...DEFAULT_CONSENT, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_CONSENT;
  }
}

export function saveWellnessConsent(state: WellnessConsentState): void {
  try {
    localStorage.setItem(
      CONSENT_KEY,
      JSON.stringify({ ...state, updatedAtIso: new Date().toISOString() })
    );
  } catch {
    // ignore
  }
}

export function loadWellnessReminderConfig(): WellnessReminderConfig {
  try {
    const raw = localStorage.getItem(REMINDER_CONFIG_KEY);
    if (!raw) return DEFAULT_REMINDER_CONFIG;
    return { ...DEFAULT_REMINDER_CONFIG, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_REMINDER_CONFIG;
  }
}

export function saveWellnessReminderConfig(cfg: WellnessReminderConfig): void {
  try {
    localStorage.setItem(REMINDER_CONFIG_KEY, JSON.stringify(cfg));
  } catch {
    // ignore
  }
}

function getOrCreateDeviceVaultSecret(): string {
  try {
    const existing = localStorage.getItem(VAULT_DEVICE_SECRET_KEY);
    if (existing) return existing;
    const bytes = crypto.getRandomValues(new Uint8Array(24));
    const secret = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, "0"))
      .join("");
    localStorage.setItem(VAULT_DEVICE_SECRET_KEY, secret);
    return secret;
  } catch {
    return "jassi-local-fallback-key";
  }
}

export async function saveEncryptedMoodVault(
  entries: WellnessEntry[],
  customPin?: string | null
): Promise<void> {
  const secret = customPin?.trim() || getOrCreateDeviceVaultSecret();
  const payload = await encryptSensitiveJson(secret, entries);
  localStorage.setItem(
    VAULT_KEY,
    JSON.stringify({ ...payload, pinProtected: Boolean(customPin?.trim()) })
  );
}

export async function loadEncryptedMoodVault(
  customPin?: string | null
): Promise<{ entries: WellnessEntry[]; pinLocked: boolean; error?: string }> {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    if (!raw) return { entries: [], pinLocked: false };
    const parsed = JSON.parse(raw) as EncryptedVaultPayload & {
      pinProtected?: boolean;
    };
    if (parsed.pinProtected && !customPin?.trim()) {
      return { entries: [], pinLocked: true };
    }
    const secret = customPin?.trim() || getOrCreateDeviceVaultSecret();
    const data = await decryptSensitiveJson<WellnessEntry[]>(secret, parsed);
    return {
      entries: Array.isArray(data) ? data : [],
      pinLocked: false,
    };
  } catch {
    return {
      entries: [],
      pinLocked: Boolean(customPin?.trim()),
      error: customPin
        ? "Incorrect PIN or unreadable encrypted vault."
        : "Unable to decrypt local mood vault.",
    };
  }
}

export function clearEncryptedMoodVault(): void {
  localStorage.removeItem(VAULT_KEY);
}

export function isMoodVaultPinProtected(): boolean {
  try {
    const raw = localStorage.getItem(VAULT_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { pinProtected?: boolean };
    return Boolean(parsed.pinProtected);
  } catch {
    return false;
  }
}
