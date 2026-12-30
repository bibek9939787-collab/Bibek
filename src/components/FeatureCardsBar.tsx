import {
  Bell,
  Code2,
  FileSearch,
  Globe,
  Mic,
  Smartphone,
  Sparkles,
  UserCheck,
  Wifi,
  WifiOff,
} from "lucide-react";
import type { AssistantPersonalityStyle, WorkspaceTab } from "../types";

interface FeatureCardsBarProps {
  activeTab: WorkspaceTab;
  isOffline: boolean;
  isMicActive: boolean;
  pendingRemindersCount: number;
  personalityStyle: AssistantPersonalityStyle;
  onSelectTab: (tab: WorkspaceTab) => void;
  onToggleVoiceChat: () => void;
}

const PERSONALITY_BADGES: Record<AssistantPersonalityStyle, string> = {
  friendly: "Friendly",
  tutor: "Tutor",
  concise: "Concise",
  formal: "Formal",
};

export function FeatureCardsBar({
  activeTab,
  isOffline,
  isMicActive,
  pendingRemindersCount,
  personalityStyle,
  onSelectTab,
  onToggleVoiceChat,
}: FeatureCardsBarProps) {
  const cards: Array<{
    id: string;
    tab: WorkspaceTab;
    title: string;
    subtitle: string;
    badge: string;
    accent: "cyan" | "amber" | "emerald";
    icon: typeof Mic;
    action?: () => void;
  }> = [
    {
      id: "voice",
      tab: "chat",
      title: "1. Voice AI",
      subtitle: "Hi/Ne/En female loop",
      badge: isMicActive ? "LIVE MIC" : "Ready",
      accent: isMicActive ? "emerald" : "cyan",
      icon: Mic,
      action: onToggleVoiceChat,
    },
    {
      id: "internet",
      tab: "search",
      title: "2. Real-Time Web",
      subtitle: "Search, weather, sports",
      badge: isOffline ? "Offline" : "Live",
      accent: isOffline ? "amber" : "emerald",
      icon: Globe,
    },
    {
      id: "device",
      tab: "device",
      title: "3. Phone Control",
      subtitle: "Intents, apps & safety",
      badge: "Confirmed",
      accent: "cyan",
      icon: Smartphone,
    },
    {
      id: "reminders",
      tab: "reminders",
      title: "4. Smart Reminders",
      subtitle: "Edit, alerts & daily study",
      badge: `${pendingRemindersCount} Pending`,
      accent: pendingRemindersCount > 0 ? "amber" : "cyan",
      icon: Bell,
    },
    {
      id: "personality",
      tab: "settings",
      title: "5. AI Personality",
      subtitle: "Style, voice & language",
      badge: PERSONALITY_BADGES[personalityStyle],
      accent: "cyan",
      icon: UserCheck,
    },
    {
      id: "offline",
      tab: "offline",
      title: "6. Offline AI",
      subtitle: "Local math, notes & cmds",
      badge: isOffline ? "OFFLINE" : "ONLINE",
      accent: isOffline ? "amber" : "emerald",
      icon: isOffline ? WifiOff : Wifi,
    },
    {
      id: "documents",
      tab: "image",
      title: "7. Docs & OCR",
      subtitle: "Photos, PDFs & diagrams",
      badge: "OCR + PDF",
      accent: "cyan",
      icon: FileSearch,
    },
    {
      id: "coding",
      tab: "coding",
      title: "8. Coding Studio",
      subtitle: "Generate, fix & preview",
      badge: "10 Langs",
      accent: "cyan",
      icon: Code2,
    },
    {
      id: "imagegen",
      tab: "imagegen",
      title: "9. AI Image Gen",
      subtitle: "Text prompt to art + save",
      badge: "Studio",
      accent: "cyan",
      icon: Sparkles,
    },
  ];

  return (
    <section
      aria-label="9 Core JASSI AI Feature Cards"
      className="grid shrink-0 grid-cols-3 gap-1.5 sm:grid-cols-3 lg:grid-cols-9"
    >
      {cards.map((card) => {
        const Icon = card.icon;
        const isActive =
          card.id === "voice"
            ? isMicActive || activeTab === "chat"
            : activeTab === card.tab;
        const badgeClass =
          card.accent === "amber"
            ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
            : card.accent === "emerald"
              ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-200"
              : "border-cyan-400/40 bg-cyan-500/15 text-cyan-200";

        return (
          <button
            key={card.id}
            type="button"
            onClick={() => {
              onSelectTab(card.tab);
              if (card.action && card.id === "voice" && !isMicActive) {
                card.action();
              }
            }}
            className={`group relative flex cursor-pointer flex-col justify-between gap-1 overflow-hidden rounded-xl border p-2 text-left transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_0_20px_rgba(34,211,238,0.22)] ${
              isActive
                ? "border-cyan-300 bg-cyan-500/15 shadow-[0_0_18px_rgba(34,211,238,0.24)]"
                : "border-cyan-400/30 bg-black/90 hover:border-cyan-300/70"
            }`}
          >
            <div className="flex items-center justify-between gap-1">
              <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md border border-cyan-400/35 bg-cyan-500/10 text-cyan-300 transition-transform duration-300 group-hover:scale-105">
                <Icon className="h-3.5 w-3.5" />
              </div>
              <span
                className={`truncate rounded border px-1 py-0.5 text-[9px] font-semibold tracking-wide ${badgeClass}`}
              >
                {card.badge}
              </span>
            </div>
            <div className="min-w-0">
              <p className="truncate font-display text-[11px] font-semibold text-white">
                {card.title}
              </p>
              <p className="truncate text-[9px] text-slate-400">
                {card.subtitle}
              </p>
            </div>
          </button>
        );
      })}
    </section>
  );
}
