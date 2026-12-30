import { useMemo, useRef, useState } from "react";
import {
  Bell,
  BellRing,
  BookOpen,
  Check,
  CheckCircle2,
  Circle,
  ClipboardPaste,
  Copy,
  Edit3,
  Lock,
  Mic,
  MicOff,
  Pin,
  Plus,
  Search,
  StickyNote,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import type {
  NoteCategory,
  NoteItem,
  NoteTodoItem,
  ReminderItem,
} from "../types";
import { autoCategorizeNote, sortSmartNotes } from "../utils/smartNotes";

interface NotesRemindersModuleProps {
  mode: "notes" | "reminders";
  notes?: NoteItem[];
  onUpdateNotes?: (items: NoteItem[]) => void;
  reminders?: ReminderItem[];
  onUpdateReminders?: (items: ReminderItem[]) => void;
  isVaultLocked?: boolean;
  onOpenPrivacyVault?: () => void;
  onSpeakText: (text: string) => void;
}

const NOTE_CATEGORIES: NoteCategory[] = [
  "Study",
  "Coding",
  "Work",
  "Shopping",
  "Personal",
  "Ideas",
  "General",
];

interface BrowserSpeechRec {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: { results: ArrayLike<{ 0: { transcript: string } }> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function NotesRemindersModule({
  mode,
  notes: controlledNotes,
  onUpdateNotes,
  reminders: controlledReminders,
  onUpdateReminders,
  isVaultLocked = false,
  onOpenPrivacyVault,
  onSpeakText,
}: NotesRemindersModuleProps) {
  const notes = useMemo(() => controlledNotes ?? [], [controlledNotes]);
  const reminders = useMemo(
    () => controlledReminders ?? [],
    [controlledReminders]
  );

  const setNotes = (updater: NoteItem[] | ((prev: NoteItem[]) => NoteItem[])) => {
    const next = typeof updater === "function" ? updater(notes) : updater;
    onUpdateNotes?.(next);
  };

  const setReminders = (
    updater: ReminderItem[] | ((prev: ReminderItem[]) => ReminderItem[])
  ) => {
    const next = typeof updater === "function" ? updater(reminders) : updater;
    onUpdateReminders?.(next);
  };

  // Smart Notes Form & Filters
  const [noteTitle, setNoteTitle] = useState("");
  const [noteBody, setNoteBody] = useState("");
  const [manualCategory, setManualCategory] = useState<"auto" | NoteCategory>(
    "auto"
  );
  const [searchQuery, setSearchQuery] = useState("");
  const [filterCat, setFilterCat] = useState<"All" | NoteCategory>("All");
  const [clipboardNotice, setClipboardNotice] = useState<string | null>(null);
  const [isVoiceRecordingNote, setIsVoiceRecordingNote] = useState(false);
  const recRef = useRef<BrowserSpeechRec | null>(null);

  // Edit / Delete / Todo per-note state
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editBody, setEditBody] = useState("");
  const [editCategory, setEditCategory] = useState<NoteCategory>("General");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [todoDraftByNote, setTodoDraftByNote] = useState<
    Record<string, string>
  >({});

  // Reminders state
  const [remTitle, setRemTitle] = useState("");
  const [remTime, setRemTime] = useState("");
  const [remDailyStudy, setRemDailyStudy] = useState(false);
  const [remNotify, setRemNotify] = useState(true);
  const [remFilter, setRemFilter] = useState<"all" | "pending" | "completed">(
    "all"
  );
  const [editingRemId, setEditingRemId] = useState<string | null>(null);
  const [editRemTitle, setEditRemTitle] = useState("");
  const [editRemTime, setEditRemTime] = useState("");
  const [editRemDailyStudy, setEditRemDailyStudy] = useState(false);
  const [editRemNotify, setEditRemNotify] = useState(true);
  const [notifPerm, setNotifPerm] = useState<string>(() =>
    typeof Notification !== "undefined" ? Notification.permission : "unsupported"
  );

  const predictedCategory = useMemo(
    () => autoCategorizeNote(noteTitle, noteBody),
    [noteTitle, noteBody]
  );

  const visibleNotes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = notes.filter((n) => {
      const cat = n.category || autoCategorizeNote(n.title, n.content);
      if (filterCat !== "All" && cat !== filterCat) return false;
      if (!q) return true;
      const inTodos = (n.todos || []).some((t) =>
        t.text.toLowerCase().includes(q)
      );
      return (
        n.title.toLowerCase().includes(q) ||
        n.content.toLowerCase().includes(q) ||
        cat.toLowerCase().includes(q) ||
        inTodos
      );
    });
    return sortSmartNotes(filtered);
  }, [notes, searchQuery, filterCat]);

  const handlePasteClipboardExplicitly = async () => {
    setClipboardNotice(null);
    if (!navigator.clipboard || typeof navigator.clipboard.readText !== "function") {
      setClipboardNotice(
        "Clipboard read API is not supported by this browser. You can paste manually with Ctrl+V / long-press."
      );
      return;
    }
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        setClipboardNotice("Clipboard is currently empty.");
        return;
      }
      setNoteBody((prev) => (prev ? `${prev}\n${text}` : text));
      setClipboardNotice("Clipboard pasted into note editor after your explicit tap.");
    } catch {
      setClipboardNotice(
        "Clipboard permission denied by browser. Grant clipboard permission or paste manually."
      );
    }
  };

  const handleToggleVoiceNote = () => {
    if (isVoiceRecordingNote) {
      recRef.current?.stop();
      setIsVoiceRecordingNote(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRec;
      webkitSpeechRecognition?: new () => BrowserSpeechRec;
    };
    const SpeechRec = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!SpeechRec) {
      setClipboardNotice("Voice dictation is not supported in this browser.");
      return;
    }

    const rec = new SpeechRec();
    rec.lang = "en-IN";
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (ev) => {
      const last = ev.results[ev.results.length - 1];
      const spoken = last?.[0]?.transcript?.trim();
      if (spoken) {
        setNoteBody((prev) => (prev ? `${prev} ${spoken}` : spoken));
      }
    };
    rec.onerror = () => setIsVoiceRecordingNote(false);
    rec.onend = () => setIsVoiceRecordingNote(false);
    recRef.current = rec;
    setIsVoiceRecordingNote(true);
    rec.start();
  };

  const addNote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noteTitle.trim() && !noteBody.trim()) return;
    const nowIso = new Date().toISOString();
    const resolvedCat =
      manualCategory === "auto"
        ? autoCategorizeNote(noteTitle, noteBody)
        : manualCategory;

    const item: NoteItem = {
      id: `note-${Date.now()}`,
      title: noteTitle.trim() || "Untitled Note",
      content: noteBody.trim(),
      category: resolvedCat,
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
    setNoteTitle("");
    setNoteBody("");
    setManualCategory("auto");
    setClipboardNotice(null);
  };

  const handleSaveEdit = (id: string) => {
    const nowIso = new Date().toISOString();
    setNotes((prev) =>
      prev.map((n) =>
        n.id === id
          ? {
              ...n,
              title: editTitle.trim() || "Untitled Note",
              content: editBody.trim(),
              category: editCategory,
              updatedAtIso: nowIso,
              updatedAt: new Date().toLocaleString([], {
                month: "short",
                day: "numeric",
                hour: "2-digit",
                minute: "2-digit",
              }),
            }
          : n
      )
    );
    setEditingNoteId(null);
  };

  const handleAddTodo = (noteId: string) => {
    const text = (todoDraftByNote[noteId] || "").trim();
    if (!text) return;
    const todo: NoteTodoItem = {
      id: `todo-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      text,
      done: false,
    };
    setNotes((prev) =>
      prev.map((n) =>
        n.id === noteId
          ? {
              ...n,
              todos: [...(n.todos || []), todo],
              updatedAtIso: new Date().toISOString(),
            }
          : n
      )
    );
    setTodoDraftByNote((prev) => ({ ...prev, [noteId]: "" }));
  };

  const handleToggleTodo = (noteId: string, todoId: string) => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === noteId
          ? {
              ...n,
              todos: (n.todos || []).map((t) =>
                t.id === todoId ? { ...t, done: !t.done } : t
              ),
              updatedAtIso: new Date().toISOString(),
            }
          : n
      )
    );
  };

  const addReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) return;
    const item: ReminderItem = {
      id: `rem-${Date.now()}`,
      title: remTitle.trim(),
      dueTime: remTime.trim() || (remDailyStudy ? "19:00" : "Today"),
      completed: false,
      dailyStudy: remDailyStudy,
      notifyEnabled: remNotify,
      updatedAtIso: new Date().toISOString(),
    };
    setReminders((prev) => [item, ...prev]);
    setRemTitle("");
    setRemTime("");
    setRemDailyStudy(false);
  };

  const handleAddDailyStudyPreset = () => {
    const item: ReminderItem = {
      id: `rem-${Date.now()}`,
      title: "Daily Study Session (Math, Science & Coding)",
      dueTime: "19:00",
      completed: false,
      dailyStudy: true,
      notifyEnabled: true,
      updatedAtIso: new Date().toISOString(),
    };
    setReminders((prev) => [item, ...prev]);
    onSpeakText("Daily study reminder scheduled for 7 PM, Boss.");
  };

  const handleSaveReminderEdit = (id: string) => {
    if (!editRemTitle.trim()) return;
    setReminders((prev) =>
      prev.map((r) =>
        r.id === id
          ? {
              ...r,
              title: editRemTitle.trim(),
              dueTime: editRemTime.trim() || "Today",
              dailyStudy: editRemDailyStudy,
              notifyEnabled: editRemNotify,
              updatedAtIso: new Date().toISOString(),
            }
          : r
      )
    );
    setEditingRemId(null);
  };

  const handleEnableNotifications = async () => {
    if (typeof Notification === "undefined") {
      setNotifPerm("unsupported");
      return;
    }
    const perm = await Notification.requestPermission();
    setNotifPerm(perm);
  };

  if (mode === "notes") {
    if (isVaultLocked) {
      return (
        <section
          aria-label="Locked Smart Notes"
          className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 rounded-2xl border border-amber-500/35 bg-[#050810]/90 p-6 text-center"
        >
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-amber-400/50 bg-amber-500/15 text-amber-300">
            <Lock className="h-6 w-6" />
          </div>
          <h2 className="font-display text-base font-semibold text-amber-200">
            Smart Notes Locked by PIN Protection
          </h2>
          <p className="max-w-sm text-xs text-slate-400">
            Saved notes are encrypted and hidden until you unlock your Privacy Vault.
          </p>
          {onOpenPrivacyVault && (
            <button
              type="button"
              onClick={onOpenPrivacyVault}
              className="cursor-pointer rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300"
            >
              Unlock in Privacy Vault
            </button>
          )}
        </section>
      );
    }

    return (
      <section
        aria-label="JASSI Smart Notes"
        className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-semibold text-cyan-200">
              Smart Notes &amp; Clipboard
            </h2>
            <p className="text-xs text-slate-400">
              Voice/text capture, auto-categories, To-Do tasks, pinning &amp; explicit clipboard paste
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={handleToggleVoiceNote}
              className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
                isVoiceRecordingNote
                  ? "border-rose-400 bg-rose-500/20 text-rose-100"
                  : "border-cyan-400/35 bg-[#080d18] text-cyan-200 hover:border-cyan-300"
              }`}
            >
              {isVoiceRecordingNote ? (
                <MicOff className="h-3.5 w-3.5" />
              ) : (
                <Mic className="h-3.5 w-3.5" />
              )}
              <span>{isVoiceRecordingNote ? "Stop Dictation" : "Voice Note"}</span>
            </button>

            <button
              type="button"
              onClick={() => void handlePasteClipboardExplicitly()}
              className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-[#080d18] px-2.5 py-1 text-xs font-medium text-cyan-200 hover:border-cyan-300"
            >
              <ClipboardPaste className="h-3.5 w-3.5" />
              <span>Paste Clipboard</span>
            </button>
          </div>
        </div>

        {clipboardNotice && (
          <div className="rounded-lg border border-cyan-500/30 bg-cyan-950/25 px-3 py-2 text-[11px] text-cyan-100">
            {clipboardNotice}
          </div>
        )}

        <form onSubmit={addNote} className="space-y-2 rounded-xl border border-cyan-500/20 bg-[#04070e] p-3">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_auto]">
            <input
              type="text"
              value={noteTitle}
              onChange={(e) => setNoteTitle(e.target.value)}
              placeholder="Note title…"
              className="min-h-[40px] rounded-xl border border-cyan-500/25 bg-[#080d18] px-3.5 text-sm text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
            />
            <select
              value={manualCategory}
              onChange={(e) =>
                setManualCategory(e.target.value as "auto" | NoteCategory)
              }
              aria-label="Note category"
              className="min-h-[40px] rounded-xl border border-cyan-500/25 bg-[#080d18] px-3 text-xs text-cyan-100 focus:border-cyan-400 focus:outline-none"
            >
              <option value="auto">Auto ({predictedCategory})</option>
              {NOTE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
          <textarea
            rows={2}
            value={noteBody}
            onChange={(e) => setNoteBody(e.target.value)}
            placeholder="Write or dictate your smart note…"
            className="w-full rounded-xl border border-cyan-500/25 bg-[#080d18] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="submit"
            disabled={!noteTitle.trim() && !noteBody.trim()}
            className="inline-flex min-h-[40px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
          >
            <Plus className="h-4 w-4" />
            <span>Save Smart Note</span>
          </button>
        </form>

        {/* Search & Category Filter */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search notes, categories, or to-dos…"
              className="min-h-[36px] w-full rounded-lg border border-cyan-500/20 bg-[#080d18] pr-3 pl-8 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
            />
          </div>
          <select
            value={filterCat}
            onChange={(e) => setFilterCat(e.target.value as "All" | NoteCategory)}
            aria-label="Filter notes by category"
            className="min-h-[36px] rounded-lg border border-cyan-500/20 bg-[#080d18] px-2.5 text-xs text-cyan-100 focus:border-cyan-400 focus:outline-none"
          >
            <option value="All">All Categories</option>
            {NOTE_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </div>

        {visibleNotes.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-slate-800/80 bg-[#04070e] p-6 text-center">
            <StickyNote className="h-7 w-7 text-cyan-400/70" />
            <p className="text-sm text-slate-300">
              {notes.length === 0
                ? "No smart notes saved yet, Boss."
                : "No notes match your search or category filter."}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {visibleNotes.map((note) => {
              const cat = note.category || autoCategorizeNote(note.title, note.content);
              const isEditing = editingNoteId === note.id;
              const isDeleting = confirmDeleteId === note.id;
              return (
                <article
                  key={note.id}
                  className={`rounded-xl border p-3.5 transition-colors ${
                    note.pinned
                      ? "border-cyan-300/60 bg-cyan-950/15"
                      : "border-cyan-500/20 bg-[#080d18]"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded border border-cyan-500/30 bg-cyan-500/10 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-300">
                          {cat}
                        </span>
                        {note.pinned && (
                          <span className="rounded bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                            PINNED
                          </span>
                        )}
                      </div>
                      <h3 className="mt-1 truncate font-semibold text-cyan-100">
                        {note.title}
                      </h3>
                      <p className="text-[11px] text-slate-400">{note.updatedAt}</p>
                    </div>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() =>
                          setNotes((prev) =>
                            prev.map((n) =>
                              n.id === note.id
                                ? {
                                    ...n,
                                    pinned: !n.pinned,
                                    updatedAtIso: new Date().toISOString(),
                                  }
                                : n
                            )
                          )
                        }
                        aria-label={note.pinned ? "Unpin note" : "Pin note"}
                        className={`flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-lg ${
                          note.pinned
                            ? "text-amber-300 hover:bg-amber-500/15"
                            : "text-slate-400 hover:text-cyan-200"
                        }`}
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard?.writeText(
                            `${note.title}\n${note.content}`
                          );
                          setClipboardNotice(`Copied "${note.title}" to clipboard.`);
                        }}
                        aria-label="Copy note"
                        className="flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:text-cyan-200"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onSpeakText(`${note.title}. ${note.content}`)
                        }
                        aria-label="Read note aloud"
                        className="flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-lg text-cyan-300 hover:bg-cyan-500/15"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingNoteId(note.id);
                          setEditTitle(note.title);
                          setEditBody(note.content);
                          setEditCategory(cat);
                        }}
                        aria-label="Edit note"
                        className="flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:text-cyan-200"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(note.id)}
                        aria-label="Delete note"
                        className="flex min-h-[32px] min-w-[32px] cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:text-rose-400"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {isEditing ? (
                    <div className="mt-2.5 space-y-2 rounded-lg border border-cyan-400/40 bg-[#050810] p-2.5">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="min-h-[34px] flex-1 rounded border border-cyan-500/25 bg-[#080d18] px-2.5 text-xs text-white"
                        />
                        <select
                          value={editCategory}
                          onChange={(e) =>
                            setEditCategory(e.target.value as NoteCategory)
                          }
                          className="min-h-[34px] rounded border border-cyan-500/25 bg-[#080d18] px-2 text-xs text-cyan-100"
                        >
                          {NOTE_CATEGORIES.map((c) => (
                            <option key={c} value={c}>
                              {c}
                            </option>
                          ))}
                        </select>
                      </div>
                      <textarea
                        rows={2}
                        value={editBody}
                        onChange={(e) => setEditBody(e.target.value)}
                        className="w-full rounded border border-cyan-500/25 bg-[#080d18] p-2 text-xs text-white"
                      />
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveEdit(note.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded bg-cyan-400 px-3 py-1 text-xs font-semibold text-slate-950"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Save Changes</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingNoteId(null)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 px-3 py-1 text-xs text-slate-300"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Cancel</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    note.content && (
                      <p className="mt-2 whitespace-pre-wrap text-sm text-slate-200">
                        {note.content}
                      </p>
                    )
                  )}

                  {/* Per-Note To-Do Checklist */}
                  <div className="mt-2.5 space-y-1.5 border-t border-slate-800/80 pt-2">
                    {(note.todos || []).map((todo) => (
                      <div
                        key={todo.id}
                        className="flex items-center justify-between gap-2 text-xs"
                      >
                        <button
                          type="button"
                          onClick={() => handleToggleTodo(note.id, todo.id)}
                          className="flex flex-1 cursor-pointer items-center gap-2 text-left"
                        >
                          {todo.done ? (
                            <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-cyan-400" />
                          ) : (
                            <Circle className="h-3.5 w-3.5 shrink-0 text-slate-500" />
                          )}
                          <span
                            className={
                              todo.done
                                ? "text-slate-500 line-through"
                                : "text-slate-200"
                            }
                          >
                            {todo.text}
                          </span>
                        </button>
                      </div>
                    ))}

                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={todoDraftByNote[note.id] || ""}
                        onChange={(e) =>
                          setTodoDraftByNote((prev) => ({
                            ...prev,
                            [note.id]: e.target.value,
                          }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            handleAddTodo(note.id);
                          }
                        }}
                        placeholder="Add To-Do task inside this note…"
                        className="min-h-[30px] flex-1 rounded-lg border border-slate-800 bg-[#04070e] px-2.5 text-[11px] text-slate-200 placeholder-slate-500 focus:border-cyan-500/50 focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => handleAddTodo(note.id)}
                        className="cursor-pointer rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2.5 text-[11px] font-medium text-cyan-200 hover:bg-cyan-500/20"
                      >
                        + Task
                      </button>
                    </div>
                  </div>

                  {isDeleting && (
                    <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-rose-500/40 bg-rose-950/30 px-3 py-2 text-xs text-rose-200">
                      <span>Delete &quot;{note.title}&quot;?</span>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setNotes((prev) =>
                              prev.filter((n) => n.id !== note.id)
                            );
                            setConfirmDeleteId(null);
                          }}
                          className="cursor-pointer rounded bg-rose-500 px-2.5 py-1 font-semibold text-white"
                        >
                          Confirm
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
                </article>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  const pendingReminders = reminders.filter((r) => !r.completed);
  const completedReminders = reminders.filter((r) => r.completed);
  const displayedReminders =
    remFilter === "pending"
      ? pendingReminders
      : remFilter === "completed"
        ? completedReminders
        : [...pendingReminders, ...completedReminders];

  return (
    <section
      aria-label="JASSI Smart Reminders"
      className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-cyan-200">
            Smart Reminders
          </h2>
          <p className="text-xs text-slate-400">
            Create, edit &amp; schedule alerts · Daily study reminders · Pending &amp; completed tasks
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleAddDailyStudyPreset}
            className="inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1 text-xs font-medium text-cyan-200 hover:border-cyan-300"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>+ Daily Study (19:00)</span>
          </button>
          <button
            type="button"
            onClick={() => void handleEnableNotifications()}
            className={`inline-flex min-h-[34px] cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium ${
              notifPerm === "granted"
                ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-200"
                : "border-amber-400/45 bg-amber-500/10 text-amber-200"
            }`}
          >
            <BellRing className="h-3.5 w-3.5" />
            <span>
              {notifPerm === "granted"
                ? "Alerts Enabled"
                : notifPerm === "unsupported"
                  ? "Local Alerts Only"
                  : "Enable Alerts"}
            </span>
          </button>
        </div>
      </div>

      {/* Pending & Completed Summary Tabs */}
      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            { id: "all", label: `All (${reminders.length})` },
            { id: "pending", label: `Pending (${pendingReminders.length})` },
            { id: "completed", label: `Completed (${completedReminders.length})` },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setRemFilter(tab.id)}
            className={`cursor-pointer rounded-lg border px-3 py-1 text-xs font-medium transition-colors ${
              remFilter === tab.id
                ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
                : "border-slate-800 bg-[#080d18] text-slate-400 hover:text-cyan-200"
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <form
        onSubmit={addReminder}
        className="space-y-2.5 rounded-xl border border-cyan-500/20 bg-[#04070e] p-3"
      >
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <input
            type="text"
            value={remTitle}
            onChange={(e) => setRemTitle(e.target.value)}
            placeholder="Reminder title…"
            className="min-h-[42px] rounded-xl border border-cyan-500/25 bg-[#080d18] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none sm:col-span-2"
          />
          <input
            type="text"
            value={remTime}
            onChange={(e) => setRemTime(e.target.value)}
            placeholder="Time (e.g. 19:00 or 7:00 PM)"
            className="min-h-[42px] rounded-xl border border-cyan-500/25 bg-[#080d18] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={remDailyStudy}
                onChange={(e) => setRemDailyStudy(e.target.checked)}
                className="accent-cyan-400"
              />
              <span>Daily Study Reminder</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={remNotify}
                onChange={(e) => setRemNotify(e.target.checked)}
                className="accent-cyan-400"
              />
              <span>Scheduled Notification</span>
            </label>
          </div>
          <button
            type="submit"
            disabled={!remTitle.trim()}
            className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
          >
            <Plus className="h-4 w-4" />
            <span>Add Reminder</span>
          </button>
        </div>
      </form>

      {displayedReminders.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-slate-800/80 bg-[#04070e] p-6 text-center">
          <Bell className="h-7 w-7 text-cyan-400/70" />
          <p className="text-sm text-slate-300">
            {reminders.length === 0
              ? "No reminders added yet, Boss."
              : "No reminders in this filter view."}
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {displayedReminders.map((rem) => {
            const isEditing = editingRemId === rem.id;
            return (
              <div
                key={rem.id}
                className={`rounded-xl border px-3.5 py-2.5 ${
                  rem.completed
                    ? "border-slate-800 bg-[#04070e]"
                    : "border-cyan-500/25 bg-[#080d18]"
                }`}
              >
                <div className="flex min-h-[44px] items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setReminders((prev) =>
                        prev.map((r) =>
                          r.id === rem.id
                            ? {
                                ...r,
                                completed: !r.completed,
                                updatedAtIso: new Date().toISOString(),
                              }
                            : r
                        )
                      )
                    }
                    className="flex min-w-0 flex-1 cursor-pointer items-center gap-3 text-left"
                  >
                    {rem.completed ? (
                      <CheckCircle2 className="h-5 w-5 shrink-0 text-cyan-400" />
                    ) : (
                      <Circle className="h-5 w-5 shrink-0 text-slate-500" />
                    )}
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p
                          className={`truncate text-sm font-medium ${
                            rem.completed
                              ? "text-slate-500 line-through"
                              : "text-slate-100"
                          }`}
                        >
                          {rem.title}
                        </p>
                        {rem.dailyStudy && (
                          <span className="rounded border border-cyan-400/35 bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200">
                            Daily Study
                          </span>
                        )}
                        {rem.notifyEnabled !== false && !rem.completed && (
                          <span className="rounded border border-emerald-400/35 bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-200">
                            Alert On
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-cyan-300/80">{rem.dueTime}</p>
                    </div>
                  </button>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onSpeakText(
                          `Reminder: ${rem.title}, scheduled for ${rem.dueTime}`
                        )
                      }
                      aria-label="Speak reminder"
                      className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg text-cyan-300 hover:bg-cyan-500/15"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingRemId(rem.id);
                        setEditRemTitle(rem.title);
                        setEditRemTime(rem.dueTime);
                        setEditRemDailyStudy(Boolean(rem.dailyStudy));
                        setEditRemNotify(rem.notifyEnabled !== false);
                      }}
                      aria-label="Edit reminder"
                      className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:text-cyan-200"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setReminders((prev) =>
                          prev.filter((r) => r.id !== rem.id)
                        )
                      }
                      aria-label="Delete reminder"
                      className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded-lg text-slate-400 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {isEditing && (
                  <div className="mt-2.5 space-y-2 rounded-lg border border-cyan-400/40 bg-[#04070e] p-2.5">
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      <input
                        type="text"
                        value={editRemTitle}
                        onChange={(e) => setEditRemTitle(e.target.value)}
                        className="min-h-[34px] rounded border border-cyan-500/25 bg-[#080d18] px-2.5 text-xs text-white"
                      />
                      <input
                        type="text"
                        value={editRemTime}
                        onChange={(e) => setEditRemTime(e.target.value)}
                        className="min-h-[34px] rounded border border-cyan-500/25 bg-[#080d18] px-2.5 text-xs text-white"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-300">
                      <div className="flex flex-wrap gap-3">
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={editRemDailyStudy}
                            onChange={(e) =>
                              setEditRemDailyStudy(e.target.checked)
                            }
                            className="accent-cyan-400"
                          />
                          <span>Daily Study</span>
                        </label>
                        <label className="inline-flex cursor-pointer items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={editRemNotify}
                            onChange={(e) => setEditRemNotify(e.target.checked)}
                            className="accent-cyan-400"
                          />
                          <span>Notify</span>
                        </label>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => handleSaveReminderEdit(rem.id)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded bg-cyan-400 px-3 py-1 text-xs font-semibold text-slate-950"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>Save</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingRemId(null)}
                          className="inline-flex cursor-pointer items-center gap-1 rounded border border-slate-700 px-3 py-1 text-xs text-slate-300"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>Cancel</span>
                        </button>
                      </div>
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
