import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  Bell,
  Brain,
  Calculator,
  CalendarDays,
  Camera,
  Code2,
  Ear,
  Globe,
  HeartHandshake,
  Image as ImageIcon,
  Info,
  LayoutTemplate,
  Lock,
  Maximize2,
  MessageSquare,
  Mic,
  MicOff,
  Minimize2,
  RotateCcw,
  Settings,
  StickyNote,
  Volume2,
  Wifi,
  WifiOff,
  X,
} from "lucide-react";
import {
  AiImageGeneratorModule,
  type AiImageGeneratorVoiceTrigger,
} from "./components/AiImageGeneratorModule";
import { AssistantHubModule } from "./components/AssistantHubModule";
import { CalculatorModule } from "./components/CalculatorModule";
import { ChatPanel } from "./components/ChatPanel";
import {
  CodingStudioModule,
  type CodingStudioVoiceTrigger,
} from "./components/coding/CodingStudioModule";
import { WebsiteStudioModule } from "./components/coding/WebsiteStudioModule";
import { CreatorsModal } from "./components/CreatorsModal";
import { DeviceControlModule } from "./components/DeviceControlModule";
import { FeatureCardsBar } from "./components/FeatureCardsBar";
import { HolographicOrb } from "./components/HolographicOrb";
import {
  ImageVisionModule,
  type ImageVisionVoiceTrigger,
} from "./components/ImageVisionModule";
import { MemoryModule } from "./components/MemoryModule";
import { NotesRemindersModule } from "./components/NotesRemindersModule";
import { OfflineAiModule } from "./components/OfflineAiModule";
import { PrivacySecurityModule } from "./components/PrivacySecurityModule";
import { SettingsMoreModule } from "./components/SettingsMoreModule";
import { SyncCenterModule } from "./components/SyncCenterModule";
import { SystemInfoPanel } from "./components/SystemInfoPanel";
import { VoiceCommandsPanel } from "./components/VoiceCommandsPanel";
import { VoiceWaveform } from "./components/VoiceWaveform";
import {
  WebSearchModule,
  type InternetSubTab,
  type WebSearchVoiceTrigger,
} from "./components/WebSearchModule";
import { VisualCompanionModule } from "./components/VisualCompanionModule";
import { WellnessCompanionModule } from "./components/WellnessCompanionModule";
import { useJassiVoice } from "./hooks/useJassiVoice";
import {
  loadApprovedMemories,
  retrieveRelevantMemories,
  saveApprovedMemories,
  type MemoryItem,
} from "./utils/aiMemory";
import { runOfflineAssistant } from "./utils/offlineAiEngine";
import {
  clearEncryptedVault,
  clearPinRecord,
  DEFAULT_PRIVACY_SETTINGS,
  hasPinConfigured,
  loadEncryptedVault,
  loadPrivacySettings,
  saveEncryptedVault,
  savePrivacySettings,
} from "./utils/secureVault";
import { autoCategorizeNote } from "./utils/smartNotes";
import {
  loadLastSyncAt,
  loadSyncEnabled,
  saveLastSyncAt,
  saveSyncEnabled,
} from "./utils/syncEngine";
import {
  parseConfirmationReply,
  routeVoiceCommand,
  type VoiceCommandAction,
} from "./utils/voiceCommandRouter";
import {
  formatHotkeyLabel,
  isEditableTarget,
  isFunctionKeyCode,
  loadVoiceHotkey,
  matchesHotkey,
  saveVoiceHotkey,
  type VoiceHotkeyConfig,
} from "./utils/voiceHotkey";
import { retryWithExponentialBackoff } from "./utils/voiceStateMachine";
import {
  CREATOR_CREDIT,
  type AssistantPersonalityStyle,
  type AssistantPhase,
  type AutomationRoutine,
  type CalendarEventItem,
  type ChatMessage,
  type GroundingSource,
  type LanguageMode,
  type NoteItem,
  type PrivacySettings,
  type ReminderItem,
  type WorkspaceTab,
} from "./types";

const STORAGE_KEY = "jassi_ai_chat_history_v2";
const CALENDAR_STORAGE_KEY = "jassi_ai_calendar_v1";
const ROUTINES_STORAGE_KEY = "jassi_ai_routines_v1";
const NOTES_STORAGE_KEY = "jassi_ai_notes_v1";
const REMINDERS_STORAGE_KEY = "jassi_ai_reminders_v1";
const LANGUAGE_STORAGE_KEY = "jassi_ai_language_v1";
const PERSONALITY_STORAGE_KEY = "jassi_ai_personality_v1";
const PITCH_STORAGE_KEY = "jassi_voice_pitch_v1";
const JASSI_LOGO_SRC = "/src/assets/images/jassi_cyan_logo_1797388205894.jpg";
const JASSI_ROBOT_SRC = "/src/assets/images/jassi_robot_assistant_1797388206480.jpg";

const DEFAULT_ROUTINES: AutomationRoutine[] = [
  {
    id: "routine-morning-briefing",
    name: "Morning Briefing",
    description:
      "Fetch live weather, summarize today's calendar & pending reminders, and speak aloud.",
    steps: [
      "Fetch live Open-Meteo weather for your selected city",
      "Check today's Calendar events & pending Reminders",
      "Read Morning Briefing summary aloud",
    ],
    requiresConfirmation: true,
  },
  {
    id: "routine-news-digest",
    name: "Global Tech & News Digest",
    description:
      "Run verified real-time search for top technology & science headlines.",
    steps: [
      "Query live /api/search with Google Search grounding",
      "Speak verified headlines aloud",
    ],
    requiresConfirmation: true,
  },
  {
    id: "routine-study-kickoff",
    name: "Study Focus Kickoff",
    description: "Summarize pending reminders and open Notes workspace.",
    steps: ["Check pending reminders", "Switch workspace to Notes"],
    requiresConfirmation: true,
  },
];

function loadCalendarEvents(): CalendarEventItem[] {
  try {
    const raw = localStorage.getItem(CALENDAR_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadAutomationRoutines(): AutomationRoutine[] {
  try {
    const raw = localStorage.getItem(ROUTINES_STORAGE_KEY);
    if (!raw) return DEFAULT_ROUTINES;
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) && parsed.length > 0
      ? parsed
      : DEFAULT_ROUTINES;
  } catch {
    return DEFAULT_ROUTINES;
  }
}

function loadCurrentNotes(): NoteItem[] {
  try {
    const raw = localStorage.getItem(NOTES_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadCurrentReminders(): ReminderItem[] {
  try {
    const raw = localStorage.getItem(REMINDERS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function formatTimeNow(): string {
  return new Date().toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
  });
}

function createInitialGreeting(): ChatMessage {
  return {
    id: "jassi-greeting",
    role: "assistant",
    text: "Hello Boss! I am **JASSI AI**. Tap the central orb or **Start Voice** to speak in **English**, **हिन्दी**, or **नेपाली**.",
    timestamp: formatTimeNow(),
    language: "en",
  };
}

function loadStoredMessages(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [createInitialGreeting()];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) {
      return parsed;
    }
  } catch {
    // ignore corrupted storage
  }
  return [createInitialGreeting()];
}

const WORKSPACE_TABS: Array<{
  id: WorkspaceTab;
  label: string;
  icon: typeof MessageSquare;
}> = [
  { id: "chat", label: "Chat", icon: MessageSquare },
  { id: "image", label: "Image", icon: ImageIcon },
  { id: "calculator", label: "Calculator", icon: Calculator },
  { id: "search", label: "Web Search", icon: Globe },
  { id: "notes", label: "Notes", icon: StickyNote },
  { id: "reminders", label: "Reminders", icon: Bell },
  { id: "settings", label: "Settings", icon: Settings },
  { id: "more", label: "More", icon: Info },
];

function loadStoredLanguage(): LanguageMode {
  try {
    const raw = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (raw === "en" || raw === "hi" || raw === "ne" || raw === "auto") {
      return raw;
    }
  } catch {
    // ignore
  }
  return "auto";
}

function loadStoredPersonality(): AssistantPersonalityStyle {
  try {
    const raw = localStorage.getItem(PERSONALITY_STORAGE_KEY);
    if (
      raw === "friendly" ||
      raw === "tutor" ||
      raw === "concise" ||
      raw === "formal"
    ) {
      return raw;
    }
  } catch {
    // ignore
  }
  return "friendly";
}

function loadStoredVoicePitch(): number {
  try {
    const raw = Number(localStorage.getItem(PITCH_STORAGE_KEY));
    if (Number.isFinite(raw) && raw >= 0.85 && raw <= 1.25) {
      return raw;
    }
  } catch {
    // ignore
  }
  return 1.07;
}

export default function App() {
  const [messages, setMessages] = useState<ChatMessage[]>(loadStoredMessages);
  const [inputValue, setInputValue] = useState<string>("");
  const [language, setLanguage] = useState<LanguageMode>(loadStoredLanguage);
  const [personalityStyle, setPersonalityStyle] =
    useState<AssistantPersonalityStyle>(loadStoredPersonality);
  const [voicePitch, setVoicePitch] = useState<number>(loadStoredVoicePitch);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>("chat");
  const [internetSubTab, setInternetSubTab] =
    useState<InternetSubTab>("search");
  const [memories, setMemories] = useState<MemoryItem[]>(loadApprovedMemories);
  const [notes, setNotes] = useState<NoteItem[]>(loadCurrentNotes);
  const [reminders, setReminders] = useState<ReminderItem[]>(
    loadCurrentReminders
  );
  const [calendarEvents, setCalendarEvents] =
    useState<CalendarEventItem[]>(loadCalendarEvents);
  const [routines, setRoutines] = useState<AutomationRoutine[]>(
    loadAutomationRoutines
  );
  const [manualOfflineMode, setManualOfflineMode] = useState<boolean>(false);
  const [privacySettings, setPrivacySettings] = useState<PrivacySettings>(
    loadPrivacySettings
  );
  const [isVaultLocked, setIsVaultLocked] = useState<boolean>(() => {
    const s = loadPrivacySettings();
    return Boolean(s.pinEnabled && hasPinConfigured());
  });
  const [activeSessionPin, setActiveSessionPin] = useState<string | null>(null);
  const [syncEnabled, setSyncEnabled] = useState<boolean>(loadSyncEnabled);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(loadLastSyncAt);
  const [workspaceExpanded, setWorkspaceExpanded] = useState<boolean>(false);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [logoImgFailed, setLogoImgFailed] = useState<boolean>(false);
  const [robotImgFailed, setRobotImgFailed] = useState<boolean>(false);
  const [nowDate, setNowDate] = useState<Date>(() => new Date());
  const [online, setOnline] = useState<boolean>(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );
  const [infoModal, setInfoModal] = useState<{
    open: boolean;
    section: "about" | "safety";
  }>({ open: false, section: "about" });

  // Universal Voice-Control Triggers & Confirmation State
  const [webSearchTrigger, setWebSearchTrigger] =
    useState<WebSearchVoiceTrigger | null>(null);
  const [imageVisionTrigger, setImageVisionTrigger] =
    useState<ImageVisionVoiceTrigger | null>(null);
  const [imageGenTrigger, setImageGenTrigger] =
    useState<AiImageGeneratorVoiceTrigger | null>(null);
  const [codingTrigger, setCodingTrigger] =
    useState<CodingStudioVoiceTrigger | null>(null);
  const [pendingVoiceConfirm, setPendingVoiceConfirm] = useState<{
    label: string;
    prompt: string;
    action: VoiceCommandAction;
  } | null>(null);
  const [voiceHotkey, setVoiceHotkey] =
    useState<VoiceHotkeyConfig>(loadVoiceHotkey);
  const [isRecordingHotkey, setIsRecordingHotkey] = useState<boolean>(false);
  const pushToTalkActiveRef = useRef<boolean>(false);
  const [lastVoiceActionLabel, setLastVoiceActionLabel] = useState<string>(
    "Ready · Say Hey Jassi or tap Start Voice"
  );
  const voiceTriggerIdRef = useRef<number>(1);

  const messagesRef = useRef<ChatMessage[]>(messages);
  messagesRef.current = messages;
  const notesRef = useRef<NoteItem[]>(notes);
  notesRef.current = notes;
  const remindersRef = useRef<ReminderItem[]>(reminders);
  remindersRef.current = reminders;
  const memoriesRef = useRef<MemoryItem[]>(memories);
  memoriesRef.current = memories;
  const languageRef = useRef<LanguageMode>(language);
  languageRef.current = language;
  const personalityRef = useRef<AssistantPersonalityStyle>(personalityStyle);
  personalityRef.current = personalityStyle;
  const firedReminderKeysRef = useRef<Set<string>>(new Set());
  const isSendingRef = useRef<boolean>(false);
  const lastQueryRef = useRef<{ text: string; at: number }>({
    text: "",
    at: 0,
  });

  useEffect(() => {
    const clockTimer = setInterval(() => {
      setNowDate(new Date());
    }, 1000);

    const onOnline = () => setOnline(true);
    const onOffline = () => setOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);

    return () => {
      clearInterval(clockTimer);
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages.slice(-40)));
    } catch {
      // ignore
    }
  }, [messages]);

  useEffect(() => {
    saveApprovedMemories(memories);
  }, [memories]);

  useEffect(() => {
    try {
      localStorage.setItem(NOTES_STORAGE_KEY, JSON.stringify(notes));
      if (privacySettings.pinEnabled && activeSessionPin) {
        void saveEncryptedVault(activeSessionPin, {
          notes,
          reminders,
          chats: messages.slice(-40),
        });
      }
    } catch {
      // ignore
    }
  }, [notes, reminders, messages, privacySettings.pinEnabled, activeSessionPin]);

  useEffect(() => {
    try {
      localStorage.setItem(REMINDERS_STORAGE_KEY, JSON.stringify(reminders));
    } catch {
      // ignore
    }
  }, [reminders]);

  useEffect(() => {
    savePrivacySettings(privacySettings);
  }, [privacySettings]);

  useEffect(() => {
    saveSyncEnabled(syncEnabled);
  }, [syncEnabled]);

  useEffect(() => {
    try {
      localStorage.setItem(CALENDAR_STORAGE_KEY, JSON.stringify(calendarEvents));
    } catch {
      // ignore
    }
  }, [calendarEvents]);

  useEffect(() => {
    try {
      localStorage.setItem(ROUTINES_STORAGE_KEY, JSON.stringify(routines));
    } catch {
      // ignore
    }
  }, [routines]);

  useEffect(() => {
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, language);
    } catch {
      // ignore
    }
  }, [language]);

  useEffect(() => {
    try {
      localStorage.setItem(PERSONALITY_STORAGE_KEY, personalityStyle);
    } catch {
      // ignore
    }
  }, [personalityStyle]);

  useEffect(() => {
    try {
      localStorage.setItem(PITCH_STORAGE_KEY, String(voicePitch));
    } catch {
      // ignore
    }
  }, [voicePitch]);

  // Scheduled notification check for enabled reminders matching HH:MM
  useEffect(() => {
    const checkDueReminders = () => {
      if (typeof Notification === "undefined" || Notification.permission !== "granted") {
        return;
      }
      const d = new Date();
      const hhmm = `${String(d.getHours()).padStart(2, "0")}:${String(
        d.getMinutes()
      ).padStart(2, "0")}`;
      const dayKey = `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}-${hhmm}`;
      for (const rem of remindersRef.current) {
        if (rem.completed || rem.notifyEnabled === false) continue;
        const due = rem.dueTime.trim();
        if (due === hhmm) {
          const uniq = `${rem.id}:${dayKey}`;
          if (!firedReminderKeysRef.current.has(uniq)) {
            firedReminderKeysRef.current.add(uniq);
            new Notification("JASSI AI Reminder", {
              body: `${rem.title} (${rem.dueTime})`,
            });
          }
        }
      }
    };
    const timer = window.setInterval(checkDueReminders, 20000);
    return () => window.clearInterval(timer);
  }, []);

  const addSmartNoteRecord = useCallback((title: string, content: string) => {
    const nowIso = new Date().toISOString();
    const item: NoteItem = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: title.trim() || "Untitled Note",
      content: content.trim(),
      category: autoCategorizeNote(title, content),
      pinned: false,
      todos: [],
      updatedAtIso: nowIso,
      updatedAt: new Date().toLocaleString([], {
        month: "short",
        day: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      }),
    };
    setNotes((prev) => [item, ...prev]);
  }, []);

  const addReminderRecord = useCallback((title: string, dueTime: string) => {
    const item: ReminderItem = {
      id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      title: title.trim(),
      dueTime: dueTime.trim() || "Today",
      completed: false,
      updatedAtIso: new Date().toISOString(),
    };
    setReminders((prev) => [item, ...prev]);
  }, []);

  const sendMessageRef = useRef<(text: string) => Promise<void>>(async () => {});
  const voiceCommandHandlerRef = useRef<(transcript: string) => Promise<void>>(
    async () => {}
  );

  const voice = useJassiVoice({
    language,
    voicePitch,
    onFinalTranscript: (transcript) => {
      void voiceCommandHandlerRef.current(transcript);
    },
  });

  useEffect(() => {
    saveVoiceHotkey(voiceHotkey);
  }, [voiceHotkey]);

  useEffect(() => {
    if (!voiceHotkey.enabled || isRecordingHotkey) {
      pushToTalkActiveRef.current = false;
      return;
    }

    const hotkeyLabel = formatHotkeyLabel(voiceHotkey);
    const hasModifier =
      voiceHotkey.ctrl || voiceHotkey.alt || voiceHotkey.meta;

    const releasePushToTalk = () => {
      if (!pushToTalkActiveRef.current) return;
      pushToTalkActiveRef.current = false;
      setLastVoiceActionLabel(`Hotkey Released (${hotkeyLabel}) · Processing`);
      voice.stopAllListening();
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;
      if (
        isEditableTarget(event.target) &&
        !hasModifier &&
        !isFunctionKeyCode(voiceHotkey.code)
      ) {
        return;
      }
      if (!matchesHotkey(event, voiceHotkey)) return;

      event.preventDefault();

      if (voiceHotkey.mode === "push_to_talk") {
        if (
          !pushToTalkActiveRef.current &&
          !voice.handsFreeActive &&
          voice.micStatus !== "listening" &&
          voice.micStatus !== "requesting"
        ) {
          pushToTalkActiveRef.current = true;
          setLastVoiceActionLabel(`Push-to-Talk (${hotkeyLabel}) · Listening`);
          voice.toggleDirectListening();
        }
        return;
      }

      const willStop =
        voice.handsFreeActive ||
        voice.micStatus === "listening" ||
        voice.micStatus === "requesting";
      setLastVoiceActionLabel(
        willStop
          ? `Hotkey (${hotkeyLabel}) · Listening Stopped`
          : `Hotkey (${hotkeyLabel}) · Listening`
      );
      voice.toggleDirectListening();
    };

    const handleKeyUp = (event: KeyboardEvent) => {
      if (!pushToTalkActiveRef.current || voiceHotkey.mode !== "push_to_talk") {
        return;
      }
      const primaryReleased =
        (voiceHotkey.code && event.code === voiceHotkey.code) ||
        (voiceHotkey.key &&
          event.key.toLowerCase() === voiceHotkey.key.toLowerCase());
      const modifierReleased =
        (voiceHotkey.ctrl &&
          (event.code === "ControlLeft" || event.code === "ControlRight")) ||
        (voiceHotkey.alt &&
          (event.code === "AltLeft" || event.code === "AltRight")) ||
        (voiceHotkey.shift &&
          (event.code === "ShiftLeft" || event.code === "ShiftRight")) ||
        (voiceHotkey.meta &&
          (event.code === "MetaLeft" || event.code === "MetaRight"));

      if (primaryReleased || modifierReleased) {
        releasePushToTalk();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", releasePushToTalk);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", releasePushToTalk);
    };
  }, [
    isRecordingHotkey,
    voiceHotkey,
    voice.handsFreeActive,
    voice.micStatus,
    voice.stopAllListening,
    voice.toggleDirectListening,
  ]);

  const nextTriggerId = useCallback(() => {
    voiceTriggerIdRef.current += 1;
    return voiceTriggerIdRef.current;
  }, []);

  const executeConfirmedVoiceAction = useCallback(
    (action: VoiceCommandAction) => {
      switch (action.type) {
        case "device_open_app": {
          setActiveTab("device");
          const msg = `Web browser security prevents launching ${action.appName} directly. Open the JASSI AI Android app to launch installed apps with native Android Intents.`;
          setLastVoiceActionLabel(`Phone Control · ${action.appName} (Android Intent)`);
          voice.speakText(msg, "en", true);
          break;
        }
        case "device_open_setting": {
          setActiveTab("device");
          const msg = `I opened Phone Control. Browsers cannot toggle ${action.label} directly; use the JASSI AI Android app to open Android system settings safely.`;
          setLastVoiceActionLabel(`Phone Control · ${action.label} (Android Intent)`);
          voice.speakText(msg, "en", true);
          break;
        }
        case "device_set_alarm": {
          const hh = String(action.hour ?? 7).padStart(2, "0");
          const mm = String(action.minute ?? 0).padStart(2, "0");
          addReminderRecord(`Alarm: ${action.label}`, `${hh}:${mm}`);
          setActiveTab("reminders");
          setLastVoiceActionLabel(`Alarm saved in Reminders (${hh}:${mm})`);
          voice.speakText(
            `I saved an alarm reminder for ${hh}:${mm} in Reminders. Native Clock alarm intents trigger automatically in the Android app.`,
            "en",
            true
          );
          break;
        }
        case "reminder_create": {
          const newItem: ReminderItem = {
            id: `rem-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
            title: action.title,
            dueTime: action.dueTime,
            completed: false,
            dailyStudy: action.dailyStudy,
            notifyEnabled: true,
            updatedAtIso: new Date().toISOString(),
          };
          setReminders((prev) => [newItem, ...prev]);
          setActiveTab("reminders");
          setLastVoiceActionLabel(`Reminder saved · ${action.title}`);
          voice.speakText(
            `Reminder saved: ${action.title} for ${action.dueTime}.`,
            "en",
            true
          );
          break;
        }
        case "reminder_delete_completed": {
          const completedCount = remindersRef.current.filter(
            (r) => r.completed
          ).length;
          if (completedCount === 0) {
            setLastVoiceActionLabel("Smart Reminders · No completed items");
            voice.speakText(
              "You have no completed reminders to delete, Boss.",
              "en",
              true
            );
          } else {
            setReminders((prev) => prev.filter((r) => !r.completed));
            setActiveTab("reminders");
            setLastVoiceActionLabel(
              `Deleted ${completedCount} completed reminder(s)`
            );
            voice.speakText(
              `Deleted ${completedCount} completed reminder${
                completedCount === 1 ? "" : "s"
              }, Boss.`,
              "en",
              true
            );
          }
          break;
        }
        default:
          break;
      }
    },
    [addReminderRecord, voice]
  );

  const executeVoiceAction = useCallback(
    async (action: VoiceCommandAction, rawTranscript: string, label: string) => {
      setLastVoiceActionLabel(label);

      switch (action.type) {
        case "voice_listen": {
          voice.speakText("Ji Boss, main sun rahi hoon. Boliye.", "hi", true);
          return;
        }
        case "voice_stop": {
          voice.stopAllListening();
          setLastVoiceActionLabel("Voice Chat Stopped");
          return;
        }
        case "voice_pause": {
          if (!voice.isPaused) voice.togglePauseListening();
          setLastVoiceActionLabel("Voice Assistant · Paused");
          return;
        }
        case "voice_mute": {
          if (!voice.isMuted) voice.toggleMute();
          setLastVoiceActionLabel("Voice Assistant · Speaker Muted");
          return;
        }
        case "voice_resume": {
          if (voice.isMuted) voice.toggleMute();
          if (voice.isPaused) voice.togglePauseListening();
          voice.speakText("Voice resumed, Boss. Ready for your command.", "en", true);
          return;
        }
        case "voice_speed": {
          const next =
            action.delta === "slower"
              ? Math.max(0.75, Number((voice.voiceSpeed - 0.12).toFixed(2)))
              : Math.min(1.35, Number((voice.voiceSpeed + 0.12).toFixed(2)));
          voice.setVoiceSpeed(next);
          voice.speakText(
            `Speaking speed adjusted to ${Math.round(next * 100)} percent.`,
            "en",
            true
          );
          return;
        }
        case "internet_search": {
          setInternetSubTab("search");
          setActiveTab("search");
          setWebSearchTrigger({
            id: nextTriggerId(),
            type: "search",
            query: action.query,
          });
          return;
        }
        case "internet_weather": {
          setInternetSubTab("weather");
          setActiveTab("search");
          setWebSearchTrigger({
            id: nextTriggerId(),
            type: "weather",
            city: action.city,
          });
          return;
        }
        case "internet_news": {
          setInternetSubTab("sports");
          setActiveTab("search");
          setWebSearchTrigger({
            id: nextTriggerId(),
            type: action.category,
            topic: action.topic,
          });
          return;
        }
        case "internet_time": {
          setInternetSubTab("clock");
          setActiveTab("search");
          setWebSearchTrigger({
            id: nextTriggerId(),
            type: "clock",
            zoneLabel: action.zoneLabel,
            timeZone: action.timeZone,
          });
          return;
        }
        case "internet_currency": {
          setInternetSubTab("currency");
          setActiveTab("search");
          setWebSearchTrigger({
            id: nextTriggerId(),
            type: "currency",
            amount: action.amount,
            from: action.from,
            to: action.to,
          });
          return;
        }
        case "reminder_show": {
          setActiveTab("reminders");
          const pending = remindersRef.current.filter((r) => !r.completed);
          if (pending.length === 0) {
            voice.speakText("You have no pending reminders, Boss.", "en", true);
          } else {
            const summary = pending
              .slice(0, 3)
              .map((r) => `${r.title} at ${r.dueTime}`)
              .join(", ");
            voice.speakText(
              `You have ${pending.length} pending reminder${
                pending.length === 1 ? "" : "s"
              }: ${summary}.`,
              "en",
              true
            );
          }
          return;
        }
        case "personality_set_language": {
          setLanguage(action.targetLanguage);
          const reply =
            action.targetLanguage === "hi"
              ? "ठीक है बॉस, अब मैं हिंदी में बात करूँगी।"
              : action.targetLanguage === "ne"
                ? "हवस् बॉस, अब म नेपालीमा कुरा गर्नेछु।"
                : "Okay Boss, I will speak in English now.";
          voice.speakText(reply, action.targetLanguage, true);
          return;
        }
        case "personality_remember_language": {
          const langLabel =
            languageRef.current === "hi"
              ? "Hindi"
              : languageRef.current === "ne"
                ? "Nepali"
                : languageRef.current === "en"
                  ? "English"
                  : "Auto (Hindi/Nepali/English)";
          const nowIso = new Date().toISOString();
          const item: MemoryItem = {
            id: `mem-${Date.now()}`,
            content: `User's preferred language is ${langLabel}.`,
            category: "preference",
            approved: true,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          setMemories((prev) => [
            item,
            ...prev.filter(
              (m) => !m.content.startsWith("User's preferred language")
            ),
          ]);
          voice.speakText(
            `Got it, Boss. I saved your language preference: ${langLabel}.`,
            "en",
            true
          );
          return;
        }
        case "personality_change_voice": {
          const nextPitch =
            voicePitch < 1.04 ? 1.08 : voicePitch < 1.12 ? 1.14 : 1.0;
          setVoicePitch(nextPitch);
          voice.speakText(
            "I updated my female voice tone for you, Boss. How does this sound?",
            "en",
            true
          );
          return;
        }
        case "personality_set_style": {
          setPersonalityStyle(action.style);
          voice.speakText(
            `Switched to ${action.style} speaking style, Boss.`,
            "en",
            true
          );
          return;
        }
        case "offline_toggle": {
          setManualOfflineMode(action.enabled);
          setActiveTab("offline");
          voice.speakText(
            action.enabled
              ? "Offline AI mode enabled. Calculator, saved notes, and offline reminders work locally without claiming online data."
              : "Online mode restored, Boss.",
            "en",
            true
          );
          return;
        }
        case "offline_calculate": {
          const calcOutcome = runOfflineAssistant({
            query: action.expression,
            language: languageRef.current,
            notes: notesRef.current,
            reminders: remindersRef.current,
          });
          setActiveTab("chat");
          setMessages((prev) => [
            ...prev,
            {
              id: `user-calc-${Date.now()}`,
              role: "user",
              text: rawTranscript,
              timestamp: formatTimeNow(),
            },
            {
              id: `assistant-calc-${Date.now() + 1}`,
              role: "assistant",
              text: calcOutcome.reply,
              timestamp: formatTimeNow(),
              language: calcOutcome.detectedLanguage,
            },
          ]);
          voice.speakText(calcOutcome.reply, calcOutcome.detectedLanguage, true);
          return;
        }
        case "offline_open_notes": {
          setActiveTab("notes");
          voice.speakText(
            `Opened your saved notes. You have ${notesRef.current.length} notes stored locally.`,
            "en",
            true
          );
          return;
        }
        case "offline_check_connection": {
          const statusMsg =
            !online
              ? "No internet connection detected. JASSI is currently in offline mode."
              : manualOfflineMode
                ? "Your device is online, but manual offline mode is turned on."
                : "Your internet connection is active and online mode is ready, Boss.";
          voice.speakText(statusMsg, "en", true);
          return;
        }
        case "doc_analyze": {
          setActiveTab("image");
          setImageVisionTrigger({
            id: nextTriggerId(),
            task: action.task,
            openPickerIfEmpty: action.preferPickerIfEmpty,
          });
          return;
        }
        case "coding_open": {
          setActiveTab("coding");
          voice.speakText(
            "AI Coding Studio is open, Boss. Describe a program or ask me to debug code.",
            "en",
            true
          );
          return;
        }
        case "coding_generate": {
          setActiveTab("coding");
          setCodingTrigger({
            id: nextTriggerId(),
            action: "generate",
            prompt: action.prompt,
            language: action.language,
          });
          return;
        }
        case "coding_find_errors": {
          setActiveTab("coding");
          setCodingTrigger({
            id: nextTriggerId(),
            action: "find_errors",
          });
          return;
        }
        case "coding_explain": {
          setActiveTab("coding");
          setCodingTrigger({
            id: nextTriggerId(),
            action: "explain",
            language: action.targetLanguage,
          });
          return;
        }
        case "imagegen_open": {
          setActiveTab("imagegen");
          voice.speakText(
            "AI Image Generator is open, Boss. Describe the image you want to create.",
            "en",
            true
          );
          return;
        }
        case "imagegen_create": {
          setActiveTab("imagegen");
          setImageGenTrigger({
            id: nextTriggerId(),
            action: "generate",
            prompt: action.prompt,
          });
          return;
        }
        case "imagegen_save": {
          setActiveTab("imagegen");
          setImageGenTrigger({
            id: nextTriggerId(),
            action: "save",
          });
          return;
        }
        case "wellness_open": {
          setActiveTab("wellness");
          voice.speakText(
            "Emotional Wellness Companion is open, Boss. I am here to listen warmly.",
            "en",
            true
          );
          return;
        }
        case "wellness_breathe": {
          setActiveTab("wellness");
          voice.speakText(
            "Opening Wellness Companion. Tap Breathe to start a calm guided breathing exercise.",
            "en",
            true
          );
          return;
        }
        case "wellness_vault": {
          setActiveTab("wellness");
          voice.speakText(
            "Opening Wellness Companion. Select Vault to view your encrypted mood history.",
            "en",
            true
          );
          return;
        }
        case "vision_open": {
          setActiveTab("vision");
          voice.speakText(
            "Visual AI Companion is open, Boss. Enable Camera Opt-in to start the live camera or upload a photo.",
            "en",
            true
          );
          return;
        }
        case "vision_qr": {
          setActiveTab("vision");
          voice.speakText(
            "Visual AI Companion is open. Select the QR / Barcode tab for safe on-device scanning.",
            "en",
            true
          );
          return;
        }
        case "vision_translate": {
          setActiveTab("vision");
          voice.speakText(
            "Visual AI Companion is ready. Choose Translate mode to read signs or menus aloud.",
            "en",
            true
          );
          return;
        }
        case "clarify": {
          if (action.suggestedTab === "reminders") setActiveTab("reminders");
          else if (action.suggestedTab === "imagegen") setActiveTab("imagegen");
          else if (action.suggestedTab === "device") setActiveTab("device");
          voice.speakText(action.prompt, "en", true);
          return;
        }
        case "chat_fallback":
        default: {
          setActiveTab("chat");
          await sendMessageRef.current(rawTranscript);
        }
      }
    },
    [
      manualOfflineMode,
      nextTriggerId,
      online,
      voice,
      voicePitch,
    ]
  );

  const handleVoiceTranscript = useCallback(
    async (transcript: string) => {
      const clean = transcript.trim();
      if (!clean) {
        voice.resumeConversationListening();
        return;
      }

      // Check pending confirmation first ("Yes/Confirm/हाँ/हो" or "No/Cancel/नहीं/होइन")
      if (pendingVoiceConfirm) {
        const reply = parseConfirmationReply(clean);
        if (reply === "confirm") {
          const actionToRun = pendingVoiceConfirm.action;
          setPendingVoiceConfirm(null);
          executeConfirmedVoiceAction(actionToRun);
          return;
        }
        if (reply === "cancel") {
          setPendingVoiceConfirm(null);
          setLastVoiceActionLabel("Action Cancelled");
          voice.speakText("Okay Boss, action cancelled.", "en", true);
          return;
        }
      }

      const routed = routeVoiceCommand(clean, languageRef.current);

      if (routed.matched && routed.requiresConfirmation) {
        setPendingVoiceConfirm({
          label: routed.statusLabel,
          prompt:
            routed.confirmationPrompt ||
            "Please confirm before JASSI executes this action.",
          action: routed.action,
        });
        setLastVoiceActionLabel(routed.statusLabel);
        voice.speakText(
          routed.confirmationPrompt ||
            "Please confirm before I continue, Boss.",
          "en",
          true
        );
        return;
      }

      if (routed.matched) {
        await executeVoiceAction(routed.action, clean, routed.statusLabel);
        return;
      }

      // Try server-side Gemini voice-intent classification only when online & command-like
      if (
        online &&
        !manualOfflineMode &&
        /\b(?:open|search|weather|news|alarm|remind|calculate|code|coding|image|picture|photo|pdf|document|offline|online|settings|wifi|language|hindi|nepali|english|speak|kholo|banao|batao|sunao|karo|padho)\b/i.test(
          clean
        )
      ) {
        try {
          setLastVoiceActionLabel("Understanding voice command…");
          const res = await fetch("/api/voice-route", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              transcript: clean,
              language: languageRef.current,
            }),
          });
          if (res.ok) {
            const intent = (await res.json()) as {
              feature?: number;
              actionType?: string;
              targetText?: string;
              dueTime?: string;
              clarification?: string;
            };
            if (intent.actionType && intent.actionType !== "chat_fallback") {
              if (intent.actionType === "clarify" && intent.clarification) {
                voice.speakText(intent.clarification, "en", true);
                setLastVoiceActionLabel("Clarification Needed");
                return;
              }
              if (intent.actionType === "reminder_create" && intent.targetText) {
                const action: VoiceCommandAction = {
                  type: "reminder_create",
                  title: intent.targetText,
                  dueTime: intent.dueTime || "Today",
                  dailyStudy: /study|padhai|homework/i.test(clean),
                };
                const prompt = `I prepared reminder "${action.title}" for ${action.dueTime}. Should I save it?`;
                setPendingVoiceConfirm({
                  label: "Smart Reminders · Confirm Before Saving",
                  prompt,
                  action,
                });
                voice.speakText(prompt, "en", true);
                return;
              }
              if (intent.actionType === "internet_weather") {
                await executeVoiceAction(
                  { type: "internet_weather", city: intent.targetText || "New Delhi" },
                  clean,
                  `Real-Time Internet · Live Weather (${intent.targetText || "New Delhi"})`
                );
                return;
              }
              if (intent.actionType === "internet_search") {
                await executeVoiceAction(
                  { type: "internet_search", query: intent.targetText || clean },
                  clean,
                  "Real-Time Internet · Searching"
                );
                return;
              }
              if (intent.actionType === "imagegen_create" && intent.targetText) {
                await executeVoiceAction(
                  { type: "imagegen_create", prompt: intent.targetText },
                  clean,
                  "AI Image Generator · Generating Image"
                );
                return;
              }
              if (intent.actionType === "coding_generate") {
                await executeVoiceAction(
                  {
                    type: "coding_generate",
                    prompt: intent.targetText || clean,
                    language: "html",
                    isWebsite: /website|html/i.test(clean),
                  },
                  clean,
                  "Coding Assistant · Generating Code"
                );
                return;
              }
            }
          }
        } catch {
          // Gracefully fall back to standard chat
        }
      }

      setActiveTab("chat");
      await sendMessageRef.current(clean);
    },
    [
      executeConfirmedVoiceAction,
      executeVoiceAction,
      manualOfflineMode,
      online,
      pendingVoiceConfirm,
      voice,
    ]
  );

  voiceCommandHandlerRef.current = handleVoiceTranscript;

  const handleSendMessage = useCallback(
    async (rawText?: string) => {
      const text = (rawText ?? inputValue).trim();
      if (!text) {
        voice.resumeConversationListening();
        return;
      }
      if (isSendingRef.current) return;

      const now = Date.now();
      if (
        lastQueryRef.current.text === text.toLowerCase() &&
        now - lastQueryRef.current.at < 2500
      ) {
        voice.resumeConversationListening();
        return;
      }

      isSendingRef.current = true;
      lastQueryRef.current = { text: text.toLowerCase(), at: now };

      voice.stopSpeaking();
      setInputValue("");
      setActiveTab("chat");

      const userMessage: ChatMessage = {
        id: `user-${now}`,
        role: "user",
        text,
        timestamp: formatTimeNow(),
      };

      const priorHistory = messagesRef.current
        .filter((m) => !m.isError && m.id !== "jassi-greeting")
        .slice(-10)
        .map((m) => ({ role: m.role, text: m.text }));

      setMessages((prev) => [...prev, userMessage]);

      // OFFLINE AI FALLBACK WHEN INTERNET IS UNAVAILABLE OR OFFLINE TEST IS ENABLED
      if (!online || manualOfflineMode) {
        const offlineOutcome = runOfflineAssistant({
          query: text,
          language: languageRef.current,
          notes: notesRef.current,
          reminders: remindersRef.current,
        });
        if (offlineOutcome.createdNote) {
          addSmartNoteRecord(
            offlineOutcome.createdNote.title,
            offlineOutcome.createdNote.content
          );
        }
        if (offlineOutcome.createdReminder) {
          addReminderRecord(
            offlineOutcome.createdReminder.title,
            offlineOutcome.createdReminder.dueTime
          );
        }
        const assistantMessage: ChatMessage = {
          id: `assistant-offline-${Date.now()}`,
          role: "assistant",
          text: offlineOutcome.reply,
          timestamp: formatTimeNow(),
          language: offlineOutcome.detectedLanguage,
        };
        setMessages((prev) => [...prev, assistantMessage]);
        isSendingRef.current = false;
        voice.speakText(
          offlineOutcome.reply,
          offlineOutcome.detectedLanguage,
          true
        );
        return;
      }

      setIsLoading(true);

      const requestId = `req-${now}-${Math.random().toString(36).slice(2, 8)}`;

      const relevantMemories = retrieveRelevantMemories(
        text,
        memoriesRef.current,
        5
      ).map((m) => m.content);

      const postChat = async () => {
        const res = await fetch("/api/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            message: text,
            language: languageRef.current,
            personalityStyle: personalityRef.current,
            history: priorHistory,
            requestId,
            approvedMemories: relevantMemories,
          }),
        });

        const rawBody = await res.text();
        let data: {
          reply?: string;
          detectedLanguage?: "en" | "hi" | "ne";
          sources?: GroundingSource[];
          error?: string;
        } = {};
        try {
          data = JSON.parse(rawBody);
        } catch {
          data = {};
        }

        if (!res.ok || !data.reply) {
          const err = new Error(
            data.error ||
              "माफ़ कीजिए बॉस, अभी जवाब नहीं मिल पाया। कृपया दोबारा पूछें।"
          ) as Error & { status?: number };
          err.status = res.status;
          throw err;
        }
        return data;
      };

      try {
        const data = await retryWithExponentialBackoff(() => postChat(), {
          maxRetries: 2,
          baseDelayMs: 600,
        });

        const assistantMessage: ChatMessage = {
          id: `assistant-${Date.now()}`,
          role: "assistant",
          text: data.reply!,
          timestamp: formatTimeNow(),
          language: data.detectedLanguage ?? "en",
          sources: data.sources,
        };

        setMessages((prev) => [...prev, assistantMessage]);
        setIsLoading(false);
        isSendingRef.current = false;

        voice.speakText(data.reply!, data.detectedLanguage ?? "en", true);
      } catch (err: unknown) {
        const errorText =
          err instanceof Error
            ? err.message
            : "माफ़ कीजिए बॉस, नेटवर्क में समस्या आ रही है। कृपया फिर से प्रयास करें।";

        setMessages((prev) => [
          ...prev,
          {
            id: `err-${Date.now()}`,
            role: "assistant",
            text: errorText,
            timestamp: formatTimeNow(),
            language: "hi",
            isError: true,
          },
        ]);
        setIsLoading(false);
        isSendingRef.current = false;

        voice.speakText(errorText, "hi", true);
      }
    },
    [
      inputValue,
      voice,
      online,
      manualOfflineMode,
      addSmartNoteRecord,
      addReminderRecord,
    ]
  );

  sendMessageRef.current = handleSendMessage;

  const handleResetChat = () => {
    voice.stopSpeaking();
    setMessages([createInitialGreeting()]);
    setActiveTab("chat");
  };

  const phase: AssistantPhase = useMemo(() => {
    if (isLoading) return "thinking";
    if (voice.isSpeaking) return "speaking";
    if (voice.micStatus === "listening" || voice.micStatus === "requesting") {
      return "listening";
    }
    if (voice.micStatus === "wake_standby") return "wake_standby";
    return "idle";
  }, [isLoading, voice.isSpeaking, voice.micStatus]);

  const isMicActive =
    voice.handsFreeActive ||
    voice.wakeModeEnabled ||
    voice.micStatus === "listening" ||
    voice.micStatus === "wake_standby" ||
    voice.micStatus === "requesting";

  const clockString = nowDate.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

  const dateString = nowDate.toLocaleDateString([], {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const statusBadge = useMemo(() => {
    if (isLoading) {
      return {
        label: "Thinking · Gemini AI",
        icon: <Mic className="h-3.5 w-3.5 text-cyan-300" />,
      };
    }
    if (voice.isSpeaking) {
      return {
        label: "Speaking Female Voice",
        icon: <Volume2 className="h-3.5 w-3.5 text-cyan-300" />,
      };
    }
    switch (voice.micStatus) {
      case "requesting":
        return {
          label: "Requesting Mic",
          icon: <Mic className="h-3.5 w-3.5 text-cyan-300" />,
        };
      case "listening":
        return {
          label: voice.awaitingWakeCommand
            ? "Wake Heard · Speak Now"
            : "Always Listening Active",
          icon: <Mic className="animate-mic-blink h-3.5 w-3.5 text-cyan-300" />,
        };
      case "wake_standby":
        return {
          label: 'Standby · Say "Hey Jassi"',
          icon: <Ear className="h-3.5 w-3.5 text-cyan-300" />,
        };
      case "error":
        return {
          label: "Mic Unavailable",
          icon: <AlertTriangle className="h-3.5 w-3.5 text-rose-400" />,
        };
      case "off":
      default:
        return {
          label: online ? "System Ready" : "Offline Mode",
          icon: <MicOff className="h-3.5 w-3.5 text-slate-400" />,
        };
    }
  }, [
    isLoading,
    online,
    voice.awaitingWakeCommand,
    voice.isSpeaking,
    voice.micStatus,
  ]);

  const isStudioMode = activeTab === "coding" || activeTab === "website";
  const isEffectiveOffline = !online || manualOfflineMode;

  const activeWorkspaceTitle =
    activeTab === "website"
      ? "WEBSITE STUDIO"
      : activeTab === "coding"
        ? "AI Coding Studio"
        : activeTab === "memory"
          ? "AI Memory Vault"
          : activeTab === "assistant"
            ? "Personal Assistant Hub"
            : activeTab === "offline"
              ? "Offline AI Mode"
              : activeTab === "privacy"
                ? "Privacy & Security Vault"
                : activeTab === "sync"
                  ? "Multi-Device Sync"
                  : activeTab === "device"
                    ? "Phone & Device Control"
                    : activeTab === "vision"
                      ? "Visual AI Companion"
                      : activeTab === "wellness"
                      ? "Emotional Wellness Companion"
                      : activeTab === "imagegen"
                      ? "AI Image Generator"
                      : activeTab === "image"
                        ? "Document & OCR Analysis"
                        : WORKSPACE_TABS.find((tab) => tab.id === activeTab)
                            ?.label ?? "Chat";

  return (
    <div className="flex min-h-dvh flex-col bg-black text-slate-100 lg:h-dvh lg:overflow-hidden">
      {/* Subtle Pure Black + Neon Cyan Radial Backlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-[radial-gradient(circle_at_50%_46%,rgba(0,229,255,0.12)_0%,rgba(29,78,216,0.06)_36%,rgba(0,0,0,0)_68%)]"
      />

      {/* TOP BAR: Clock/Date Left · JASSI AI Title Center · System Status Right */}
      <header className="relative z-20 shrink-0 border-b border-cyan-400/35 bg-black/95 px-3 py-2 sm:px-5">
        <div className="mx-auto grid max-w-[1600px] grid-cols-1 items-center gap-2 sm:grid-cols-3">
          {/* Top Left: Clock & Date */}
          <div className="flex items-center justify-between gap-3 sm:justify-start">
            <div className="flex items-baseline gap-2.5">
              <time
                dateTime={nowDate.toISOString()}
                className="font-mono text-sm font-semibold tabular-nums text-cyan-200 sm:text-base"
              >
                {clockString}
              </time>
              <span className="text-xs text-slate-400 whitespace-nowrap">
                {dateString}
              </span>
            </div>

            {/* Mobile quick Vision + Wellness + Website Studio + Code Studio + Reset */}
            <div className="flex items-center gap-1.5 sm:hidden">
              <button
                type="button"
                onClick={() =>
                  setActiveTab((prev) =>
                    prev === "vision" ? "chat" : "vision"
                  )
                }
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium ${
                  activeTab === "vision"
                    ? "border-cyan-300 bg-cyan-500/25 text-cyan-100"
                    : "border-cyan-400/35 bg-black text-cyan-200"
                }`}
              >
                <Camera className="h-3.5 w-3.5" />
                <span>{activeTab === "vision" ? "HUD" : "Cam"}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveTab((prev) =>
                    prev === "wellness" ? "chat" : "wellness"
                  )
                }
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium ${
                  activeTab === "wellness"
                    ? "border-cyan-300 bg-cyan-500/25 text-cyan-100"
                    : "border-cyan-400/35 bg-black text-cyan-200"
                }`}
              >
                <HeartHandshake className="h-3.5 w-3.5" />
                <span>{activeTab === "wellness" ? "HUD" : "Calm"}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveTab((prev) =>
                    prev === "website" ? "chat" : "website"
                  )
                }
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium ${
                  activeTab === "website"
                    ? "border-cyan-300 bg-cyan-500/25 text-cyan-100"
                    : "border-cyan-400/35 bg-black text-cyan-200"
                }`}
              >
                <LayoutTemplate className="h-3.5 w-3.5" />
                <span>{activeTab === "website" ? "HUD" : "Web"}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setActiveTab((prev) => (prev === "coding" ? "chat" : "coding"))
                }
                className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium ${
                  activeTab === "coding"
                    ? "border-cyan-300 bg-cyan-500/25 text-cyan-100"
                    : "border-cyan-400/35 bg-black text-cyan-200"
                }`}
              >
                <Code2 className="h-3.5 w-3.5" />
                <span>{activeTab === "coding" ? "HUD" : "Code"}</span>
              </button>
              <button
                type="button"
                onClick={handleResetChat}
                className="inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border border-cyan-400/35 bg-black px-2 py-1 text-xs font-medium text-cyan-200"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset</span>
              </button>
            </div>
          </div>

          {/* Top Center: JASSI AI Title */}
          <div className="flex items-center justify-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center overflow-hidden rounded-full border border-cyan-400/55 bg-black shadow-[0_0_16px_rgba(34,211,238,0.3)]">
              {!logoImgFailed ? (
                <img
                  src={JASSI_LOGO_SRC}
                  alt="JASSI AI Emblem"
                  referrerPolicy="no-referrer"
                  onError={() => setLogoImgFailed(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <Mic className="h-4 w-4 text-cyan-300" />
              )}
            </div>
            <h1 className="font-display text-xl font-bold tracking-[0.22em] text-white sm:text-2xl">
              JASSI <span className="text-cyan-300">AI</span>
            </h1>
          </div>

          {/* Top Right: ONLINE/OFFLINE Pill + System Status + Studio Launchers */}
          <div className="hidden items-center justify-end gap-2 sm:flex">
            <button
              type="button"
              onClick={() => setActiveTab("offline")}
              title="Toggle or open Offline AI Mode"
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap transition-colors ${
                isEffectiveOffline
                  ? "border-amber-400/55 bg-amber-500/15 text-amber-200"
                  : "border-emerald-400/45 bg-emerald-500/15 text-emerald-200"
              }`}
            >
              {isEffectiveOffline ? (
                <WifiOff className="h-3.5 w-3.5" />
              ) : (
                <Wifi className="h-3.5 w-3.5" />
              )}
              <span>{isEffectiveOffline ? "OFFLINE" : "ONLINE"}</span>
            </button>
            <div
              role="status"
              aria-live="polite"
              className="inline-flex items-center gap-2 rounded-lg border border-cyan-400/35 bg-black px-3 py-1.5 text-xs font-medium text-cyan-100"
            >
              {statusBadge.icon}
              <span className="whitespace-nowrap">{statusBadge.label}</span>
            </div>
            <button
              type="button"
              onClick={() =>
                setActiveTab((prev) =>
                  prev === "assistant" ? "chat" : "assistant"
                )
              }
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === "assistant"
                  ? "border-cyan-300 bg-cyan-400 text-black"
                  : "border-cyan-400/40 bg-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
              }`}
            >
              <CalendarDays className="h-3.5 w-3.5" />
              <span>Assistant</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setActiveTab((prev) =>
                  prev === "vision" ? "chat" : "vision"
                )
              }
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === "vision"
                  ? "border-cyan-300 bg-cyan-400 text-black"
                  : "border-cyan-400/40 bg-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
              }`}
            >
              <Camera className="h-3.5 w-3.5" />
              <span>Vision</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setActiveTab((prev) =>
                  prev === "wellness" ? "chat" : "wellness"
                )
              }
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === "wellness"
                  ? "border-cyan-300 bg-cyan-400 text-black"
                  : "border-cyan-400/40 bg-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
              }`}
            >
              <HeartHandshake className="h-3.5 w-3.5" />
              <span>Wellness</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setActiveTab((prev) => (prev === "memory" ? "chat" : "memory"))
              }
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === "memory"
                  ? "border-cyan-300 bg-cyan-400 text-black"
                  : "border-cyan-400/40 bg-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
              }`}
            >
              <Brain className="h-3.5 w-3.5" />
              <span>Memory</span>
            </button>
            <button
              type="button"
              onClick={() =>
                setActiveTab((prev) => (prev === "website" ? "chat" : "website"))
              }
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === "website"
                  ? "border-cyan-300 bg-cyan-400 text-black"
                  : "border-cyan-400/45 bg-cyan-500/15 text-cyan-100 hover:border-cyan-300 hover:bg-cyan-500/25"
              }`}
            >
              <LayoutTemplate className="h-3.5 w-3.5" />
              <span>
                {activeTab === "website" ? "Back to HUD" : "WEBSITE STUDIO"}
              </span>
            </button>
            <button
              type="button"
              onClick={() =>
                setActiveTab((prev) => (prev === "coding" ? "chat" : "coding"))
              }
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1 text-xs font-semibold whitespace-nowrap transition-colors ${
                activeTab === "coding"
                  ? "border-cyan-300 bg-cyan-400 text-black"
                  : "border-cyan-400/45 bg-cyan-500/15 text-cyan-100 hover:border-cyan-300 hover:bg-cyan-500/25"
              }`}
            >
              <Code2 className="h-3.5 w-3.5" />
              <span>{activeTab === "coding" ? "Back to HUD" : "Code Studio"}</span>
            </button>
            <button
              type="button"
              onClick={handleResetChat}
              title="Start new conversation"
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-black px-3 py-1 text-xs font-semibold whitespace-nowrap text-cyan-200 transition-colors hover:border-cyan-300 hover:bg-cyan-500/15"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>New Chat</span>
            </button>
          </div>
        </div>
      </header>

      {/* MAIN 16:9 HUD SHELL */}
      <main className="relative z-10 mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-3 px-3 py-3 sm:px-5 lg:min-h-0">
        {!isStudioMode && (
          <FeatureCardsBar
            activeTab={activeTab}
            isOffline={isEffectiveOffline}
            isMicActive={isMicActive}
            pendingRemindersCount={reminders.filter((r) => !r.completed).length}
            personalityStyle={personalityStyle}
            onSelectTab={setActiveTab}
            onToggleVoiceChat={voice.toggleDirectListening}
          />
        )}
        {/* MIDDLE ROW: Left Branding + Workspace · Center Holographic Orb · Right System Info */}
        <div className="grid flex-1 grid-cols-1 gap-3 lg:min-h-0 lg:grid-cols-12">
          {/* LEFT SIDE: Hello Boss & JASSI AI Branding + Active Tool Workspace */}
          <section
            aria-label="Hello Boss and Active Workspace"
            className={`flex min-h-[420px] flex-col gap-2.5 lg:min-h-0 ${
              isStudioMode
                ? "lg:col-span-12"
                : workspaceExpanded
                  ? "lg:col-span-8"
                  : "lg:col-span-4"
            }`}
          >
            {/* Hello Boss & JASSI AI Branding Card */}
            <div className="flex shrink-0 items-center justify-between gap-3 rounded-xl border border-cyan-400/35 bg-black/95 px-3.5 py-2.5 shadow-[0_0_24px_rgba(34,211,238,0.08)]">
              <div className="flex min-w-0 items-center gap-3">
                <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-cyan-400/50 bg-black shadow-[0_0_16px_rgba(34,211,238,0.22)]">
                  {!robotImgFailed ? (
                    <img
                      src={JASSI_ROBOT_SRC}
                      alt="JASSI Robot Assistant"
                      referrerPolicy="no-referrer"
                      onError={() => setRobotImgFailed(true)}
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center">
                      <Mic className="h-5 w-5 text-cyan-300" />
                    </div>
                  )}
                </div>
                <div className="min-w-0">
                  <p className="font-display text-lg font-semibold tracking-tight text-white">
                    Hello <span className="text-cyan-300">Boss</span>
                  </p>
                  <p className="truncate text-[11px] text-cyan-200/80">
                    JASSI AI · {activeWorkspaceTitle} · {CREATOR_CREDIT}
                  </p>
                </div>
              </div>

              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    setActiveTab((prev) =>
                      prev === "assistant" ? "chat" : "assistant"
                    )
                  }
                  className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    activeTab === "assistant"
                      ? "border-cyan-300 bg-cyan-500/25 text-cyan-100"
                      : "border-cyan-400/30 bg-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
                  }`}
                >
                  <CalendarDays className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Hub</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveTab((prev) =>
                      prev === "vision" ? "chat" : "vision"
                    )
                  }
                  className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    activeTab === "vision"
                      ? "border-cyan-300 bg-cyan-500/25 text-cyan-100"
                      : "border-cyan-400/30 bg-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
                  }`}
                >
                  <Camera className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Vision</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveTab((prev) =>
                      prev === "wellness" ? "chat" : "wellness"
                    )
                  }
                  className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    activeTab === "wellness"
                      ? "border-cyan-300 bg-cyan-500/25 text-cyan-100"
                      : "border-cyan-400/30 bg-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
                  }`}
                >
                  <HeartHandshake className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Wellness</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveTab((prev) =>
                      prev === "memory" ? "chat" : "memory"
                    )
                  }
                  className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    activeTab === "memory"
                      ? "border-cyan-300 bg-cyan-500/25 text-cyan-100"
                      : "border-cyan-400/30 bg-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
                  }`}
                >
                  <Brain className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Memory</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveTab((prev) =>
                      prev === "website" ? "chat" : "website"
                    )
                  }
                  className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    activeTab === "website"
                      ? "border-cyan-300 bg-cyan-500/25 text-cyan-100"
                      : "border-cyan-400/30 bg-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
                  }`}
                >
                  <LayoutTemplate className="h-3.5 w-3.5" />
                  <span>{activeTab === "website" ? "HUD" : "Website"}</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setActiveTab((prev) =>
                      prev === "coding" ? "chat" : "coding"
                    )
                  }
                  className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                    activeTab === "coding"
                      ? "border-cyan-300 bg-cyan-500/25 text-cyan-100"
                      : "border-cyan-400/30 bg-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  <span>{activeTab === "coding" ? "HUD" : "Code"}</span>
                </button>
                {!isStudioMode && (
                  <button
                    type="button"
                    onClick={() => setWorkspaceExpanded((prev) => !prev)}
                    aria-label={
                      workspaceExpanded
                        ? "Restore 3-column HUD view"
                        : "Expand workspace panel"
                    }
                    className="hidden min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg border border-cyan-400/30 bg-black text-cyan-300 transition-colors hover:border-cyan-300 hover:bg-cyan-500/15 lg:inline-flex"
                  >
                    {workspaceExpanded ? (
                      <Minimize2 className="h-3.5 w-3.5" />
                    ) : (
                      <Maximize2 className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setInfoModal({ open: true, section: "about" })
                  }
                  className="inline-flex min-h-[34px] cursor-pointer items-center rounded-lg border border-cyan-400/30 bg-black px-2.5 py-1 text-[11px] font-medium whitespace-nowrap text-cyan-200 transition-colors hover:border-cyan-300 hover:bg-cyan-500/15"
                >
                  About
                </button>
              </div>
            </div>

            {/* Live Active Workspace Content */}
            <div className="flex min-h-0 flex-1 flex-col">
              {activeTab === "chat" &&
                (privacySettings.pinEnabled &&
                privacySettings.lockPrivateChats &&
                isVaultLocked ? (
                  <section
                    aria-label="Locked Private Conversation"
                    className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-amber-500/35 bg-[#050810]/90 p-6 text-center"
                  >
                    <div className="flex h-12 w-12 items-center justify-center rounded-full border border-amber-400/50 bg-amber-500/15 text-amber-300">
                      <Lock className="h-6 w-6" />
                    </div>
                    <h2 className="font-display text-base font-semibold text-amber-200">
                      Private Conversation Protected by PIN Lock
                    </h2>
                    <p className="max-w-sm text-xs text-slate-400">
                      Unlock your Privacy Vault to view and continue saved conversations.
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveTab("privacy")}
                      className="cursor-pointer rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300"
                    >
                      Unlock in Privacy Vault
                    </button>
                  </section>
                ) : (
                  <ChatPanel
                    messages={messages}
                    inputValue={inputValue}
                    onInputChange={setInputValue}
                    onSend={handleSendMessage}
                    isLoading={isLoading}
                    isSpeaking={voice.isSpeaking}
                    onSpeakMessage={(text, lang) =>
                      voice.speakText(text, lang, false)
                    }
                    onStopSpeaking={voice.stopSpeaking}
                    interimTranscript={voice.interimTranscript}
                  />
                ))}

              {activeTab === "image" && (
                <ImageVisionModule
                  language={language}
                  voiceCommandTrigger={imageVisionTrigger}
                  onSpeakResponse={(text, lang) =>
                    voice.speakText(text, lang, true)
                  }
                />
              )}

              {activeTab === "imagegen" && (
                <AiImageGeneratorModule
                  voiceCommandTrigger={imageGenTrigger}
                  onSpeakResponse={(text, lang) =>
                    voice.speakText(text, lang, true)
                  }
                />
              )}

              {activeTab === "device" && (
                <DeviceControlModule
                  onOpenTab={(tab) => setActiveTab(tab)}
                  onSpeakText={(text) => voice.speakText(text, "en", false)}
                  onRunVoiceCommand={(cmd) => {
                    void handleVoiceTranscript(cmd);
                  }}
                />
              )}

              {activeTab === "calculator" && (
                <CalculatorModule
                  onExplainInChat={(prompt) => {
                    void handleSendMessage(prompt);
                  }}
                />
              )}

              {activeTab === "search" && (
                <WebSearchModule
                  language={language}
                  initialSubTab={internetSubTab}
                  voiceCommandTrigger={webSearchTrigger}
                  onSpeakResponse={(text, lang) =>
                    voice.speakText(text, lang, true)
                  }
                />
              )}

              {activeTab === "vision" && (
                <VisualCompanionModule
                  language={language}
                  isOffline={isEffectiveOffline}
                  onSpeakResponse={(text, lang) =>
                    voice.speakText(text, lang, false)
                  }
                  onStopSpeaking={voice.stopSpeaking}
                  onSaveToNotes={addSmartNoteRecord}
                  onNotifyStatus={setLastVoiceActionLabel}
                />
              )}

              {activeTab === "wellness" && (
                <WellnessCompanionModule
                  language={language}
                  isOffline={isEffectiveOffline}
                  onSpeakResponse={(text, lang) =>
                    voice.speakText(text, lang, false)
                  }
                  onStopSpeaking={voice.stopSpeaking}
                  onNotifyStatus={setLastVoiceActionLabel}
                />
              )}

              {activeTab === "memory" && (
                <MemoryModule
                  memories={memories}
                  onUpdateMemories={setMemories}
                  onSpeakResponse={(text, lang) =>
                    voice.speakText(text, lang, false)
                  }
                />
              )}

              {activeTab === "assistant" && (
                <AssistantHubModule
                  language={language}
                  calendarEvents={calendarEvents}
                  onUpdateCalendarEvents={setCalendarEvents}
                  routines={routines}
                  onUpdateRoutines={setRoutines}
                  reminders={reminders}
                  onLaunchWorkspace={(tab, subTab) => {
                    if (tab === "search" && subTab) {
                      setInternetSubTab(subTab);
                    }
                    setActiveTab(tab);
                  }}
                  onSpeakResponse={(text, lang) =>
                    voice.speakText(text, lang, false)
                  }
                />
              )}

              {activeTab === "offline" && (
                <OfflineAiModule
                  language={language}
                  browserOnline={online}
                  manualOfflineMode={manualOfflineMode}
                  onToggleManualOffline={setManualOfflineMode}
                  notes={notes}
                  reminders={reminders}
                  onCreateOfflineNote={addSmartNoteRecord}
                  onCreateOfflineReminder={addReminderRecord}
                  onSpeakResponse={(text, lang) =>
                    voice.speakText(text, lang, false)
                  }
                />
              )}

              {activeTab === "privacy" && (
                <PrivacySecurityModule
                  settings={privacySettings}
                  isLocked={isVaultLocked}
                  onUpdateSettings={setPrivacySettings}
                  onPinConfigured={async (pin) => {
                    setActiveSessionPin(pin);
                    setIsVaultLocked(false);
                    await saveEncryptedVault(pin, {
                      notes,
                      reminders,
                      chats: messages.slice(-40),
                    });
                  }}
                  onUnlockWithPin={async (pin) => {
                    const decrypted = await loadEncryptedVault<{
                      notes?: NoteItem[];
                      reminders?: ReminderItem[];
                      chats?: ChatMessage[];
                    }>(pin);
                    setActiveSessionPin(pin);
                    setIsVaultLocked(false);
                    if (decrypted) {
                      if (Array.isArray(decrypted.notes)) {
                        setNotes(decrypted.notes);
                      }
                      if (Array.isArray(decrypted.reminders)) {
                        setReminders(decrypted.reminders);
                      }
                    }
                    return true;
                  }}
                  onLockNow={() => {
                    setActiveSessionPin(null);
                    setIsVaultLocked(true);
                  }}
                  onExportAllData={() => {
                    const payload = {
                      exportedAt: new Date().toISOString(),
                      notes,
                      reminders,
                      calendarEvents,
                      memories,
                      chats: messages,
                    };
                    const blob = new Blob([JSON.stringify(payload, null, 2)], {
                      type: "application/json",
                    });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement("a");
                    a.href = url;
                    a.download = "jassi-ai-user-data-export.json";
                    document.body.appendChild(a);
                    a.click();
                    a.remove();
                    URL.revokeObjectURL(url);
                  }}
                  onDeleteAllData={() => {
                    clearPinRecord();
                    clearEncryptedVault();
                    setNotes([]);
                    setReminders([]);
                    setCalendarEvents([]);
                    setMemories([]);
                    setMessages([createInitialGreeting()]);
                    setPrivacySettings(DEFAULT_PRIVACY_SETTINGS);
                    setActiveSessionPin(null);
                    setIsVaultLocked(false);
                  }}
                />
              )}

              {activeTab === "sync" && (
                <SyncCenterModule
                  syncEnabled={syncEnabled}
                  lastSyncAt={lastSyncAt}
                  onToggleSync={setSyncEnabled}
                  notes={notes}
                  reminders={reminders}
                  chats={messages}
                  language={language}
                  voiceSpeed={voice.voiceSpeed}
                  voiceVolume={voice.voiceVolume}
                  manualOfflineMode={manualOfflineMode}
                  onApplySyncedState={(merged) => {
                    setNotes(merged.notes);
                    setReminders(merged.reminders);
                    setMessages(merged.chats);
                    setLanguage(merged.language);
                    voice.setVoiceSpeed(merged.voiceSpeed);
                    voice.setVoiceVolume(merged.voiceVolume);
                    saveLastSyncAt(merged.syncedAtIso);
                    setLastSyncAt(merged.syncedAtIso);
                  }}
                />
              )}

              {(activeTab === "notes" || activeTab === "reminders") && (
                <NotesRemindersModule
                  mode={activeTab}
                  notes={notes}
                  onUpdateNotes={setNotes}
                  reminders={reminders}
                  onUpdateReminders={setReminders}
                  isVaultLocked={
                    activeTab === "notes" &&
                    privacySettings.pinEnabled &&
                    privacySettings.lockSavedNotes &&
                    isVaultLocked
                  }
                  onOpenPrivacyVault={() => setActiveTab("privacy")}
                  onSpeakText={(text) => voice.speakText(text, "en", false)}
                />
              )}

              {(activeTab === "settings" || activeTab === "more") && (
                <SettingsMoreModule
                  mode={activeTab}
                  language={language}
                  onChangeLanguage={setLanguage}
                  personalityStyle={personalityStyle}
                  onChangePersonalityStyle={setPersonalityStyle}
                  voicePitch={voicePitch}
                  onChangeVoicePitch={setVoicePitch}
                  isMuted={voice.isMuted}
                  onToggleMute={voice.toggleMute}
                  voiceSpeed={voice.voiceSpeed}
                  onChangeVoiceSpeed={voice.setVoiceSpeed}
                  voiceVolume={voice.voiceVolume}
                  onChangeVoiceVolume={voice.setVoiceVolume}
                  wakeModeEnabled={voice.wakeModeEnabled}
                  onToggleWakeMode={voice.toggleWakeMode}
                  handsFreeActive={voice.handsFreeActive}
                  onToggleHandsFree={voice.toggleDirectListening}
                  voiceHotkey={voiceHotkey}
                  onChangeVoiceHotkey={setVoiceHotkey}
                  onRecordingHotkeyChange={setIsRecordingHotkey}
                  onResetChat={handleResetChat}
                />
              )}
              {activeTab === "website" && (
                <WebsiteStudioModule
                  uiLanguage={language}
                  onSpeakText={(text, lang) =>
                    voice.speakText(text, lang, false)
                  }
                />
              )}
              {activeTab === "coding" && (
                <CodingStudioModule
                  uiLanguage={language}
                  voiceCommandTrigger={codingTrigger}
                  onSaveSnippetToNotes={addSmartNoteRecord}
                  onSpeakText={(text, lang) =>
                    voice.speakText(text, lang, true)
                  }
                />
              )}
            </div>
          </section>

          {/* CENTER STAGE: Large Central Holographic Circular AI Orb */}
          {!workspaceExpanded && !isStudioMode && (
            <section
              aria-label="Central Holographic AI Orb"
              className="relative flex flex-col items-center justify-center overflow-hidden rounded-xl border border-cyan-400/35 bg-black/95 px-4 py-5 shadow-[0_0_32px_rgba(34,211,238,0.1)] lg:col-span-4 lg:py-3"
            >
              {/* Subtle Corner HUD Brackets */}
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2 left-2 h-3.5 w-3.5 border-t border-l border-cyan-300/70"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-2 right-2 h-3.5 w-3.5 border-t border-r border-cyan-300/70"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2 left-2 h-3.5 w-3.5 border-b border-l border-cyan-300/70"
              />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute bottom-2 right-2 h-3.5 w-3.5 border-r border-b border-cyan-300/70"
              />

              <HolographicOrb
                phase={phase}
                audioLevel={voice.audioLevel}
                onToggleListening={voice.toggleDirectListening}
                disabled={isLoading}
              />

              <div className="mt-3 flex max-w-xs flex-col items-center gap-1.5 text-center">
                <p className="text-xs font-medium tracking-wider text-cyan-200 uppercase">
                  {statusBadge.label}
                </p>
                <p className="text-[11px] text-cyan-300/80">
                  {lastVoiceActionLabel}
                </p>
                {(voice.interimTranscript || voice.lastRecognizedSpeech) && (
                  <p className="line-clamp-2 rounded-lg border border-cyan-400/30 bg-cyan-950/25 px-3 py-1 text-xs text-cyan-100">
                    {voice.interimTranscript
                      ? `Hearing: "${voice.interimTranscript}"`
                      : `Heard: "${voice.lastRecognizedSpeech}"`}
                  </p>
                )}
              </div>

              {pendingVoiceConfirm && (
                <div
                  role="dialog"
                  aria-label="Confirm voice command action"
                  className="mt-3 w-full max-w-sm rounded-xl border border-amber-400/60 bg-amber-950/35 p-3 text-left"
                >
                  <p className="text-[11px] font-semibold text-amber-200">
                    {pendingVoiceConfirm.label}
                  </p>
                  <p className="mt-1 text-xs text-slate-100">
                    {pendingVoiceConfirm.prompt}
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        const action = pendingVoiceConfirm.action;
                        setPendingVoiceConfirm(null);
                        executeConfirmedVoiceAction(action);
                      }}
                      className="cursor-pointer rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-300"
                    >
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPendingVoiceConfirm(null);
                        setLastVoiceActionLabel("Action Cancelled");
                        voice.speakText("Cancelled, Boss.", "en", true);
                      }}
                      className="cursor-pointer rounded-lg border border-slate-600 bg-black px-3 py-1.5 text-xs text-slate-200 hover:border-slate-400"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}

              {voice.micError && (
                <div
                  role="alert"
                  className="mt-3 flex w-full max-w-sm items-start justify-between gap-2 rounded-lg border border-rose-500/45 bg-rose-950/35 px-3 py-2 text-xs text-rose-200"
                >
                  <span>{voice.micError}</span>
                  <button
                    type="button"
                    onClick={voice.clearMicError}
                    aria-label="Dismiss microphone error"
                    className="shrink-0 cursor-pointer p-0.5 text-rose-300 hover:text-white"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </section>
          )}

          {/* RIGHT SIDE: System Information Panel */}
          {!isStudioMode && (
            <div className="lg:col-span-4 lg:min-h-0">
              <SystemInfoPanel
                language={language}
                micStatus={voice.micStatus}
                phase={phase}
                speechSupported={voice.speechSupported}
                ttsSupported={voice.ttsSupported}
                isMuted={voice.isMuted}
                interimTranscript={voice.interimTranscript}
              />
            </div>
          )}
        </div>

        {/* BOTTOM ROW: Bottom Left Tools · Bottom Center Audio Waveform · Bottom Right Voice Commands */}
        <div className="grid shrink-0 grid-cols-1 gap-3 lg:grid-cols-12">
          {/* BOTTOM LEFT: 8-Module Interactive Dock */}
          <nav
            aria-label="JASSI AI Tools"
            className="grid grid-cols-4 gap-1.5 rounded-xl border border-cyan-400/35 bg-black/95 p-2.5 shadow-[0_0_24px_rgba(34,211,238,0.08)] lg:col-span-4"
          >
            {WORKSPACE_TABS.map((tab) => {
              const Icon = tab.icon;
              const selected = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  aria-pressed={selected}
                  className={`flex min-h-[44px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border px-1.5 py-1.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-cyan-400 ${
                    selected
                      ? "border-cyan-300 bg-cyan-500/20 text-cyan-100 shadow-[0_0_16px_rgba(34,211,238,0.22)]"
                      : "border-cyan-400/20 bg-black text-slate-300 hover:border-cyan-300/60 hover:text-cyan-100"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5 shrink-0 text-cyan-300" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* BOTTOM CENTER: Animated Audio Waveform */}
          <section
            aria-label="Audio Waveform"
            className="flex flex-col justify-between gap-1.5 rounded-xl border border-cyan-400/35 bg-black/95 p-3 shadow-[0_0_24px_rgba(34,211,238,0.08)] lg:col-span-4"
          >
            <div className="flex items-center justify-between border-b border-cyan-400/20 pb-1.5">
              <h2 className="font-display text-xs font-semibold tracking-[0.18em] text-cyan-300 uppercase">
                Audio Waveform
              </h2>
              <span className="text-[11px] text-cyan-200/85">
                {phase === "listening"
                  ? "Live Input"
                  : phase === "speaking"
                    ? "Female Voice Output"
                    : phase === "thinking"
                      ? "Processing"
                      : phase === "wake_standby"
                        ? "Standby"
                        : "Ready"}
              </span>
            </div>
            <div className="flex flex-1 items-center">
              <VoiceWaveform
                phase={phase}
                frequencyData={voice.frequencyData}
                audioLevel={voice.audioLevel}
              />
            </div>
          </section>

          {/* BOTTOM RIGHT: Voice Commands Panel */}
          <div className="lg:col-span-4">
            <VoiceCommandsPanel
              isMicActive={isMicActive}
              isPaused={voice.isPaused}
              isLoading={isLoading}
              wakeModeEnabled={voice.wakeModeEnabled}
              isMuted={voice.isMuted}
              micPermission={voice.micPermission}
              lastActionLabel={lastVoiceActionLabel}
              hotkeyLabel={
                voiceHotkey.enabled ? formatHotkeyLabel(voiceHotkey) : undefined
              }
              language={language}
              onToggleListening={voice.toggleDirectListening}
              onTogglePause={voice.togglePauseListening}
              onStopListening={voice.stopAllListening}
              onToggleWakeMode={voice.toggleWakeMode}
              onToggleMute={voice.toggleMute}
              onChangeLanguage={setLanguage}
              onRunCommand={(cmd) => {
                void handleVoiceTranscript(cmd);
              }}
            />
          </div>
        </div>
      </main>

      <CreatorsModal
        isOpen={infoModal.open}
        onClose={() => setInfoModal((prev) => ({ ...prev, open: false }))}
        initialSection={infoModal.section}
      />
    </div>
  );
}
