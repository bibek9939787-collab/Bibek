import { useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  AlertTriangle,
  Cpu,
  Send,
  Volume2,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { LanguageMode, NoteItem, ReminderItem } from "../types";
import { runOfflineAssistant } from "../utils/offlineAiEngine";

interface OfflineAiModuleProps {
  language: LanguageMode;
  browserOnline: boolean;
  manualOfflineMode: boolean;
  onToggleManualOffline: (val: boolean) => void;
  notes: NoteItem[];
  reminders: ReminderItem[];
  onCreateOfflineNote: (title: string, content: string) => void;
  onCreateOfflineReminder: (title: string, dueTime: string) => void;
  onSpeakResponse: (text: string, lang?: "en" | "hi" | "ne") => void;
}

const SAMPLE_OFFLINE_COMMANDS = [
  "25 * 14 + 90",
  "15% of 800",
  "32 C to F",
  "What time is it?",
  "Who created you?",
  "add note Revise Chapter 5 Science offline",
  "remind me to Submit math homework",
  "What is today's live weather?",
];

export function OfflineAiModule({
  language,
  browserOnline,
  manualOfflineMode,
  onToggleManualOffline,
  notes,
  reminders,
  onCreateOfflineNote,
  onCreateOfflineReminder,
  onSpeakResponse,
}: OfflineAiModuleProps) {
  const [query, setQuery] = useState("");
  const [lastResult, setLastResult] = useState<{
    prompt: string;
    reply: string;
    requiresOnline?: boolean;
    lang: "en" | "hi" | "ne";
  } | null>(null);

  const isEffectiveOffline = !browserOnline || manualOfflineMode;

  const executeOfflineQuery = (text: string) => {
    const clean = text.trim();
    if (!clean) return;

    const outcome = runOfflineAssistant({
      query: clean,
      language,
      notes,
      reminders,
    });

    if (outcome.createdNote) {
      onCreateOfflineNote(outcome.createdNote.title, outcome.createdNote.content);
    }
    if (outcome.createdReminder) {
      onCreateOfflineReminder(
        outcome.createdReminder.title,
        outcome.createdReminder.dueTime
      );
    }

    setLastResult({
      prompt: clean,
      reply: outcome.reply,
      requiresOnline: outcome.requiresOnline,
      lang: outcome.detectedLanguage,
    });
    onSpeakResponse(outcome.reply, outcome.detectedLanguage);
  };

  return (
    <section
      aria-label="Offline AI Mode"
      className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-500/15 pb-3">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/10 text-cyan-300">
            <Cpu className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-cyan-200">
              Offline AI Mode
            </h2>
            <p className="text-xs text-slate-400">
              Local command engine for math, time, notes &amp; reminders — never fakes online data
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold ${
              isEffectiveOffline
                ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                : "border-emerald-400/45 bg-emerald-500/15 text-emerald-200"
            }`}
          >
            {isEffectiveOffline ? (
              <WifiOff className="h-3.5 w-3.5" />
            ) : (
              <Wifi className="h-3.5 w-3.5" />
            )}
            <span>{isEffectiveOffline ? "OFFLINE" : "ONLINE"}</span>
          </span>

          <button
            type="button"
            onClick={() => onToggleManualOffline(!manualOfflineMode)}
            className={`cursor-pointer rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
              manualOfflineMode
                ? "border-amber-400 bg-amber-500/20 text-amber-100"
                : "border-cyan-400/40 bg-[#080d18] text-cyan-200 hover:border-cyan-300"
            }`}
          >
            {manualOfflineMode ? "Disable Offline Test" : "Force Offline Mode"}
          </button>
        </div>
      </div>

      {!browserOnline && (
        <div className="flex items-center gap-2 rounded-xl border border-amber-500/40 bg-amber-950/30 px-3.5 py-2.5 text-xs text-amber-200">
          <WifiOff className="h-4 w-4 shrink-0 text-amber-300" />
          <span>
            Internet connection lost. JASSI AI automatically switched Chat &amp; Voice responses to local Offline AI Mode.
          </span>
        </div>
      )}

      <form
        onSubmit={(e) => {
          e.preventDefault();
          executeOfflineQuery(query);
          setQuery("");
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Try offline math (25*14), 'add note ...', 'remind me to ...', 'show notes'…"
          className="min-h-[44px] flex-1 rounded-xl border border-cyan-500/25 bg-[#080d18] px-4 text-sm text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!query.trim()}
          className="inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-400 px-4 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500"
        >
          <Send className="h-4 w-4" />
          <span>Run Local</span>
        </button>
      </form>

      <div className="space-y-1.5">
        <p className="text-[11px] font-medium text-slate-400">
          Quick Offline Command Tests:
        </p>
        <div className="flex flex-wrap gap-1.5">
          {SAMPLE_OFFLINE_COMMANDS.map((cmd) => (
            <button
              key={cmd}
              type="button"
              onClick={() => executeOfflineQuery(cmd)}
              className="cursor-pointer rounded-lg border border-cyan-500/25 bg-[#080d18] px-2.5 py-1 text-[11px] text-cyan-200 hover:border-cyan-400/60"
            >
              {cmd}
            </button>
          ))}
        </div>
      </div>

      {lastResult && (
        <div className="space-y-2 rounded-xl border border-cyan-500/25 bg-[#080d18] p-4">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-cyan-300">
              Local Engine Output · &ldquo;{lastResult.prompt}&rdquo;
            </span>
            <button
              type="button"
              onClick={() => onSpeakResponse(lastResult.reply, lastResult.lang)}
              className="inline-flex cursor-pointer items-center gap-1 text-xs text-cyan-300 hover:text-cyan-100"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Speak</span>
            </button>
          </div>

          {lastResult.requiresOnline && (
            <div className="flex items-center gap-2 rounded-lg border border-amber-500/40 bg-amber-950/30 px-3 py-2 text-xs text-amber-200">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-300" />
              <span>Honesty Guardrail: Online data cannot be retrieved offline.</span>
            </div>
          )}

          <div className="prose prose-invert prose-sm max-w-none text-slate-100">
            <ReactMarkdown>{lastResult.reply}</ReactMarkdown>
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-800 bg-[#04070e] p-3.5 text-xs text-slate-300">
        <p className="font-semibold text-cyan-200">
          On-Device AI Model Architecture
        </p>
        <p className="mt-1 leading-relaxed text-slate-400">
          • <strong>Web App:</strong> Runs deterministic local math, unit conversions, time/date, notes &amp; reminders offline without external APIs.
          <br />• <strong>Native Android:</strong> Uses <code className="text-cyan-300">OfflineAssistantEngine.kt</code> with <code className="text-cyan-300">ConnectivityManager</code> detection, plus optional MediaPipe LLM Inference (<code className="text-cyan-300">gemma-2b-it-cpu-int4.bin</code>) setup documented in <code className="text-cyan-300">android/README.md</code>.
        </p>
      </div>
    </section>
  );
}
