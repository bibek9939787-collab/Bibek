import type {
  AssistantPersonalityStyle,
  CodingLanguage,
  LanguageMode,
} from "../types";

export type VoiceFeatureNumber = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

export type VoiceCommandAction =
  | { type: "voice_listen" }
  | { type: "voice_stop" }
  | { type: "voice_pause" }
  | { type: "voice_mute" }
  | { type: "voice_resume" }
  | { type: "voice_speed"; delta: "slower" | "faster" }
  | { type: "internet_search"; query?: string }
  | { type: "internet_weather"; city: string }
  | { type: "internet_news"; category: "news" | "sports"; topic?: string }
  | { type: "internet_time"; zoneLabel: string; timeZone: string }
  | { type: "internet_currency"; amount: number; from: string; to: string }
  | { type: "device_open_app"; appName: string }
  | {
      type: "device_open_setting";
      setting:
        | "settings"
        | "wifi"
        | "bluetooth"
        | "camera"
        | "display"
        | "sound"
        | "hotspot"
        | "airplane"
        | "location"
        | "dnd"
        | "flashlight"
        | "battery"
        | "storage";
      label: string;
    }
  | { type: "device_set_alarm"; hour?: number; minute?: number; label: string }
  | {
      type: "reminder_create";
      title: string;
      dueTime: string;
      dailyStudy: boolean;
    }
  | { type: "reminder_show" }
  | { type: "reminder_delete_completed" }
  | { type: "personality_set_language"; targetLanguage: "en" | "hi" | "ne" }
  | { type: "personality_remember_language" }
  | { type: "personality_change_voice" }
  | { type: "personality_set_style"; style: AssistantPersonalityStyle }
  | { type: "offline_toggle"; enabled: boolean }
  | { type: "offline_calculate"; expression: string }
  | { type: "offline_open_notes" }
  | { type: "offline_check_connection" }
  | {
      type: "doc_analyze";
      task: "ocr" | "summarize" | "diagram" | "custom";
      preferPickerIfEmpty: boolean;
    }
  | { type: "coding_open" }
  | {
      type: "coding_generate";
      prompt: string;
      language: CodingLanguage;
      isWebsite: boolean;
    }
  | { type: "coding_find_errors" }
  | { type: "coding_explain"; targetLanguage?: CodingLanguage }
  | { type: "imagegen_open" }
  | { type: "imagegen_create"; prompt: string }
  | { type: "imagegen_save" }
  | { type: "wellness_open" }
  | { type: "wellness_breathe" }
  | { type: "wellness_vault" }
  | { type: "vision_open" }
  | { type: "vision_qr" }
  | { type: "vision_translate" }
  | { type: "clarify"; prompt: string; suggestedTab?: string }
  | { type: "chat_fallback"; query: string };

export interface RoutedVoiceCommand {
  matched: boolean;
  feature: VoiceFeatureNumber | null;
  action: VoiceCommandAction;
  rawTranscript: string;
  normalizedTranscript: string;
  requiresConfirmation: boolean;
  confirmationPrompt?: string;
  statusLabel: string;
}

export function stripWakePrefix(text: string): string {
  const cleaned = text.trim();
  const wakePrefix =
    /^(?:hey|hi|ok|okay|hello|हे|ओके)?\s*(?:jassi|jessie|jacy|jasi|jassy|jc|chassi|जस्सी|जसी)[\s,!.?:;]*(.*)$/i;
  const m = cleaned.match(wakePrefix);
  if (m) {
    const rest = (m[1] || "").trim();
    if (rest) return rest;
  }
  return cleaned;
}

export function parseConfirmationReply(
  transcript: string
): "confirm" | "cancel" | null {
  const lower = stripWakePrefix(transcript).toLowerCase().trim();
  if (!lower) return null;

  if (
    /^(?:yes|yeah|yep|yup|sure|ok|okay|confirm|do it|save it|open it|proceed|go ahead)(?:[\s.!?,;]|$)/i.test(
      lower
    ) ||
    /^(?:हाँ|हां|जी|जी हां|ठीक है|करो|सेव करो|खोलो|हो|गर्नुहोस्|पक्का)(?:[\s.!?,;।]|$)/.test(
      lower
    )
  ) {
    return "confirm";
  }

  if (
    /^(?:no|nope|nah|cancel|dont|don't|stop|never mind|abort)(?:[\s.!?,;]|$)/i.test(
      lower
    ) ||
    /^(?:नहीं|न|मत करो|रद्द करो|छोड़ो|होइन|बन्द)(?:[\s.!?,;।]|$)/.test(lower)
  ) {
    return "cancel";
  }

  return null;
}

function detectLocaleTag(text: string): "en" | "hi" | "ne" {
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  if (hasDevanagari) {
    if (/(गर्नुहोस्|मलाई|कस्तो|के छ|छु|नेपाल|खोल्नुहोस्)/.test(text)) {
      return "ne";
    }
    return "hi";
  }
  if (/(kasto|ko|garne|parne|bhan|garnuhos|samjha|timro|malai)/i.test(text)) {
    return "ne";
  }
  if (
    /(karo|batao|sunao|kholo|dena|kal|aaj|padhai|mera|mujhe|hindi mein|band karo)/i.test(
      text
    )
  ) {
    return "hi";
  }
  return "en";
}

function parseSpokenTime(text: string): {
  formattedTime?: string;
  hour?: number;
  minute?: number;
} {
  const match12 = text.match(/\b(\d{1,2})(?::(\d{2}))?\s*(a\.?m\.?|p\.?m\.?|baje|बजे)?\b/i);
  if (!match12) return {};

  let hour = Number(match12[1]);
  const minute = match12[2] ? Number(match12[2]) : 0;
  const meridiem = (match12[3] || "").toLowerCase().replace(/\./g, "");

  if (Number.isNaN(hour) || Number.isNaN(minute) || minute > 59 || hour > 24) {
    return {};
  }

  const isMorning =
    meridiem === "am" || /(morning|subah|सुबह|बिहान)/i.test(text);
  const isEvening =
    meridiem === "pm" || /(evening|night|shaam|sham|raat|शाम|रात|बेलुका)/i.test(text);

  if (isEvening && hour < 12) {
    hour += 12;
  } else if (isMorning && hour === 12) {
    hour = 0;
  } else if (!meridiem && !isMorning && !isEvening && hour >= 1 && hour <= 7) {
    // e.g. "study at 6" defaults cleanly to 18:00 if no AM given and <=7
    hour = hour === 6 || hour === 7 ? hour + 12 : hour;
  }

  const hh = String(hour).padStart(2, "0");
  const mm = String(minute).padStart(2, "0");
  return { formattedTime: `${hh}:${mm}`, hour, minute };
}

function parseCodingLanguageHint(text: string): CodingLanguage {
  if (/\bpython\b|पायथन/i.test(text)) return "python";
  if (/\bkotlin\b|कोटलिन/i.test(text)) return "kotlin";
  if (/\bjavascript\b|\bjs\b|जावास्क्रिप्ट/i.test(text)) return "javascript";
  if (/\breact\b|\bjsx\b/i.test(text)) return "react";
  if (/\bjava\b(?!script)/i.test(text)) return "java";
  if (/\bc\+\+\b|\bcpp\b/i.test(text)) return "cpp";
  if (/\bc\s+(?:program|code)\b/i.test(text)) return "c";
  if (/\bsql\b/i.test(text)) return "sql";
  if (/\bcss\b/i.test(text)) return "css";
  return "html";
}

function extractAppName(command: string): string | null {
  const m = command.match(
    /(?:open|launch|start|run|kholo|chalao|खोलो|चलाओ|खोल्नुहोस्)\s+(.+)/i
  );
  const candidate = (m?.[1] || "")
    .replace(/\b(?:app|application|please|kholo|karo|ऐप)\b/gi, "")
    .replace(/[.!?]+$/, "")
    .trim();

  if (!candidate) return null;

  if (/youtube|यूट्यूब/i.test(candidate)) return "YouTube";
  if (/whatsapp|व्हाट्सएप/i.test(candidate)) return "WhatsApp";
  if (/chrome|क्रोम/i.test(candidate)) return "Chrome";
  if (/spotify/i.test(candidate)) return "Spotify";
  if (/maps|google maps|मैप्स/i.test(candidate)) return "Google Maps";
  if (/gmail|मेल/i.test(candidate)) return "Gmail";
  if (/instagram/i.test(candidate)) return "Instagram";
  if (/calculator|कैलकुलेटर/i.test(candidate)) return "Calculator";
  if (/clock|घड़ी/i.test(candidate)) return "Clock";
  return candidate;
}

export function routeVoiceCommand(
  rawTranscript: string,
  _currentLanguage: LanguageMode = "auto"
): RoutedVoiceCommand {
  const raw = rawTranscript.trim();
  const cmd = stripWakePrefix(raw);
  const lower = cmd.toLowerCase();
  const origLower = raw.toLowerCase();

  // Check pure wake call with listen cue: "Hey Jassi, listen to me."
  if (
    /^(?:listen to me|listen|meri baat suno|suno|मेरी बात सुनो|सुनो|मेरो कुरा सुन)[.!?,;।\s]*$/i.test(
      cmd
    ) ||
    /^(?:hey|hi|ok|hello|हे)?\s*(?:jassi|jessie|जस्सी)[,!.\s]*$/i.test(raw)
  ) {
    return {
      matched: true,
      feature: 1,
      action: { type: "voice_listen" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Voice Assistant · Listening Actively",
    };
  }

  // 1. STOP VOICE CHAT (immediate priority across Hindi, Nepali & English)
  if (
    /(?:stop\s+voice(?:\s+chat)?|stop\s+listening|band\s+ho\s+jao|voice\s+chat\s+band|wapas\s+band\s+karo|goodbye\s+jassi|वॉइस\s*(?:चैट)?\s*बंद|बंद\s*हो\s*जाओ|बन्द\s*गर्नुहोस्)/i.test(
      origLower
    )
  ) {
    return {
      matched: true,
      feature: 1,
      action: { type: "voice_stop" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Voice Assistant · Stopping Voice Chat",
    };
  }

  // Feature 1: Pause / Mute / Resume / Speed
  if (/\b(?:pause\s+(?:voice|listening)|pause)\b/i.test(lower)) {
    return {
      matched: true,
      feature: 1,
      action: { type: "voice_pause" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Voice Assistant · Paused",
    };
  }

  if (/\b(?:mute|chup|silent|चुप|म्यूट)\b/i.test(lower)) {
    return {
      matched: true,
      feature: 1,
      action: { type: "voice_mute" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Voice Assistant · Speaker Muted",
    };
  }

  if (
    /\b(?:unmute|resume\s+(?:voice|speaker|listening)|bolna\s+shuru)\b/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 1,
      action: { type: "voice_resume" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Voice Assistant · Resumed",
    };
  }

  if (
    /(?:speak\s+slower|slow\s+down|thoda\s+dheere|dheere\s+bolo|धीरे\s*बोलो|बिस्तारै\s*बोल)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 1,
      action: { type: "voice_speed", delta: "slower" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Voice Assistant · Slower Speed",
    };
  }

  if (
    /(?:speak\s+faster|speed\s+up|tez\s+bolo|तेज़\s*बोलो|छिटो\s*बोल)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 1,
      action: { type: "voice_speed", delta: "faster" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Voice Assistant · Faster Speed",
    };
  }

  // Feature 11: Visual AI Companion (Camera, QR/Barcode, Camera Translate)
  if (
    /(?:scan\s+(?:a\s+)?(?:qr|barcode)|qr\s*(?:code)?\s*(?:scan|scanner|kholo)|barcode\s*scan|क्यूआर\s*स्कैन)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 11,
      action: { type: "vision_qr" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Visual AI · Opening QR / Barcode Scanner",
    };
  }

  if (
    /(?:translate\s+(?:with\s+|via\s+)?camera|camera\s+translate|board\s+translate|menu\s+translate|कैमरा\s*ट्रांसलेट)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 11,
      action: { type: "vision_translate" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Visual AI · Camera Translate Ready",
    };
  }

  if (
    /(?:open\s+(?:the\s+)?(?:visual\s*ai|vision|live\s*camera)|visual\s*ai\s*(?:kholo|open)|vision\s*(?:kholo|open)|kya\s+dikh\s+raha|what\s+do\s+you\s+see|विज़ुअल\s*एआई)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 11,
      action: { type: "vision_open" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Visual AI · Opening Live Camera Companion",
    };
  }

  // Feature 10: Emotional Wellness Companion (Mood, Breathing, Mood Vault)
  if (
    /(?:start\s+breathing|breathing\s+(?:exercise|shuru|start|karo)|deep\s+breath|4[\s-]7[\s-]8\s+breath|ब्रीदिंग\s*(?:एक्सरसाइज|शुरू)|गहरी\s*सांस)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 10,
      action: { type: "wellness_breathe" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Wellness · Starting Guided Breathing",
    };
  }

  if (
    /(?:open\s+(?:my\s+)?mood\s+vault|mood\s+(?:history|journal|vault)|मूड\s*(?:हिस्ट्री|वॉल्ट))/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 10,
      action: { type: "wellness_vault" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Wellness · Opening Encrypted Mood Vault",
    };
  }

  if (
    /(?:open\s+(?:the\s+)?wellness|wellness\s*(?:companion|kholo|open)|mood\s+check[\s-]?in|i\s+feel\s+(?:stressed|sad|anxious|tired|depressed|lonely)|bahut\s+(?:stress|tanav|thakan|udas)|तनाव\s*लग|उदास\s*लग|वेलनेस\s*खोलो)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 10,
      action: { type: "wellness_open" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Wellness · Opening Emotional Companion",
    };
  }

  // Feature 9: AI Image Generator (check before generic "open" or "image")
  if (
    /(?:open\s+(?:the\s+)?(?:ai\s+)?image\s+generator|image\s+generator\s+(?:kholo|open|khol)|इमेज\s*जनरेटर\s*खोलो|तस्वीर\s*बनाने\s*वाला)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 9,
      action: { type: "imagegen_open" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "AI Image Generator · Opening Studio",
    };
  }

  if (
    /(?:save\s+(?:this|the)?\s*(?:generated\s+)?(?:image|picture|photo)|image\s+save\s+karo|तस्वीर\s*सेव)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 9,
      action: { type: "imagegen_save" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "AI Image Generator · Saving Artwork",
    };
  }

  if (
    /(?:create|generate|draw|make|banao|बनाओ|सिर्जना)\s+(?:an?\s+|beautiful\s+)?.*?\b(?:image|picture|photo|wallpaper|illustration|art|तस्वीर|फोटो|चित्र)\b/i.test(
      lower
    ) ||
    /(?:generate|create)\s+(?:an?\s+)?(?:image|picture|photo)\b/i.test(lower)
  ) {
    const cleanedPrompt = cmd
      .replace(
        /^(?:please\s+)?(?:create|generate|draw|make|banao|बनाओ)\s+(?:me\s+)?/i,
        ""
      )
      .replace(/\b(?:of|about)\b/i, "")
      .replace(/[.!?,;]+$/g, "")
      .trim();

    if (
      !cleanedPrompt ||
      /^(?:an?\s+)?(?:image|picture|photo)$/i.test(cleanedPrompt)
    ) {
      return {
        matched: true,
        feature: 9,
        action: {
          type: "clarify",
          prompt: "What would you like me to generate in the AI Image Generator, Boss?",
          suggestedTab: "imagegen",
        },
        rawTranscript: raw,
        normalizedTranscript: cmd,
        requiresConfirmation: false,
        statusLabel: "AI Image Generator · Waiting for Description",
      };
    }

    return {
      matched: true,
      feature: 9,
      action: { type: "imagegen_create", prompt: cleanedPrompt },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "AI Image Generator · Generating Image",
    };
  }

  // Feature 8: Coding Assistant
  if (
    /(?:open\s+(?:the\s+)?coding\s+(?:assistant|studio)|coding\s+(?:assistant|studio)\s+(?:kholo|open|khol)|कोडिंग\s*(?:असिस्टेंट|स्टूडियो)\s*खोलो)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 8,
      action: { type: "coding_open" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Coding Assistant · Opening Workspace",
    };
  }

  if (
    /(?:find\s+(?:bugs|errors|error)|check\s+(?:my\s+)?code|debug\s+(?:my\s+)?code|code\s+(?:mein|me)\s+error|एरर\s*(?:ढूंढो|बताओ))/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 8,
      action: { type: "coding_find_errors" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Coding Assistant · Scanning for Bugs",
    };
  }

  if (
    /(?:explain\s+(?:this\s+|the\s+)?(?:javascript|js|python|kotlin|html|css|java|c\+\+|sql|code)|code\s+samjhao|कोड\s*समझाओ)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 8,
      action: {
        type: "coding_explain",
        targetLanguage: parseCodingLanguageHint(cmd),
      },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Coding Assistant · Explaining Code",
    };
  }

  if (
    /(?:create|build|write|generate|likho|लिखो|बनाओ)\s+.*?\b(?:html\s+website|website|python\s+code|kotlin\s+code|javascript\s+code|java\s+code|react\s+app|sql\s+query|c\+\+\s+code|program|script)\b/i.test(
      lower
    )
  ) {
    const lang = parseCodingLanguageHint(cmd);
    const isWebsite = /\b(?:html\s+website|website|webpage|landing\s+page)\b/i.test(
      cmd
    );
    return {
      matched: true,
      feature: 8,
      action: {
        type: "coding_generate",
        prompt: cmd,
        language: lang,
        isWebsite,
      },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: `Coding Assistant · Generating ${lang.toUpperCase()}`,
    };
  }

  // Feature 7: Document and Image Analysis
  if (
    /(?:analyze\s+(?:this|the|my)\s+(?:image|photo|picture)|read\s+(?:this|the|my)\s+pdf|explain\s+(?:this|the)\s+diagram|summarize\s+(?:my\s+|this\s+|the\s+)?(?:uploaded\s+)?document|ocr\s+(?:this|image)|pdf\s+(?:padho|read)|इमेज\s*(?:देखो|एनालाइज़)|पीडीएफ\s*पढ़ो)/i.test(
      lower
    )
  ) {
    const task = /diagram|chart|चित्र/i.test(lower)
      ? "diagram"
      : /summarize|summary|सारांश/i.test(lower)
        ? "summarize"
        : /read|pdf|ocr|पढ़ो/i.test(lower)
          ? "ocr"
          : "custom";
    return {
      matched: true,
      feature: 7,
      action: {
        type: "doc_analyze",
        task,
        preferPickerIfEmpty: true,
      },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Document & OCR · Preparing Analysis",
    };
  }

  // Feature 6: Offline AI (Switch mode, calculate, open notes, check internet)
  if (
    /(?:switch\s+to\s+offline\s+mode|go\s+offline|enable\s+offline|offline\s+mode\s+(?:on|karo)|ऑफलाइन\s*मोड)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 6,
      action: { type: "offline_toggle", enabled: true },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Offline AI · Switching Offline",
    };
  }

  if (
    /(?:switch\s+to\s+online\s+mode|go\s+online|disable\s+offline|online\s+mode\s+on)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 6,
      action: { type: "offline_toggle", enabled: false },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Offline AI · Restoring Online Mode",
    };
  }

  if (
    /(?:calculate|compute|solve\s+\d+|plus|minus|times|multiplied\s+by|divided\s+by|kitna\s+hota|गणना|calculate\s+karo)/i.test(
      lower
    ) &&
    /\d/.test(lower)
  ) {
    const cleanedExpr = cmd
      .replace(/\b(?:calculate|compute|karo|batao|what\s+is|equals?|जस्सी)\b/gi, "")
      .replace(/\bplus\b/gi, "+")
      .replace(/\bminus\b/gi, "-")
      .replace(/\bmultiplied\s+by\b|\btimes\b|\binto\b/gi, "*")
      .replace(/\bdivided\s+by\b|\bby\b/gi, "/")
      .replace(/[.!?,;]+$/g, "")
      .replace(/\s+/g, " ")
      .trim();
    return {
      matched: true,
      feature: 6,
      action: { type: "offline_calculate", expression: cleanedExpr || cmd },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Offline AI · Calculating",
    };
  }

  if (
    /(?:open\s+(?:my\s+)?(?:saved\s+)?notes|show\s+(?:my\s+)?notes|notes\s+kholo|नोट्स\s*खोलो)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 6,
      action: { type: "offline_open_notes" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Offline AI · Opening Saved Notes",
    };
  }

  if (
    /(?:check\s+(?:my\s+)?internet\s*(?:connection)?|am\s+i\s+online|internet\s+status|नेट\s*(?:चेक|चल\s*रहा))/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 6,
      action: { type: "offline_check_connection" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Offline AI · Checking Network",
    };
  }

  // Feature 5: Personal AI Personality & Language
  if (
    /(?:remember\s+my\s+language(?:\s+preference)?|save\s+my\s+language|language\s+yaad\s+rakhna)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 5,
      action: { type: "personality_remember_language" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "AI Personality · Saving Language Preference",
    };
  }

  if (
    /(?:speak\s+(?:in\s+)?hindi|hindi\s+(?:mein|me)\s+(?:baat|bolo)|reply\s+in\s+hindi|हिंदी\s*(?:में|मे)\s*बोलो|हिंदी\s*में\s*बात)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 5,
      action: { type: "personality_set_language", targetLanguage: "hi" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "AI Personality · Language Set to Hindi",
    };
  }

  if (
    /(?:speak\s+(?:in\s+)?nepali|nepali\s+(?:mein|ma|me)\s+(?:baat|bolo|bol)|reply\s+in\s+nepali|नेपाली\s*(?:मा|में)\s*बोल)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 5,
      action: { type: "personality_set_language", targetLanguage: "ne" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "AI Personality · Language Set to Nepali",
    };
  }

  if (
    /(?:speak\s+(?:in\s+)?english|english\s+(?:mein|me)\s+(?:baat|bolo)|reply\s+in\s+english|अंग्रेजी\s*में\s*बोलो)/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 5,
      action: { type: "personality_set_language", targetLanguage: "en" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "AI Personality · Language Set to English",
    };
  }

  if (/(?:change\s+(?:your\s+)?voice|switch\s+voice|आवाज़\s*बदलो)/i.test(lower)) {
    return {
      matched: true,
      feature: 5,
      action: { type: "personality_change_voice" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "AI Personality · Updating Female Voice",
    };
  }

  if (
    /(?:friendly\s+(?:speaking\s+)?style|be\s+friendly|tutor\s+style|study\s+tutor|concise\s+style|be\s+concise|formal\s+style|be\s+formal)/i.test(
      lower
    )
  ) {
    const style: AssistantPersonalityStyle = /tutor/i.test(lower)
      ? "tutor"
      : /concise|short/i.test(lower)
        ? "concise"
        : /formal|professional/i.test(lower)
          ? "formal"
          : "friendly";
    return {
      matched: true,
      feature: 5,
      action: { type: "personality_set_style", style },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: `AI Personality · Style (${style})`,
    };
  }

  // Feature 4: Smart Reminders
  if (
    /(?:show|open|list|read|mere)\s+(?:my\s+|all\s+)?reminders?|रिमाइंडर\s*दिखाओ/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 4,
      action: { type: "reminder_show" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Smart Reminders · Showing Tasks",
    };
  }

  if (
    /(?:delete|clear|remove|hatao)\s+(?:my\s+|all\s+)?completed\s+reminders?|पूर्ण\s*रिमाइंडर\s*हटाओ/i.test(
      lower
    )
  ) {
    return {
      matched: true,
      feature: 4,
      action: { type: "reminder_delete_completed" },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: true,
      confirmationPrompt:
        "Are you sure you want me to delete your completed reminder(s)? Say Confirm or Cancel.",
      statusLabel: "Smart Reminders · Awaiting Delete Confirmation",
    };
  }

  if (
    /(?:remind\s+me|set\s+(?:a\s+)?reminder|reminder\s+(?:dena|laga|rakh|set)|याद\s*दिलाना|रिमाइंडर\s*लगाओ)/i.test(
      lower
    )
  ) {
    const isTomorrow = /\b(?:tomorrow|kal|कल|भोलि)\b/i.test(lower);
    const parsedTime = parseSpokenTime(cmd);
    let title = cmd
      .replace(/\b(?:hey|jassi|please|tomorrow|today|kal|aaj|mujhe|ka|ke|ki)\b/gi, " ")
      .replace(/\b(?:remind me(?: to| about)?|set (?:a )?reminder(?: for| to| about)?|reminder dena|reminder)\b/gi, " ")
      .replace(/\b(?:at|on|by)\s+\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?\b/gi, " ")
      .replace(/[.!?,;]+/g, " ")
      .replace(/\s+/g, " ")
      .trim();

    if (/padhai|study|पढ़ाई/i.test(cmd) && (!title || title.length < 3)) {
      title = "Study Session";
    } else if (/padhai|पढ़ाई/i.test(title)) {
      title = "Study (Padhai)";
    } else if (/homework/i.test(cmd) && (!title || title.length < 3)) {
      title = "Homework";
    }

    if (!title) {
      return {
        matched: true,
        feature: 4,
        action: {
          type: "clarify",
          prompt: "What should I remind you about, Boss? For example: Remind me to study at 6 PM.",
          suggestedTab: "reminders",
        },
        rawTranscript: raw,
        normalizedTranscript: cmd,
        requiresConfirmation: false,
        statusLabel: "Smart Reminders · Clarification Needed",
      };
    }

    const dailyStudy = /(?:study|padhai|homework|revision|exam|पढ़ाई)/i.test(cmd);
    const dueTime = parsedTime.formattedTime
      ? isTomorrow
        ? `Tomorrow ${parsedTime.formattedTime}`
        : parsedTime.formattedTime
      : isTomorrow
        ? "Tomorrow 09:00"
        : "Today";

    const cleanTitle = title.charAt(0).toUpperCase() + title.slice(1);
    const langTag = detectLocaleTag(cmd);
    const confirmSpeech =
      langTag === "hi"
        ? `क्या मैं "${cleanTitle}" का रिमाइंडर ${dueTime} के लिए सेव कर दूँ? हाँ या नहीं बोलें।`
        : langTag === "ne"
          ? `के म "${cleanTitle}" को रिमाइन्डर ${dueTime} का लागि सेभ गरूँ? हो वा होइन भन्नुहोस्।`
          : `I prepared reminder "${cleanTitle}" for ${dueTime}. Should I save it? Say Confirm or Cancel.`;

    return {
      matched: true,
      feature: 4,
      action: {
        type: "reminder_create",
        title: cleanTitle,
        dueTime,
        dailyStudy,
      },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: true,
      confirmationPrompt: confirmSpeech,
      statusLabel: "Smart Reminders · Confirm Before Saving",
    };
  }

  // Feature 3: Android Phone Control (Confirmation required before execution)
  if (
    /(?:set\s+(?:an\s+)?alarm|alarm\s+(?:laga|set)|अलार्म\s*लगाओ)/i.test(lower)
  ) {
    const t = parseSpokenTime(cmd);
    const timeDisplay =
      t.hour !== undefined && t.minute !== undefined
        ? `${String(t.hour).padStart(2, "0")}:${String(t.minute).padStart(2, "0")}`
        : "07:00";
    return {
      matched: true,
      feature: 3,
      action: {
        type: "device_set_alarm",
        hour: t.hour ?? 7,
        minute: t.minute ?? 0,
        label: "JASSI Voice Alarm",
      },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: true,
      confirmationPrompt: `Do you want me to set an alarm for ${timeDisplay}? Please confirm before I trigger the alarm.`,
      statusLabel: "Phone Control · Confirm Alarm",
    };
  }

  if (
    /(?:wi-?fi\s*settings|turn\s+(?:on|off)\s+wi-?fi|wifi\s+kholo|bluetooth\s*(?:settings|kholo)?|turn\s+(?:on|off)\s+bluetooth|hotspot|airplane\s+mode|flight\s+mode|gps|location\s+settings|do\s+not\s+disturb|dnd\s+mode|flashlight|torch|battery\s+(?:status|settings|saver)|storage\s+settings|display\s+settings|brightness|sound\s+settings|volume\s+settings|open\s+(?:device\s+)?settings|open\s+camera|camera\s+kholo|सेटिंग्स\s*खोलो|कैमरा\s*खोलो|टॉर्च|फ्लैशलाइट|बैटरी|वाई-फाई|ब्लूटूथ)/i.test(
      lower
    )
  ) {
    const setting:
      | "wifi"
      | "bluetooth"
      | "camera"
      | "display"
      | "sound"
      | "hotspot"
      | "airplane"
      | "location"
      | "dnd"
      | "flashlight"
      | "battery"
      | "storage"
      | "settings" = /wi-?fi|वाई-फाई/i.test(lower)
      ? "wifi"
      : /bluetooth|ब्लूटूथ/i.test(lower)
        ? "bluetooth"
        : /hotspot/i.test(lower)
          ? "hotspot"
          : /airplane|flight\s+mode/i.test(lower)
            ? "airplane"
            : /gps|location/i.test(lower)
              ? "location"
              : /do\s+not\s+disturb|dnd/i.test(lower)
                ? "dnd"
                : /flashlight|torch|टॉर्च|फ्लैशलाइट/i.test(lower)
                  ? "flashlight"
                  : /battery|बैटरी/i.test(lower)
                    ? "battery"
                    : /storage/i.test(lower)
                      ? "storage"
                      : /camera|कैमरा/i.test(lower)
                        ? "camera"
                        : /display|brightness/i.test(lower)
                          ? "display"
                          : /sound|volume/i.test(lower)
                            ? "sound"
                            : "settings";

    const labelMap: Record<typeof setting, string> = {
      wifi: "Wi-Fi Settings",
      bluetooth: "Bluetooth Settings",
      hotspot: "Hotspot Settings",
      airplane: "Airplane Mode Settings",
      location: "Location / GPS Settings",
      dnd: "Do Not Disturb Settings",
      flashlight: "Flashlight / Torch",
      battery: "Battery Settings",
      storage: "Storage Settings",
      camera: "Camera",
      display: "Display & Brightness Settings",
      sound: "Sound & Volume Settings",
      settings: "Android Settings",
    };
    const label = labelMap[setting];

    return {
      matched: true,
      feature: 3,
      action: { type: "device_open_setting", setting, label },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: true,
      confirmationPrompt: `Confirm before I open ${label} on your device?`,
      statusLabel: `Phone Control · Confirm ${label}`,
    };
  }

  if (/^(?:open|launch|kholo|खोलो)\b/i.test(lower) && !/website/i.test(lower)) {
    const appName = extractAppName(cmd);
    if (!appName) {
      return {
        matched: true,
        feature: 3,
        action: {
          type: "clarify",
          prompt: "Which app would you like me to open, Boss? For example: Open YouTube or Open Settings.",
          suggestedTab: "device",
        },
        rawTranscript: raw,
        normalizedTranscript: cmd,
        requiresConfirmation: false,
        statusLabel: "Phone Control · App Name Needed",
      };
    }

    return {
      matched: true,
      feature: 3,
      action: { type: "device_open_app", appName },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: true,
      confirmationPrompt: `Confirm opening ${appName}? Tap Confirm or say Yes to proceed.`,
      statusLabel: `Phone Control · Confirm Open ${appName}`,
    };
  }

  // Feature 2: Real-Time Internet (Weather, News/Sports, Time, Search, Currency)
  if (
    /(?:weather|mausam|मौसम|तापमान|temperature)/i.test(lower)
  ) {
    const cityAfterPrep = cmd.match(
      /(?:in|of|at|for|in\s+city)\s+([a-zA-Z\u0900-\u097F\s]{2,30})/i
    );
    const cityBeforeKa = cmd.match(
      /([a-zA-Z\u0900-\u097F]{2,24})\s+(?:ka|ko|ki|का|को)\s+(?:aaj\s+ka\s+)?(?:weather|mausam|मौसम|तापमान)/i
    );
    const rawCity = cityAfterPrep?.[1] || cityBeforeKa?.[1] || "";
    const city =
      rawCity
        .replace(/\b(?:today|aaj|current|live|batao|kaisa|please)\b/gi, "")
        .replace(/[.!?,;]+/g, "")
        .trim() || (/kathmandu|nepal|नेपाल/i.test(cmd) ? "Kathmandu" : "New Delhi");

    return {
      matched: true,
      feature: 2,
      action: { type: "internet_weather", city },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: `Real-Time Internet · Live Weather (${city})`,
    };
  }

  if (
    /(?:latest\s+news|news\s+sunao|breaking\s+news|top\s+headlines|taza\s+khabar|खबर|समाचार|live\s+sports|cricket\s+score|football\s+update)/i.test(
      lower
    )
  ) {
    const isSports = /(?:sports|cricket|football|match|score|ipl)/i.test(lower);
    return {
      matched: true,
      feature: 2,
      action: {
        type: "internet_news",
        category: isSports ? "sports" : "news",
      },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: isSports
        ? "Real-Time Internet · Fetching Live Sports"
        : "Real-Time Internet · Fetching Latest News",
    };
  }

  if (
    /(?:current\s+time|time\s+batao|samay\s+batao|kati\s+bajyo|टाइम\s*बताओ|समय\s*बताओ|कति\s*बज्यो)/i.test(
      lower
    )
  ) {
    let timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Asia/Kathmandu";
    let zoneLabel = "Local Time";
    if (/nepal|kathmandu|नेपाल/i.test(lower)) {
      timeZone = "Asia/Kathmandu";
      zoneLabel = "Nepal (Kathmandu)";
    } else if (/india|delhi|mumbai|भारत/i.test(lower)) {
      timeZone = "Asia/Kolkata";
      zoneLabel = "India (New Delhi)";
    } else if (/london|uk/i.test(lower)) {
      timeZone = "Europe/London";
      zoneLabel = "UK (London)";
    } else if (/tokyo|japan/i.test(lower)) {
      timeZone = "Asia/Tokyo";
      zoneLabel = "Japan (Tokyo)";
    } else if (/new york|usa|america/i.test(lower)) {
      timeZone = "America/New_York";
      zoneLabel = "USA (New York)";
    }

    return {
      matched: true,
      feature: 2,
      action: { type: "internet_time", zoneLabel, timeZone },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: `Real-Time Internet · ${zoneLabel}`,
    };
  }

  if (
    /(?:convert\s+\d+|usd\s+to\s+npr|usd\s+to\s+inr|inr\s+to\s+npr|exchange\s+rate)/i.test(
      lower
    )
  ) {
    const m = cmd.match(
      /(\d+(?:\.\d+)?)\s*([a-zA-Z]{3})\s+(?:to|in)\s+([a-zA-Z]{3})/i
    );
    return {
      matched: true,
      feature: 2,
      action: {
        type: "internet_currency",
        amount: m ? Number(m[1]) : 1,
        from: m ? m[2].toUpperCase() : "USD",
        to: m ? m[3].toUpperCase() : "NPR",
      },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: "Real-Time Internet · Currency Conversion",
    };
  }

  if (
    /(?:search\s+(?:the\s+)?internet|search\s+.*?\bonline|search\s+on\s+google|वेब\s*सर्च|इंटरनेट\s*पर\s*खोजो)/i.test(
      lower
    )
  ) {
    const extracted = cmd
      .replace(
        /\b(?:jassi|search(?:\s+the)?\s+internet(?:\s+for)?|search(?:\s+this\s+topic)?\s+online(?:\s+for)?|search\s+on\s+google(?:\s+for)?|online)\b/gi,
        ""
      )
      .replace(/[.!?]+$/, "")
      .trim();

    if (!extracted || /^(?:this\s+topic|something|it)$/i.test(extracted)) {
      return {
        matched: true,
        feature: 2,
        action: { type: "internet_search" },
        rawTranscript: raw,
        normalizedTranscript: cmd,
        requiresConfirmation: false,
        statusLabel: "Real-Time Internet · Ready to Search",
      };
    }

    return {
      matched: true,
      feature: 2,
      action: { type: "internet_search", query: extracted },
      rawTranscript: raw,
      normalizedTranscript: cmd,
      requiresConfirmation: false,
      statusLabel: `Real-Time Internet · Searching "${extracted}"`,
    };
  }

  // Fallback to normal Gemini Q&A / Chat (Feature 1 conversation)
  return {
    matched: false,
    feature: null,
    action: { type: "chat_fallback", query: cmd || raw },
    rawTranscript: raw,
    normalizedTranscript: cmd,
    requiresConfirmation: false,
    statusLabel: "Voice AI · Asking Gemini",
  };
}

export interface VoiceCommandFlowGroup {
  feature: VoiceFeatureNumber;
  title: string;
  target: string;
  confirmRequired: boolean;
  examples: string[];
}

export const VOICE_COMMAND_FLOW_CATALOG: VoiceCommandFlowGroup[] = [
  {
    feature: 3,
    title: "Device & Phone Control",
    target: "Android Intents / Safe Web Notice",
    confirmRequired: true,
    examples: [
      "Hey Jassi, open YouTube.",
      "Turn on Wi-Fi settings.",
      "Open Bluetooth settings.",
      "Turn on flashlight.",
      "Open battery settings.",
      "Set an alarm for 6:30 AM.",
      "Open Do Not Disturb settings.",
    ],
  },
  {
    feature: 10,
    title: "Emotional Wellness Companion",
    target: "Mood Fusion + AES Vault",
    confirmRequired: false,
    examples: [
      "Aaj bahut stress lag raha hai.",
      "Start breathing exercise.",
      "Open mood vault.",
    ],
  },
  {
    feature: 11,
    title: "Visual AI Camera Companion",
    target: "Live Cam / QR / OCR",
    confirmRequired: false,
    examples: [
      "Open visual AI camera.",
      "Scan QR code.",
      "Translate with camera.",
    ],
  },
  {
    feature: 1,
    title: "Voice Assistant Controls",
    target: "Female TTS + Continuous Mic",
    confirmRequired: false,
    examples: [
      "Hey Jassi, listen to me.",
      "Speak slower.",
      "Speak faster.",
      "Mute",
      "Stop voice chat.",
    ],
  },
  {
    feature: 2,
    title: "Real-Time Internet",
    target: "Search / Weather / Time / Currency",
    confirmRequired: false,
    examples: [
      "Kathmandu ka weather batao.",
      "Latest news sunao.",
      "Nepal ka current time batao.",
      "Convert 100 USD to NPR.",
    ],
  },
  {
    feature: 4,
    title: "Smart Reminders",
    target: "Local + Notification Scheduler",
    confirmRequired: true,
    examples: [
      "Remind me to study at 6 PM.",
      "Show my reminders.",
      "Delete my completed reminder.",
    ],
  },
  {
    feature: 5,
    title: "AI Personality & Language",
    target: "Hi / Ne / En Voice & Style",
    confirmRequired: false,
    examples: [
      "Hindi mein baat karo.",
      "Speak in Nepali.",
      "Use a friendly speaking style.",
      "Change your voice.",
    ],
  },
  {
    feature: 6,
    title: "Offline AI Engine",
    target: "Local Math / Notes / Status",
    confirmRequired: false,
    examples: [
      "Switch to offline mode.",
      "250 plus 350 calculate karo.",
      "Open my saved notes.",
      "Check internet connection.",
    ],
  },
  {
    feature: 7,
    title: "Document & OCR Analysis",
    target: "Photos / PDFs / Diagrams",
    confirmRequired: false,
    examples: [
      "Read this PDF.",
      "Explain this diagram.",
      "Summarize my uploaded document.",
    ],
  },
  {
    feature: 8,
    title: "AI Coding Studio",
    target: "10 Languages + Live Preview",
    confirmRequired: false,
    examples: [
      "Coding assistant kholo.",
      "Create an HTML website.",
      "Find errors in my code.",
    ],
  },
  {
    feature: 9,
    title: "AI Image Generator",
    target: "Prompt → Image + Save",
    confirmRequired: false,
    examples: [
      "Image generator kholo.",
      "Create a futuristic robot picture.",
    ],
  },
];

