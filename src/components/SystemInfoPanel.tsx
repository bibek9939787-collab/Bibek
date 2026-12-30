import { useEffect, useState } from "react";
import {
  Battery,
  Cpu,
  Globe,
  Mic,
  Sparkles,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
} from "lucide-react";
import {
  CREATOR_CREDIT,
  type AssistantPhase,
  type LanguageMode,
  type MicStatus,
} from "../types";

interface SystemInfoPanelProps {
  language: LanguageMode;
  micStatus: MicStatus;
  phase: AssistantPhase;
  speechSupported: boolean;
  ttsSupported: boolean;
  isMuted: boolean;
  interimTranscript: string;
}

interface BatteryManagerLike {
  level: number;
  charging: boolean;
  addEventListener: (type: string, listener: () => void) => void;
  removeEventListener: (type: string, listener: () => void) => void;
}

export function SystemInfoPanel({
  language,
  micStatus,
  phase,
  speechSupported,
  ttsSupported,
  isMuted,
  interimTranscript,
}: SystemInfoPanelProps) {
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [batteryLabel, setBatteryLabel] = useState<string>("AC Power");

  useEffect(() => {
    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    let batteryRef: BatteryManagerLike | null = null;
    const updateBattery = () => {
      if (!batteryRef) return;
      const pct = Math.round(batteryRef.level * 100);
      setBatteryLabel(`${pct}%${batteryRef.charging ? " +" : ""}`);
    };

    const nav = navigator as Navigator & {
      getBattery?: () => Promise<BatteryManagerLike>;
    };
    if (nav.getBattery) {
      nav
        .getBattery()
        .then((bat) => {
          batteryRef = bat;
          updateBattery();
          bat.addEventListener("levelchange", updateBattery);
          bat.addEventListener("chargingchange", updateBattery);
        })
        .catch(() => {});
    }

    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
      if (batteryRef) {
        batteryRef.removeEventListener("levelchange", updateBattery);
        batteryRef.removeEventListener("chargingchange", updateBattery);
      }
    };
  }, []);

  const langLabel =
    language === "hi"
      ? "हिन्दी (Hindi)"
      : language === "ne"
        ? "नेपाली (Nepali)"
        : language === "en"
          ? "English"
          : "Auto (EN · HI · NE)";

  const voiceEngine =
    speechSupported && ttsSupported
      ? "Female TTS + Speech"
      : ttsSupported
        ? "Female TTS Only"
        : "Text Mode";

  const micLabel =
    micStatus === "listening"
      ? "Listening"
      : micStatus === "wake_standby"
        ? 'Standby ("Hey Jassi")'
        : micStatus === "requesting"
          ? "Requesting Mic"
          : micStatus === "error"
            ? "Unavailable"
            : "Ready";

  const phaseLabel =
    phase === "thinking"
      ? "Asking Gemini AI"
      : phase === "speaking"
        ? "Speaking Female Reply"
        : phase === "listening"
          ? "Capturing Voice"
          : phase === "wake_standby"
            ? "Awaiting Wake Word"
            : "Idle Ready";

  return (
    <section
      aria-label="System Information"
      className="flex h-full min-h-0 flex-col justify-between gap-3 rounded-xl border border-cyan-400/35 bg-black/95 p-3.5 shadow-[0_0_24px_rgba(34,211,238,0.08)]"
    >
      <div className="space-y-2.5">
        <div className="flex items-center justify-between border-b border-cyan-400/25 pb-2">
          <h2 className="font-display text-xs font-semibold tracking-[0.18em] text-cyan-300 uppercase">
            System Information
          </h2>
          <span
            className={`text-[11px] font-medium ${
              online ? "text-cyan-300" : "text-rose-400"
            }`}
          >
            {online ? "Online" : "Offline"}
          </span>
        </div>

        <dl className="grid grid-cols-2 gap-2 text-xs lg:grid-cols-1 xl:grid-cols-2">
          <div className="rounded-lg border border-cyan-400/20 bg-black p-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] text-slate-400">
              {online ? (
                <Wifi className="h-3.5 w-3.5 text-cyan-400" />
              ) : (
                <WifiOff className="h-3.5 w-3.5 text-rose-400" />
              )}
              <span>Connection</span>
            </dt>
            <dd className="mt-1 truncate font-medium text-cyan-100">
              {online ? "Network Active" : "Disconnected"}
            </dd>
          </div>

          <div className="rounded-lg border border-cyan-400/20 bg-black p-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Battery className="h-3.5 w-3.5 text-cyan-400" />
              <span>Power</span>
            </dt>
            <dd className="mt-1 truncate font-mono tabular-nums font-medium text-cyan-100">
              {batteryLabel}
            </dd>
          </div>

          <div className="rounded-lg border border-cyan-400/20 bg-black p-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Mic className="h-3.5 w-3.5 text-cyan-400" />
              <span>Microphone</span>
            </dt>
            <dd className="mt-1 truncate font-medium text-cyan-100">
              {micLabel}
            </dd>
          </div>

          <div className="rounded-lg border border-cyan-400/20 bg-black p-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] text-slate-400">
              {isMuted ? (
                <VolumeX className="h-3.5 w-3.5 text-amber-300" />
              ) : (
                <Volume2 className="h-3.5 w-3.5 text-cyan-400" />
              )}
              <span>Voice Engine</span>
            </dt>
            <dd className="mt-1 truncate font-medium text-cyan-100">
              {isMuted ? "Speaker Muted" : voiceEngine}
            </dd>
          </div>

          <div className="rounded-lg border border-cyan-400/20 bg-black p-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Globe className="h-3.5 w-3.5 text-cyan-400" />
              <span>Language</span>
            </dt>
            <dd className="mt-1 truncate font-medium text-cyan-100">
              {langLabel}
            </dd>
          </div>

          <div className="rounded-lg border border-cyan-400/20 bg-black p-2.5">
            <dt className="flex items-center gap-1.5 text-[11px] text-slate-400">
              <Cpu className="h-3.5 w-3.5 text-cyan-400" />
              <span>Pipeline</span>
            </dt>
            <dd className="mt-1 truncate font-medium text-cyan-100">
              {phaseLabel}
            </dd>
          </div>
        </dl>

        {/* Live Recognized Speech Preview */}
        <div className="rounded-lg border border-cyan-400/25 bg-black p-2.5">
          <p className="text-[11px] font-medium text-cyan-300/90">
            Live Speech Feed
          </p>
          <p className="mt-1 line-clamp-2 text-xs text-slate-200">
            {interimTranscript
              ? interimTranscript
              : 'Say "Hey Jassi" or press Start Voice to ask in English, हिन्दी, or नेपाली.'}
          </p>
        </div>
      </div>

      {/* Sole Creator Credit */}
      <div className="flex items-center justify-between gap-2 border-t border-cyan-400/20 pt-2 text-[11px] text-cyan-200">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Sparkles className="h-3.5 w-3.5 text-cyan-300" />
          <span>{CREATOR_CREDIT}</span>
        </span>
        <span className="text-slate-400">Gemini AI</span>
      </div>
    </section>
  );
}
