import { useMemo, useState } from "react";
import {
  AppWindow,
  Bell,
  Brain,
  Calculator,
  CalendarDays,
  Check,
  CloudSun,
  Code2,
  Coins,
  Download,
  Globe,
  Image as ImageIcon,
  Layers,
  Loader2,
  Play,
  Plus,
  Settings,
  StickyNote,
  Trash2,
  Volume2,
  Zap,
} from "lucide-react";
import type {
  AutomationRoutine,
  CalendarEventItem,
  LanguageMode,
  ReminderItem,
  WorkspaceTab,
} from "../types";
import type { InternetSubTab } from "./WebSearchModule";

interface AssistantHubModuleProps {
  language: LanguageMode;
  calendarEvents: CalendarEventItem[];
  onUpdateCalendarEvents: (events: CalendarEventItem[]) => void;
  routines: AutomationRoutine[];
  onUpdateRoutines: (routines: AutomationRoutine[]) => void;
  reminders: ReminderItem[];
  onLaunchWorkspace: (tab: WorkspaceTab, internetSubTab?: InternetSubTab) => void;
  onSpeakResponse: (text: string, lang?: "en" | "hi" | "ne") => void;
}

type AssistantSubTab = "calendar" | "launcher" | "automation";

export function AssistantHubModule({
  language,
  calendarEvents,
  onUpdateCalendarEvents,
  routines,
  onUpdateRoutines,
  reminders,
  onLaunchWorkspace,
  onSpeakResponse,
}: AssistantHubModuleProps) {
  const [subTab, setSubTab] = useState<AssistantSubTab>("calendar");

  // Calendar Form State
  const todayIso = new Date().toISOString().slice(0, 10);
  const [eventTitle, setEventTitle] = useState("");
  const [eventDate, setEventDate] = useState(todayIso);
  const [eventTime, setEventTime] = useState("09:00");
  const [eventNotes, setEventNotes] = useState("");
  const [confirmDeleteEventId, setConfirmDeleteEventId] = useState<
    string | null
  >(null);

  // Automation State
  const [weatherCity, setWeatherCity] = useState("Kathmandu");
  const [pendingRoutine, setPendingRoutine] =
    useState<AutomationRoutine | null>(null);
  const [isRunningRoutine, setIsRunningRoutine] = useState(false);
  const [routineOutput, setRoutineOutput] = useState<string | null>(null);
  const [routineError, setRoutineError] = useState<string | null>(null);

  // Custom Routine Creator
  const [customName, setCustomName] = useState("");
  const [customDescription, setCustomDescription] = useState("");
  const [customQuery, setCustomQuery] = useState("");

  const sortedEvents = useMemo(() => {
    return [...calendarEvents].sort((a, b) =>
      `${a.date}T${a.time}`.localeCompare(`${b.date}T${b.time}`)
    );
  }, [calendarEvents]);

  const handleAddEvent = (e: React.FormEvent) => {
    e.preventDefault();
    const title = eventTitle.trim();
    if (!title || !eventDate) return;
    const item: CalendarEventItem = {
      id: `cal-${Date.now()}`,
      title,
      date: eventDate,
      time: eventTime || "09:00",
      notes: eventNotes.trim() || undefined,
    };
    onUpdateCalendarEvents([item, ...calendarEvents]);
    setEventTitle("");
    setEventNotes("");
  };

  const handleExportIcs = () => {
    if (sortedEvents.length === 0) return;
    const lines = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//JASSI AI//Personal Assistant//EN",
    ];
    for (const ev of sortedEvents) {
      const compactDate = ev.date.replace(/-/g, "");
      const compactTime = (ev.time || "09:00").replace(":", "") + "00";
      lines.push("BEGIN:VEVENT");
      lines.push(`UID:${ev.id}@jassi-ai.local`);
      lines.push(`DTSTART:${compactDate}T${compactTime}`);
      lines.push(`SUMMARY:${ev.title.replace(/\n/g, " ")}`);
      if (ev.notes) {
        lines.push(`DESCRIPTION:${ev.notes.replace(/\n/g, " ")}`);
      }
      lines.push("END:VEVENT");
    }
    lines.push("END:VCALENDAR");

    const blob = new Blob([lines.join("\r\n")], {
      type: "text/calendar;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "jassi-schedule.ics";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleSpeakTodaySchedule = () => {
    const todays = sortedEvents.filter((e) => e.date === todayIso);
    const pendingRem = reminders.filter((r) => !r.completed);
    if (todays.length === 0 && pendingRem.length === 0) {
      onSpeakResponse(
        "You have no calendar events or pending reminders scheduled for today, Boss.",
        "en"
      );
      return;
    }
    const parts: string[] = [];
    if (todays.length > 0) {
      parts.push(
        `Today's calendar has ${todays.length} event${
          todays.length > 1 ? "s" : ""
        }: ${todays.map((e) => `${e.title} at ${e.time}`).join(", ")}.`
      );
    }
    if (pendingRem.length > 0) {
      parts.push(
        `Pending reminders: ${pendingRem.map((r) => r.title).join(", ")}.`
      );
    }
    onSpeakResponse(parts.join(" "), "en");
  };

  const executeConfirmedRoutine = async (routine: AutomationRoutine) => {
    setPendingRoutine(null);
    setIsRunningRoutine(true);
    setRoutineError(null);
    setRoutineOutput(null);

    try {
      if (routine.id === "routine-morning-briefing") {
        const res = await fetch(
          `/api/internet/weather?city=${encodeURIComponent(
            weatherCity.trim() || "Kathmandu"
          )}`
        );
        const weatherJson = (await res.json()) as {
          location?: string;
          temperatureC?: number;
          condition?: string;
          error?: string;
        };
        const todaysEvents = sortedEvents.filter((e) => e.date === todayIso);
        const pendingRem = reminders.filter((r) => !r.completed);

        const weatherLine =
          res.ok && typeof weatherJson.temperatureC === "number"
            ? `Live weather in ${weatherJson.location}: ${weatherJson.condition}, ${weatherJson.temperatureC}°C.`
            : `Weather unavailable (${weatherJson.error || "network error"}).`;

        const calLine =
          todaysEvents.length > 0
            ? `Today's schedule: ${todaysEvents
                .map((e) => `${e.time} ${e.title}`)
                .join("; ")}.`
            : "No calendar events today.";

        const remLine =
          pendingRem.length > 0
            ? `Pending reminders (${pendingRem.length}): ${pendingRem
                .map((r) => r.title)
                .join(", ")}.`
            : "Zero pending reminders.";

        const summary = `${weatherLine} ${calLine} ${remLine}`;
        setRoutineOutput(summary);
        onSpeakResponse(summary, "en");
      } else if (routine.id === "routine-news-digest") {
        const res = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            query: "Top verified global technology and science news today",
            language,
          }),
        });
        const data = (await res.json()) as {
          reply?: string;
          detectedLanguage?: "en" | "hi" | "ne";
          error?: string;
        };
        if (!res.ok || !data.reply) {
          throw new Error(data.error || "News digest failed.");
        }
        setRoutineOutput(data.reply);
        onSpeakResponse(data.reply, data.detectedLanguage || "en");
      } else if (routine.id === "routine-study-kickoff") {
        const pendingRem = reminders.filter((r) => !r.completed);
        const summary = `Study Focus Kickoff ready. You have ${pendingRem.length} pending reminder(s). Launching Notes workspace.`;
        setRoutineOutput(summary);
        onSpeakResponse(summary, "en");
        onLaunchWorkspace("notes");
      } else {
        // Custom user routine using live Gemini /api/search or /api/chat
        const promptText =
          routine.steps[0] || routine.description || routine.name;
        const res = await fetch("/api/search", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query: promptText, language }),
        });
        const data = (await res.json()) as {
          reply?: string;
          detectedLanguage?: "en" | "hi" | "ne";
          error?: string;
        };
        if (!res.ok || !data.reply) {
          throw new Error(data.error || "Routine execution failed.");
        }
        setRoutineOutput(data.reply);
        onSpeakResponse(data.reply, data.detectedLanguage || "en");
      }
    } catch (err: unknown) {
      setRoutineError(
        err instanceof Error ? err.message : "Routine failed to execute."
      );
    } finally {
      setIsRunningRoutine(false);
    }
  };

  const handleAddCustomRoutine = (e: React.FormEvent) => {
    e.preventDefault();
    const name = customName.trim();
    const query = customQuery.trim();
    if (!name || !query) return;
    const item: AutomationRoutine = {
      id: `routine-custom-${Date.now()}`,
      name,
      description: customDescription.trim() || `Runs live query: ${query}`,
      steps: [query],
      requiresConfirmation: true,
    };
    onUpdateRoutines([...routines, item]);
    setCustomName("");
    setCustomDescription("");
    setCustomQuery("");
  };

  const launcherItems: Array<{
    title: string;
    subtitle: string;
    icon: typeof Layers;
    action: () => void;
  }> = [
    {
      title: "WEBSITE STUDIO",
      subtitle: "AI website builder & ZIP export",
      icon: Layers,
      action: () => onLaunchWorkspace("website"),
    },
    {
      title: "AI Coding Studio",
      subtitle: "10+ languages & live sandbox",
      icon: Code2,
      action: () => onLaunchWorkspace("coding"),
    },
    {
      title: "Live Weather",
      subtitle: "Open-Meteo real-time forecast",
      icon: CloudSun,
      action: () => onLaunchWorkspace("search", "weather"),
    },
    {
      title: "Currency Exchange",
      subtitle: "Live INR / NPR / USD rates",
      icon: Coins,
      action: () => onLaunchWorkspace("search", "currency"),
    },
    {
      title: "Web & News Search",
      subtitle: "Verified Google Search citations",
      icon: Globe,
      action: () => onLaunchWorkspace("search", "search"),
    },
    {
      title: "AI Memory Vault",
      subtitle: "User-approved context manager",
      icon: Brain,
      action: () => onLaunchWorkspace("memory"),
    },
    {
      title: "Notes",
      subtitle: "Quick study & project notes",
      icon: StickyNote,
      action: () => onLaunchWorkspace("notes"),
    },
    {
      title: "Reminders",
      subtitle: "Task checklist & alerts",
      icon: Bell,
      action: () => onLaunchWorkspace("reminders"),
    },
    {
      title: "Calculator",
      subtitle: "Scientific & quick math",
      icon: Calculator,
      action: () => onLaunchWorkspace("calculator"),
    },
    {
      title: "Image Vision",
      subtitle: "Analyze photos & diagrams",
      icon: ImageIcon,
      action: () => onLaunchWorkspace("image"),
    },
    {
      title: "Voice Settings",
      subtitle: "Female TTS speed, pitch & language",
      icon: Settings,
      action: () => onLaunchWorkspace("settings"),
    },
  ];

  return (
    <section
      aria-label="Personal Assistant Hub"
      className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-cyan-200">
            Personal Assistant Hub
          </h2>
          <p className="text-xs text-slate-400">
            Calendar &amp; .ics export, instant app launcher, and user-confirmed automation
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist">
          {(
            [
              { id: "calendar", label: "Calendar", icon: CalendarDays },
              { id: "launcher", label: "App Launcher", icon: AppWindow },
              { id: "automation", label: "Automation", icon: Zap },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSubTab(t.id)}
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                  active
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                    : "border-cyan-500/20 bg-[#080d18] text-slate-300 hover:border-cyan-400/50"
                }`}
              >
                <Icon className="h-3.5 w-3.5 text-cyan-300" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* CALENDAR TAB */}
      {subTab === "calendar" && (
        <div className="flex flex-1 flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-cyan-300">
              {sortedEvents.length} scheduled event
              {sortedEvents.length === 1 ? "" : "s"}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleSpeakTodaySchedule}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-1 text-xs font-medium text-cyan-200 hover:bg-cyan-500/20"
              >
                <Volume2 className="h-3.5 w-3.5" />
                <span>Speak Today&apos;s Schedule</span>
              </button>
              <button
                type="button"
                disabled={sortedEvents.length === 0}
                onClick={handleExportIcs}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-500/30 bg-[#080d18] px-3 py-1 text-xs font-medium text-cyan-200 hover:border-cyan-400 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export .ics Calendar</span>
              </button>
            </div>
          </div>

          <form
            onSubmit={handleAddEvent}
            className="grid grid-cols-1 gap-2 rounded-xl border border-cyan-500/20 bg-[#04070e] p-3 sm:grid-cols-[1.5fr_1fr_0.8fr_1fr_auto]"
          >
            <input
              type="text"
              value={eventTitle}
              onChange={(e) => setEventTitle(e.target.value)}
              placeholder="Event title (e.g., Science Class, Team Sync)…"
              className="min-h-[40px] rounded-lg border border-cyan-500/25 bg-[#080d18] px-3 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
            />
            <input
              type="date"
              value={eventDate}
              onChange={(e) => setEventDate(e.target.value)}
              className="min-h-[40px] rounded-lg border border-cyan-500/25 bg-[#080d18] px-3 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
            <input
              type="time"
              value={eventTime}
              onChange={(e) => setEventTime(e.target.value)}
              className="min-h-[40px] rounded-lg border border-cyan-500/25 bg-[#080d18] px-3 text-xs text-slate-100 focus:border-cyan-400 focus:outline-none"
            />
            <input
              type="text"
              value={eventNotes}
              onChange={(e) => setEventNotes(e.target.value)}
              placeholder="Optional notes…"
              className="min-h-[40px] rounded-lg border border-cyan-500/25 bg-[#080d18] px-3 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!eventTitle.trim()}
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add</span>
            </button>
          </form>

          {sortedEvents.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-slate-800/80 bg-[#04070e] p-6 text-center">
              <CalendarDays className="h-8 w-8 text-cyan-400/70" />
              <p className="text-sm font-medium text-slate-200">
                No calendar events scheduled yet
              </p>
              <p className="max-w-sm text-xs text-slate-400">
                Add events above and export them anytime as a standard .ics calendar file.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {sortedEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="rounded-xl border border-cyan-500/20 bg-[#080d18] p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-medium text-sm text-slate-100">
                          {ev.title}
                        </span>
                        {ev.date === todayIso && (
                          <span className="rounded bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                            TODAY
                          </span>
                        )}
                      </div>
                      <p className="mt-0.5 text-xs text-cyan-300/90">
                        {ev.date} at {ev.time}
                      </p>
                      {ev.notes && (
                        <p className="mt-1 text-xs text-slate-400">{ev.notes}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteEventId(ev.id)}
                      aria-label={`Delete ${ev.title}`}
                      className="cursor-pointer rounded p-1.5 text-slate-400 hover:text-rose-300"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>

                  {confirmDeleteEventId === ev.id && (
                    <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
                      <span>Delete &quot;{ev.title}&quot;?</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateCalendarEvents(
                              calendarEvents.filter((item) => item.id !== ev.id)
                            );
                            setConfirmDeleteEventId(null);
                          }}
                          className="cursor-pointer rounded bg-rose-500 px-2.5 py-1 font-semibold text-white"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteEventId(null)}
                          className="cursor-pointer rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-300"
                        >
                          Cancel
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* APP LAUNCHER TAB */}
      {subTab === "launcher" && (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {launcherItems.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.title}
                type="button"
                onClick={item.action}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-cyan-500/20 bg-[#080d18] p-3 text-left transition-all hover:border-cyan-400/60 hover:bg-cyan-500/10"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-500/30 bg-[#050810] text-cyan-300">
                  <Icon className="h-5 w-5" />
                </div>
                <div className="min-w-0">
                  <p className="truncate font-display text-xs font-semibold tracking-wide text-cyan-100">
                    {item.title}
                  </p>
                  <p className="truncate text-[11px] text-slate-400">
                    {item.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* USER-CONTROLLED AUTOMATION TAB */}
      {subTab === "automation" && (
        <div className="flex flex-1 flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-cyan-500/20 bg-[#04070e] px-3.5 py-2.5 text-xs">
            <span className="text-slate-300">
              Morning Briefing Weather City:
            </span>
            <input
              type="text"
              value={weatherCity}
              onChange={(e) => setWeatherCity(e.target.value)}
              className="min-h-[34px] rounded-lg border border-cyan-500/25 bg-[#080d18] px-3 text-xs text-cyan-100 focus:border-cyan-400 focus:outline-none"
            />
          </div>

          {pendingRoutine && (
            <div
              role="dialog"
              aria-label="Confirm automation routine"
              className="rounded-xl border border-cyan-400/60 bg-cyan-950/30 p-3.5"
            >
              <p className="text-xs font-semibold text-cyan-200">
                Confirm Routine Execution: {pendingRoutine.name}
              </p>
              <ul className="mt-1.5 list-disc space-y-0.5 pl-4 text-[11px] text-slate-200">
                {pendingRoutine.steps.map((step, idx) => (
                  <li key={idx}>{step}</li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => void executeConfirmedRoutine(pendingRoutine)}
                  className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-300"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Confirm &amp; Run</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingRoutine(null)}
                  className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-300"
                >
                  Cancel
                </button>
              </div>
            </div>
          )}

          {routineError && (
            <div
              role="alert"
              className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
            >
              {routineError}
            </div>
          )}

          {routineOutput && (
            <div className="rounded-xl border border-cyan-500/30 bg-[#080d18] p-3.5">
              <div className="mb-1.5 flex items-center justify-between">
                <span className="text-xs font-semibold text-cyan-300">
                  Latest Routine Result
                </span>
                <button
                  type="button"
                  onClick={() => onSpeakResponse(routineOutput, "en")}
                  className="inline-flex cursor-pointer items-center gap-1 text-xs text-cyan-300 hover:text-cyan-100"
                >
                  <Volume2 className="h-3.5 w-3.5" />
                  <span>Speak</span>
                </button>
              </div>
              <p className="text-xs leading-relaxed text-slate-100">
                {routineOutput}
              </p>
            </div>
          )}

          <div className="space-y-2.5">
            {routines.map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-cyan-500/20 bg-[#080d18] p-3.5"
              >
                <div className="min-w-0 flex-1">
                  <p className="font-display text-sm font-semibold text-cyan-100">
                    {r.name}
                  </p>
                  <p className="text-xs text-slate-400">{r.description}</p>
                </div>
                <button
                  type="button"
                  disabled={isRunningRoutine}
                  onClick={() => setPendingRoutine(r)}
                  className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/50 bg-cyan-500/15 px-3 py-1.5 text-xs font-semibold text-cyan-100 hover:bg-cyan-500/25 disabled:opacity-50"
                >
                  {isRunningRoutine ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Play className="h-3.5 w-3.5" />
                  )}
                  <span>Run Routine</span>
                </button>
              </div>
            ))}
          </div>

          <form
            onSubmit={handleAddCustomRoutine}
            className="grid grid-cols-1 gap-2 rounded-xl border border-cyan-500/20 bg-[#04070e] p-3 sm:grid-cols-[1fr_1fr_1.3fr_auto]"
          >
            <input
              type="text"
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              placeholder="New routine name…"
              className="min-h-[38px] rounded-lg border border-cyan-500/25 bg-[#080d18] px-3 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
            />
            <input
              type="text"
              value={customDescription}
              onChange={(e) => setCustomDescription(e.target.value)}
              placeholder="Short description…"
              className="min-h-[38px] rounded-lg border border-cyan-500/25 bg-[#080d18] px-3 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
            />
            <input
              type="text"
              value={customQuery}
              onChange={(e) => setCustomQuery(e.target.value)}
              placeholder="Live query to run when confirmed…"
              className="min-h-[38px] rounded-lg border border-cyan-500/25 bg-[#080d18] px-3 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
            />
            <button
              type="submit"
              disabled={!customName.trim() || !customQuery.trim()}
              className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-lg bg-cyan-400 px-3 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Routine</span>
            </button>
          </form>
        </div>
      )}
    </section>
  );
}
