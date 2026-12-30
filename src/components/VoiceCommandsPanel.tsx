import { Ear, Mic, Pause, Play, ShieldCheck, Square, Volume2, VolumeX } from "lucide-react";
import { LANGUAGE_OPTIONS, type LanguageMode } from "../types";

interface VoiceCommandsPanelProps {
  isMicActive: boolean;
  isPaused: boolean;
  isLoading: boolean;
  wakeModeEnabled: boolean;
  isMuted: boolean;
  micPermission: "granted" | "prompt" | "denied" | "unknown";
  lastActionLabel?: string;
  hotkeyLabel?: string;
  language: LanguageMode;
  onToggleListening: () => void;
  onTogglePause: () => void;
  onStopListening: () => void;
  onToggleWakeMode: () => void;
  onToggleMute: () => void;
  onChangeLanguage: (lang: LanguageMode) => void;
  onRunCommand: (command: string) => void;
}

const VOICE_COMMANDS = [
  "Jassi, aaj ka weather batao.",
  "Jassi, 250 plus 350 calculate karo.",
  "Remind me to study at 6 PM.",
  "Create a beautiful nature image.",
];

export function VoiceCommandsPanel({
  isMicActive,
  isPaused,
  isLoading,
  wakeModeEnabled,
  isMuted,
  micPermission,
  lastActionLabel,
  hotkeyLabel,
  language,
  onToggleListening,
  onTogglePause,
  onStopListening,
  onToggleWakeMode,
  onToggleMute,
  onChangeLanguage,
  onRunCommand,
}: VoiceCommandsPanelProps) {
  const permText =
    micPermission === "granted"
      ? "Mic Permitted"
      : micPermission === "denied"
        ? "Mic Blocked"
        : micPermission === "prompt"
          ? "Tap to Allow Mic"
          : "Mic Ready";

  return (
    <section
      aria-label="Voice Commands"
      className="flex h-full flex-col justify-between gap-2 rounded-xl border border-cyan-400/35 bg-black/95 p-3 shadow-[0_0_24px_rgba(34,211,238,0.08)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h2 className="font-display text-xs font-semibold tracking-[0.18em] text-cyan-300 uppercase">
              Voice Control
            </h2>
            <span
              className={`inline-flex items-center gap-1 text-[10px] font-medium ${
                micPermission === "denied" ? "text-rose-300" : "text-cyan-200/80"
              }`}
            >
              <ShieldCheck className="h-3 w-3" />
              {permText}
            </span>
            {hotkeyLabel && (
              <span
                title="Voice activation hotkey (customize in Settings)"
                className="rounded border border-cyan-400/30 bg-cyan-500/10 px-1.5 py-0.5 font-mono text-[9px] font-medium text-cyan-200"
              >
                {hotkeyLabel}
              </span>
            )}
          </div>
          {lastActionLabel && (
            <p className="truncate text-[10px] text-slate-400">{lastActionLabel}</p>
          )}
        </div>

        {/* Compact Language Switcher */}
        <div
          role="group"
          aria-label="Voice language"
          className="flex items-center gap-1 rounded-lg border border-cyan-400/25 bg-black p-0.5"
        >
          {LANGUAGE_OPTIONS.map((opt) => {
            const active = language === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onChangeLanguage(opt.id)}
                aria-pressed={active}
                className={`min-h-[28px] cursor-pointer rounded-md px-2 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "bg-cyan-400/20 text-cyan-200"
                    : "text-slate-400 hover:text-cyan-100"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Primary Voice Control Buttons: Start/Stop Voice Chat · Pause/Resume · Wake · Mute */}
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
        {isMicActive ? (
          <button
            type="button"
            onClick={onStopListening}
            className="flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-rose-500 px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-white transition-colors hover:bg-rose-400"
          >
            <Square className="h-3 w-3 fill-current shrink-0" />
            <span>Stop Voice Chat</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onToggleListening}
            disabled={isLoading}
            className="flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-cyan-400 px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap text-black shadow-[0_0_18px_rgba(34,211,238,0.3)] transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <Mic className="h-3.5 w-3.5 shrink-0" />
            <span>Start Voice</span>
          </button>
        )}

        <button
          type="button"
          onClick={onTogglePause}
          disabled={!isMicActive}
          aria-pressed={isPaused}
          className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
            isPaused
              ? "border-amber-400/60 bg-amber-500/20 text-amber-200"
              : "border-cyan-400/25 bg-black text-cyan-100 hover:border-cyan-300/60"
          }`}
        >
          {isPaused ? (
            <Play className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          ) : (
            <Pause className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
          )}
          <span>{isPaused ? "Resume" : "Pause"}</span>
        </button>

        <button
          type="button"
          onClick={onToggleWakeMode}
          aria-pressed={wakeModeEnabled}
          className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
            wakeModeEnabled
              ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
              : "border-cyan-400/25 bg-black text-slate-300 hover:border-cyan-300/60"
          }`}
        >
          <Ear className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
          <span className="truncate">Hey Jassi</span>
        </button>

        <button
          type="button"
          onClick={onToggleMute}
          aria-pressed={isMuted}
          className={`flex min-h-[38px] cursor-pointer items-center justify-center gap-1 rounded-lg border px-2 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
            isMuted
              ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
              : "border-cyan-400/25 bg-black text-cyan-100 hover:border-cyan-300/60"
          }`}
        >
          {isMuted ? (
            <VolumeX className="h-3.5 w-3.5 shrink-0 text-amber-300" />
          ) : (
            <Volume2 className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
          )}
          <span>{isMuted ? "Unmute" : "Mute"}</span>
        </button>
      </div>

      {/* Quick Spoken Command Triggers across Features */}
      <div className="grid grid-cols-2 gap-1.5">
        {VOICE_COMMANDS.map((cmd) => (
          <button
            key={cmd}
            type="button"
            disabled={isLoading}
            onClick={() => onRunCommand(cmd)}
            className="min-h-[32px] cursor-pointer truncate rounded-lg border border-cyan-400/20 bg-black px-2.5 py-1 text-left text-[11px] text-cyan-100/90 transition-colors hover:border-cyan-300/60 hover:bg-cyan-500/10 disabled:opacity-50"
          >
            &ldquo;{cmd}&rdquo;
          </button>
        ))}
      </div>
    </section>
  );
}
