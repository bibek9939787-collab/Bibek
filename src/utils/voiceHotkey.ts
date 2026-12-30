export type HotkeyTriggerMode = "toggle" | "push_to_talk";

export interface VoiceHotkeyConfig {
  enabled: boolean;
  code: string;
  key: string;
  ctrl: boolean;
  alt: boolean;
  shift: boolean;
  meta: boolean;
  mode: HotkeyTriggerMode;
}

const HOTKEY_STORAGE_KEY = "jassi_ai_voice_hotkey_v1";

export const DEFAULT_VOICE_HOTKEY: VoiceHotkeyConfig = {
  enabled: true,
  code: "Space",
  key: " ",
  ctrl: true,
  alt: false,
  shift: false,
  meta: false,
  mode: "toggle",
};

export const HOTKEY_PRESETS: Array<{
  label: string;
  config: Omit<VoiceHotkeyConfig, "enabled" | "mode">;
}> = [
  {
    label: "Ctrl + Space",
    config: { code: "Space", key: " ", ctrl: true, alt: false, shift: false, meta: false },
  },
  {
    label: "Alt + J",
    config: { code: "KeyJ", key: "j", ctrl: false, alt: true, shift: false, meta: false },
  },
  {
    label: "Ctrl + Shift + V",
    config: { code: "KeyV", key: "v", ctrl: true, alt: false, shift: true, meta: false },
  },
  {
    label: "F8",
    config: { code: "F8", key: "F8", ctrl: false, alt: false, shift: false, meta: false },
  },
];

const MODIFIER_CODES = new Set([
  "ControlLeft",
  "ControlRight",
  "ShiftLeft",
  "ShiftRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
]);

export function isModifierOnlyEvent(event: Pick<KeyboardEvent, "code" | "key">): boolean {
  if (MODIFIER_CODES.has(event.code)) return true;
  return (
    event.key === "Control" ||
    event.key === "Shift" ||
    event.key === "Alt" ||
    event.key === "Meta"
  );
}

export function isFunctionKeyCode(code: string): boolean {
  return /^F(?:[1-9]|1[0-2])$/.test(code);
}

export function formatHotkeyKey(code: string, key: string): string {
  if (code === "Space" || key === " ") return "Space";
  if (code.startsWith("Key") && code.length === 4) return code.slice(3).toUpperCase();
  if (code.startsWith("Digit") && code.length === 6) return code.slice(5);
  if (isFunctionKeyCode(code)) return code;
  if (code === "Backquote") return "`";
  if (code === "Slash") return "/";
  if (code === "Period") return ".";
  if (code === "Comma") return ",";
  if (code === "Semicolon") return ";";
  if (code === "Minus") return "-";
  if (code === "Equal") return "=";
  if (key.length === 1) return key.toUpperCase();
  return key || code;
}

export function formatHotkeyLabel(config: VoiceHotkeyConfig): string {
  const parts: string[] = [];
  if (config.ctrl) parts.push("Ctrl");
  if (config.alt) parts.push("Alt");
  if (config.shift) parts.push("Shift");
  if (config.meta) parts.push("Meta");
  parts.push(formatHotkeyKey(config.code, config.key));
  return parts.join(" + ");
}

export function getHotkeyWarning(config: VoiceHotkeyConfig): string | null {
  const hasModifier = config.ctrl || config.alt || config.meta;
  if (!hasModifier && !isFunctionKeyCode(config.code)) {
    return "Tip: Single keys without Ctrl/Alt/Meta are paused while typing in text fields.";
  }
  if (
    (config.ctrl || config.meta) &&
    !config.alt &&
    !config.shift &&
    ["KeyW", "KeyT", "KeyR", "KeyN", "KeyQ", "KeyL"].includes(config.code)
  ) {
    return "Warning: This shortcut may conflict with a browser tab/window command.";
  }
  return null;
}

export function eventToHotkeyConfig(
  event: Pick<KeyboardEvent, "code" | "key" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">,
  current: VoiceHotkeyConfig
): VoiceHotkeyConfig | null {
  if (isModifierOnlyEvent(event)) return null;
  if (event.code === "Escape" || event.key === "Escape") return null;

  return {
    ...current,
    code: event.code || "",
    key: event.key || "",
    ctrl: Boolean(event.ctrlKey),
    alt: Boolean(event.altKey),
    shift: Boolean(event.shiftKey),
    meta: Boolean(event.metaKey),
  };
}

export function matchesHotkey(
  event: Pick<KeyboardEvent, "code" | "key" | "ctrlKey" | "altKey" | "shiftKey" | "metaKey">,
  config: VoiceHotkeyConfig
): boolean {
  if (!config.enabled) return false;
  if (Boolean(event.ctrlKey) !== config.ctrl) return false;
  if (Boolean(event.altKey) !== config.alt) return false;
  if (Boolean(event.shiftKey) !== config.shift) return false;
  if (Boolean(event.metaKey) !== config.meta) return false;

  if (config.code && event.code) {
    return event.code === config.code;
  }
  return event.key.toLowerCase() === config.key.toLowerCase();
}

export function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || !(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("[contenteditable='true']"));
}

export function loadVoiceHotkey(): VoiceHotkeyConfig {
  try {
    const raw = localStorage.getItem(HOTKEY_STORAGE_KEY);
    if (!raw) return DEFAULT_VOICE_HOTKEY;
    const parsed = JSON.parse(raw) as Partial<VoiceHotkeyConfig>;
    if (typeof parsed.code !== "string" || !parsed.code.trim()) {
      return DEFAULT_VOICE_HOTKEY;
    }
    return {
      enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : true,
      code: parsed.code,
      key: typeof parsed.key === "string" ? parsed.key : "",
      ctrl: Boolean(parsed.ctrl),
      alt: Boolean(parsed.alt),
      shift: Boolean(parsed.shift),
      meta: Boolean(parsed.meta),
      mode: parsed.mode === "push_to_talk" ? "push_to_talk" : "toggle",
    };
  } catch {
    return DEFAULT_VOICE_HOTKEY;
  }
}

export function saveVoiceHotkey(config: VoiceHotkeyConfig): void {
  try {
    localStorage.setItem(HOTKEY_STORAGE_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota errors
  }
}
