import { Ear, Mic, Sparkles, Volume2 } from "lucide-react";
import type { AssistantPhase } from "../types";

interface HolographicOrbProps {
  phase: AssistantPhase;
  audioLevel: number;
  onToggleListening: () => void;
  disabled?: boolean;
}

export function HolographicOrb({
  phase,
  audioLevel,
  onToggleListening,
  disabled = false,
}: HolographicOrbProps) {
  const isListening = phase === "listening";
  const isWakeStandby = phase === "wake_standby";
  const isThinking = phase === "thinking";
  const isSpeaking = phase === "speaking";
  const isActive = isListening || isWakeStandby || isThinking || isSpeaking;

  const dynamicScale =
    isListening || isSpeaking ? 1 + Math.min(audioLevel, 1) * 0.12 : 1;

  const ariaLabel = isListening
    ? "Stop voice chat listening"
    : isWakeStandby
      ? "Tap to speak immediately or say Hey Jassi"
      : isSpeaking
        ? "Interrupt speech and start listening"
        : "Start continuous voice chat";

  const stateTitle = isListening
    ? "LISTENING"
    : isWakeStandby
      ? "HEY JASSI"
      : isThinking
        ? "THINKING"
        : isSpeaking
          ? "SPEAKING"
          : "START VOICE";

  return (
    <div className="relative flex items-center justify-center py-2 select-none">
      {/* Pulsating deep electric-blue & neon-cyan holographic halo */}
      <div
        aria-hidden="true"
        className={`animate-blue-pulse pointer-events-none absolute rounded-full blur-3xl transition-colors duration-300 ${
          isListening
            ? "h-68 w-68 bg-[radial-gradient(circle,rgba(34,211,238,0.48)_0%,rgba(37,99,235,0.34)_52%,transparent_75%)] sm:h-80 sm:w-80"
            : isSpeaking
              ? "h-68 w-68 bg-[radial-gradient(circle,rgba(103,232,249,0.42)_0%,rgba(59,130,246,0.32)_52%,transparent_75%)] sm:h-78 sm:w-78"
              : isThinking
                ? "h-64 w-64 bg-[radial-gradient(circle,rgba(56,189,248,0.38)_0%,rgba(37,99,235,0.28)_52%,transparent_75%)] sm:h-72 sm:w-72"
                : "h-60 w-60 bg-[radial-gradient(circle,rgba(6,182,212,0.24)_0%,rgba(29,78,216,0.2)_54%,transparent_76%)] sm:h-70 sm:w-70"
        }`}
      />

      {/* Expanding sonar pulse waves during listening / speaking / thinking */}
      {(isListening || isSpeaking || isThinking) && (
        <>
          <span
            aria-hidden="true"
            className="animate-orb-pulse pointer-events-none absolute h-48 w-48 rounded-full border border-cyan-300/60 sm:h-56 sm:w-56"
          />
          <span
            aria-hidden="true"
            style={{ animationDelay: "0.6s" }}
            className="animate-orb-pulse pointer-events-none absolute h-48 w-48 rounded-full border border-sky-400/45 sm:h-56 sm:w-56"
          />
          <span
            aria-hidden="true"
            style={{ animationDelay: "1.2s" }}
            className="animate-orb-pulse pointer-events-none absolute h-48 w-48 rounded-full border border-blue-500/30 sm:h-56 sm:w-56"
          />
        </>
      )}

      {/* Outer rotating holographic telemetry ring */}
      <svg
        aria-hidden="true"
        viewBox="0 0 320 320"
        className="animate-orb-slow pointer-events-none h-64 w-64 sm:h-76 sm:w-76"
        style={{
          position: "absolute",
          animationDuration: isActive ? "10s" : "22s",
        }}
      >
        <defs>
          <linearGradient id="jassiHoloOuter" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#67e8f9" stopOpacity="0.98" />
            <stop offset="45%" stopColor="#3b82f6" stopOpacity="0.32" />
            <stop offset="100%" stopColor="#00e5ff" stopOpacity="0.95" />
          </linearGradient>
        </defs>
        <circle
          cx="160"
          cy="160"
          r="150"
          fill="none"
          stroke="url(#jassiHoloOuter)"
          strokeWidth="1.5"
          strokeDasharray="34 10 6 10"
          opacity={isActive ? 0.96 : 0.65}
        />
        <circle
          cx="160"
          cy="160"
          r="138"
          fill="none"
          stroke="#22d3ee"
          strokeWidth="1"
          strokeDasharray="2 10"
          opacity={isActive ? 0.8 : 0.4}
        />
        <circle
          cx="160"
          cy="160"
          r="128"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="0.9"
          strokeDasharray="48 18"
          opacity={isActive ? 0.72 : 0.35}
        />
      </svg>

      {/* Counter-rotating inner holographic phase arcs */}
      <svg
        aria-hidden="true"
        viewBox="0 0 260 260"
        className="animate-orb-reverse pointer-events-none absolute h-54 w-54 sm:h-64 sm:w-64"
        style={{ animationDuration: isActive ? "7.5s" : "16s" }}
      >
        <path
          d="M 130 14 A 116 116 0 0 1 246 130"
          fill="none"
          stroke="#67e8f9"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity={isActive ? 0.95 : 0.55}
        />
        <path
          d="M 130 246 A 116 116 0 0 1 14 130"
          fill="none"
          stroke="#38bdf8"
          strokeWidth="2.4"
          strokeLinecap="round"
          opacity={isActive ? 0.88 : 0.45}
        />
        <circle
          cx="130"
          cy="130"
          r="104"
          fill="none"
          stroke="#0ea5e9"
          strokeWidth="1.1"
          strokeDasharray="14 10"
          opacity={isActive ? 0.82 : 0.4}
        />
      </svg>

      {/* Interactive Large Central Holographic Orb */}
      <button
        type="button"
        onClick={onToggleListening}
        disabled={disabled}
        aria-label={ariaLabel}
        aria-pressed={isListening}
        style={{ transform: `scale(${dynamicScale.toFixed(3)})` }}
        className={`group relative flex h-44 w-44 cursor-pointer items-center justify-center overflow-hidden rounded-full border transition-[transform,box-shadow,border-color] duration-200 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-cyan-300 disabled:cursor-not-allowed disabled:opacity-60 sm:h-52 sm:w-52 ${
          isListening
            ? "border-cyan-300 shadow-[0_0_75px_rgba(34,211,238,0.68),0_0_36px_rgba(59,130,246,0.45),inset_0_0_40px_rgba(34,211,238,0.52)]"
            : isSpeaking
              ? "border-cyan-300/90 shadow-[0_0_65px_rgba(0,229,255,0.56),0_0_32px_rgba(59,130,246,0.4),inset_0_0_36px_rgba(34,211,238,0.45)]"
              : isThinking
                ? "border-sky-300/80 shadow-[0_0_56px_rgba(56,189,248,0.5),inset_0_0_30px_rgba(34,211,238,0.38)]"
                : isWakeStandby
                  ? "border-cyan-400/65 shadow-[0_0_44px_rgba(6,182,212,0.4),inset_0_0_26px_rgba(6,182,212,0.28)]"
                  : "border-cyan-400/50 shadow-[0_0_38px_rgba(6,182,212,0.3),0_0_24px_rgba(37,99,235,0.25),inset_0_0_28px_rgba(6,182,212,0.22)] hover:border-cyan-300/85 hover:shadow-[0_0_60px_rgba(34,211,238,0.52),inset_0_0_34px_rgba(34,211,238,0.36)]"
        }`}
      >
        {/* Volumetric Blue + Neon Cyan Hologram Core */}
        <span
          aria-hidden="true"
          className="animate-orb-breathe absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_28%,rgba(207,250,254,0.48)_0%,rgba(34,211,238,0.35)_30%,rgba(29,78,216,0.42)_58%,rgba(0,0,0,0.96)_100%)]"
        />

        {/* Rotating conic neon energy sweep */}
        <span
          aria-hidden="true"
          className={`animate-orb-plasma pointer-events-none absolute inset-1 rounded-full bg-[conic-gradient(from_0deg,rgba(34,211,238,0.38),transparent_30%,rgba(59,130,246,0.32)_55%,transparent_85%,rgba(34,211,238,0.38))] ${
            isActive ? "opacity-95" : "opacity-60"
          }`}
        />

        {/* Pure black holographic aperture lens */}
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-3 rounded-full border border-cyan-300/35 bg-black/75 shadow-[inset_0_0_28px_rgba(34,211,238,0.3)] backdrop-blur-xs"
        />

        {/* Center Blinking Cyan Microphone & Phase Readout */}
        <span className="relative z-10 flex flex-col items-center justify-center gap-2 px-3 text-center">
          {isThinking ? (
            <Sparkles className="animate-mic-blink h-10 w-10 text-cyan-200 drop-shadow-[0_0_16px_rgba(34,211,238,0.95)] sm:h-12 sm:w-12" />
          ) : isSpeaking ? (
            <Volume2 className="h-10 w-10 text-cyan-200 drop-shadow-[0_0_16px_rgba(34,211,238,0.95)] transition-transform duration-200 group-hover:scale-105 sm:h-12 sm:w-12" />
          ) : isWakeStandby ? (
            <Ear className="animate-mic-blink h-10 w-10 text-cyan-200 drop-shadow-[0_0_16px_rgba(34,211,238,0.95)] sm:h-12 sm:w-12" />
          ) : (
            <Mic
              className={`h-10 w-10 text-cyan-300 drop-shadow-[0_0_18px_rgba(34,211,238,1)] transition-transform duration-200 group-hover:scale-105 sm:h-12 sm:w-12 ${
                isListening ? "animate-mic-blink" : "animate-mic-blink"
              }`}
              style={{ animationDuration: isListening ? "0.85s" : "2.1s" }}
            />
          )}
          <span className="font-display text-xs font-semibold tracking-[0.18em] text-cyan-100 whitespace-nowrap">
            {stateTitle}
          </span>
        </span>
      </button>
    </div>
  );
}
