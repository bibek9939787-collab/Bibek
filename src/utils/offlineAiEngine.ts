import type { LanguageMode, NoteItem, ReminderItem } from "../types";

export interface OfflineActionResult {
  reply: string;
  detectedLanguage: "en" | "hi" | "ne";
  createdNote?: { title: string; content: string };
  createdReminder?: { title: string; dueTime: string };
  requiresOnline?: boolean;
}

function safeEvalMathExpression(raw: string): number | null {
  const cleaned = raw
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/−/g, "-")
    .replace(/\^/g, "**")
    .trim();

  if (!/^[0-9+\-*/().%\s*]+$/.test(cleaned)) {
    return null;
  }
  if (!/[0-9]/.test(cleaned)) {
    return null;
  }

  try {
    const fn = new Function(`"use strict"; return (${cleaned});`);
    const result = fn() as unknown;
    if (typeof result === "number" && Number.isFinite(result)) {
      return Number(result.toFixed(6));
    }
  } catch {
    return null;
  }
  return null;
}

function detectQueryLanguage(
  query: string,
  preferred: LanguageMode
): "en" | "hi" | "ne" {
  if (preferred === "hi" || preferred === "ne" || preferred === "en") {
    return preferred;
  }
  if (/[\u0900-\u097F]/.test(query)) {
    if (/(छ|छु|हो|तपाई|नेपाली|के हो|कति|कसरी)/.test(query)) {
      return "ne";
    }
    return "hi";
  }
  return "en";
}

export function runOfflineAssistant(params: {
  query: string;
  language: LanguageMode;
  notes: NoteItem[];
  reminders: ReminderItem[];
}): OfflineActionResult {
  const { query, language, notes, reminders } = params;
  const trimmed = query.trim();
  const lower = trimmed.toLowerCase();
  const lang = detectQueryLanguage(trimmed, language);

  // 1. Creator Identity
  if (
    /(who created|who made|who built|owner|किसने बनाया|मालिक कौन|कसले बनायो)/.test(
      lower
    )
  ) {
    return {
      reply: "मुझे Bibek Mahato ने बनाया है। (Offline Mode)",
      detectedLanguage: "hi",
    };
  }

  // 2. Online-only topics check — NEVER fake online data offline
  if (
    /(weather|forecast|news|headline|stock|bitcoin|crypto|currency|exchange rate|usd to|inr to|npr to|latest|live score|search the web|google search|मौसम|समाचार|ताजा खबर|आज का भाव)/.test(
      lower
    )
  ) {
    const msg =
      lang === "hi"
        ? "बॉस, अभी **OFFLINE MODE** सक्रिय है। लाइव मौसम, ताज़ा समाचार, या इंटरनेट खोज ऑफलाइन उपलब्ध नहीं है — मैं गलत या नकली जानकारी नहीं दूँगी। इंटरनेट से जुड़ने के बाद फिर पूछें।"
        : lang === "ne"
          ? "बोस, अहिले **OFFLINE MODE** चालु छ। लाइभ मौसम, ताजा समाचार, वा इन्टरनेट खोज अफलाइनमा उपलब्ध हुँदैन — इन्टरनेट जोडिएपछि फेरि सोध्नुहोस्।"
          : "Boss, you are currently in **OFFLINE MODE**. Live weather, breaking news, currency rates, and web search require an active internet connection and cannot be fetched offline.";
    return {
      reply: msg,
      detectedLanguage: lang,
      requiresOnline: true,
    };
  }

  // 3. Offline Save Note command: "add note ..." / "save note ..." / "note: ..."
  const noteMatch = trimmed.match(
    /^(?:add|save|create|take)\s+note[:\s-]+(.+)$/i
  );
  if (noteMatch && noteMatch[1]) {
    const body = noteMatch[1].trim();
    const title = body.split(/[.\n]/)[0].slice(0, 42) || "Offline Voice Note";
    return {
      reply:
        lang === "hi"
          ? `ऑफलाइन नोट सहेजा गया: "${body}"`
          : lang === "ne"
            ? `अफलाइन नोट सुरक्षित गरियो: "${body}"`
            : `Saved offline note: "${body}"`,
      detectedLanguage: lang,
      createdNote: { title, content: body },
    };
  }

  // 4. Offline Add Reminder command: "remind me to ..." / "add reminder ..."
  const remMatch = trimmed.match(
    /^(?:remind me to|add reminder|create reminder)[:\s-]+(.+)$/i
  );
  if (remMatch && remMatch[1]) {
    const remTitle = remMatch[1].trim();
    return {
      reply:
        lang === "hi"
          ? `ऑफलाइन रिमाइंडर जोड़ा गया: "${remTitle}"`
          : lang === "ne"
            ? `अफलाइन रिमाइन्डर थपियो: "${remTitle}"`
            : `Added offline reminder: "${remTitle}"`,
      detectedLanguage: lang,
      createdReminder: { title: remTitle, dueTime: "Today (Offline)" },
    };
  }

  // 5. Read Notes / Reminders offline
  if (/(show notes|my notes|read notes|list notes)/.test(lower)) {
    if (notes.length === 0) {
      return {
        reply: "You have no saved offline notes right now, Boss.",
        detectedLanguage: lang,
      };
    }
    const summary = notes
      .slice(0, 5)
      .map((n, i) => `${i + 1}. **${n.title}** (${n.category || "General"})`)
      .join("\n");
    return {
      reply: `Here are your latest offline notes:\n${summary}`,
      detectedLanguage: lang,
    };
  }

  if (/(show reminders|my reminders|list reminders|tasks)/.test(lower)) {
    const pending = reminders.filter((r) => !r.completed);
    if (pending.length === 0) {
      return {
        reply: "All offline reminders are clear, Boss.",
        detectedLanguage: lang,
      };
    }
    const summary = pending
      .slice(0, 5)
      .map((r, i) => `${i + 1}. ${r.title} (${r.dueTime})`)
      .join("\n");
    return {
      reply: `Pending offline reminders:\n${summary}`,
      detectedLanguage: lang,
    };
  }

  // 6. Date & Time offline
  if (/(what time|current time|time now|आज का समय|कति बज्यो|what date|today's date|आज की तारीख|आजको मिति)/.test(lower)) {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
    });
    const dateStr = now.toLocaleDateString([], {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric",
    });
    return {
      reply:
        lang === "hi"
          ? `ऑफलाइन सिस्टम समय: ${timeStr}, ${dateStr}`
          : lang === "ne"
            ? `अफलाइन समय: ${timeStr}, ${dateStr}`
            : `Local offline time is ${timeStr} on ${dateStr}.`,
      detectedLanguage: lang,
    };
  }

  // 7. Percentage & Unit Conversions offline
  const pctMatch = lower.match(
    /(\d+(?:\.\d+)?)\s*%\s*(?:of|का)\s*(\d+(?:\.\d+)?)/
  );
  if (pctMatch) {
    const p = Number(pctMatch[1]);
    const total = Number(pctMatch[2]);
    const ans = Number(((p / 100) * total).toFixed(4));
    return {
      reply: `Offline calculation: ${p}% of ${total} = **${ans}**`,
      detectedLanguage: lang,
    };
  }

  const sqrtMatch = lower.match(/(?:sqrt|square root of)\s*(\d+(?:\.\d+)?)/);
  if (sqrtMatch) {
    const val = Number(sqrtMatch[1]);
    return {
      reply: `Offline calculation: √${val} = **${Number(
        Math.sqrt(val).toFixed(6)
      )}**`,
      detectedLanguage: lang,
    };
  }

  const tempCtoF = lower.match(/(-?\d+(?:\.\d+)?)\s*(?:c|celsius)\s*(?:to|in)\s*(?:f|fahrenheit)/);
  if (tempCtoF) {
    const c = Number(tempCtoF[1]);
    const f = Number(((c * 9) / 5 + 32).toFixed(2));
    return {
      reply: `Offline conversion: ${c}°C = **${f}°F**`,
      detectedLanguage: lang,
    };
  }

  const kmToMiles = lower.match(/(\d+(?:\.\d+)?)\s*km\s*(?:to|in)\s*(?:mi|miles)/);
  if (kmToMiles) {
    const km = Number(kmToMiles[1]);
    return {
      reply: `Offline conversion: ${km} km = **${Number(
        (km * 0.621371).toFixed(3)
      )} miles**`,
      detectedLanguage: lang,
    };
  }

  // 8. Arithmetic expression parser
  const strippedMath = lower
    .replace(/^(?:calculate|compute|what is|solve|eval)\s+/i, "")
    .replace(/\?$/, "")
    .trim();
  const mathVal = safeEvalMathExpression(strippedMath);
  if (mathVal !== null) {
    return {
      reply: `Offline calculation: \`${strippedMath}\` = **${mathVal}**`,
      detectedLanguage: lang,
    };
  }

  // 9. Offline greeting & help
  if (/^(hi|hello|hey|namaste|नमस्ते|प्रणाम|jassi)/i.test(lower)) {
    return {
      reply:
        lang === "hi"
          ? "नमस्ते बॉस! अभी मैं **OFFLINE MODE** में हूँ। आप ऑफलाइन गणित, समय/तारीख, 'add note ...', 'remind me to ...', या 'show notes' पूछ सकते हैं।"
          : lang === "ne"
            ? "नमस्ते बोस! अहिले म **OFFLINE MODE** मा छु। अफलाइन हिसाब, समय/मिति, 'add note ...', र 'remind me to ...' चलाउन सक्नुहुन्छ।"
            : "Hello Boss! I am running in **OFFLINE MODE**. You can run math calculations, check date/time, save notes (`add note ...`), add reminders (`remind me to ...`), or inspect saved tasks locally.",
      detectedLanguage: lang,
    };
  }

  return {
    reply:
      lang === "hi"
        ? "बॉस, अभी इंटरनेट ऑफलाइन है। मैं ऑफलाइन मोड में गणित (`25*14`), तारीख/समय, नोट्स (`add note ...`), और रिमाइंडर (`remind me to ...`) चला सकती हूँ। बड़े AI उत्तरों और लाइव जानकारी के लिए इंटरनेट से जुड़ें।"
        : lang === "ne"
          ? "बोस, अहिले इन्टरनेट अफलाइन छ। अफलाइनमा हिसाब, समय/मिति, नोट (`add note ...`), र रिमाइन्डर (`remind me to ...`) प्रयोग गर्न सक्नुहुन्छ। विस्तृत AI उत्तरका लागि अनलाइन जानुहोस्।"
          : "Boss, you are in **OFFLINE MODE**. Locally I support math (`25 * 14`, `15% of 800`, `sqrt 144`), date & time, and commands like `add note ...`, `remind me to ...`, `show notes`, and `show reminders`. Complex cloud AI answers are unavailable until internet returns.",
    detectedLanguage: lang,
    requiresOnline: true,
  };
}
