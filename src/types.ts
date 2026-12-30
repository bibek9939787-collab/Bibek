export type LanguageMode = "auto" | "en" | "hi" | "ne";

export type MicStatus =
  | "off"
  | "requesting"
  | "wake_standby"
  | "listening"
  | "error";

export type AssistantPhase =
  | "idle"
  | "wake_standby"
  | "listening"
  | "thinking"
  | "speaking";

export type WorkspaceTab =
  | "chat"
  | "website"
  | "coding"
  | "memory"
  | "assistant"
  | "offline"
  | "privacy"
  | "sync"
  | "device"
  | "image"
  | "imagegen"
  | "calculator"
  | "search"
  | "notes"
  | "reminders"
  | "settings"
  | "more"
  | "wellness"
  | "vision";

export type AssistantPersonalityStyle =
  | "friendly"
  | "tutor"
  | "concise"
  | "formal";

export interface GeneratedImageItem {
  id: string;
  prompt: string;
  enhancedPrompt?: string;
  dataUrl: string;
  mimeType: string;
  aspectRatio: string;
  provider: string;
  createdAt: string;
}

export interface CalendarEventItem {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  time: string;
  notes?: string;
}

export interface AutomationRoutine {
  id: string;
  name: string;
  description: string;
  steps: string[];
  requiresConfirmation: boolean;
}

export interface WeatherResult {
  location: string;
  country: string;
  temperatureC: number;
  feelsLikeC: number;
  humidity: number;
  windKmh: number;
  condition: string;
  observedAt: string;
  fetchedAt: string;
  isStale: boolean;
  sourceUrl: string;
}

export interface CurrencyResult {
  from: string;
  to: string;
  amount: number;
  rate: number;
  converted: number;
  updatedAtUtc: string;
  fetchedAt: string;
  isStale: boolean;
  sourceUrl: string;
}

export type WebsiteDesignType =
  | "business"
  | "ecommerce"
  | "portfolio"
  | "school"
  | "landing"
  | "blog";

export type WebsiteDebugAction =
  | "detect"
  | "explain"
  | "fix"
  | "improve_design";

export interface WebsiteDebugPayload {
  summary: string;
  issues: string[];
  updatedFiles?: StudioFile[];
  detectedLanguage: "en" | "hi" | "ne";
}

export const WEBSITE_DESIGN_OPTIONS: Array<{
  id: WebsiteDesignType;
  label: string;
  description: string;
}> = [
  {
    id: "business",
    label: "Business",
    description: "Corporate agency, services, testimonials & contact form",
  },
  {
    id: "ecommerce",
    label: "E-Commerce",
    description: "Storefront grid, category filters & interactive cart",
  },
  {
    id: "portfolio",
    label: "Portfolio",
    description: "Personal showcase, projects gallery & resume profile",
  },
  {
    id: "school",
    label: "School",
    description: "Academy portal, courses, admissions & notice board",
  },
  {
    id: "landing",
    label: "Landing Page",
    description: "High-converting product launch, features & pricing",
  },
  {
    id: "blog",
    label: "Blog",
    description: "Editorial magazine, article reader & topic search",
  },
];

export interface GroundingSource {
  url: string;
  title?: string;
}

export interface ChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  timestamp: string;
  language?: "en" | "hi" | "ne";
  sources?: GroundingSource[];
  isError?: boolean;
}

export type NoteCategory =
  | "Study"
  | "Coding"
  | "Work"
  | "Shopping"
  | "Personal"
  | "Ideas"
  | "General";

export interface NoteTodoItem {
  id: string;
  text: string;
  done: boolean;
}

export interface NoteItem {
  id: string;
  title: string;
  content: string;
  updatedAt: string;
  updatedAtIso?: string;
  category?: NoteCategory;
  pinned?: boolean;
  isPrivate?: boolean;
  todos?: NoteTodoItem[];
}

export interface ReminderItem {
  id: string;
  title: string;
  dueTime: string;
  completed: boolean;
  dailyStudy?: boolean;
  notifyEnabled?: boolean;
  scheduledAtIso?: string;
  updatedAtIso?: string;
}

export interface PrivacySettings {
  pinEnabled: boolean;
  biometricEnabled: boolean;
  lockSavedNotes: boolean;
  lockPrivateChats: boolean;
  requireMicTapToRecord: boolean;
}

export interface SyncPreferencesSnapshot {
  language: LanguageMode;
  voiceSpeed: number;
  voiceVolume: number;
  offlineModeManual: boolean;
  updatedAtIso: string;
}

export interface SyncBundle {
  version: 1;
  deviceId: string;
  deviceLabel: string;
  exportedAtIso: string;
  notes: NoteItem[];
  reminders: ReminderItem[];
  preferences: SyncPreferencesSnapshot;
  chats: ChatMessage[];
}

export interface SyncConflict {
  id: string;
  kind: "note" | "reminder" | "preference";
  title: string;
  localSummary: string;
  incomingSummary: string;
  localUpdatedAt: string;
  incomingUpdatedAt: string;
  localItem: unknown;
  incomingItem: unknown;
}

export type CodingLanguage =
  | "html"
  | "css"
  | "javascript"
  | "python"
  | "java"
  | "c"
  | "cpp"
  | "kotlin"
  | "react"
  | "sql";

export type ProjectCategory =
  | "website"
  | "android"
  | "game"
  | "ai_tool"
  | "robotics"
  | "backend_sql";

export type CodeActionType =
  | "explain"
  | "fix_bugs"
  | "improve"
  | "convert"
  | "structure"
  | "explain_error";

export interface StudioFile {
  path: string;
  language: CodingLanguage;
  content: string;
}

export interface GeneratedProjectPayload {
  projectName: string;
  summary: string;
  entryFile?: string;
  files: StudioFile[];
}

export interface CodeActionPayload {
  explanation: string;
  updatedCode?: string;
  suggestedFilePath?: string;
  suggestedLanguage?: CodingLanguage;
  files?: StudioFile[];
  detectedLanguage: "en" | "hi" | "ne";
}

export const CODING_LANGUAGES: Array<{
  id: CodingLanguage;
  label: string;
  extension: string;
}> = [
  { id: "html", label: "HTML", extension: "html" },
  { id: "css", label: "CSS", extension: "css" },
  { id: "javascript", label: "JavaScript", extension: "js" },
  { id: "react", label: "React", extension: "jsx" },
  { id: "python", label: "Python", extension: "py" },
  { id: "java", label: "Java", extension: "java" },
  { id: "c", label: "C", extension: "c" },
  { id: "cpp", label: "C++", extension: "cpp" },
  { id: "kotlin", label: "Kotlin", extension: "kt" },
  { id: "sql", label: "SQL", extension: "sql" },
];

export const PROJECT_CATEGORIES: Array<{
  id: ProjectCategory;
  label: string;
}> = [
  { id: "website", label: "Website" },
  { id: "android", label: "Android App" },
  { id: "game", label: "Game" },
  { id: "ai_tool", label: "AI Tool" },
  { id: "robotics", label: "Robotics" },
  { id: "backend_sql", label: "SQL & Data" },
];

export const CREATOR_NAME = "Bibek Mahato";
export const CREATOR_CREDIT = "Created by Bibek Mahato";

export const LANGUAGE_OPTIONS: Array<{
  id: LanguageMode;
  label: string;
  speechCode: string;
}> = [
  { id: "auto", label: "Auto", speechCode: "en-IN" },
  { id: "en", label: "English", speechCode: "en-IN" },
  { id: "hi", label: "हिन्दी", speechCode: "hi-IN" },
  { id: "ne", label: "नेपाली", speechCode: "ne-NP" },
];
