import { useMemo, useState } from "react";
import {
  AlarmClock,
  ArrowRight,
  BellRing,
  Check,
  ExternalLink,
  Mic,
  Play,
  Settings,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  X,
} from "lucide-react";
import {
  routeVoiceCommand,
  VOICE_COMMAND_FLOW_CATALOG,
} from "../utils/voiceCommandRouter";

interface DeviceControlModuleProps {
  onOpenTab: (tab: "reminders" | "settings" | "search" | "wellness" | "vision") => void;
  onSpeakText: (text: string) => void;
  onRunVoiceCommand?: (command: string) => void;
}

interface PendingConfirmAction {
  title: string;
  description: string;
  onConfirm: () => void;
}

const FLOW_STAGES = [
  "1. Mic / Hey Jassi",
  "2. STT (Hi/Ne/En)",
  "3. Smart Router",
  "4. Confirm Gate",
  "5. Web / Android Intent",
  "6. TTS Readback",
];

export function DeviceControlModule({
  onOpenTab,
  onSpeakText,
  onRunVoiceCommand,
}: DeviceControlModuleProps) {
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [pendingAction, setPendingAction] =
    useState<PendingConfirmAction | null>(null);
  const [commandInput, setCommandInput] = useState<string>(
    "Turn on Wi-Fi settings."
  );
  const [selectedFeature, setSelectedFeature] = useState<number>(3);
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  const previewRoute = useMemo(
    () => routeVoiceCommand(commandInput),
    [commandInput]
  );

  const triggerTestNotification = async () => {
    if (typeof Notification === "undefined") {
      setStatusMessage(
        "Browser Notifications API is not supported here; use Android Companion for native system notifications."
      );
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
    if (perm === "granted") {
      new Notification("JASSI AI Device Alert", {
        body: "Permission-confirmed notification test from JASSI AI.",
      });
      setStatusMessage("Notification sent cleanly with your permission.");
      onSpeakText("Device notification sent cleanly.");
    } else {
      setStatusMessage(
        "Notification permission was not granted. JASSI never forces browser notifications."
      );
    }
  };

  const executeCommand = (cmd: string) => {
    setCommandInput(cmd);
    if (onRunVoiceCommand) {
      setStatusMessage(`Running voice flow: "${cmd}"`);
      onRunVoiceCommand(cmd);
    } else {
      const routed = routeVoiceCommand(cmd);
      setStatusMessage(`Routed → ${routed.statusLabel}`);
    }
  };

  const androidIntentCatalog = [
    {
      name: "Open Installed Apps",
      intent: "PackageManager.getLaunchIntentForPackage()",
      permission: "Explicit confirmation dialog before launching external apps",
    },
    {
      name: "Set Device Alarm",
      intent: "AlarmClock.ACTION_SET_ALARM + SET_ALARM",
      permission: "Confirms hour, minute & label before triggering system clock",
    },
    {
      name: "Wi-Fi / Bluetooth / Hotspot / DND",
      intent: "Settings.ACTION_WIFI / BLUETOOTH / TETHER / ZEN_MODE",
      permission: "Opens system panels transparently; never toggles hidden settings",
    },
    {
      name: "Flashlight / Battery / Location",
      intent: "CameraManager.setTorchMode() / ACTION_BATTERY_SAVER / LOCATION",
      permission: "Requests confirmation & hardware permission before execution",
    },
  ];

  const activeGroup =
    VOICE_COMMAND_FLOW_CATALOG.find((g) => g.feature === selectedFeature) ??
    VOICE_COMMAND_FLOW_CATALOG[0];

  return (
    <section
      aria-label="Phone and Device Control"
      className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/10 text-cyan-300">
            <Smartphone className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-cyan-200">
              Voice Device Control &amp; All Command Flow
            </h2>
            <p className="text-xs text-slate-400">
              All 11 features · Permission-confirmed actions · Zero hidden execution
            </p>
          </div>
        </div>
      </div>

      {/* End-to-End Voice-to-Device Flow Pipeline */}
      <div className="rounded-xl border border-cyan-500/25 bg-[#04070e] p-3">
        <p className="mb-2 text-[10px] font-semibold tracking-wider text-cyan-300 uppercase">
          Live Voice Command Flow Architecture
        </p>
        <div className="flex flex-wrap items-center gap-1.5">
          {FLOW_STAGES.map((stage, idx) => (
            <div key={stage} className="flex items-center gap-1.5">
              <span className="rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2 py-1 text-[10px] font-medium text-cyan-100">
                {stage}
              </span>
              {idx < FLOW_STAGES.length - 1 && (
                <ArrowRight className="h-3 w-3 shrink-0 text-cyan-400/60" />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Live Voice Flow Tester & Runner */}
      <div className="space-y-2 rounded-xl border border-cyan-500/25 bg-[#080d18] p-3">
        <label className="block text-[11px] font-semibold text-cyan-200">
          Trace &amp; Test Any Voice Command (Hindi / Nepali / English / Hinglish)
        </label>
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Mic className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-cyan-400/70" />
            <input
              type="text"
              value={commandInput}
              onChange={(e) => setCommandInput(e.target.value)}
              placeholder="e.g., Turn on flashlight / Scan QR code / Remind me to study at 6 PM"
              className="w-full rounded-lg border border-cyan-400/30 bg-black py-1.5 pr-3 pl-8 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => executeCommand(commandInput)}
            className="inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-black hover:bg-cyan-300"
          >
            <Play className="h-3.5 w-3.5" />
            <span>Run Flow</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2 text-[10px]">
          <span className="rounded border border-cyan-400/30 bg-black px-2 py-0.5 text-cyan-200">
            Feature: {previewRoute.feature ?? "Chat"}
          </span>
          <span className="rounded border border-cyan-400/30 bg-black px-2 py-0.5 font-mono text-emerald-300">
            Action: {previewRoute.action.type}
          </span>
          <span
            className={`rounded border px-2 py-0.5 ${
              previewRoute.requiresConfirmation
                ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                : "border-emerald-400/40 bg-emerald-500/10 text-emerald-200"
            }`}
          >
            {previewRoute.requiresConfirmation
              ? "Confirm Gate: REQUIRED"
              : "Confirm Gate: Auto-Safe"}
          </span>
          <span className="text-slate-300">{previewRoute.statusLabel}</span>
        </div>
      </div>

      {/* All 11 Features Command Flow Explorer */}
      <div className="space-y-2 rounded-xl border border-cyan-500/20 bg-[#04070e] p-3">
        <p className="text-[10px] font-semibold tracking-wider text-cyan-300 uppercase">
          All Command Flows (Tap Any Command to Execute Live)
        </p>
        <div className="flex flex-wrap gap-1">
          {VOICE_COMMAND_FLOW_CATALOG.map((group) => (
            <button
              key={group.feature}
              type="button"
              onClick={() => setSelectedFeature(group.feature)}
              className={`cursor-pointer rounded-lg border px-2 py-1 text-[10px] font-medium transition-colors ${
                selectedFeature === group.feature
                  ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
                  : "border-slate-700 bg-black text-slate-300 hover:border-cyan-400/50"
              }`}
            >
              {group.feature}. {group.title.split(" ")[0]}
            </button>
          ))}
        </div>

        <div className="rounded-lg border border-cyan-400/20 bg-[#080d18] p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs font-semibold text-white">
              Feature {activeGroup.feature}: {activeGroup.title}
            </p>
            <span className="text-[10px] text-cyan-300">
              {activeGroup.target} ·{" "}
              {activeGroup.confirmRequired ? "Confirmation ON" : "Direct Safe"}
            </span>
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {activeGroup.examples.map((ex) => (
              <button
                key={ex}
                type="button"
                onClick={() => executeCommand(ex)}
                className="cursor-pointer rounded-lg border border-cyan-400/30 bg-black px-2.5 py-1 text-[11px] text-cyan-100 hover:border-cyan-300 hover:bg-cyan-500/15"
              >
                “{ex}”
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-cyan-500/25 bg-[#080d18] px-3.5 py-2.5 text-xs text-cyan-100">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
        <span>
          Every sensitive device action asks confirmation first. In browsers, web-safe actions run locally; native Android hardware controls run inside the Kotlin app via official Android Intents.
        </span>
      </div>

      {pendingAction && (
        <div
          role="dialog"
          aria-label="Confirm sensitive device action"
          className="rounded-xl border border-amber-400/60 bg-amber-950/25 p-3.5"
        >
          <div className="flex items-start gap-2">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-300" />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-amber-200">
                Confirm Action: {pendingAction.title}
              </p>
              <p className="mt-1 text-xs text-slate-200">
                {pendingAction.description}
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    pendingAction.onConfirm();
                    setPendingAction(null);
                  }}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-slate-950"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>Confirm &amp; Run</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPendingAction(null)}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>Cancel</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {statusMessage && (
        <div className="rounded-xl border border-cyan-500/30 bg-cyan-950/20 px-3.5 py-2.5 text-xs text-cyan-100">
          {statusMessage}
        </div>
      )}

      {/* Browser-Safe Confirmed Actions */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        <button
          type="button"
          onClick={() =>
            setPendingAction({
              title: "Send Test System Notification",
              description:
                "JASSI AI will request notification permission (if needed) and display a desktop/mobile notification alert.",
              onConfirm: () => {
                void triggerTestNotification();
              },
            })
          }
          className="flex cursor-pointer flex-col items-start gap-1 rounded-xl border border-cyan-500/25 bg-[#080d18] p-3 text-left hover:border-cyan-400"
        >
          <BellRing className="h-4 w-4 text-cyan-300" />
          <p className="text-xs font-semibold text-white">Test Notification</p>
          <p className="text-[11px] text-slate-400">
            Status: {notifPerm}
          </p>
        </button>

        <button
          type="button"
          onClick={() =>
            setPendingAction({
              title: "Open Smart Reminders & Alarms",
              description:
                "Open Reminders workspace to schedule alarms, alerts, and daily study sessions.",
              onConfirm: () => onOpenTab("reminders"),
            })
          }
          className="flex cursor-pointer flex-col items-start gap-1 rounded-xl border border-cyan-500/25 bg-[#080d18] p-3 text-left hover:border-cyan-400"
        >
          <AlarmClock className="h-4 w-4 text-cyan-300" />
          <p className="text-xs font-semibold text-white">Alarms &amp; Study</p>
          <p className="text-[11px] text-slate-400">Schedule alerts safely</p>
        </button>

        <button
          type="button"
          onClick={() =>
            setPendingAction({
              title: "Open Voice & Personality Settings",
              description:
                "Open JASSI AI settings to configure language, speaking style, and mic permissions.",
              onConfirm: () => onOpenTab("settings"),
            })
          }
          className="flex cursor-pointer flex-col items-start gap-1 rounded-xl border border-cyan-500/25 bg-[#080d18] p-3 text-left hover:border-cyan-400"
        >
          <Settings className="h-4 w-4 text-cyan-300" />
          <p className="text-xs font-semibold text-white">Assistant Settings</p>
          <p className="text-[11px] text-slate-400">Voice &amp; mic controls</p>
        </button>
      </div>

      {/* Native Android Kotlin Intent Controls */}
      <div className="space-y-2 rounded-xl border border-cyan-500/20 bg-[#04070e] p-3.5">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-cyan-300">
            Native Android Kotlin Controls
          </p>
          <span className="inline-flex items-center gap-1 text-[10px] text-slate-400">
            <ExternalLink className="h-3 w-3" />
            android/ DeviceIntegrationManager.kt
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {androidIntentCatalog.map((item) => (
            <div
              key={item.name}
              className="rounded-lg border border-slate-800 bg-[#080d18] p-2.5"
            >
              <p className="text-xs font-semibold text-cyan-100">{item.name}</p>
              <p className="mt-0.5 font-mono text-[10px] text-cyan-300/80">
                {item.intent}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                {item.permission}
              </p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
