import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  AlertTriangle,
  ArrowLeftRight,
  Clock,
  CloudSun,
  Coins,
  Droplets,
  ExternalLink,
  Globe,
  Loader2,
  Newspaper,
  Search,
  Trophy,
  Volume2,
  Wind,
} from "lucide-react";
import type {
  CurrencyResult,
  GroundingSource,
  LanguageMode,
  WeatherResult,
} from "../types";

export type InternetSubTab =
  | "search"
  | "sports"
  | "weather"
  | "currency"
  | "clock";

export interface WebSearchVoiceTrigger {
  id: number;
  type: "weather" | "news" | "sports" | "search" | "currency" | "clock";
  city?: string;
  query?: string;
  topic?: string;
  amount?: number;
  from?: string;
  to?: string;
  zoneLabel?: string;
  timeZone?: string;
}

interface WebSearchModuleProps {
  language: LanguageMode;
  onSpeakResponse: (text: string, lang?: "en" | "hi" | "ne") => void;
  initialSubTab?: InternetSubTab;
  voiceCommandTrigger?: WebSearchVoiceTrigger | null;
}

const CURRENCY_CODES = [
  "USD",
  "INR",
  "NPR",
  "EUR",
  "GBP",
  "JPY",
  "AUD",
  "CAD",
  "AED",
];

const QUICK_CITIES = [
  "Kathmandu",
  "New Delhi",
  "Mumbai",
  "Patna",
  "London",
  "Tokyo",
];

const WORLD_ZONES = [
  { label: "Nepal (Kathmandu)", tz: "Asia/Kathmandu" },
  { label: "India (New Delhi)", tz: "Asia/Kolkata" },
  { label: "UTC Standard", tz: "UTC" },
  { label: "UK (London)", tz: "Europe/London" },
  { label: "USA (New York)", tz: "America/New_York" },
  { label: "Japan (Tokyo)", tz: "Asia/Tokyo" },
];

export function WebSearchModule({
  language,
  onSpeakResponse,
  initialSubTab = "search",
  voiceCommandTrigger = null,
}: WebSearchModuleProps) {
  const [subTab, setSubTab] = useState<InternetSubTab>(initialSubTab);
  const lastTriggerIdRef = useRef<number>(0);

  // Web & News Search State
  const [query, setQuery] = useState<string>("");
  const [reply, setReply] = useState<string>("");
  const [sources, setSources] = useState<GroundingSource[]>([]);
  const [searchFetchedAt, setSearchFetchedAt] = useState<string | null>(null);
  const [searchStaleNotice, setSearchStaleNotice] = useState<string | null>(
    null
  );
  const [detectedLang, setDetectedLang] = useState<"en" | "hi" | "ne">("en");
  const [isSearching, setIsSearching] = useState<boolean>(false);
  const [searchError, setSearchError] = useState<string | null>(null);

  // Weather State
  const [city, setCity] = useState<string>("Kathmandu");
  const [weather, setWeather] = useState<
    (WeatherResult & { staleNotice?: string }) | null
  >(null);
  const [isWeatherLoading, setIsWeatherLoading] = useState<boolean>(false);
  const [weatherError, setWeatherError] = useState<string | null>(null);

  // Currency State
  const [amount, setAmount] = useState<string>("100");
  const [fromCurrency, setFromCurrency] = useState<string>("USD");
  const [toCurrency, setToCurrency] = useState<string>("INR");
  const [currencyData, setCurrencyData] = useState<
    (CurrencyResult & { staleNotice?: string }) | null
  >(null);
  const [isCurrencyLoading, setIsCurrencyLoading] = useState<boolean>(false);
  const [currencyError, setCurrencyError] = useState<string | null>(null);

  // Live News & Sports State
  const [sportsTopic, setSportsTopic] = useState<string>("");
  const [liveFeedSummary, setLiveFeedSummary] = useState<string>("");
  const [liveFeedSources, setLiveFeedSources] = useState<GroundingSource[]>([]);
  const [liveFeedFetchedAt, setLiveFeedFetchedAt] = useState<string | null>(
    null
  );
  const [liveFeedStaleNotice, setLiveFeedStaleNotice] = useState<string | null>(
    null
  );
  const [liveFeedLang, setLiveFeedLang] = useState<"en" | "hi" | "ne">("en");
  const [isLiveFeedLoading, setIsLiveFeedLoading] = useState<boolean>(false);
  const [liveFeedError, setLiveFeedError] = useState<string | null>(null);

  // World Clock tick
  const [now, setNow] = useState<Date>(() => new Date());

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const runSearch = async (searchTerm: string) => {
    const clean = searchTerm.trim();
    if (!clean || isSearching) return;

    setIsSearching(true);
    setSearchError(null);

    try {
      const res = await fetch("/api/search", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query: clean, language }),
      });
      const data = (await res.json()) as {
        reply?: string;
        sources?: GroundingSource[];
        detectedLanguage?: "en" | "hi" | "ne";
        fetchedAt?: string;
        staleNotice?: string;
        error?: string;
      };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || "Web search failed. Please try again.");
      }
      setReply(data.reply);
      setSources(data.sources ?? []);
      setSearchFetchedAt(data.fetchedAt ?? new Date().toISOString());
      setSearchStaleNotice(data.staleNotice ?? null);
      const lang = data.detectedLanguage ?? "en";
      setDetectedLang(lang);
      onSpeakResponse(data.reply, lang);
    } catch (err: unknown) {
      setSearchError(
        err instanceof Error
          ? err.message
          : "Unable to perform web search right now."
      );
    } finally {
      setIsSearching(false);
    }
  };

  const handleSearchSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await runSearch(query);
  };

  const fetchLiveFeed = async (
    category: "news" | "sports",
    topicOverride?: string
  ) => {
    if (isLiveFeedLoading) return;
    const topic = (topicOverride ?? sportsTopic).trim();
    setIsLiveFeedLoading(true);
    setLiveFeedError(null);
    try {
      const res = await fetch(
        `/api/internet/news?category=${category}&topic=${encodeURIComponent(
          topic
        )}&language=${encodeURIComponent(language)}`
      );
      const data = (await res.json()) as {
        summary?: string;
        sources?: GroundingSource[];
        detectedLanguage?: "en" | "hi" | "ne";
        fetchedAt?: string;
        staleNotice?: string;
        error?: string;
      };
      if (!res.ok || !data.summary) {
        throw new Error(data.error || "Unable to fetch live updates right now.");
      }
      setLiveFeedSummary(data.summary);
      setLiveFeedSources(data.sources ?? []);
      setLiveFeedFetchedAt(data.fetchedAt ?? new Date().toISOString());
      setLiveFeedStaleNotice(data.staleNotice ?? null);
      const lang = data.detectedLanguage ?? "en";
      setLiveFeedLang(lang);
      onSpeakResponse(data.summary, lang);
    } catch (err: unknown) {
      setLiveFeedError(
        err instanceof Error
          ? err.message
          : "Failed to fetch live news/sports updates."
      );
    } finally {
      setIsLiveFeedLoading(false);
    }
  };

  const fetchWeather = async (targetCity: string, speakResult = false) => {
    const clean = targetCity.trim();
    if (!clean || isWeatherLoading) return;
    setIsWeatherLoading(true);
    setWeatherError(null);
    try {
      const res = await fetch(
        `/api/internet/weather?city=${encodeURIComponent(clean)}`
      );
      const data = (await res.json()) as WeatherResult & {
        staleNotice?: string;
        error?: string;
      };
      if (!res.ok || typeof data.temperatureC !== "number") {
        throw new Error(data.error || "Weather data unavailable.");
      }
      setWeather(data);
      if (speakResult) {
        onSpeakResponse(
          `Live weather in ${data.location}: ${data.condition}, ${data.temperatureC} degrees Celsius, feels like ${data.feelsLikeC} degrees, humidity ${data.humidity} percent, wind ${data.windKmh} kilometers per hour.`,
          "en"
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "Failed to fetch live weather.";
      setWeatherError(msg);
      if (speakResult) {
        onSpeakResponse(msg, "en");
      }
    } finally {
      setIsWeatherLoading(false);
    }
  };

  const fetchCurrency = async (
    from = fromCurrency,
    to = toCurrency,
    amountOverride?: number,
    speakResult = false
  ) => {
    const num = amountOverride !== undefined ? amountOverride : Number(amount);
    if (!Number.isFinite(num) || num < 0) {
      setCurrencyError("Please enter a valid non-negative amount.");
      return;
    }
    setIsCurrencyLoading(true);
    setCurrencyError(null);
    try {
      const res = await fetch(
        `/api/internet/currency?from=${encodeURIComponent(
          from
        )}&to=${encodeURIComponent(to)}&amount=${encodeURIComponent(
          String(num)
        )}`
      );
      const data = (await res.json()) as CurrencyResult & {
        staleNotice?: string;
        error?: string;
      };
      if (!res.ok || typeof data.converted !== "number") {
        throw new Error(data.error || "Exchange rate unavailable.");
      }
      setCurrencyData(data);
      if (speakResult) {
        onSpeakResponse(
          `${data.amount} ${data.from} equals ${data.converted.toLocaleString()} ${data.to} at a live rate of ${data.rate}.`,
          "en"
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Failed to fetch live exchange rates.";
      setCurrencyError(msg);
      if (speakResult) {
        onSpeakResponse(msg, "en");
      }
    } finally {
      setIsCurrencyLoading(false);
    }
  };

  useEffect(() => {
    if (!voiceCommandTrigger) return;
    if (voiceCommandTrigger.id === lastTriggerIdRef.current) return;
    lastTriggerIdRef.current = voiceCommandTrigger.id;

    if (voiceCommandTrigger.type === "weather") {
      const targetCity = voiceCommandTrigger.city?.trim() || "New Delhi";
      setSubTab("weather");
      setCity(targetCity);
      void fetchWeather(targetCity, true);
    } else if (
      voiceCommandTrigger.type === "news" ||
      voiceCommandTrigger.type === "sports"
    ) {
      setSubTab("sports");
      if (voiceCommandTrigger.topic) setSportsTopic(voiceCommandTrigger.topic);
      void fetchLiveFeed(voiceCommandTrigger.type, voiceCommandTrigger.topic);
    } else if (voiceCommandTrigger.type === "search") {
      setSubTab("search");
      if (voiceCommandTrigger.query) {
        setQuery(voiceCommandTrigger.query);
        void runSearch(voiceCommandTrigger.query);
      } else {
        onSpeakResponse(
          "Real-time web search is open. Tell me what topic to search online, Boss.",
          "en"
        );
      }
    } else if (voiceCommandTrigger.type === "currency") {
      const nextFrom = voiceCommandTrigger.from || "USD";
      const nextTo = voiceCommandTrigger.to || "NPR";
      const nextAmt = voiceCommandTrigger.amount ?? 1;
      setSubTab("currency");
      setFromCurrency(nextFrom);
      setToCurrency(nextTo);
      setAmount(String(nextAmt));
      void fetchCurrency(nextFrom, nextTo, nextAmt, true);
    } else if (voiceCommandTrigger.type === "clock") {
      setSubTab("clock");
      const tz = voiceCommandTrigger.timeZone || "Asia/Kathmandu";
      const label = voiceCommandTrigger.zoneLabel || "Nepal (Kathmandu)";
      try {
        const current = new Date();
        const t = new Intl.DateTimeFormat("en-US", {
          timeZone: tz,
          hour: "numeric",
          minute: "2-digit",
        }).format(current);
        onSpeakResponse(`The current time in ${label} is ${t}.`, "en");
      } catch {
        onSpeakResponse(
          `The local time is ${new Date().toLocaleTimeString([], {
            hour: "numeric",
            minute: "2-digit",
          })}.`,
          "en"
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceCommandTrigger]);

  const formatTimestamp = (iso?: string | null) => {
    if (!iso) return "Unavailable";
    const parsed = new Date(iso);
    if (Number.isNaN(parsed.getTime())) return iso;
    return parsed.toLocaleString();
  };

  return (
    <section
      aria-label="Real-Time Internet Hub"
      className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-cyan-200">
            Real-Time Internet
          </h2>
          <p className="text-xs text-slate-400">
            Live web &amp; news search, sports scores, Open-Meteo weather, currency, and world clock
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5" role="tablist">
          {(
            [
              { id: "search", label: "Web & News", icon: Globe },
              { id: "sports", label: "Sports", icon: Trophy },
              { id: "weather", label: "Weather", icon: CloudSun },
              { id: "currency", label: "Currency", icon: Coins },
              { id: "clock", label: "Date & Time", icon: Clock },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = subTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(item.id)}
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                    : "border-cyan-500/20 bg-[#080d18] text-slate-300 hover:border-cyan-400/50"
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-cyan-300" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* WEB & NEWS TAB */}
      {subTab === "search" && (
        <div className="flex flex-1 flex-col gap-3.5">
          <form onSubmit={handleSearchSubmit} className="flex gap-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search latest news, science, sports, technology, facts…"
              className="min-h-[44px] flex-1 rounded-xl border border-cyan-500/25 bg-[#080d18] px-4 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!query.trim() || isSearching}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              {isSearching ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Search className="h-4 w-4" />
              )}
              <span className="hidden sm:inline">Search</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {[
              "Latest world & technology news today",
              "India and Nepal top news headlines today",
              "Recent space & science discoveries",
            ].map((preset) => (
              <button
                key={preset}
                type="button"
                onClick={() => {
                  setQuery(preset);
                  void runSearch(preset);
                }}
                className="cursor-pointer rounded-lg border border-cyan-500/20 bg-[#080d18] px-2.5 py-1 text-[11px] text-cyan-200 hover:border-cyan-400/50"
              >
                {preset}
              </button>
            ))}
          </div>

          {searchError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
            >
              {searchError}
            </div>
          )}

          {!reply && !isSearching && !searchError && (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-slate-800/80 bg-[#04070e] p-6 text-center">
              <Globe className="h-8 w-8 text-cyan-400/75" />
              <p className="text-sm font-medium text-slate-200">
                Search live news &amp; worldwide information
              </p>
              <p className="max-w-sm text-xs text-slate-400">
                Includes real-time fetch timestamps, verified source URLs, and clear notices if live grounding is unavailable.
              </p>
            </div>
          )}

          {reply && (
            <div className="space-y-3">
              {searchStaleNotice && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>{searchStaleNotice}</span>
                </div>
              )}

              <div className="rounded-xl border border-cyan-500/25 bg-[#080d18] p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-cyan-300">
                      Search Summary
                    </span>
                    {searchFetchedAt && (
                      <span className="ml-2 text-[11px] text-slate-400">
                        Fetched: {formatTimestamp(searchFetchedAt)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSpeakResponse(reply, detectedLang)}
                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-100"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Speak</span>
                  </button>
                </div>
                <div className="prose prose-invert prose-sm max-w-none text-slate-100">
                  <ReactMarkdown>{reply}</ReactMarkdown>
                </div>
              </div>

              {sources.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#04070e] p-4">
                  <p className="mb-2.5 text-xs font-semibold text-cyan-300">
                    Verified Source Links ({sources.length})
                  </p>
                  <div className="space-y-2">
                    {sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[38px] items-center justify-between gap-3 rounded-lg border border-slate-800 bg-[#080d18] px-3 py-2 text-xs text-cyan-200 hover:border-cyan-500/40"
                      >
                        <span className="truncate">
                          {src.title || src.url}
                        </span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* LIVE SPORTS & HEADLINES TAB */}
      {subTab === "sports" && (
        <div className="flex flex-1 flex-col gap-3.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchLiveFeed("sports");
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={sportsTopic}
              onChange={(e) => setSportsTopic(e.target.value)}
              placeholder="Cricket, Football, IPL, Nepal Cricket, Olympics…"
              className="min-h-[44px] flex-1 rounded-xl border border-cyan-500/25 bg-[#080d18] px-4 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={isLiveFeedLoading}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500"
            >
              {isLiveFeedLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Trophy className="h-4 w-4" />
              )}
              <span>Live Sports</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={isLiveFeedLoading}
              onClick={() => void fetchLiveFeed("sports", "Cricket scores and fixtures")}
              className="cursor-pointer rounded-lg border border-cyan-500/25 bg-[#080d18] px-2.5 py-1 text-[11px] text-cyan-200 hover:border-cyan-400"
            >
              Cricket Live
            </button>
            <button
              type="button"
              disabled={isLiveFeedLoading}
              onClick={() => void fetchLiveFeed("sports", "Football Premier League & Champions League")}
              className="cursor-pointer rounded-lg border border-cyan-500/25 bg-[#080d18] px-2.5 py-1 text-[11px] text-cyan-200 hover:border-cyan-400"
            >
              Football Updates
            </button>
            <button
              type="button"
              disabled={isLiveFeedLoading}
              onClick={() => void fetchLiveFeed("news", "Top world and tech headlines")}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-emerald-500/30 bg-emerald-950/20 px-2.5 py-1 text-[11px] text-emerald-200 hover:border-emerald-400"
            >
              <Newspaper className="h-3 w-3" />
              <span>Top World News</span>
            </button>
          </div>

          {liveFeedError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
            >
              {liveFeedError}
            </div>
          )}

          {liveFeedSummary ? (
            <div className="space-y-3">
              {liveFeedStaleNotice && (
                <div className="flex items-start gap-2 rounded-xl border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>{liveFeedStaleNotice}</span>
                </div>
              )}

              <div className="rounded-xl border border-cyan-500/25 bg-[#080d18] p-4">
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-xs font-semibold text-cyan-300">
                      Live Updates Summary
                    </span>
                    {liveFeedFetchedAt && (
                      <span className="ml-2 text-[11px] text-slate-400">
                        Retrieved: {formatTimestamp(liveFeedFetchedAt)}
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => onSpeakResponse(liveFeedSummary, liveFeedLang)}
                    className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-100"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Speak</span>
                  </button>
                </div>
                <div className="prose prose-invert prose-sm max-w-none text-slate-100">
                  <ReactMarkdown>{liveFeedSummary}</ReactMarkdown>
                </div>
              </div>

              {liveFeedSources.length > 0 && (
                <div className="rounded-xl border border-slate-800 bg-[#04070e] p-4">
                  <p className="mb-2 text-xs font-semibold text-cyan-300">
                    Clickable Sources ({liveFeedSources.length})
                  </p>
                  <div className="space-y-1.5">
                    {liveFeedSources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex min-h-[36px] items-center justify-between gap-2 rounded-lg border border-slate-800 bg-[#080d18] px-3 py-1.5 text-xs text-cyan-200 hover:border-cyan-500/40"
                      >
                        <span className="truncate">{src.title || src.url}</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                      </a>
                    ))}
                  </div>
                </div>
              )}
            </div>
          ) : (
            !isLiveFeedLoading && (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-slate-800/80 bg-[#04070e] p-6 text-center">
                <Trophy className="h-8 w-8 text-cyan-400/75" />
                <p className="text-sm font-medium text-slate-200">
                  Live Sports &amp; Breaking News
                </p>
                <p className="max-w-sm text-xs text-slate-400">
                  Tap Live Sports or enter a team, league, or news topic to fetch real-time grounded headlines with clickable source links.
                </p>
              </div>
            )
          )}
        </div>
      )}

      {/* WEATHER TAB */}
      {subTab === "weather" && (
        <div className="flex flex-1 flex-col gap-3.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchWeather(city);
            }}
            className="flex gap-2"
          >
            <input
              type="text"
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Enter city name (e.g., Kathmandu, Delhi, Tokyo)…"
              className="min-h-[44px] flex-1 rounded-xl border border-cyan-500/25 bg-[#080d18] px-4 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!city.trim() || isWeatherLoading}
              className="inline-flex min-h-[44px] cursor-pointer items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500"
            >
              {isWeatherLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CloudSun className="h-4 w-4" />
              )}
              <span>Get Weather</span>
            </button>
          </form>

          <div className="flex flex-wrap gap-1.5">
            {QUICK_CITIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => {
                  setCity(c);
                  void fetchWeather(c);
                }}
                className="cursor-pointer rounded-lg border border-cyan-500/20 bg-[#080d18] px-2.5 py-1 text-[11px] text-cyan-200 hover:border-cyan-400/50"
              >
                {c}
              </button>
            ))}
          </div>

          {weatherError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
            >
              {weatherError}
            </div>
          )}

          {weather ? (
            <div className="space-y-3 rounded-xl border border-cyan-500/25 bg-[#080d18] p-4">
              {weather.isStale && weather.staleNotice && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>{weather.staleNotice}</span>
                </div>
              )}

              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 className="font-display text-base font-semibold text-cyan-100">
                    {weather.location}
                  </h3>
                  <p className="text-xs text-cyan-300">{weather.condition}</p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSpeakResponse(
                      `Live weather in ${weather.location}: ${weather.condition}, ${weather.temperatureC} degrees Celsius, feels like ${weather.feelsLikeC} degrees, humidity ${weather.humidity} percent, wind ${weather.windKmh} kilometers per hour.`,
                      "en"
                    )
                  }
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Speak Weather</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-cyan-500/20 bg-[#050810] p-3">
                  <p className="text-[11px] text-slate-400">Temperature</p>
                  <p className="mt-1 font-display text-xl font-bold text-cyan-200">
                    {weather.temperatureC}°C
                  </p>
                </div>
                <div className="rounded-lg border border-cyan-500/20 bg-[#050810] p-3">
                  <p className="text-[11px] text-slate-400">Feels Like</p>
                  <p className="mt-1 font-display text-xl font-bold text-slate-100">
                    {weather.feelsLikeC}°C
                  </p>
                </div>
                <div className="rounded-lg border border-cyan-500/20 bg-[#050810] p-3">
                  <p className="flex items-center gap-1 text-[11px] text-slate-400">
                    <Droplets className="h-3 w-3 text-cyan-400" />
                    Humidity
                  </p>
                  <p className="mt-1 font-display text-xl font-bold text-slate-100">
                    {weather.humidity}%
                  </p>
                </div>
                <div className="rounded-lg border border-cyan-500/20 bg-[#050810] p-3">
                  <p className="flex items-center gap-1 text-[11px] text-slate-400">
                    <Wind className="h-3 w-3 text-cyan-400" />
                    Wind
                  </p>
                  <p className="mt-1 font-display text-xl font-bold text-slate-100">
                    {weather.windKmh} km/h
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
                <span>
                  Observed: {weather.observedAt} · Fetched:{" "}
                  {formatTimestamp(weather.fetchedAt)}
                </span>
                <a
                  href={weather.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-100"
                >
                  <span>Source: Open-Meteo</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ) : (
            !isWeatherLoading && (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-slate-800/80 bg-[#04070e] p-6 text-center">
                <CloudSun className="h-8 w-8 text-cyan-400/75" />
                <p className="text-sm font-medium text-slate-200">
                  Real-time global weather conditions
                </p>
                <p className="max-w-sm text-xs text-slate-400">
                  Enter any city or pick a quick city above to fetch live Open-Meteo measurements.
                </p>
              </div>
            )
          )}
        </div>
      )}

      {/* CURRENCY TAB */}
      {subTab === "currency" && (
        <div className="flex flex-1 flex-col gap-3.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void fetchCurrency();
            }}
            className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto_auto_auto_auto]"
          >
            <input
              type="number"
              min="0"
              step="any"
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              aria-label="Amount to convert"
              className="min-h-[44px] rounded-xl border border-cyan-500/25 bg-[#080d18] px-3 py-2 text-sm text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
            <select
              value={fromCurrency}
              onChange={(e) => setFromCurrency(e.target.value)}
              aria-label="From currency"
              className="min-h-[44px] rounded-xl border border-cyan-500/25 bg-[#080d18] px-3 py-2 text-sm text-cyan-100 focus:border-cyan-400 focus:outline-none"
            >
              {CURRENCY_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => {
                const nextFrom = toCurrency;
                const nextTo = fromCurrency;
                setFromCurrency(nextFrom);
                setToCurrency(nextTo);
                void fetchCurrency(nextFrom, nextTo);
              }}
              aria-label="Swap currencies"
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center rounded-xl border border-cyan-500/25 bg-[#080d18] px-3 text-cyan-300 hover:border-cyan-400"
            >
              <ArrowLeftRight className="h-4 w-4" />
            </button>
            <select
              value={toCurrency}
              onChange={(e) => setToCurrency(e.target.value)}
              aria-label="To currency"
              className="min-h-[44px] rounded-xl border border-cyan-500/25 bg-[#080d18] px-3 py-2 text-sm text-cyan-100 focus:border-cyan-400 focus:outline-none"
            >
              {CURRENCY_CODES.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
            <button
              type="submit"
              disabled={isCurrencyLoading}
              className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500"
            >
              {isCurrencyLoading ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Coins className="h-4 w-4" />
              )}
              <span>Convert</span>
            </button>
          </form>

          {currencyError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
            >
              {currencyError}
            </div>
          )}

          {currencyData ? (
            <div className="space-y-3 rounded-xl border border-cyan-500/25 bg-[#080d18] p-4">
              {currencyData.isStale && currencyData.staleNotice && (
                <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
                  <span>{currencyData.staleNotice}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-slate-400">
                    {currencyData.amount} {currencyData.from} =
                  </p>
                  <p className="font-display text-2xl font-bold text-cyan-200">
                    {currencyData.converted.toLocaleString()} {currencyData.to}
                  </p>
                  <p className="mt-1 text-xs text-cyan-300/90">
                    1 {currencyData.from} = {currencyData.rate} {currencyData.to}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    onSpeakResponse(
                      `${currencyData.amount} ${currencyData.from} equals ${currencyData.converted} ${currencyData.to} at a live rate of ${currencyData.rate}.`,
                      "en"
                    )
                  }
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Speak Rate</span>
                </button>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 pt-3 text-[11px] text-slate-400">
                <span>
                  Rate Updated: {currencyData.updatedAtUtc} · Fetched:{" "}
                  {formatTimestamp(currencyData.fetchedAt)}
                </span>
                <a
                  href={currencyData.sourceUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-cyan-300 hover:text-cyan-100"
                >
                  <span>Source: ExchangeRate-API</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>
            </div>
          ) : (
            !isCurrencyLoading && (
              <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-slate-800/80 bg-[#04070e] p-6 text-center">
                <Coins className="h-8 w-8 text-cyan-400/75" />
                <p className="text-sm font-medium text-slate-200">
                  Live Currency Conversion
                </p>
                <p className="max-w-sm text-xs text-slate-400">
                  Convert INR, NPR, USD, EUR, GBP, and more with live exchange rate timestamps and source links.
                </p>
              </div>
            )
          )}
        </div>
      )}

      {/* WORLD DATE & TIME TAB */}
      {subTab === "clock" && (
        <div className="flex flex-1 flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/25 bg-[#080d18] p-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
                Local System Date &amp; Time
              </p>
              <p className="mt-1 font-display text-2xl font-bold text-slate-100">
                {now.toLocaleTimeString([], {
                  hour: "2-digit",
                  minute: "2-digit",
                  second: "2-digit",
                })}
              </p>
              <p className="text-xs text-slate-400">
                {now.toLocaleDateString([], {
                  weekday: "long",
                  year: "numeric",
                  month: "long",
                  day: "numeric",
                })}
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                onSpeakResponse(
                  `Today is ${now.toLocaleDateString("en-US", {
                    weekday: "long",
                    month: "long",
                    day: "numeric",
                    year: "numeric",
                  })}, and the current time is ${now.toLocaleTimeString(
                    "en-US",
                    { hour: "numeric", minute: "2-digit" }
                  )}.`,
                  "en"
                )
              }
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Speak Date &amp; Time</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {WORLD_ZONES.map((z) => {
              const formattedTime = new Intl.DateTimeFormat("en-US", {
                timeZone: z.tz,
                hour: "2-digit",
                minute: "2-digit",
                second: "2-digit",
              }).format(now);
              const formattedDate = new Intl.DateTimeFormat("en-US", {
                timeZone: z.tz,
                weekday: "short",
                month: "short",
                day: "numeric",
              }).format(now);

              return (
                <div
                  key={z.tz}
                  className="rounded-xl border border-cyan-500/20 bg-[#04070e] p-3"
                >
                  <p className="text-xs font-medium text-cyan-300">{z.label}</p>
                  <p className="mt-1 font-display text-lg font-semibold text-slate-100">
                    {formattedTime}
                  </p>
                  <p className="text-[11px] text-slate-400">{formattedDate}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
}
