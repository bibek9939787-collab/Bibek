import { useMemo, useState } from "react";
import {
  Brain,
  Check,
  Edit3,
  Plus,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import {
  containsSensitiveCredential,
  type MemoryItem,
} from "../utils/aiMemory";

interface MemoryModuleProps {
  memories: MemoryItem[];
  onUpdateMemories: (items: MemoryItem[]) => void;
  onSpeakResponse: (text: string, lang?: "en" | "hi" | "ne") => void;
}

const CATEGORY_LABELS: Record<MemoryItem["category"], string> = {
  preference: "Preference",
  goal: "Goal",
  context: "Context",
  personal: "Personal Detail",
};

export function MemoryModule({
  memories,
  onUpdateMemories,
  onSpeakResponse,
}: MemoryModuleProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCategory, setFilterCategory] = useState<
    "all" | MemoryItem["category"]
  >("all");
  const [draftText, setDraftText] = useState("");
  const [draftCategory, setDraftCategory] =
    useState<MemoryItem["category"]>("preference");
  const [pendingSave, setPendingSave] = useState<{
    content: string;
    category: MemoryItem["category"];
  } | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editText, setEditText] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearAll, setConfirmClearAll] = useState(false);
  const [securityWarning, setSecurityWarning] = useState<string | null>(null);

  const filteredMemories = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return memories.filter((m) => {
      if (filterCategory !== "all" && m.category !== filterCategory) {
        return false;
      }
      if (!q) return true;
      return (
        m.content.toLowerCase().includes(q) ||
        m.category.toLowerCase().includes(q)
      );
    });
  }, [memories, searchQuery, filterCategory]);

  const handleRequestSave = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = draftText.trim();
    if (!clean) return;

    if (containsSensitiveCredential(clean)) {
      setSecurityWarning(
        "Security block: Passwords, PINs, OTPs, CVVs, API keys, and card numbers are never allowed in AI Memory."
      );
      return;
    }

    setSecurityWarning(null);
    // Require explicit user confirmation before storing in AI Memory
    setPendingSave({ content: clean, category: draftCategory });
  };

  const handleConfirmSave = () => {
    if (!pendingSave) return;
    if (containsSensitiveCredential(pendingSave.content)) {
      setSecurityWarning(
        "Security block: Sensitive credential detected and rejected."
      );
      setPendingSave(null);
      return;
    }
    const now = new Date().toISOString();
    const nextItem: MemoryItem = {
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      content: pendingSave.content,
      category: pendingSave.category,
      approved: true,
      createdAt: now,
      updatedAt: now,
    };
    onUpdateMemories([nextItem, ...memories]);
    setDraftText("");
    setPendingSave(null);
  };

  const handleToggleApproved = (id: string) => {
    onUpdateMemories(
      memories.map((m) =>
        m.id === id
          ? { ...m, approved: !m.approved, updatedAt: new Date().toISOString() }
          : m
      )
    );
  };

  const handleSaveEdit = (id: string) => {
    const clean = editText.trim();
    if (!clean) return;
    if (containsSensitiveCredential(clean)) {
      setSecurityWarning(
        "Security block: Passwords, PINs, OTPs, API keys, or card numbers cannot be saved."
      );
      return;
    }
    setSecurityWarning(null);
    onUpdateMemories(
      memories.map((m) =>
        m.id === id
          ? { ...m, content: clean, updatedAt: new Date().toISOString() }
          : m
      )
    );
    setEditingId(null);
    setEditText("");
  };

  const handleConfirmDelete = (id: string) => {
    onUpdateMemories(memories.filter((m) => m.id !== id));
    setConfirmDeleteId(null);
  };

  return (
    <section
      aria-label="AI Memory Management"
      className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/10 text-cyan-300">
            <Brain className="h-4.5 w-4.5" />
          </div>
          <div>
            <h2 className="font-display text-lg font-semibold text-cyan-200">
              AI Memory Vault
            </h2>
            <p className="text-xs text-slate-400">
              Save user-approved preferences &amp; context for personalized JASSI answers
            </p>
          </div>
        </div>

        {memories.length > 0 && (
          <button
            type="button"
            onClick={() => setConfirmClearAll(true)}
            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-rose-500/30 bg-rose-950/30 px-3 py-1 text-xs font-medium text-rose-200 hover:border-rose-400/60"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Clear All</span>
          </button>
        )}
      </div>

      {/* Security Guardrail Banner */}
      <div className="flex items-start gap-2 rounded-xl border border-cyan-500/25 bg-[#080d18] px-3.5 py-2.5 text-xs text-cyan-200/90">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
        <span>
          Only user-approved items are shared with Gemini chat. Passwords, PINs, OTPs, API keys, and payment card numbers are strictly blocked.
        </span>
      </div>

      {securityWarning && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-500/50 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200"
        >
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
          <span>{securityWarning}</span>
        </div>
      )}

      {/* Add Memory Form */}
      <form
        onSubmit={handleRequestSave}
        className="flex flex-col gap-2 rounded-xl border border-cyan-500/20 bg-[#04070e] p-3 sm:flex-row"
      >
        <select
          value={draftCategory}
          onChange={(e) =>
            setDraftCategory(e.target.value as MemoryItem["category"])
          }
          aria-label="Memory category"
          className="min-h-[42px] rounded-xl border border-cyan-500/25 bg-[#080d18] px-3 py-2 text-xs text-cyan-100 focus:border-cyan-400 focus:outline-none"
        >
          <option value="preference">Preference</option>
          <option value="goal">Goal</option>
          <option value="context">Project / Study Context</option>
          <option value="personal">Personal Detail</option>
        </select>
        <input
          type="text"
          value={draftText}
          onChange={(e) => setDraftText(e.target.value)}
          maxLength={280}
          placeholder="e.g., I prefer concise Hinglish coding examples or live in Kathmandu…"
          className="min-h-[42px] flex-1 rounded-xl border border-cyan-500/25 bg-[#080d18] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!draftText.trim()}
          className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
        >
          <Plus className="h-4 w-4" />
          <span>Review &amp; Save</span>
        </button>
      </form>

      {/* Confirmation Prompt Before Saving Personal Details / Memory */}
      {pendingSave && (
        <div
          role="dialog"
          aria-label="Confirm saving memory"
          className="rounded-xl border border-cyan-400/60 bg-cyan-950/30 p-3.5"
        >
          <p className="text-xs font-semibold text-cyan-200">
            Confirm Saving {CATEGORY_LABELS[pendingSave.category]} to AI Memory
          </p>
          <p className="mt-1 rounded-lg border border-cyan-500/25 bg-[#050810] px-3 py-2 text-xs text-slate-100">
            {pendingSave.content}
          </p>
          <p className="mt-1.5 text-[11px] text-slate-300">
            Do you approve saving this item locally and sharing it as context with JASSI AI?
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={handleConfirmSave}
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1 text-xs font-semibold text-slate-950 hover:bg-cyan-300"
            >
              <Check className="h-3.5 w-3.5" />
              <span>Approve &amp; Save</span>
            </button>
            <button
              type="button"
              onClick={() => setPendingSave(null)}
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1 text-xs text-slate-300 hover:text-white"
            >
              <X className="h-3.5 w-3.5" />
              <span>Cancel</span>
            </button>
          </div>
        </div>
      )}

      {/* Confirm Clear All Modal */}
      {confirmClearAll && (
        <div
          role="dialog"
          aria-label="Confirm clearing all memories"
          className="rounded-xl border border-rose-500/50 bg-rose-950/30 p-3.5"
        >
          <p className="text-xs font-semibold text-rose-200">
            Delete all {memories.length} saved AI memories?
          </p>
          <p className="mt-1 text-[11px] text-rose-200/80">
            This action permanently clears all stored preferences and context from this device.
          </p>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={() => {
                onUpdateMemories([]);
                setConfirmClearAll(false);
              }}
              className="cursor-pointer rounded-lg bg-rose-500 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-400"
            >
              Confirm Delete All
            </button>
            <button
              type="button"
              onClick={() => setConfirmClearAll(false)}
              className="cursor-pointer rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-300"
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {/* Search & Category Filter */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search saved memories…"
            className="min-h-[38px] w-full rounded-lg border border-cyan-500/20 bg-[#080d18] pr-3 pl-8 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
          />
        </div>
        <select
          value={filterCategory}
          onChange={(e) =>
            setFilterCategory(
              e.target.value as "all" | MemoryItem["category"]
            )
          }
          aria-label="Filter memories"
          className="min-h-[38px] rounded-lg border border-cyan-500/20 bg-[#080d18] px-3 text-xs text-cyan-100 focus:border-cyan-400 focus:outline-none"
        >
          <option value="all">All Categories</option>
          <option value="preference">Preferences</option>
          <option value="goal">Goals</option>
          <option value="context">Context</option>
          <option value="personal">Personal</option>
        </select>
      </div>

      {/* Memory List */}
      {filteredMemories.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-slate-800/80 bg-[#04070e] p-6 text-center">
          <Brain className="h-8 w-8 text-cyan-400/70" />
          <p className="text-sm font-medium text-slate-200">
            No saved memories match your filter
          </p>
          <p className="max-w-sm text-xs text-slate-400">
            Add preferences, study goals, or personal context above. Every item requires your approval before saving.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredMemories.map((item) => {
            const isEditing = editingId === item.id;
            const isDeleting = confirmDeleteId === item.id;
            return (
              <div
                key={item.id}
                className="rounded-xl border border-cyan-500/20 bg-[#080d18] p-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-cyan-300">
                      {CATEGORY_LABELS[item.category]}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleToggleApproved(item.id)}
                      className={`cursor-pointer rounded px-2 py-0.5 text-[10px] font-medium ${
                        item.approved
                          ? "bg-emerald-500/15 text-emerald-300"
                          : "bg-slate-800 text-slate-400"
                      }`}
                    >
                      {item.approved ? "Active in AI Context" : "Paused"}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onSpeakResponse(item.content, "en")}
                      aria-label="Speak memory"
                      className="cursor-pointer rounded p-1.5 text-slate-400 hover:text-cyan-200"
                    >
                      <Volume2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(item.id);
                        setEditText(item.content);
                      }}
                      aria-label="Edit memory"
                      className="cursor-pointer rounded p-1.5 text-slate-400 hover:text-cyan-200"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      aria-label="Delete memory"
                      className="cursor-pointer rounded p-1.5 text-slate-400 hover:text-rose-300"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                {isEditing ? (
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                    <input
                      type="text"
                      value={editText}
                      onChange={(e) => setEditText(e.target.value)}
                      maxLength={280}
                      className="min-h-[36px] flex-1 rounded-lg border border-cyan-400/50 bg-[#050810] px-3 text-xs text-slate-100 focus:outline-none"
                    />
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(item.id)}
                        className="cursor-pointer rounded-lg bg-cyan-400 px-3 py-1 text-xs font-semibold text-slate-950"
                      >
                        Save
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="cursor-pointer rounded-lg border border-slate-700 px-3 py-1 text-xs text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-sm text-slate-100">{item.content}</p>
                )}

                {isDeleting && (
                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
                    <span>Delete this saved memory permanently?</span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleConfirmDelete(item.id)}
                        className="cursor-pointer rounded bg-rose-500 px-2.5 py-1 font-semibold text-white"
                      >
                        Delete
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="cursor-pointer rounded border border-slate-700 bg-slate-900 px-2.5 py-1 text-slate-300"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
