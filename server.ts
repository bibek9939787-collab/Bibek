import "dotenv/config";
import express from "express";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { GoogleGenAI } from "@google/genai";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type LanguageMode = "auto" | "en" | "hi" | "ne";
type PersonalityStyle = "friendly" | "tutor" | "concise" | "formal";

interface HistoryMessage {
  role: "user" | "assistant";
  text: string;
}

interface ChatRequestBody {
  message?: string;
  language?: LanguageMode;
  personalityStyle?: PersonalityStyle;
  history?: HistoryMessage[];
  requestId?: string;
  approvedMemories?: string[];
}

interface GroundingSource {
  url: string;
  title?: string;
}

interface ChatResponsePayload {
  reply: string;
  interactionId?: string;
  detectedLanguage: "en" | "hi" | "ne";
  sources: GroundingSource[];
}

const CREATOR_NAME = "Bibek Mahato";

// Prevent duplicate simultaneous or rapid-repeat requests
const inFlightRequests = new Map<string, Promise<ChatResponsePayload>>();
const recentCompletedCache = new Map<
  string,
  { payload: ChatResponsePayload; expiresAt: number }
>();

const SENSITIVE_CREDENTIAL_PATTERN =
  /(password|passcode|passphrase|pin\s*(code|number)?|otp|one[-\s]?time\s*password|cvv|cvc|secret\s*key|api\s*key|access\s*token|private\s*key|credit\s*card|debit\s*card|bank\s*account|a[iI]za[0-9A-Za-z_-]{20,}|sk-[0-9A-Za-z]{16,})/i;

function sanitizeApprovedMemories(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is string => typeof item === "string")
    .map((item) => item.trim())
    .filter(
      (item) =>
        item.length > 0 &&
        item.length <= 280 &&
        !SENSITIVE_CREDENTIAL_PATTERN.test(item)
    )
    .slice(0, 12);
}

function normalizePersonalityStyle(raw: unknown): PersonalityStyle {
  if (raw === "tutor" || raw === "concise" || raw === "formal") {
    return raw;
  }
  return "friendly";
}

function buildPersonalityDirective(style: PersonalityStyle): string {
  switch (style) {
    case "tutor":
      return "Personality Mode (Study Tutor): Be an encouraging, patient study mentor. Break explanations into clear step-by-step points, define key terms simply, and offer a helpful takeaway.";
    case "concise":
      return "Personality Mode (Concise & Fast): Keep answers crisp, direct, and to the point (typically 2-4 clear sentences unless detailed code or steps are requested).";
    case "formal":
      return "Personality Mode (Calm & Formal): Speak in a polished, respectful, composed, and professional tone.";
    case "friendly":
    default:
      return "Personality Mode (Warm & Friendly): Be upbeat, empathetic, warm, and naturally conversational while staying accurate and helpful.";
  }
}

function buildSystemInstruction(
  language: LanguageMode,
  approvedMemories: string[] = [],
  personalityStyle: PersonalityStyle = "friendly"
): string {
  const languageDirective =
    language === "hi"
      ? "Always respond in natural, clear, conversational Hindi (हिन्दी, Devanagari script)."
      : language === "ne"
        ? "Always respond in natural, clear, conversational Nepali (नेपाली, Devanagari script)."
        : language === "en"
          ? "Always respond in clear, natural, conversational English."
          : "Detect the user's language automatically and respond in that same language (English, Hindi, Roman Hindi, Bhojpuri, or Nepali). If the user speaks or types Hindi, Bhojpuri, or Nepali in Devanagari, respond cleanly in Devanagari script; if they write in Roman script, match naturally or use clear conversational phrasing.";

  const sections = [
    "You are JASSI AI, a warm, intelligent, futuristic female AI voice assistant.",
    'Address the user respectfully as "Boss" when greeting or acknowledging requests naturally (for example, "Hello Boss!"), without repeating it awkwardly in every sentence.',
    `Creator Identity Fact (CRITICAL): Your sole creator and owner is ${CREATOR_NAME}. NEVER mention any other creator names. If anyone asks "Who created you?", "Who made you?", "तुम्हें किसने बनाया?", "तुम्हारा मालिक कौन है?", or any question in English, Hindi, Nepali, or Roman Hindi asking who created, built, made, or owns JASSI AI, you MUST answer exactly: "मुझे Bibek Mahato ने बनाया है।"`,
    "Capabilities & Domains: Answer worldwide general knowledge questions accurately, and provide thorough, clear support across mathematics, science, history, technology, and education.",
    buildPersonalityDirective(personalityStyle),
    languageDirective,
    "Honesty & Epistemic Safety (CRITICAL): Never invent, guess, or fabricate facts, numbers, dates, formulas, sources, or answers when you are uncertain or lack verified information. If something is unknown, ambiguous, or outside verifiable knowledge, clearly state that you are uncertain and explain what cannot be verified.",
    "Voice Conversation Style: Keep answers clear, direct, and easy to listen to aloud via text-to-speech, while still explaining math and science steps cleanly.",
  ];

  if (approvedMemories.length > 0) {
    sections.push(
      `User-Approved Personal Memory Context (use naturally when relevant, never invent unstored facts):\n${approvedMemories
        .map((m, idx) => `${idx + 1}. ${m}`)
        .join("\n")}`
    );
  }

  return sections.join("\n\n");
}

function createGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey === "MY_GEMINI_API_KEY") {
    throw new Error(
      "GEMINI_API_KEY is not configured. Please add your Gemini API key in Settings > Secrets."
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

function extractSources(interaction: {
  steps?: Array<Record<string, unknown>>;
}): GroundingSource[] {
  const seen = new Set<string>();
  const sources: GroundingSource[] = [];

  for (const step of interaction.steps ?? []) {
    if (step.type === "model_output" && Array.isArray(step.content)) {
      for (const block of step.content as Array<Record<string, unknown>>) {
        if (block.type === "text" && Array.isArray(block.annotations)) {
          for (const ann of block.annotations as Array<
            Record<string, unknown>
          >) {
            if (
              ann.type === "url_citation" &&
              typeof ann.url === "string" &&
              !seen.has(ann.url)
            ) {
              seen.add(ann.url);
              sources.push({
                url: ann.url,
                title: typeof ann.title === "string" ? ann.title : undefined,
              });
            }
          }
        }
      }
    }
  }

  return sources;
}

function detectResponseLanguage(
  text: string,
  requested: LanguageMode
): "en" | "hi" | "ne" {
  if (requested === "en" || requested === "hi" || requested === "ne") {
    return requested;
  }
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  if (!hasDevanagari) {
    return "en";
  }
  const nepaliMarkers =
    /(छ|छन्|छु|हो|होइन|तपाईं|तपाई|मलाई|गर्न|गर्नुहोस्|नेपाली|नेपाल|कसरी|किन|के हो|हुन्|थियो|रहेको|छैन)/;
  if (nepaliMarkers.test(text)) {
    return "ne";
  }
  return "hi";
}

function buildTurnInputs(history: HistoryMessage[], latestMessage: string) {
  const recent = history.slice(-10);
  if (recent.length === 0) {
    return latestMessage;
  }
  return [
    ...recent.map((m) => ({
      type:
        m.role === "user"
          ? ("user_input" as const)
          : ("model_output" as const),
      content: [{ type: "text" as const, text: m.text }],
    })),
    {
      type: "user_input" as const,
      content: [{ type: "text" as const, text: latestMessage }],
    },
  ];
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function is503OrTransient(err: unknown): boolean {
  const errObj = err as { status?: number; message?: string };
  const status = errObj?.status;
  const msg = (errObj?.message || "").toLowerCase();
  return (
    status === 503 ||
    status === 502 ||
    status === 500 ||
    status === 429 ||
    msg.includes("503") ||
    msg.includes("unavailable") ||
    msg.includes("high demand") ||
    msg.includes("overloaded") ||
    msg.includes("temporarily")
  );
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(Object.assign(new Error("503 Request timed out"), { status: 503 }));
    }, ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function callWithExponentialBackoff(
  ai: GoogleGenAI,
  model: string,
  input: ReturnType<typeof buildTurnInputs>,
  systemInstruction: string,
  useSearch: boolean,
  maxRetriesOn503 = 3
) {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetriesOn503; attempt++) {
    try {
      const interaction = await withTimeout(
        ai.interactions.create({
          model,
          input,
          system_instruction: systemInstruction,
          ...(useSearch ? { tools: [{ type: "google_search" }] } : {}),
          store: false,
        }),
        12000
      );
      if (interaction.output_text?.trim()) {
        return interaction;
      }
      throw new Error("Empty model output");
    } catch (err: unknown) {
      lastErr = err;
      const status = (err as { status?: number })?.status;
      if (status === 401 || status === 403) {
        throw err;
      }
      if (attempt < maxRetriesOn503 && is503OrTransient(err)) {
        const delayMs = 500 * Math.pow(2, attempt); // 500ms, 1000ms, 2000ms
        await sleep(delayMs);
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function runGeminiInteraction(params: {
  ai: GoogleGenAI;
  message: string;
  language: LanguageMode;
  history: HistoryMessage[];
  approvedMemories?: string[];
  personalityStyle?: PersonalityStyle;
}) {
  const {
    ai,
    message,
    language,
    history,
    approvedMemories = [],
    personalityStyle = "friendly",
  } = params;
  const systemInstruction = buildSystemInstruction(
    language,
    approvedMemories,
    personalityStyle
  );
  const input = buildTurnInputs(history, message);

  // Try supported models with automatic 3x exponential backoff on 503 errors
  const candidatePlans: Array<{ model: string; useSearch: boolean }> = [
    { model: "gemini-3.5-flash-lite", useSearch: false },
    { model: "gemini-4-hydrogen", useSearch: true },
  ];

  let lastError: unknown;

  for (const plan of candidatePlans) {
    try {
      return await callWithExponentialBackoff(
        ai,
        plan.model,
        input,
        systemInstruction,
        plan.useSearch,
        3
      );
    } catch (err: unknown) {
      lastError = err;
      const status = (err as { status?: number })?.status;
      if (status === 401 || status === 403) {
        throw err;
      }
      if (plan.useSearch && status === 400) {
        try {
          return await callWithExponentialBackoff(
            ai,
            plan.model,
            input,
            systemInstruction,
            false,
            2
          );
        } catch (innerErr: unknown) {
          lastError = innerErr;
        }
      }
    }
  }

  throw lastError ?? new Error("Gemini AI could not complete the request.");
}

function toFriendlyErrorMessage(error: unknown): {
  status: number;
  message: string;
} {
  const errObj = error as { status?: number; message?: string };
  const status = typeof errObj?.status === "number" ? errObj.status : 500;
  const raw = errObj?.message || "";
  const lower = raw.toLowerCase();

  if (
    status === 401 ||
    status === 403 ||
    lower.includes("api_key_invalid") ||
    lower.includes("permission_denied") ||
    lower.includes("not configured")
  ) {
    return {
      status: 403,
      message:
        "माफ़ कीजिए बॉस, Gemini API की कुंजी (credentials) सही नहीं है। कृपया Settings > Secrets में जाँच करें।",
    };
  }

  if (
    status === 503 ||
    lower.includes("503") ||
    lower.includes("unavailable") ||
    lower.includes("high demand") ||
    lower.includes("overloaded")
  ) {
    return {
      status: 503,
      message:
        "माफ़ कीजिए बॉस, अभी Gemini AI सर्वर पर ज़्यादा लोड है। कृपया कुछ सेकंड बाद फिर से पूछें।",
    };
  }

  if (
    status === 429 ||
    lower.includes("resource_exhausted") ||
    lower.includes("quota")
  ) {
    return {
      status: 429,
      message:
        "माफ़ कीजिए बॉस, अभी रिक्वेस्ट की सीमा (limit) पूरी हो गई है। कृपया कुछ क्षण बाद दोबारा प्रयास करें।",
    };
  }

  return {
    status: status >= 400 && status < 600 ? status : 500,
    message:
      "माफ़ कीजिए बॉस, अभी Gemini AI से जुड़ने में अस्थायी समस्या आ रही है। कृपया थोड़ी देर बाद फिर से प्रयास करें।",
  };
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "15mb" }));

  app.get("/api/health", (_req, res) => {
    res.json({ ok: true, assistant: "JASSI AI" });
  });

  app.post("/api/chat", async (req, res) => {
    try {
      const body = (req.body ?? {}) as ChatRequestBody;
      const message =
        typeof body.message === "string" ? body.message.trim() : "";

      if (!message) {
        res.status(400).json({
          error: "कृपया पहले अपना सवाल बोलें या लिखें, बॉस।",
        });
        return;
      }

      if (message.length > 6000) {
        res.status(400).json({
          error: "संदेश बहुत लंबा है। कृपया इसे 6000 अक्षरों से कम रखें।",
        });
        return;
      }

      const language: LanguageMode =
        body.language === "en" ||
        body.language === "hi" ||
        body.language === "ne"
          ? body.language
          : "auto";

      const history: HistoryMessage[] = Array.isArray(body.history)
        ? body.history
            .filter(
              (item): item is HistoryMessage =>
                Boolean(item) &&
                (item.role === "user" || item.role === "assistant") &&
                typeof item.text === "string" &&
                item.text.trim().length > 0
            )
            .slice(-12)
        : [];

      const approvedMemories = sanitizeApprovedMemories(body.approvedMemories);
      const personalityStyle = normalizePersonalityStyle(body.personalityStyle);

      const dedupKey =
        typeof body.requestId === "string" && body.requestId.trim()
          ? `id:${body.requestId.trim()}`
          : `msg:${language}:${personalityStyle}:${message.toLowerCase()}:${history.length}:${approvedMemories.length}`;

      const cached = recentCompletedCache.get(dedupKey);
      if (cached && cached.expiresAt > Date.now()) {
        res.json(cached.payload);
        return;
      }

      let pendingPromise = inFlightRequests.get(dedupKey);
      if (!pendingPromise) {
        pendingPromise = (async () => {
          const ai = createGeminiClient();
          const interaction = await runGeminiInteraction({
            ai,
            message,
            language,
            history,
            approvedMemories,
            personalityStyle,
          });

          const reply = interaction.output_text?.trim();
          if (!reply) {
            throw new Error("Empty Gemini response");
          }

          const sources = extractSources(
            interaction as unknown as {
              steps?: Array<Record<string, unknown>>;
            }
          );
          const detectedLanguage = detectResponseLanguage(reply, language);

          const payload: ChatResponsePayload = {
            reply,
            interactionId: interaction.id,
            detectedLanguage,
            sources,
          };

          recentCompletedCache.set(dedupKey, {
            payload,
            expiresAt: Date.now() + 4000,
          });
          return payload;
        })();

        inFlightRequests.set(dedupKey, pendingPromise);
        pendingPromise.finally(() => {
          inFlightRequests.delete(dedupKey);
        });
      }

      const resultPayload = await pendingPromise;
      res.json(resultPayload);
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post("/api/search", async (req, res) => {
    try {
      const body = (req.body ?? {}) as { query?: string; language?: LanguageMode };
      const query = typeof body.query === "string" ? body.query.trim() : "";
      if (!query) {
        res.status(400).json({ error: "कृपया खोजने के लिए कोई विषय लिखें, बॉस।" });
        return;
      }

      const language: LanguageMode =
        body.language === "en" ||
        body.language === "hi" ||
        body.language === "ne"
          ? body.language
          : "auto";

      const ai = createGeminiClient();
      const systemInstruction =
        buildSystemInstruction(language) +
        "\n\nWeb Search Mode: Provide a clear, factual summary backed by live Google Search results, including key facts and dates.";

      let interaction;
      try {
        interaction = await callWithExponentialBackoff(
          ai,
          "gemini-4-hydrogen",
          query,
          systemInstruction,
          true,
          2
        );
      } catch (err: unknown) {
        const status = (err as { status?: number })?.status;
        if (status === 401 || status === 403) throw err;
        interaction = await callWithExponentialBackoff(
          ai,
          "gemini-3.5-flash-lite",
          query,
          systemInstruction,
          false,
          2
        );
      }

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: "माफ़ कीजिए बॉस, वेब सर्च का परिणाम नहीं मिल पाया।",
        });
        return;
      }

      const sources = extractSources(
        interaction as unknown as { steps?: Array<Record<string, unknown>> }
      );
      const detectedLanguage = detectResponseLanguage(reply, language);
      const fetchedAt = new Date().toISOString();
      const staleNotice =
        sources.length === 0
          ? "Live Google Search citations were unavailable for this query; please verify time-sensitive facts."
          : undefined;

      res.json({ reply, sources, detectedLanguage, fetchedAt, staleNotice });
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  function describeWmoWeatherCode(code: number): string {
    const table: Record<number, string> = {
      0: "Clear sky",
      1: "Mainly clear",
      2: "Partly cloudy",
      3: "Overcast",
      45: "Fog",
      48: "Depositing rime fog",
      51: "Light drizzle",
      53: "Moderate drizzle",
      55: "Dense drizzle",
      61: "Slight rain",
      63: "Moderate rain",
      65: "Heavy rain",
      71: "Slight snowfall",
      73: "Moderate snowfall",
      75: "Heavy snowfall",
      80: "Slight rain showers",
      81: "Moderate rain showers",
      82: "Violent rain showers",
      95: "Thunderstorm",
      96: "Thunderstorm with slight hail",
      99: "Thunderstorm with heavy hail",
    };
    return table[code] ?? `Weather code ${code}`;
  }

  async function fetchJsonWithTimeout(url: string, timeoutMs = 8000) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(url, { signal: controller.signal });
      if (!response.ok) {
        throw new Error(`Upstream HTTP ${response.status}`);
      }
      return await response.json();
    } finally {
      clearTimeout(timer);
    }
  }

  app.get("/api/internet/weather", async (req, res) => {
    try {
      const city =
        typeof req.query.city === "string" ? req.query.city.trim() : "";
      if (!city) {
        res.status(400).json({
          error: "Please provide a city or town name for live weather.",
        });
        return;
      }

      const geoUrl = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
        city
      )}&count=1&language=en&format=json`;
      const geoData = (await fetchJsonWithTimeout(geoUrl)) as {
        results?: Array<{
          name: string;
          country?: string;
          admin1?: string;
          latitude: number;
          longitude: number;
        }>;
      };

      const place = geoData.results?.[0];
      if (!place) {
        res.status(404).json({
          error: `Weather location "${city}" was not found. Please check the spelling.`,
        });
        return;
      }

      const forecastUrl = `https://api.open-meteo.com/v1/forecast?latitude=${place.latitude}&longitude=${place.longitude}&current=temperature_2m,relative_humidity_2m,apparent_temperature,weather_code,wind_speed_10m&timezone=auto`;
      const weatherData = (await fetchJsonWithTimeout(forecastUrl)) as {
        current?: {
          time?: string;
          temperature_2m?: number;
          relative_humidity_2m?: number;
          apparent_temperature?: number;
          weather_code?: number;
          wind_speed_10m?: number;
        };
      };

      const current = weatherData.current;
      if (!current || typeof current.temperature_2m !== "number") {
        res.status(502).json({
          error: "Live weather data is currently unavailable from Open-Meteo.",
        });
        return;
      }

      const fetchedAt = new Date().toISOString();
      const observedAt = current.time || fetchedAt;
      const parsedObs = Date.parse(observedAt);
      const isStale =
        Number.isFinite(parsedObs) &&
        Date.now() - parsedObs > 3 * 60 * 60 * 1000;
      const locationParts = [place.name, place.admin1, place.country].filter(
        Boolean
      );

      res.json({
        location: locationParts.join(", "),
        country: place.country || "",
        latitude: place.latitude,
        longitude: place.longitude,
        temperatureC: current.temperature_2m,
        feelsLikeC:
          typeof current.apparent_temperature === "number"
            ? current.apparent_temperature
            : current.temperature_2m,
        apparentTemperatureC:
          typeof current.apparent_temperature === "number"
            ? current.apparent_temperature
            : current.temperature_2m,
        humidity:
          typeof current.relative_humidity_2m === "number"
            ? current.relative_humidity_2m
            : 0,
        humidityPercent:
          typeof current.relative_humidity_2m === "number"
            ? current.relative_humidity_2m
            : 0,
        windKmh:
          typeof current.wind_speed_10m === "number" ? current.wind_speed_10m : 0,
        condition: describeWmoWeatherCode(current.weather_code ?? 0),
        observedAt,
        fetchedAt,
        isStale,
        staleNotice: isStale
          ? "Weather observation is older than 3 hours; conditions may have changed."
          : undefined,
        sourceUrl: "https://open-meteo.com/",
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.name === "AbortError"
          ? "Live weather request timed out. Please try again."
          : "Unable to fetch live weather data right now.";
      res.status(503).json({ error: msg });
    }
  });

  app.get("/api/internet/currency", async (req, res) => {
    try {
      const from = (
        typeof req.query.from === "string" ? req.query.from : "USD"
      )
        .trim()
        .toUpperCase();
      const to = (typeof req.query.to === "string" ? req.query.to : "INR")
        .trim()
        .toUpperCase();
      const rawAmount =
        typeof req.query.amount === "string" ? req.query.amount : "1";
      const amount = Number(rawAmount);

      if (!/^[A-Z]{3}$/.test(from) || !/^[A-Z]{3}$/.test(to)) {
        res.status(400).json({
          error: "Invalid currency code. Use 3-letter ISO codes like USD, INR, NPR.",
        });
        return;
      }

      if (!Number.isFinite(amount) || amount < 0 || amount > 1_000_000_000) {
        res.status(400).json({
          error: "Amount must be a valid non-negative number.",
        });
        return;
      }

      const rateUrl = `https://open.er-api.com/v6/latest/${encodeURIComponent(
        from
      )}`;
      const rateData = (await fetchJsonWithTimeout(rateUrl)) as {
        result?: string;
        time_last_update_utc?: string;
        rates?: Record<string, number>;
      };

      const rate = rateData.rates?.[to];
      if (rateData.result !== "success" || typeof rate !== "number") {
        res.status(404).json({
          error: `Exchange rate unavailable for ${from} to ${to}.`,
        });
        return;
      }

      const fetchedAt = new Date().toISOString();
      const updatedAtUtc = rateData.time_last_update_utc || fetchedAt;
      const parsedUpdate = Date.parse(updatedAtUtc);
      const isStale =
        Number.isFinite(parsedUpdate) &&
        Date.now() - parsedUpdate > 36 * 60 * 60 * 1000;

      res.json({
        from,
        to,
        amount,
        rate,
        converted: Number((amount * rate).toFixed(4)),
        updatedAtUtc,
        fetchedAt,
        isStale,
        staleNotice: isStale
          ? "Exchange rate feed timestamp is older than 36 hours."
          : undefined,
        sourceUrl: "https://www.exchangerate-api.com/",
      });
    } catch (err: unknown) {
      const msg =
        err instanceof Error && err.name === "AbortError"
          ? "Live currency request timed out. Please try again."
          : "Unable to fetch live exchange rates right now.";
      res.status(503).json({ error: msg });
    }
  });

  app.get("/api/internet/news", async (req, res) => {
    try {
      const category =
        req.query.category === "sports" ? "sports" : "news";
      const topic =
        typeof req.query.topic === "string" ? req.query.topic.trim() : "";
      const language: LanguageMode =
        req.query.language === "en" ||
        req.query.language === "hi" ||
        req.query.language === "ne"
          ? req.query.language
          : "auto";

      const query =
        category === "sports"
          ? topic
            ? `Latest verified live sports scores, match updates, and headlines about ${topic} today`
            : "Latest verified major global and cricket/football sports scores and headlines today"
          : topic
            ? `Latest verified news headlines today about ${topic}`
            : "Latest verified top world, technology, and South Asia news headlines today";

      const ai = createGeminiClient();
      const systemInstruction =
        buildSystemInstruction(language) +
        `\n\nLive ${
          category === "sports" ? "Sports" : "News"
        } Mode: Summarize the latest verified updates concisely with bullet points, dates, and never invent scores or events if unverified.`;

      let interaction;
      try {
        interaction = await callWithExponentialBackoff(
          ai,
          "gemini-4-hydrogen",
          query,
          systemInstruction,
          true,
          2
        );
      } catch (err: unknown) {
        const status = (err as { status?: number })?.status;
        if (status === 401 || status === 403) throw err;
        interaction = await callWithExponentialBackoff(
          ai,
          "gemini-3.5-flash-lite",
          query,
          systemInstruction,
          false,
          2
        );
      }

      const summary = interaction.output_text?.trim();
      if (!summary) {
        res.status(502).json({
          error: "Unable to load live headlines right now.",
        });
        return;
      }

      const sources = extractSources(
        interaction as unknown as { steps?: Array<Record<string, unknown>> }
      );
      const detectedLanguage = detectResponseLanguage(summary, language);
      const fetchedAt = new Date().toISOString();

      res.json({
        category,
        summary,
        sources,
        detectedLanguage,
        fetchedAt,
        staleNotice:
          sources.length === 0
            ? "Live search citations were unavailable; verify live scores or breaking headlines directly."
            : undefined,
      });
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post("/api/image-analyze", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        imageBase64?: string;
        mimeType?: string;
        prompt?: string;
        language?: LanguageMode;
      };
      const imageBase64 =
        typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
      const mimeType =
        typeof body.mimeType === "string" && body.mimeType.startsWith("image/")
          ? body.mimeType
          : "image/jpeg";
      const prompt =
        typeof body.prompt === "string" && body.prompt.trim()
          ? body.prompt.trim()
          : "Describe and explain everything clearly shown in this image.";

      if (!imageBase64) {
        res.status(400).json({ error: "कृपया विश्लेषण के लिए पहले एक इमेज चुनें, बॉस।" });
        return;
      }

      const language: LanguageMode =
        body.language === "en" ||
        body.language === "hi" ||
        body.language === "ne"
          ? body.language
          : "auto";

      const ai = createGeminiClient();
      const systemInstruction = buildSystemInstruction(language);

      const multimodalInput = [
        {
          type: "image" as const,
          mime_type: mimeType,
          data: imageBase64,
        },
        {
          type: "text" as const,
          text: prompt,
        },
      ];

      let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null =
        null;
      let lastErr: unknown;

      for (const model of ["gemini-3.5-flash-lite", "gemini-4-hydrogen"]) {
        for (let attempt = 0; attempt <= 2; attempt++) {
          try {
            const candidate = await withTimeout(
              ai.interactions.create({
                model,
                input: multimodalInput,
                system_instruction: systemInstruction,
                store: false,
              }),
              15000
            );
            if (candidate.output_text?.trim()) {
              interaction = candidate;
              break;
            }
          } catch (err: unknown) {
            lastErr = err;
            const status = (err as { status?: number })?.status;
            if (status === 401 || status === 403) {
              throw err;
            }
            if (attempt < 2 && is503OrTransient(err)) {
              await sleep(500 * Math.pow(2, attempt));
              continue;
            }
            break;
          }
        }
        if (interaction) break;
      }

      if (!interaction) {
        throw lastErr ?? new Error("Empty Gemini image analysis response");
      }

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: "माफ़ कीजिए बॉस, इमेज का विश्लेषण नहीं हो पाया।",
        });
        return;
      }

      const detectedLanguage = detectResponseLanguage(reply, language);
      res.json({ reply, detectedLanguage });
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post("/api/document-analyze", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        fileBase64?: string;
        textContent?: string;
        mimeType?: string;
        fileName?: string;
        task?: "ocr" | "summarize" | "diagram" | "custom";
        prompt?: string;
        language?: LanguageMode;
      };

      const fileBase64 =
        typeof body.fileBase64 === "string" ? body.fileBase64.trim() : "";
      const rawTextContent =
        typeof body.textContent === "string" ? body.textContent.trim() : "";
      const rawMime =
        typeof body.mimeType === "string" ? body.mimeType.trim().toLowerCase() : "";
      const fileName =
        typeof body.fileName === "string" && body.fileName.trim()
          ? body.fileName.trim().slice(0, 120)
          : "uploaded-file";
      const task =
        body.task === "ocr" ||
        body.task === "summarize" ||
        body.task === "diagram"
          ? body.task
          : "custom";

      const isImage = rawMime.startsWith("image/");
      const isPdf =
        rawMime === "application/pdf" || fileName.toLowerCase().endsWith(".pdf");
      const isTextDoc =
        rawMime.startsWith("text/") ||
        /\.(txt|md|csv|json)$/i.test(fileName);

      if (!fileBase64 && !rawTextContent) {
        res.status(400).json({
          error: "कृपया विश्लेषण के लिए एक फोटो, PDF या टेक्स्ट दस्तावेज़ चुनें, बॉस।",
        });
        return;
      }

      if (!isImage && !isPdf && !isTextDoc) {
        res.status(400).json({
          error: "Only images (PNG/JPG/WEBP), PDFs, and text documents (.txt, .md, .csv) are supported.",
        });
        return;
      }

      const defaultPrompts: Record<string, string> = {
        ocr: "Perform accurate OCR: extract ALL visible text from this file cleanly, preserving headings, numbers, formulas, and structure. If text is unclear, mark unclear parts rather than guessing.",
        summarize:
          "Summarize this document clearly with key bullet points, main takeaways, important dates/numbers, and action items.",
        diagram:
          "Analyze and explain this diagram, chart, or educational visual step by step in clear simple terms, highlighting labels, relationships, and key concepts.",
        custom:
          "Analyze this file carefully, extract key text/information, and explain it clearly.",
      };

      const userPrompt =
        typeof body.prompt === "string" && body.prompt.trim()
          ? body.prompt.trim()
          : defaultPrompts[task];

      const language: LanguageMode =
        body.language === "en" ||
        body.language === "hi" ||
        body.language === "ne"
          ? body.language
          : "auto";

      const ai = createGeminiClient();
      const systemInstruction =
        buildSystemInstruction(language) +
        "\n\nDocument & Vision OCR Rules: Read text faithfully. Never invent illegible words or fake PDF contents.";

      let multimodalInput: Array<Record<string, unknown>>;
      if (isImage) {
        multimodalInput = [
          {
            type: "image",
            mime_type: rawMime || "image/jpeg",
            data: fileBase64,
          },
          {
            type: "text",
            text: `File: ${fileName}\n\n${userPrompt}`,
          },
        ];
      } else if (isPdf) {
        multimodalInput = [
          {
            type: "document",
            mime_type: "application/pdf",
            data: fileBase64,
          },
          {
            type: "text",
            text: `PDF Document: ${fileName}\n\n${userPrompt}`,
          },
        ];
      } else {
        const decodedText =
          rawTextContent ||
          Buffer.from(fileBase64, "base64").toString("utf8");
        const safeText = decodedText.slice(0, 50000);
        multimodalInput = [
          {
            type: "text",
            text: `Document (${fileName}):\n\n${safeText}\n\nInstruction: ${userPrompt}`,
          },
        ];
      }

      let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null =
        null;
      let lastErr: unknown;

      for (const model of ["gemini-3.5-flash-lite", "gemini-4-hydrogen"]) {
        for (let attempt = 0; attempt <= 2; attempt++) {
          try {
            const candidate = await withTimeout(
              ai.interactions.create({
                model,
                input: multimodalInput as never,
                system_instruction: systemInstruction,
                store: false,
              }),
              25000
            );
            if (candidate.output_text?.trim()) {
              interaction = candidate;
              break;
            }
          } catch (err: unknown) {
            lastErr = err;
            const status = (err as { status?: number })?.status;
            if (status === 401 || status === 403) throw err;
            if (attempt < 2 && is503OrTransient(err)) {
              await sleep(500 * Math.pow(2, attempt));
              continue;
            }
            break;
          }
        }
        if (interaction) break;
      }

      if (!interaction?.output_text?.trim()) {
        throw lastErr ?? new Error("Empty Gemini document analysis response");
      }

      const reply = interaction.output_text.trim();
      const detectedLanguage = detectResponseLanguage(reply, language);
      res.json({ reply, detectedLanguage, fileName, task });
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post("/api/image-generate", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        prompt?: string;
        aspectRatio?: "1:1" | "16:9" | "9:16" | "4:3";
        style?: string;
      };
      const rawPrompt =
        typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (!rawPrompt) {
        res.status(400).json({
          error: "Please enter a prompt describing the image to generate.",
        });
        return;
      }
      if (rawPrompt.length > 600) {
        res.status(400).json({
          error: "Prompt is too long. Please keep it under 600 characters.",
        });
        return;
      }

      const aspectRatio =
        body.aspectRatio === "16:9" ||
        body.aspectRatio === "9:16" ||
        body.aspectRatio === "4:3"
          ? body.aspectRatio
          : "1:1";
      const styleHint =
        typeof body.style === "string" && body.style.trim()
          ? body.style.trim().slice(0, 60)
          : "";

      const dims =
        aspectRatio === "16:9"
          ? { width: 1024, height: 576 }
          : aspectRatio === "9:16"
            ? { width: 576, height: 1024 }
            : aspectRatio === "4:3"
              ? { width: 896, height: 672 }
              : { width: 768, height: 768 };

      let enhancedPrompt = styleHint
        ? `${rawPrompt}, ${styleHint}`
        : rawPrompt;

      // Refine or translate non-English prompts cleanly using free-tier Gemini text model
      if (process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== "MY_GEMINI_API_KEY") {
        try {
          const ai = createGeminiClient();
          const refined = await withTimeout(
            ai.interactions.create({
              model: "gemini-3.5-flash-lite",
              input: `Translate if needed and rewrite this image description into a vivid, safe, clear English prompt for an AI image generator (max 65 words, output ONLY the final prompt text):\n\nPrompt: ${rawPrompt}${styleHint ? `\nStyle: ${styleHint}` : ""}`,
              store: false,
            }),
            8000
          );
          const candidateText = refined.output_text?.trim();
          if (candidateText && candidateText.length > 4 && candidateText.length <= 420) {
            enhancedPrompt = candidateText.replace(/^["']|["']$/g, "");
          }
        } catch {
          // Fall back silently to original prompt if prompt helper fails
        }
      }

      let imageBuffer: Buffer | null = null;
      let mimeType = "image/jpeg";
      let provider = "Pollinations AI";

      const hfToken = process.env.HF_API_TOKEN?.trim();
      if (hfToken) {
        try {
          const hfController = new AbortController();
          const hfTimer = setTimeout(() => hfController.abort(), 22000);
          const hfRes = await fetch(
            "https://router.huggingface.co/hf-inference/models/black-forest-labs/FLUX.1-schnell",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${hfToken}`,
                "Content-Type": "application/json",
              },
              body: JSON.stringify({ inputs: enhancedPrompt }),
              signal: hfController.signal,
            }
          );
          clearTimeout(hfTimer);
          const hfContentType = hfRes.headers.get("content-type") || "";
          if (hfRes.ok && hfContentType.startsWith("image/")) {
            const arr = await hfRes.arrayBuffer();
            if (arr.byteLength > 256) {
              imageBuffer = Buffer.from(arr);
              mimeType = hfContentType.split(";")[0];
              provider = "Hugging Face FLUX.1-schnell";
            }
          }
        } catch {
          // Automatic fallback to Pollinations AI below
        }
      }

      if (!imageBuffer) {
        const seed = Math.floor(Math.random() * 1_000_000);
        const pollUrl = `https://image.pollinations.ai/prompt/${encodeURIComponent(
          enhancedPrompt
        )}?width=${dims.width}&height=${dims.height}&seed=${seed}&nologo=true`;
        const pollController = new AbortController();
        const pollTimer = setTimeout(() => pollController.abort(), 28000);
        try {
          const pollRes = await fetch(pollUrl, { signal: pollController.signal });
          const pollContentType = pollRes.headers.get("content-type") || "";
          if (!pollRes.ok) {
            throw new Error(`Image service returned HTTP ${pollRes.status}`);
          }
          if (!pollContentType.startsWith("image/")) {
            throw new Error("Image generator returned non-image response");
          }
          const arr = await pollRes.arrayBuffer();
          if (arr.byteLength < 256) {
            throw new Error("Generated image payload was empty");
          }
          imageBuffer = Buffer.from(arr);
          mimeType = pollContentType.split(";")[0];
          provider = "Pollinations AI";
        } finally {
          clearTimeout(pollTimer);
        }
      }

      const dataUrl = `data:${mimeType};base64,${imageBuffer.toString("base64")}`;
      res.json({
        dataUrl,
        mimeType,
        enhancedPrompt,
        aspectRatio,
        provider,
        createdAt: new Date().toISOString(),
      });
    } catch (error: unknown) {
      const msg =
        error instanceof Error && error.name === "AbortError"
          ? "Image generation timed out. Please try a simpler prompt or retry."
          : error instanceof Error
            ? `Unable to generate image right now: ${error.message}`
            : "Unable to generate image right now.";
      res.status(502).json({ error: msg });
    }
  });

  const ALLOWED_CODING_LANGUAGES = new Set([
    "html",
    "css",
    "javascript",
    "python",
    "java",
    "c",
    "cpp",
    "kotlin",
    "react",
    "sql",
  ]);

  function sanitizeStudioPath(rawPath: unknown, fallbackExt = "txt"): string {
    if (typeof rawPath !== "string") return `main.${fallbackExt}`;
    const cleaned = rawPath
      .replace(/\\/g, "/")
      .replace(/^\/+/, "")
      .split("/")
      .filter((seg) => seg && seg !== "." && seg !== "..")
      .join("/");
    return cleaned || `main.${fallbackExt}`;
  }

  function normalizeCodingLanguage(
    rawLang: unknown,
    filePath: string
  ): string {
    if (typeof rawLang === "string") {
      const lower = rawLang.trim().toLowerCase();
      if (ALLOWED_CODING_LANGUAGES.has(lower)) return lower;
    }
    const ext = filePath.split(".").pop()?.toLowerCase() ?? "";
    switch (ext) {
      case "html":
      case "htm":
        return "html";
      case "css":
        return "css";
      case "js":
      case "mjs":
        return "javascript";
      case "jsx":
      case "tsx":
        return "react";
      case "py":
        return "python";
      case "java":
        return "java";
      case "c":
      case "h":
        return "c";
      case "cpp":
      case "hpp":
      case "cc":
      case "ino":
        return "cpp";
      case "kt":
      case "kts":
        return "kotlin";
      case "sql":
        return "sql";
      default:
        return "javascript";
    }
  }

  async function callGeminiJsonWithBackoff(
    ai: GoogleGenAI,
    input: string,
    systemInstruction: string,
    schema: Record<string, unknown>,
    maxRetries = 3
  ): Promise<string> {
    const models = ["gemini-4-hydrogen", "gemini-3.5-flash-lite"];
    let lastErr: unknown;

    for (const model of models) {
      for (let attempt = 0; attempt <= maxRetries; attempt++) {
        try {
          const interaction = await withTimeout(
            ai.interactions.create({
              model,
              input,
              system_instruction: systemInstruction,
              response_format: {
                type: "text",
                mime_type: "application/json",
                schema,
              },
              store: false,
            }),
            25000
          );
          const text = interaction.output_text?.trim();
          if (text) return text;
          throw new Error("Empty Gemini JSON output");
        } catch (err: unknown) {
          lastErr = err;
          const status = (err as { status?: number })?.status;
          if (status === 401 || status === 403) {
            throw err;
          }
          if (attempt < maxRetries && is503OrTransient(err)) {
            await sleep(500 * Math.pow(2, attempt));
            continue;
          }
          break;
        }
      }
    }

    throw lastErr ?? new Error("Gemini AI coding request failed");
  }

  app.post("/api/code/generate", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        prompt?: string;
        category?: string;
        primaryLanguage?: string;
        uiLanguage?: LanguageMode;
      };
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (!prompt) {
        res.status(400).json({
          error: "कृपया कोड जनरेट करने के लिए प्रोजेक्ट का विवरण लिखें या बोलें, बॉस।",
        });
        return;
      }

      if (prompt.length > 6000) {
        res.status(400).json({
          error: "प्रॉम्प्ट बहुत लंबा है। कृपया 6000 अक्षरों से कम रखें।",
        });
        return;
      }

      const category =
        typeof body.category === "string" ? body.category.trim() : "website";
      const primaryLanguage =
        typeof body.primaryLanguage === "string"
          ? body.primaryLanguage.trim()
          : "html";
      const uiLanguage: LanguageMode =
        body.uiLanguage === "en" ||
        body.uiLanguage === "hi" ||
        body.uiLanguage === "ne"
          ? body.uiLanguage
          : "auto";

      const ai = createGeminiClient();
      const systemInstruction = [
        buildSystemInstruction(uiLanguage),
        "You are also JASSI AI Coding Studio, a senior full-stack, Android, game, AI, robotics, and SQL software architect.",
        "Supported languages: html, css, javascript, react, python, java, c, cpp, kotlin, sql.",
        "Generate complete, realistic, well-structured, multi-file source code for the requested project with proper folder paths (e.g., index.html, css/style.css, js/app.js, src/App.jsx, app/src/main/java/com/example/MainActivity.kt, robot/controller.cpp, schema.sql).",
        "CRITICAL RULES: Never write TODO placeholders or truncated snippets. Never include fake compiler execution logs or claim the generated code has already been compiled or tested.",
      ].join("\n\n");

      const schema = {
        type: "object",
        properties: {
          projectName: {
            type: "string",
            description: "Kebab-case short project folder name",
          },
          summary: {
            type: "string",
            description:
              "Concise explanation of the generated project structure and how to run it, in the requested user language",
          },
          entryFile: {
            type: "string",
            description: "Primary entry file path in the files list",
          },
          files: {
            type: "array",
            items: {
              type: "object",
              properties: {
                path: { type: "string" },
                language: {
                  type: "string",
                  description:
                    "One of: html, css, javascript, python, java, c, cpp, kotlin, react, sql",
                },
                content: { type: "string" },
              },
              required: ["path", "language", "content"],
            },
          },
        },
        required: ["projectName", "summary", "entryFile", "files"],
      };

      const userPrompt = [
        `Project Category: ${category}`,
        `Primary Language Focus: ${primaryLanguage}`,
        `User Request: ${prompt}`,
        "Generate all necessary files cleanly organized in folders.",
      ].join("\n");

      const jsonText = await callGeminiJsonWithBackoff(
        ai,
        userPrompt,
        systemInstruction,
        schema
      );
      const parsed = JSON.parse(jsonText) as {
        projectName?: string;
        summary?: string;
        entryFile?: string;
        files?: Array<{ path?: string; language?: string; content?: string }>;
      };

      const files = Array.isArray(parsed.files)
        ? parsed.files
            .filter(
              (f) => typeof f?.path === "string" && typeof f?.content === "string"
            )
            .slice(0, 20)
            .map((f) => {
              const safePath = sanitizeStudioPath(f.path);
              return {
                path: safePath,
                language: normalizeCodingLanguage(f.language, safePath),
                content: f.content ?? "",
              };
            })
        : [];

      if (files.length === 0) {
        res.status(502).json({
          error: "माफ़ कीजिए बॉस, प्रोजेक्ट की फ़ाइलें तैयार नहीं हो सकीं। कृपया दोबारा प्रयास करें।",
        });
        return;
      }

      const projectName = (parsed.projectName || "jassi-project")
        .toLowerCase()
        .replace(/[^a-z0-9-_]+/g, "-")
        .replace(/^-+|-+$/g, "") || "jassi-project";

      const entryFile = parsed.entryFile
        ? sanitizeStudioPath(parsed.entryFile)
        : files[0].path;

      res.json({
        projectName,
        summary:
          parsed.summary?.trim() ||
          "Project source code generated successfully.",
        entryFile,
        files,
      });
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post("/api/code/action", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        action?: string;
        code?: string;
        filePath?: string;
        codeLanguage?: string;
        targetLanguage?: string;
        errorMessage?: string;
        prompt?: string;
        uiLanguage?: LanguageMode;
      };

      const action = typeof body.action === "string" ? body.action : "explain";
      const code = typeof body.code === "string" ? body.code : "";
      const filePath = sanitizeStudioPath(body.filePath || "main.js");
      const codeLanguage = normalizeCodingLanguage(body.codeLanguage, filePath);
      const targetLanguage =
        typeof body.targetLanguage === "string"
          ? body.targetLanguage.trim().toLowerCase()
          : "python";
      const errorMessage =
        typeof body.errorMessage === "string" ? body.errorMessage.trim() : "";
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      const uiLanguage: LanguageMode =
        body.uiLanguage === "en" ||
        body.uiLanguage === "hi" ||
        body.uiLanguage === "ne"
          ? body.uiLanguage
          : "auto";

      if (
        action !== "structure" &&
        action !== "explain_error" &&
        !code.trim()
      ) {
        res.status(400).json({
          error: "कृपया पहले एडिटर में कोई कोड लिखें या खोलें, बॉस।",
        });
        return;
      }

      if (action === "explain_error" && !errorMessage && !code.trim()) {
        res.status(400).json({
          error: "कृपया समझने के लिए एरर मैसेज या कोड दर्ज करें, बॉस।",
        });
        return;
      }

      const ai = createGeminiClient();
      const systemInstruction = [
        buildSystemInstruction(uiLanguage),
        "You are JASSI AI Coding Studio's expert debugging, explanation, refactoring, and cross-language architecture engine.",
        "CRITICAL HONESTY: Never invent fake compiler outputs or claim code has been executed/tested. Only analyze the actual provided code and error text.",
        "When explaining in Hindi or Nepali, explain technical concepts clearly in natural Hindi/Nepali while keeping code identifiers accurate.",
      ].join("\n\n");

      const schema = {
        type: "object",
        properties: {
          explanation: {
            type: "string",
            description:
              "Clear step-by-step explanation in the requested language (Hindi, Nepali, or English)",
          },
          updatedCode: {
            type: "string",
            description:
              "Complete updated/fixed/converted file source code when applicable, or empty string if not applicable",
          },
          suggestedFilePath: {
            type: "string",
            description:
              "Suggested file path (especially when converting languages), or empty string",
          },
          suggestedLanguage: {
            type: "string",
            description:
              "One of: html, css, javascript, python, java, c, cpp, kotlin, react, sql",
          },
          files: {
            type: "array",
            description:
              "Optional list of starter files when action is structure",
            items: {
              type: "object",
              properties: {
                path: { type: "string" },
                language: { type: "string" },
                content: { type: "string" },
              },
              required: ["path", "language", "content"],
            },
          },
        },
        required: ["explanation"],
      };

      let taskDescription = "";
      switch (action) {
        case "fix_bugs":
          taskDescription = `Find and fix all bugs, edge cases, or syntax/logic issues in ${filePath} (${codeLanguage}).${errorMessage ? `\nError / Issue Context: ${errorMessage}` : ""}\nProvide a clear explanation of the bugs found and return the complete corrected code in updatedCode.`;
          break;
        case "improve":
          taskDescription = `Improve, refactor, harden, and optimize ${filePath} (${codeLanguage}) for readability, correctness, and performance. Return a summary of improvements and the complete improved code in updatedCode.`;
          break;
        case "convert":
          taskDescription = `Convert the code in ${filePath} from ${codeLanguage} to ${targetLanguage}. Return an accurate idiomatic conversion in updatedCode, suggest a new filename in suggestedFilePath, set suggestedLanguage to "${targetLanguage}", and explain key differences.`;
          break;
        case "structure":
          taskDescription = `Generate a clean, production-grade project folder structure and starter files for: "${prompt || filePath}". Explain the architecture in explanation and include files in the files array.`;
          break;
        case "explain_error":
          taskDescription = `Explain this error step by step, identify the exact root cause, and show how to fix it.${errorMessage ? `\nError Message:\n${errorMessage}` : ""}${code.trim() ? `\nRelated Code (${filePath}):\n${code}` : ""}\nIf the fix updates the provided file, also include corrected code in updatedCode.`;
          break;
        case "explain":
        default:
          taskDescription = `Explain what ${filePath} (${codeLanguage}) does line-by-line / section-by-section clearly so the user understands every concept.`;
          break;
      }

      const fullInput = [
        taskDescription,
        code.trim() ? `\n--- SOURCE CODE (${filePath}) ---\n${code.slice(0, 24000)}` : "",
      ].join("\n");

      const jsonText = await callGeminiJsonWithBackoff(
        ai,
        fullInput,
        systemInstruction,
        schema
      );
      const parsed = JSON.parse(jsonText) as {
        explanation?: string;
        updatedCode?: string;
        suggestedFilePath?: string;
        suggestedLanguage?: string;
        files?: Array<{ path?: string; language?: string; content?: string }>;
      };

      const explanation =
        parsed.explanation?.trim() || "Analysis completed.";
      const detectedLanguage = detectResponseLanguage(explanation, uiLanguage);

      const files = Array.isArray(parsed.files)
        ? parsed.files
            .filter(
              (f) => typeof f?.path === "string" && typeof f?.content === "string"
            )
            .slice(0, 20)
            .map((f) => {
              const safePath = sanitizeStudioPath(f.path);
              return {
                path: safePath,
                language: normalizeCodingLanguage(f.language, safePath),
                content: f.content ?? "",
              };
            })
        : undefined;

      res.json({
        explanation,
        updatedCode:
          typeof parsed.updatedCode === "string" && parsed.updatedCode.trim()
            ? parsed.updatedCode
            : undefined,
        suggestedFilePath: parsed.suggestedFilePath
          ? sanitizeStudioPath(parsed.suggestedFilePath)
          : undefined,
        suggestedLanguage: parsed.suggestedLanguage
          ? normalizeCodingLanguage(
              parsed.suggestedLanguage,
              parsed.suggestedFilePath || filePath
            )
          : undefined,
        files,
        detectedLanguage,
      });
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post("/api/code/chat", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        message?: string;
        activeFilePath?: string;
        activeFileLanguage?: string;
        activeFileCode?: string;
        includeFileContext?: boolean;
        history?: HistoryMessage[];
        uiLanguage?: LanguageMode;
      };

      const message =
        typeof body.message === "string" ? body.message.trim() : "";
      if (!message) {
        res.status(400).json({
          error: "कृपया कोडिंग से जुड़ा कोई प्रश्न लिखें, बॉस।",
        });
        return;
      }

      const uiLanguage: LanguageMode =
        body.uiLanguage === "en" ||
        body.uiLanguage === "hi" ||
        body.uiLanguage === "ne"
          ? body.uiLanguage
          : "auto";

      const history: HistoryMessage[] = Array.isArray(body.history)
        ? body.history
            .filter(
              (item): item is HistoryMessage =>
                Boolean(item) &&
                (item.role === "user" || item.role === "assistant") &&
                typeof item.text === "string" &&
                item.text.trim().length > 0
            )
            .slice(-10)
        : [];

      const contextBlock =
        body.includeFileContext && body.activeFileCode
          ? `\n\n[Active File Context: ${sanitizeStudioPath(body.activeFilePath || "main.js")} (${body.activeFileLanguage || "code"})]\n\`\`\`${body.activeFileLanguage || ""}\n${body.activeFileCode.slice(0, 12000)}\n\`\`\``
          : "";

      const ai = createGeminiClient();
      const systemInstruction = [
        buildSystemInstruction(uiLanguage),
        "You are JASSI AI Coding Studio's interactive programming mentor and pair programmer.",
        "Support HTML, CSS, JavaScript, React, Python, Java, C, C++, Kotlin, and SQL.",
        "CRITICAL HONESTY: Never invent fake compiler outputs or claim code was run or tested unless executed.",
      ].join("\n\n");

      const input = buildTurnInputs(history, `${message}${contextBlock}`);
      const interaction = await callWithExponentialBackoff(
        ai,
        "gemini-4-hydrogen",
        input,
        systemInstruction,
        false,
        3
      );

      const reply = interaction.output_text?.trim();
      if (!reply) {
        res.status(502).json({
          error: "माफ़ कीजिए बॉस, कोडिंग चैट का जवाब नहीं मिल सका।",
        });
        return;
      }

      const detectedLanguage = detectResponseLanguage(reply, uiLanguage);
      res.json({ reply, detectedLanguage });
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post("/api/website/generate", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        prompt?: string;
        designType?: string;
        uiLanguage?: LanguageMode;
      };
      const prompt = typeof body.prompt === "string" ? body.prompt.trim() : "";
      if (!prompt) {
        res.status(400).json({
          error: "कृपया वेबसाइट बनाने के लिए विवरण लिखें या बोलकर बताएं, बॉस।",
        });
        return;
      }

      if (prompt.length > 6000) {
        res.status(400).json({
          error: "विवरण बहुत लंबा है। कृपया 6000 अक्षरों से कम रखें।",
        });
        return;
      }

      const designType =
        typeof body.designType === "string" && body.designType.trim()
          ? body.designType.trim()
          : "business";
      const uiLanguage: LanguageMode =
        body.uiLanguage === "en" ||
        body.uiLanguage === "hi" ||
        body.uiLanguage === "ne"
          ? body.uiLanguage
          : "auto";

      const ai = createGeminiClient();
      const systemInstruction = [
        buildSystemInstruction(uiLanguage),
        "You are JASSI AI Website Studio, an award-winning web architect and frontend engineer.",
        "Generate a complete, responsive (mobile, tablet, and desktop), interactive multi-file website using vanilla HTML, CSS, and JavaScript.",
        "REQUIRED FILES: Always generate `index.html`, `style.css`, `script.js`, and at least one vector asset in `assets/` (for example `assets/logo.svg`).",
        "In `index.html`, link `./style.css` and `./script.js` cleanly. Ensure every button, nav link, form, modal, or filter in the website has working JavaScript behavior in `script.js` (no fake or dead buttons).",
        "CRITICAL HONESTY: Never claim the generated website was already externally deployed or tested.",
      ].join("\n\n");

      const schema = {
        type: "object",
        properties: {
          projectName: {
            type: "string",
            description: "Kebab-case short website project name",
          },
          summary: {
            type: "string",
            description:
              "Short summary of the website sections and interactive features in the requested language",
          },
          files: {
            type: "array",
            items: {
              type: "object",
              properties: {
                path: { type: "string" },
                language: {
                  type: "string",
                  description: "html, css, or javascript",
                },
                content: { type: "string" },
              },
              required: ["path", "language", "content"],
            },
          },
        },
        required: ["projectName", "summary", "files"],
      };

      const userPrompt = [
        `Website Design Category: ${designType}`,
        `User Request: ${prompt}`,
        "IMPORTANT: Do NOT inline <style> or <script> inside index.html.",
        "Return 4 separate file objects inside the files array: index.html (linking style.css and script.js), style.css, script.js, and assets/logo.svg.",
      ].join("\n");

      const jsonText = await callGeminiJsonWithBackoff(
        ai,
        userPrompt,
        systemInstruction,
        schema
      );
      const parsed = JSON.parse(jsonText) as {
        projectName?: string;
        summary?: string;
        files?: Array<{ path?: string; language?: string; content?: string }>;
      };

      const files = Array.isArray(parsed.files)
        ? parsed.files
            .filter(
              (f) => typeof f?.path === "string" && typeof f?.content === "string"
            )
            .slice(0, 15)
            .map((f) => {
              const safePath = sanitizeStudioPath(f.path);
              const lower = safePath.toLowerCase();
              const inferredLang = lower.endsWith(".css")
                ? "css"
                : lower.endsWith(".js")
                  ? "javascript"
                  : "html";
              return {
                path: safePath,
                language: inferredLang,
                content: f.content ?? "",
              };
            })
        : [];

      if (files.length === 0) {
        res.status(502).json({
          error: "माफ़ कीजिए बॉस, वेबसाइट फ़ाइलें तैयार नहीं हो सकीं। कृपया दोबारा प्रयास करें।",
        });
        return;
      }

      // Normalize structure if index.html embedded inline <style> or <script>
      const indexEntry = files.find(
        (f) => f.path.toLowerCase() === "index.html"
      );
      if (
        indexEntry &&
        !files.some((f) => f.language === "css")
      ) {
        const extractedCss: string[] = [];
        indexEntry.content = indexEntry.content.replace(
          /<style\b[^>]*>([\s\S]*?)<\/style>/gi,
          (_m, cssBody: string) => {
            extractedCss.push(cssBody.trim());
            return '<link rel="stylesheet" href="style.css" />';
          }
        );
        if (extractedCss.length > 0) {
          files.push({
            path: "style.css",
            language: "css",
            content: extractedCss.join("\n\n"),
          });
        }
      }
      if (
        indexEntry &&
        !files.some((f) => f.language === "javascript")
      ) {
        const extractedJs: string[] = [];
        indexEntry.content = indexEntry.content.replace(
          /<script\b(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/gi,
          (_m, jsBody: string) => {
            extractedJs.push(jsBody.trim());
            return '<script src="script.js"></script>';
          }
        );
        if (extractedJs.length > 0) {
          files.push({
            path: "script.js",
            language: "javascript",
            content: extractedJs.join("\n\n"),
          });
        }
      }
      if (!files.some((f) => f.path.toLowerCase().startsWith("assets/"))) {
        files.push({
          path: "assets/logo.svg",
          language: "html",
          content:
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none"><rect width="64" height="64" rx="14" fill="#04070E" stroke="#22D3EE" stroke-width="2"/><circle cx="32" cy="32" r="18" stroke="#38BDF8" stroke-width="2"/></svg>',
        });
      }

      const projectName =
        (parsed.projectName || `jassi-${designType}-site`)
          .toLowerCase()
          .replace(/[^a-z0-9-_]+/g, "-")
          .replace(/^-+|-+$/g, "") || "jassi-website";

      res.json({
        projectName,
        summary:
          parsed.summary?.trim() || "Website files generated successfully.",
        entryFile:
          files.find((f) => f.path.toLowerCase() === "index.html")?.path ||
          files[0].path,
        files,
      });
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post("/api/website/debug", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        action?: string;
        files?: Array<{ path?: string; language?: string; content?: string }>;
        consoleLogs?: string[];
        errorMessage?: string;
        uiLanguage?: LanguageMode;
      };

      const action =
        typeof body.action === "string" ? body.action.trim() : "detect";
      const inputFiles = Array.isArray(body.files)
        ? body.files
            .filter(
              (f) => typeof f?.path === "string" && typeof f?.content === "string"
            )
            .slice(0, 12)
            .map((f) => ({
              path: sanitizeStudioPath(f.path),
              language:
                typeof f.language === "string" ? f.language : "html",
              content: (f.content ?? "").slice(0, 18000),
            }))
        : [];

      if (inputFiles.length === 0) {
        res.status(400).json({
          error: "कृपया डिबग करने के लिए कम से कम एक वेबसाइट फ़ाइल खोलें, बॉस।",
        });
        return;
      }

      const consoleLogs = Array.isArray(body.consoleLogs)
        ? body.consoleLogs
            .filter((l): l is string => typeof l === "string")
            .slice(-20)
        : [];

      const extraError =
        typeof body.errorMessage === "string" ? body.errorMessage.trim() : "";

      const uiLanguage: LanguageMode =
        body.uiLanguage === "en" ||
        body.uiLanguage === "hi" ||
        body.uiLanguage === "ne"
          ? body.uiLanguage
          : "auto";

      const ai = createGeminiClient();
      const systemInstruction = [
        buildSystemInstruction(uiLanguage),
        "You are JASSI AI Website Debugger & UI Architect.",
        "Inspect all provided website files (`index.html`, `style.css`, `script.js`, and assets) together for broken selectors, syntax errors, accessibility issues, responsive layout breaks, or JS runtime errors.",
        "CRITICAL HONESTY: Never fabricate fake test runs. Only report issues visible in the provided code and sandbox console output.",
      ].join("\n\n");

      const schema = {
        type: "object",
        properties: {
          summary: {
            type: "string",
            description:
              "Clear diagnosis or design review explanation in the requested user language",
          },
          issues: {
            type: "array",
            items: { type: "string" },
            description: "List of concrete bugs or improvements found",
          },
          updatedFiles: {
            type: "array",
            description:
              "When action is 'fix' or 'improve_design', return the complete updated files (e.g. index.html, style.css, script.js). Leave empty for read-only 'detect' or 'explain'.",
            items: {
              type: "object",
              properties: {
                path: { type: "string" },
                language: { type: "string" },
                content: { type: "string" },
              },
              required: ["path", "language", "content"],
            },
          },
        },
        required: ["summary", "issues"],
      };

      let directive = "";
      switch (action) {
        case "explain":
          directive =
            "Explain all HTML, CSS, JavaScript, and console errors found in this website project step by step clearly.";
          break;
        case "fix":
          directive =
            "Detect and fix all HTML, CSS, and JavaScript bugs across the project. Return complete corrected file contents in updatedFiles.";
          break;
        case "improve_design":
          directive =
            "Upgrade the visual design, responsive mobile/tablet/desktop CSS layout, contrast, typography, and interactive polish across index.html, style.css, and script.js while preserving the site's topic. Return complete updated files in updatedFiles.";
          break;
        case "detect":
        default:
          directive =
            "Detect all syntax, DOM selector, responsiveness, accessibility, and runtime errors across the project files and console logs.";
          break;
      }

      const filesDump = inputFiles
        .map((f) => `--- FILE: ${f.path} (${f.language}) ---\n${f.content}`)
        .join("\n\n");

      const fullPrompt = [
        directive,
        extraError ? `User Reported Error:\n${extraError}` : "",
        consoleLogs.length > 0
          ? `Sandbox Console Logs:\n${consoleLogs.join("\n")}`
          : "",
        filesDump,
      ]
        .filter(Boolean)
        .join("\n\n");

      const jsonText = await callGeminiJsonWithBackoff(
        ai,
        fullPrompt,
        systemInstruction,
        schema
      );
      const parsed = JSON.parse(jsonText) as {
        summary?: string;
        issues?: string[];
        updatedFiles?: Array<{
          path?: string;
          language?: string;
          content?: string;
        }>;
      };

      const summary = parsed.summary?.trim() || "Website analysis complete.";
      const detectedLanguage = detectResponseLanguage(summary, uiLanguage);
      const updatedFiles = Array.isArray(parsed.updatedFiles)
        ? parsed.updatedFiles
            .filter(
              (f) => typeof f?.path === "string" && typeof f?.content === "string"
            )
            .map((f) => {
              const safePath = sanitizeStudioPath(f.path);
              const lower = safePath.toLowerCase();
              return {
                path: safePath,
                language: lower.endsWith(".css")
                  ? "css"
                  : lower.endsWith(".js")
                    ? "javascript"
                    : "html",
                content: f.content ?? "",
              };
            })
        : undefined;

      res.json({
        summary,
        issues: Array.isArray(parsed.issues) ? parsed.issues : [],
        updatedFiles:
          updatedFiles && updatedFiles.length > 0 ? updatedFiles : undefined,
        detectedLanguage,
      });
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post("/api/voice-route", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        transcript?: string;
        language?: LanguageMode;
      };
      const transcript =
        typeof body.transcript === "string" ? body.transcript.trim() : "";
      if (!transcript) {
        res.status(400).json({ error: "Empty voice transcript." });
        return;
      }

      const language: LanguageMode =
        body.language === "en" ||
        body.language === "hi" ||
        body.language === "ne"
          ? body.language
          : "auto";

      const ai = createGeminiClient();
      const systemInstruction = [
        buildSystemInstruction(language),
        "Smart Voice Command Intent Classifier for JASSI AI's 9 features.",
        "Classify the spoken transcript ONLY if it clearly requests one of these app actions; otherwise set actionType='chat_fallback'.",
        "Features & allowed actionType values: voice_listen, voice_stop, voice_speed, internet_search, internet_weather, internet_news, internet_time, device_open_app, device_open_setting, device_set_alarm, reminder_create, reminder_show, reminder_delete_completed, personality_set_language, personality_set_style, offline_toggle, offline_calculate, offline_open_notes, offline_check_connection, doc_analyze, coding_open, coding_generate, coding_find_errors, coding_explain, imagegen_open, imagegen_create, imagegen_save, clarify, chat_fallback.",
      ].join("\n\n");

      const schema = {
        type: "object",
        properties: {
          feature: {
            type: "integer",
            description: "Feature number 1..9 or 0 for chat fallback",
          },
          actionType: { type: "string" },
          targetText: {
            type: "string",
            description:
              "Extracted query, city, appName, coding/image prompt, reminder title, math expression, or language code",
          },
          dueTime: {
            type: "string",
            description: "Extracted time string if reminder or alarm",
          },
          clarification: {
            type: "string",
            description: "Short clarifying question if command is incomplete",
          },
        },
        required: ["feature", "actionType"],
      };

      const jsonText = await callGeminiJsonWithBackoff(
        ai,
        `Classify this spoken command (Hindi/Nepali/English): "${transcript}"`,
        systemInstruction,
        schema,
        2
      );
      const parsed = JSON.parse(jsonText) as {
        feature?: number;
        actionType?: string;
        targetText?: string;
        dueTime?: string;
        clarification?: string;
      };

      res.json({
        feature: typeof parsed.feature === "number" ? parsed.feature : 0,
        actionType: parsed.actionType || "chat_fallback",
        targetText: parsed.targetText || "",
        dueTime: parsed.dueTime || "",
        clarification: parsed.clarification || "",
      });
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post("/api/wellness-analyze", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        text?: string;
        language?: LanguageMode;
        prosodySummary?: string;
        recentMoods?: string[];
        crisisLevel?: "none" | "elevated" | "critical";
      };

      const rawText = typeof body.text === "string" ? body.text.trim() : "";
      if (!rawText) {
        res.status(400).json({ error: "Please share how you are feeling first." });
        return;
      }

      // Defense-in-depth PII scrubbing before sending to Gemini
      const scrubbed = rawText
        .slice(0, 2000)
        .replace(
          /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g,
          "[EMAIL_MASKED]"
        )
        .replace(
          /(?:\+?\d{1,3}[\s-]?)?(?:\(?\d{3}\)?[\s-]?\d{3}[\s-]?\d{4}|\b[6-9]\d{9}\b)/g,
          "[PHONE_MASKED]"
        )
        .replace(
          /\b(?:password|passcode|pin|otp|cvv|secret\s*key|api\s*key)\s*[:=is-]*\s*[^\s,;]+/gi,
          "[SECRET_MASKED]"
        );

      const language: LanguageMode =
        body.language === "en" ||
        body.language === "hi" ||
        body.language === "ne"
          ? body.language
          : "auto";
      const crisisLevel =
        body.crisisLevel === "critical" || body.crisisLevel === "elevated"
          ? body.crisisLevel
          : "none";
      const prosodySummary =
        typeof body.prosodySummary === "string"
          ? body.prosodySummary.slice(0, 240)
          : "";
      const recentMoods = Array.isArray(body.recentMoods)
        ? body.recentMoods
            .filter((m): m is string => typeof m === "string")
            .slice(0, 4)
        : [];

      const ai = createGeminiClient();
      const systemInstruction = [
        buildSystemInstruction(language, [], "friendly"),
        "Smart Emotional Wellness Companion Mode:",
        "1. You are NOT a doctor, therapist, or diagnostic tool. Never diagnose medical conditions.",
        "2. Validate the user's feelings warmly, genuinely, and without toxic positivity or robotic clichés. Keep replies concise (2-4 gentle sentences) suitable for warm TTS playback.",
        "3. Detect emotional nuances across Hindi, Nepali, Hinglish/Roman Hindi, and English (including sarcasm or negation).",
        crisisLevel === "critical"
          ? "4. CRITICAL SAFETY OVERRIDE: The user may be in severe distress. Express deep care, encourage reaching out to a trusted person and immediate crisis helplines (India Tele-MANAS 14416, Nepal 1166, Emergency 112), and offer one calm grounding breath."
          : crisisLevel === "elevated"
            ? "4. ELEVATED DISTRESS: Respond softly, validate the heaviness, suggest one gentle grounding step, and remind them human support and helplines are available."
            : "4. Offer one practical, gentle micro-action (breath, water, short rest, or gratitude note).",
        "5. Return probabilities in textScores summing roughly to 1.0 across: stress, anxious, sad, tired, happy, neutral.",
      ].join("\n");

      const schema = {
        type: "object",
        properties: {
          textScores: {
            type: "object",
            properties: {
              stress: { type: "number" },
              anxious: { type: "number" },
              sad: { type: "number" },
              tired: { type: "number" },
              happy: { type: "number" },
              neutral: { type: "number" },
            },
            required: ["stress", "anxious", "sad", "tired", "happy", "neutral"],
          },
          empathicReply: { type: "string" },
          suggestedAction: { type: "string" },
          detectedLanguage: { type: "string", enum: ["en", "hi", "ne"] },
          voiceRate: { type: "number" },
          voicePitch: { type: "number" },
        },
        required: [
          "textScores",
          "empathicReply",
          "suggestedAction",
          "detectedLanguage",
        ],
      };

      const prompt = [
        `User check-in message (PII-masked): "${scrubbed}"`,
        prosodySummary ? `On-device voice prosody: ${prosodySummary}` : "Mode: Text-only input.",
        recentMoods.length > 0
          ? `Recent moods (newest first): ${recentMoods.join(", ")}`
          : "",
        `Pre-screened crisis risk: ${crisisLevel}`,
      ]
        .filter(Boolean)
        .join("\n");

      const jsonText = await callGeminiJsonWithBackoff(
        ai,
        prompt,
        systemInstruction,
        schema,
        2
      );
      const parsed = JSON.parse(jsonText) as {
        textScores?: Record<string, number>;
        empathicReply?: string;
        suggestedAction?: string;
        detectedLanguage?: "en" | "hi" | "ne";
        voiceRate?: number;
        voicePitch?: number;
      };

      const clamp01 = (v: unknown) =>
        typeof v === "number" && Number.isFinite(v)
          ? Math.max(0, Math.min(1, v))
          : 0.1;

      const rawScores = parsed.textScores ?? {};
      const detectedLang: "en" | "hi" | "ne" =
        parsed.detectedLanguage === "hi" || parsed.detectedLanguage === "ne"
          ? parsed.detectedLanguage
          : detectResponseLanguage(parsed.empathicReply || scrubbed, language);

      res.json({
        textScores: {
          stress: clamp01(rawScores.stress),
          anxious: clamp01(rawScores.anxious),
          sad: clamp01(rawScores.sad),
          tired: clamp01(rawScores.tired),
          happy: clamp01(rawScores.happy),
          neutral: clamp01(rawScores.neutral),
        },
        empathicReply:
          typeof parsed.empathicReply === "string" && parsed.empathicReply.trim()
            ? parsed.empathicReply.trim()
            : "Thank you for sharing how you feel. Take one slow, gentle breath right now.",
        suggestedAction:
          typeof parsed.suggestedAction === "string" &&
          parsed.suggestedAction.trim()
            ? parsed.suggestedAction.trim()
            : "Take a 2-minute mindful breathing pause.",
        detectedLanguage: detectedLang,
        voiceRate:
          typeof parsed.voiceRate === "number"
            ? Math.max(0.8, Math.min(1.12, parsed.voiceRate))
            : 0.94,
        voicePitch:
          typeof parsed.voicePitch === "number"
            ? Math.max(0.92, Math.min(1.16, parsed.voicePitch))
            : 1.04,
      });
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  app.post("/api/vision-analyze", async (req, res) => {
    try {
      const body = (req.body ?? {}) as {
        imageBase64?: string;
        mimeType?: string;
        mode?: "scene" | "ocr" | "expression" | "translate" | "diagram";
        language?: LanguageMode;
        targetTranslateLanguage?: "en" | "hi" | "ne";
        userQuestion?: string;
        qualityWarnings?: string[];
      };

      const imageBase64 =
        typeof body.imageBase64 === "string" ? body.imageBase64.trim() : "";
      if (!imageBase64) {
        res.status(400).json({
          error: "Please capture a camera frame or upload an image first.",
        });
        return;
      }

      const mimeType =
        typeof body.mimeType === "string" && body.mimeType.startsWith("image/")
          ? body.mimeType
          : "image/jpeg";
      const mode =
        body.mode === "ocr" ||
        body.mode === "expression" ||
        body.mode === "translate" ||
        body.mode === "diagram"
          ? body.mode
          : "scene";
      const language: LanguageMode =
        body.language === "en" ||
        body.language === "hi" ||
        body.language === "ne"
          ? body.language
          : "auto";
      const targetLang =
        body.targetTranslateLanguage === "hi" ||
        body.targetTranslateLanguage === "ne" ||
        body.targetTranslateLanguage === "en"
          ? body.targetTranslateLanguage
          : language === "hi" || language === "ne"
            ? language
            : "en";
      const userQuestion =
        typeof body.userQuestion === "string"
          ? body.userQuestion.trim().slice(0, 400)
          : "";
      const qualityWarnings = Array.isArray(body.qualityWarnings)
        ? body.qualityWarnings
            .filter((w): w is string => typeof w === "string")
            .slice(0, 4)
        : [];

      const modeInstructions: Record<string, string> = {
        scene:
          "Scene & Object Recognition: Identify clearly visible objects, setting, lighting, and helpful spatial or safety details concisely.",
        ocr: "Deep OCR Mode (Printed & Handwritten Hindi/Nepali/English): Extract ALL readable text faithfully. Mark blurry or illegible words as [unclear] instead of guessing.",
        expression:
          "Facial Expression Mode (EMOTION ONLY — NEVER IDENTIFY PEOPLE): Describe ONLY general visible mood/expression cues (e.g., smiling, focused, tired, neutral) gently. Never guess names, age, identity, or private attributes. If no face is clear or blurred, state that plainly.",
        translate: `Camera Translator Mode: Read all visible sign, menu, document, or label text and translate it accurately into ${
          targetLang === "hi"
            ? "natural Hindi (Devanagari)"
            : targetLang === "ne"
              ? "natural Nepali (Devanagari)"
              : "clear English"
        }. Keep uncertain words marked as [unclear].`,
        diagram:
          "Diagram & Document Layout Mode: Explain visual structure, labels, arrows, equations, or homework steps clearly and accurately step by step.",
      };

      const ai = createGeminiClient();
      const systemInstruction = [
        buildSystemInstruction(language, [], "friendly"),
        "Visual AI Companion Safety & Epistemic Rules:",
        modeInstructions[mode],
        "1. NEVER identify real people by name or guess identities.",
        "2. NEVER guess illegible, blurry, cut-off, or dark text. Set isUncertain=true and confidence='low' if image quality obscures the answer.",
        "3. Set medicalOrLabelWarning=true if the image shows medicine strips/bottles, prescriptions, allergy warnings, food/chemical labels, or electrical hazard signs — and remind the user to double-check the physical label or consult a qualified doctor/pharmacist.",
        "4. shortVoiceSummary MUST be 1-2 short, natural spoken sentences suitable for female TTS playback.",
        "5. Respond strictly as valid JSON matching the requested schema.",
      ].join("\n");

      const promptParts = [
        `Mode: ${mode}`,
        userQuestion ? `User question: "${userQuestion}"` : "No extra question provided.",
        qualityWarnings.length > 0
          ? `On-device quality warnings: ${qualityWarnings.join("; ")}`
          : "On-device quality check: OK.",
        "Return JSON with keys: shortVoiceSummary (string), detailedText (string), detectedObjects (string[]), confidence ('high'|'medium'|'low'), isUncertain (boolean), medicalOrLabelWarning (boolean), detectedLanguage ('en'|'hi'|'ne').",
      ].join("\n");

      const multimodalInput = [
        {
          type: "image" as const,
          mime_type: mimeType,
          data: imageBase64,
        },
        {
          type: "text" as const,
          text: promptParts,
        },
      ];

      let interaction: Awaited<ReturnType<typeof ai.interactions.create>> | null =
        null;
      let lastErr: unknown;

      for (const model of ["gemini-3.5-flash-lite", "gemini-4-hydrogen"]) {
        for (let attempt = 0; attempt <= 2; attempt++) {
          try {
            const candidate = await withTimeout(
              ai.interactions.create({
                model,
                input: multimodalInput,
                system_instruction: systemInstruction,
                store: false,
              }),
              20000
            );
            if (candidate.output_text?.trim()) {
              interaction = candidate;
              break;
            }
          } catch (err: unknown) {
            lastErr = err;
            const status = (err as { status?: number })?.status;
            if (status === 401 || status === 403) throw err;
            if (attempt < 2 && is503OrTransient(err)) {
              await sleep(500 * Math.pow(2, attempt));
              continue;
            }
            break;
          }
        }
        if (interaction) break;
      }

      if (!interaction?.output_text?.trim()) {
        throw lastErr ?? new Error("Empty Gemini vision response");
      }

      const rawOutput = interaction.output_text.trim();
      let parsed: {
        shortVoiceSummary?: string;
        detailedText?: string;
        detectedObjects?: string[];
        confidence?: "high" | "medium" | "low";
        isUncertain?: boolean;
        medicalOrLabelWarning?: boolean;
        detectedLanguage?: "en" | "hi" | "ne";
      } = {};

      try {
        const cleanedJson = rawOutput
          .replace(/^```(?:json)?\s*/i, "")
          .replace(/\s*```$/i, "")
          .trim();
        parsed = JSON.parse(cleanedJson);
      } catch {
        // Fallback if model returned plain markdown instead of JSON
        parsed = {
          shortVoiceSummary: rawOutput.slice(0, 180),
          detailedText: rawOutput,
          detectedObjects: [],
          confidence: "medium",
          isUncertain: false,
          medicalOrLabelWarning:
            /(tablet|capsule|mg\b|dosage|medicine|prescription|allergy|warning|poison|danger)/i.test(
              rawOutput
            ),
        };
      }

      const shortVoiceSummary =
        typeof parsed.shortVoiceSummary === "string" &&
        parsed.shortVoiceSummary.trim()
          ? parsed.shortVoiceSummary.trim()
          : rawOutput.slice(0, 180);
      const detailedText =
        typeof parsed.detailedText === "string" && parsed.detailedText.trim()
          ? parsed.detailedText.trim()
          : rawOutput;
      const detectedObjects = Array.isArray(parsed.detectedObjects)
        ? parsed.detectedObjects
            .filter((o): o is string => typeof o === "string" && o.trim().length > 0)
            .slice(0, 12)
        : [];
      const confidence: "high" | "medium" | "low" =
        parsed.confidence === "high" || parsed.confidence === "low"
          ? parsed.confidence
          : qualityWarnings.length > 0
            ? "low"
            : "medium";
      const isUncertain = Boolean(
        parsed.isUncertain || confidence === "low" || qualityWarnings.length >= 2
      );
      const medicalOrLabelWarning = Boolean(
        parsed.medicalOrLabelWarning ||
          /(tablet|capsule|mg\b|syrup|dosage|medicine|prescription|pharma|allergen|chemical|acid|high voltage)/i.test(
            `${shortVoiceSummary} ${detailedText}`
          )
      );
      const detectedLanguage: "en" | "hi" | "ne" =
        parsed.detectedLanguage === "hi" || parsed.detectedLanguage === "ne"
          ? parsed.detectedLanguage
          : detectResponseLanguage(detailedText, language);

      res.json({
        shortVoiceSummary,
        detailedText,
        detectedObjects,
        confidence,
        isUncertain,
        medicalOrLabelWarning,
        detectedLanguage,
        mode,
        framePurgedOnServer: true,
      });
    } catch (error: unknown) {
      const friendly = toFriendlyErrorMessage(error);
      res.status(friendly.status).json({ error: friendly.message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, "dist");
    app.use(express.static(distDir));
    app.get("/{*path}", (_req, res) => {
      const indexFile = path.join(distDir, "index.html");
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send("Build output not found.");
      }
    });
  }

  app.listen(port, "0.0.0.0", () => {
    console.log(`JASSI AI server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start JASSI AI server:", err);
  process.exit(1);
});
