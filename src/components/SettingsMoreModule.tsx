import { useEffect, useState } from "react";
import {
  Ear,
  Keyboard,
  Mic,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import {
  DEFAULT_VOICE_HOTKEY,
  eventToHotkeyConfig,
  formatHotkeyLabel,
  getHotkeyWarning,
  HOTKEY_PRESETS,
  isModifierOnlyEvent,
  type VoiceHotkeyConfig,
} from "../utils/voiceHotkey";
import {
  CREATOR_CREDIT,
  CREATOR_NAME,
  LANGUAGE_OPTIONS,
  type AssistantPersonalityStyle,
  type LanguageMode,
} from "../types";

interface SettingsMoreModuleProps {
  mode: "settings" | "more";
  language: LanguageMode;
  onChangeLanguage: (lang: LanguageMode) => void;
  personalityStyle: AssistantPersonalityStyle;
  onChangePersonalityStyle: (style: AssistantPersonalityStyle) => void;
  voicePitch: number;
  onChangeVoicePitch: (pitch: number) => void;
  isMuted: boolean;
  onToggleMute: () => void;
  voiceSpeed: number;
  onChangeVoiceSpeed: (speed: number) => void;
  voiceVolume: number;
  onChangeVoiceVolume: (volume: number) => void;
  wakeModeEnabled: boolean;
  onToggleWakeMode: () => void;
  handsFreeActive: boolean;
  onToggleHandsFree: () => void;
  voiceHotkey: VoiceHotkeyConfig;
  onChangeVoiceHotkey: (hotkey: VoiceHotkeyConfig) => void;
  onRecordingHotkeyChange?: (recording: boolean) => void;
  onResetChat: () => void;
}

const PERSONALITY_OPTIONS: Array<{
  id: AssistantPersonalityStyle;
  label: string;
  desc: string;
}> = [
  { id: "friendly", label: "Warm & Friendly", desc: "Upbeat, supportive & natural" },
  { id: "tutor", label: "Study Tutor", desc: "Step-by-step mentor style" },
  { id: "concise", label: "Concise & Fast", desc: "Direct, crisp voice replies" },
  { id: "formal", label: "Calm & Formal", desc: "Composed professional tone" },
];

export function SettingsMoreModule({
  mode,
  language,
  onChangeLanguage,
  personalityStyle,
  onChangePersonalityStyle,
  voicePitch,
  onChangeVoicePitch,
  isMuted,
  onToggleMute,
  voiceSpeed,
  onChangeVoiceSpeed,
  voiceVolume,
  onChangeVoiceVolume,
  wakeModeEnabled,
  onToggleWakeMode,
  handsFreeActive,
  onToggleHandsFree,
  voiceHotkey,
  onChangeVoiceHotkey,
  onRecordingHotkeyChange,
  onResetChat,
}: SettingsMoreModuleProps) {
  const [isRecordingHotkey, setIsRecordingHotkey] = useState<boolean>(false);

  useEffect(() => {
    onRecordingHotkeyChange?.(isRecordingHotkey);
  }, [isRecordingHotkey, onRecordingHotkeyChange]);

  useEffect(() => {
    return () => {
      onRecordingHotkeyChange?.(false);
    };
  }, [onRecordingHotkeyChange]);

  useEffect(() => {
    if (!isRecordingHotkey) return;

    const handleRecordKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();

      if (event.code === "Escape" || event.key === "Escape") {
        setIsRecordingHotkey(false);
        return;
      }
      if (isModifierOnlyEvent(event)) return;

      const updated = eventToHotkeyConfig(event, { ...voiceHotkey, enabled: true });
      if (updated) {
        onChangeVoiceHotkey(updated);
        setIsRecordingHotkey(false);
      }
    };

    window.addEventListener("keydown", handleRecordKeyDown, true);
    return () => window.removeEventListener("keydown", handleRecordKeyDown, true);
  }, [isRecordingHotkey, onChangeVoiceHotkey, voiceHotkey]);

  const hotkeyLabel = formatHotkeyLabel(voiceHotkey);
  const hotkeyWarning = getHotkeyWarning(voiceHotkey);

  if (mode === "settings") {
    return (
      <section
        aria-label="JASSI AI Settings"
        className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-6"
      >
        <div className="border-b border-cyan-500/15 pb-3">
          <h2 className="font-display text-lg font-semibold text-white">
            Voice & Language Settings
          </h2>
          <p className="text-xs text-slate-400">
            Configure continuous voice loop, female speaker cadence, and language
          </p>
        </div>

        <div className="space-y-3">
          <div className="flex items-center justify-between gap-4 rounded-xl border border-cyan-500/15 bg-[#080d18] p-3.5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-100">
                Continuous Voice Loop
              </p>
              <p className="text-xs text-slate-400">
                Automatically listen again after JASSI finishes speaking
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleHandsFree}
              className={`min-h-[42px] shrink-0 cursor-pointer rounded-xl px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                handsFreeActive
                  ? "bg-rose-500 text-white hover:bg-rose-400"
                  : "bg-cyan-400 text-slate-950 hover:bg-cyan-300"
              }`}
            >
              {handsFreeActive ? "STOP VOICE CHAT" : "START VOICE CHAT"}
            </button>
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-cyan-500/15 bg-[#080d18] p-3.5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-100">
                Wake Phrase (&ldquo;Hey Jassi&rdquo;)
              </p>
              <p className="text-xs text-slate-400">
                Activates only after microphone permission is granted
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleWakeMode}
              className={`inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                wakeModeEnabled
                  ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                  : "border-slate-700 bg-[#04070e] text-slate-300 hover:border-cyan-500/40"
              }`}
            >
              <Ear className="h-3.5 w-3.5" />
              <span>{wakeModeEnabled ? "On" : "Off"}</span>
            </button>
          </div>

          <div className="space-y-3 rounded-xl border border-cyan-500/20 bg-[#080d18] p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Keyboard className="h-4 w-4 text-cyan-300" />
                  <p className="text-sm font-medium text-slate-100">
                    Hands-Free Voice Hotkey
                  </p>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">
                  Press your custom shortcut anywhere in JASSI AI to activate voice commands
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onChangeVoiceHotkey({
                    ...voiceHotkey,
                    enabled: !voiceHotkey.enabled,
                  })
                }
                aria-pressed={voiceHotkey.enabled}
                className={`inline-flex min-h-[38px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                  voiceHotkey.enabled
                    ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                    : "border-slate-700 bg-[#04070e] text-slate-300 hover:border-cyan-500/40"
                }`}
              >
                <span>{voiceHotkey.enabled ? "Enabled" : "Disabled"}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <span
                className="inline-flex min-h-[36px] items-center rounded-lg border border-cyan-400/45 bg-black px-3 font-mono text-xs font-semibold text-cyan-200"
                aria-live="polite"
              >
                {isRecordingHotkey
                  ? "Press any shortcut… (Esc to cancel)"
                  : hotkeyLabel}
              </span>

              <button
                type="button"
                onClick={() => setIsRecordingHotkey((prev) => !prev)}
                className={`inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                  isRecordingHotkey
                    ? "border-amber-400 bg-amber-500/20 text-amber-200"
                    : "border-cyan-400/40 bg-cyan-500/15 text-cyan-100 hover:border-cyan-300 hover:bg-cyan-500/25"
                }`}
              >
                <span>{isRecordingHotkey ? "Cancel Recording" : "Record Hotkey"}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setIsRecordingHotkey(false);
                  onChangeVoiceHotkey({
                    ...DEFAULT_VOICE_HOTKEY,
                    mode: voiceHotkey.mode,
                    enabled: voiceHotkey.enabled,
                  });
                }}
                className="inline-flex min-h-[36px] cursor-pointer items-center rounded-lg border border-slate-700 bg-[#04070e] px-3 py-1.5 text-xs text-slate-300 transition-colors hover:border-cyan-500/40 hover:text-cyan-100"
              >
                Reset
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] text-slate-400">Presets:</span>
                {HOTKEY_PRESETS.map((preset) => {
                  const active =
                    voiceHotkey.code === preset.config.code &&
                    voiceHotkey.ctrl === preset.config.ctrl &&
                    voiceHotkey.alt === preset.config.alt &&
                    voiceHotkey.shift === preset.config.shift &&
                    voiceHotkey.meta === preset.config.meta;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setIsRecordingHotkey(false);
                        onChangeVoiceHotkey({
                          ...voiceHotkey,
                          ...preset.config,
                          enabled: true,
                        });
                      }}
                      className={`cursor-pointer rounded-md border px-2 py-1 font-mono text-[10px] font-medium transition-colors ${
                        active
                          ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
                          : "border-slate-700 bg-[#04070e] text-slate-300 hover:border-cyan-500/40"
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div
                role="group"
                aria-label="Hotkey activation mode"
                className="flex items-center gap-1 rounded-lg border border-slate-700 bg-[#04070e] p-0.5"
              >
                {(
                  [
                    { id: "toggle", label: "Toggle" },
                    { id: "push_to_talk", label: "Push-to-Talk" },
                  ] as const
                ).map((item) => {
                  const active = voiceHotkey.mode === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() =>
                        onChangeVoiceHotkey({ ...voiceHotkey, mode: item.id })
                      }
                      aria-pressed={active}
                      className={`cursor-pointer rounded-md px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                        active
                          ? "bg-cyan-400/20 text-cyan-200"
                          : "text-slate-400 hover:text-slate-200"
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>
            </div>

            {hotkeyWarning && (
              <p className="text-[11px] text-amber-300">{hotkeyWarning}</p>
            )}
          </div>

          <div className="flex items-center justify-between gap-4 rounded-xl border border-cyan-500/15 bg-[#080d18] p-3.5">
            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-100">
                Female Voice Output
              </p>
              <p className="text-xs text-slate-400">
                Hindi, Nepali, and English natural voice playback
              </p>
            </div>
            <button
              type="button"
              onClick={onToggleMute}
              className={`inline-flex min-h-[42px] shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                isMuted
                  ? "border-amber-400/60 bg-amber-500/15 text-amber-200"
                  : "border-cyan-500/40 bg-cyan-500/15 text-cyan-200"
              }`}
            >
              {isMuted ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
              )}
              <span>{isMuted ? "RESUME SPEAKER" : "MUTE SPEAKER"}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-cyan-500/15 bg-[#080d18] p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <label
                  htmlFor="jassi-voice-speed"
                  className="font-medium text-slate-100"
                >
                  Voice Speed
                </label>
                <span className="font-mono tabular-nums text-cyan-300">
                  {voiceSpeed.toFixed(2)}x
                </span>
              </div>
              <input
                id="jassi-voice-speed"
                type="range"
                min={0.7}
                max={1.4}
                step={0.05}
                value={voiceSpeed}
                onChange={(e) => onChangeVoiceSpeed(Number(e.target.value))}
                className="w-full cursor-pointer accent-cyan-400"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <span>0.7x</span>
                <span>1.4x</span>
              </div>
            </div>

            <div className="rounded-xl border border-cyan-500/15 bg-[#080d18] p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <label
                  htmlFor="jassi-voice-pitch"
                  className="font-medium text-slate-100"
                >
                  Female Pitch
                </label>
                <span className="font-mono tabular-nums text-cyan-300">
                  {voicePitch.toFixed(2)}
                </span>
              </div>
              <input
                id="jassi-voice-pitch"
                type="range"
                min={0.85}
                max={1.25}
                step={0.02}
                value={voicePitch}
                onChange={(e) => onChangeVoicePitch(Number(e.target.value))}
                className="w-full cursor-pointer accent-cyan-400"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <span>Calm</span>
                <span>Bright</span>
              </div>
            </div>

            <div className="rounded-xl border border-cyan-500/15 bg-[#080d18] p-3.5">
              <div className="mb-2 flex items-center justify-between text-xs">
                <label
                  htmlFor="jassi-voice-volume"
                  className="font-medium text-slate-100"
                >
                  Speaker Volume
                </label>
                <span className="font-mono tabular-nums text-cyan-300">
                  {Math.round(voiceVolume * 100)}%
                </span>
              </div>
              <input
                id="jassi-voice-volume"
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={voiceVolume}
                onChange={(e) => onChangeVoiceVolume(Number(e.target.value))}
                className="w-full cursor-pointer accent-cyan-400"
              />
              <div className="mt-1 flex justify-between text-[11px] text-slate-400">
                <span>0%</span>
                <span>100%</span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-cyan-500/15 bg-[#080d18] p-3.5">
            <p className="mb-2 text-sm font-medium text-slate-100">
              Personal AI Personality &amp; Speaking Style
            </p>
            <div className="grid grid-cols-2 gap-2">
              {PERSONALITY_OPTIONS.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangePersonalityStyle(item.id)}
                  className={`cursor-pointer rounded-lg border px-3 py-2 text-left transition-colors ${
                    personalityStyle === item.id
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-100"
                      : "border-slate-800 bg-[#04070e] text-slate-300 hover:border-cyan-500/40"
                  }`}
                >
                  <p className="text-xs font-semibold">{item.label}</p>
                  <p className="text-[10px] text-slate-400">{item.desc}</p>
                </button>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-cyan-500/15 bg-[#080d18] p-3.5">
            <div className="mb-2.5 flex items-center justify-between">
              <p className="text-sm font-medium text-slate-100">
                Preferred Language (Saved Automatically)
              </p>
              <span className="text-[10px] text-cyan-300">
                Persisted locally
              </span>
            </div>
            <div className="grid grid-cols-4 gap-1.5">
              {LANGUAGE_OPTIONS.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => onChangeLanguage(opt.id)}
                  className={`min-h-[42px] cursor-pointer rounded-lg border text-xs font-medium whitespace-nowrap transition-colors ${
                    language === opt.id
                      ? "border-cyan-400 bg-cyan-500/20 text-cyan-200"
                      : "border-slate-800 bg-[#04070e] text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={onResetChat}
            className="inline-flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl border border-rose-500/35 bg-rose-950/20 px-4 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-950/35"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Clear Conversation History</span>
          </button>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="About JASSI AI"
      className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-6"
    >
      <div className="border-b border-cyan-500/15 pb-3">
        <h2 className="font-display text-lg font-semibold text-white">
          About JASSI AI
        </h2>
        <p className="text-xs text-slate-400">
          Futuristic multilingual voice assistant · {CREATOR_CREDIT}
        </p>
      </div>

      <div className="rounded-xl border border-cyan-400/30 bg-[#080d18] p-4">
        <div className="mb-1.5 flex items-center gap-2 text-sm font-semibold text-cyan-300">
          <Sparkles className="h-4 w-4" />
          <span>{CREATOR_CREDIT}</span>
        </div>
        <p className="text-sm leading-relaxed text-slate-200">
          JASSI AI is designed and built by{" "}
          <span className="font-semibold text-cyan-200">{CREATOR_NAME}</span>{" "}
          for hands-free female voice conversation across Hindi, Nepali, and
          English.
        </p>
      </div>

      <div className="rounded-xl border border-cyan-500/15 bg-[#080d18] p-4">
        <div className="mb-2.5 flex items-center gap-2 text-sm font-semibold text-cyan-300">
          <ShieldCheck className="h-4 w-4" />
          <span>Voice & Privacy Commitments</span>
        </div>
        <ul className="space-y-2 text-xs leading-relaxed text-slate-300">
          <li>
            <strong className="text-slate-100">No Secret Recording:</strong>{" "}
            Microphone listening activates only when you start Voice Chat or
            &ldquo;Hey Jassi&rdquo; wake mode.
          </li>
          <li>
            <strong className="text-slate-100">Instant Cut-Off:</strong>{" "}
            Pressing STOP VOICE CHAT shuts down recognition and releases
            microphone hardware immediately.
          </li>
          <li>
            <strong className="text-slate-100">Protected Gemini AI:</strong>{" "}
            All AI calls run securely on the server (Web) or via Firebase AI
            Logic (Android).
          </li>
          <li>
            <strong className="text-slate-100">Continuous Conversation:</strong>{" "}
            Automatically replies aloud in a clear female voice and resumes
            listening for your next question.
          </li>
        </ul>
      </div>

      <div className="flex items-center gap-3 rounded-xl border border-cyan-500/15 bg-[#04070e] p-3.5 text-xs text-slate-300">
        <Mic className="h-4 w-4 shrink-0 text-cyan-300" />
        <span>
          Tap the glowing central orb anytime to speak, or switch tools above
          for Image Vision, Calculator, Web Search, Notes, and Reminders.
        </span>
      </div>
    </section>
  );
}
