export interface MemoryItem {
  id: string;
  content: string;
  category: "preference" | "goal" | "context" | "personal";
  approved: boolean;
  createdAt: string;
  updatedAt: string;
}

const MEMORY_STORAGE_KEY = "jassi_ai_memories_v1";

// Block passwords, PINs, OTPs, API keys, card numbers, and tokens from AI Memory
const SENSITIVE_PATTERNS: RegExp[] = [
  /\b(password|passcode|pin\s*code|atm\s*pin|cvv|otp|secret\s*key|api\s*key|private\s*key)\b/i,
  /\bAIza[0-9A-Za-z\-_]{20,}\b/,
  /\bsk-[0-9A-Za-z\-_]{16,}\b/,
  /\bghp_[0-9A-Za-z]{20,}\b/,
  /\b(?:\d[ -]*?){13,19}\b/,
];

export function containsSensitiveCredential(text: string): boolean {
  return SENSITIVE_PATTERNS.some((pattern) => pattern.test(text));
}

export function loadApprovedMemories(): MemoryItem[] {
  try {
    const raw = localStorage.getItem(MEMORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      return parsed.filter(
        (m): m is MemoryItem =>
          Boolean(m) &&
          typeof m.id === "string" &&
          typeof m.content === "string" &&
          !containsSensitiveCredential(m.content)
      );
    }
  } catch {
    // ignore corrupted storage
  }
  return [];
}

export function saveApprovedMemories(items: MemoryItem[]): void {
  try {
    const safe = items.filter((m) => !containsSensitiveCredential(m.content));
    localStorage.setItem(MEMORY_STORAGE_KEY, JSON.stringify(safe));
  } catch {
    // ignore quota errors
  }
}

export function retrieveRelevantMemories(
  query: string,
  memories: MemoryItem[],
  limit = 5
): MemoryItem[] {
  const approved = memories.filter(
    (m) => m.approved && !containsSensitiveCredential(m.content)
  );
  if (approved.length === 0) return [];

  const tokens = query
    .toLowerCase()
    .split(/[^a-z0-9\u0900-\u097F]+/)
    .filter((w) => w.length >= 2);

  if (tokens.length === 0) {
    return approved.slice(0, limit);
  }

  const scored = approved.map((m) => {
    const lower = m.content.toLowerCase();
    let score = m.category === "preference" ? 1 : 0;
    for (const token of tokens) {
      if (lower.includes(token)) score += 3;
    }
    return { item: m, score };
  });

  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, limit).map((s) => s.item);
}
