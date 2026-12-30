import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  Archive,
  ArrowUp,
  BookmarkPlus,
  Bot,
  Check,
  Code2,
  FolderTree,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Play,
  ShieldAlert,
  Sparkles,
  Volume2,
  Wand2,
  Wrench,
} from "lucide-react";
import {
  CODING_LANGUAGES,
  CREATOR_CREDIT,
  LANGUAGE_OPTIONS,
  PROJECT_CATEGORIES,
  type CodeActionPayload,
  type CodeActionType,
  type CodingLanguage,
  type GeneratedProjectPayload,
  type LanguageMode,
  type ProjectCategory,
  type StudioFile,
} from "../../types";
import {
  DEFAULT_STUDIO_PROJECT_NAME,
  STARTER_STUDIO_FILES,
  detectLanguageFromPath,
  exportProjectAsZip,
} from "../../utils/codingTemplates";
import { detectBasicSyntaxIssues } from "../../utils/smartNotes";
import { CodeEditor } from "./CodeEditor";
import { FileExplorer } from "./FileExplorer";
import { SandboxPreview } from "./SandboxPreview";

export interface CodingStudioVoiceTrigger {
  id: number;
  action: "generate" | "find_errors" | "explain";
  prompt?: string;
  language?: CodingLanguage;
}

interface CodingStudioModuleProps {
  uiLanguage: LanguageMode;
  onSpeakText: (text: string, lang?: "en" | "hi" | "ne") => void;
  onSaveSnippetToNotes?: (title: string, content: string) => void;
  voiceCommandTrigger?: CodingStudioVoiceTrigger | null;
}

interface StudioStorageState {
  projectName: string;
  files: StudioFile[];
  folders: string[];
  activePath: string;
}

interface CodingChatMessage {
  id: string;
  role: "user" | "assistant";
  text: string;
  language?: "en" | "hi" | "ne";
}

interface BrowserSpeechRecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}

interface BrowserSpeechRecognitionEvent {
  resultIndex: number;
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognition {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

const STUDIO_STORAGE_KEY = "jassi_ai_coding_studio_v1";

function loadStudioState(): StudioStorageState {
  try {
    const raw = localStorage.getItem(STUDIO_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<StudioStorageState>;
      if (Array.isArray(parsed.files) && parsed.files.length > 0) {
        return {
          projectName: parsed.projectName || DEFAULT_STUDIO_PROJECT_NAME,
          files: parsed.files,
          folders: Array.isArray(parsed.folders) ? parsed.folders : [],
          activePath: parsed.activePath || parsed.files[0].path,
        };
      }
    }
  } catch {
    // ignore storage read error
  }
  return {
    projectName: DEFAULT_STUDIO_PROJECT_NAME,
    files: STARTER_STUDIO_FILES,
    folders: ["css", "js", "examples"],
    activePath: STARTER_STUDIO_FILES[0].path,
  };
}

export function CodingStudioModule({
  uiLanguage,
  onSpeakText,
  onSaveSnippetToNotes,
  voiceCommandTrigger = null,
}: CodingStudioModuleProps) {
  const initialState = useMemo(loadStudioState, []);
  const lastTriggerIdRef = useRef<number>(0);

  const [projectName, setProjectName] = useState<string>(
    initialState.projectName
  );
  const [files, setFiles] = useState<StudioFile[]>(initialState.files);
  const [folders, setFolders] = useState<string[]>(initialState.folders);
  const [activePath, setActivePath] = useState<string>(initialState.activePath);

  const [category, setCategory] = useState<ProjectCategory>("website");
  const [primaryLang, setPrimaryLang] = useState<CodingLanguage>("html");
  const [promptInput, setPromptInput] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [studioStatus, setStudioStatus] = useState<string>("");
  const [studioError, setStudioError] = useState<string>("");

  const [rightPane, setRightPane] = useState<"preview" | "ai" | "chat">(
    "preview"
  );

  // AI Coding Actions state
  const [explainLang, setExplainLang] = useState<LanguageMode>(uiLanguage);
  const [convertTargetLang, setConvertTargetLang] =
    useState<CodingLanguage>("python");
  const [errorInput, setErrorInput] = useState<string>("");
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  const [actionResult, setActionResult] = useState<CodeActionPayload | null>(
    null
  );
  const [appliedFlash, setAppliedFlash] = useState<boolean>(false);

  // Coding Chat state
  const [chatMessages, setChatMessages] = useState<CodingChatMessage[]>([
    {
      id: "coding-welcome",
      role: "assistant",
      text: "Hello Boss! Ask me to write, debug, optimize, or explain any HTML, CSS, JavaScript, React, Python, Java, C, C++, Kotlin, or SQL code.",
      language: "en",
    },
  ]);
  const [chatInput, setChatInput] = useState<string>("");
  const [includeFileContext, setIncludeFileContext] = useState<boolean>(true);
  const [chatLoading, setChatLoading] = useState<boolean>(false);

  // Voice Coding state
  const [isVoiceCoding, setIsVoiceCoding] = useState<boolean>(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        STUDIO_STORAGE_KEY,
        JSON.stringify({ projectName, files, folders, activePath })
      );
    } catch {
      // ignore storage quota errors
    }
  }, [projectName, files, folders, activePath]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === activePath) ?? files[0] ?? null,
    [files, activePath]
  );

  const handleUpdateFileContent = (content: string) => {
    if (!activeFile) return;
    setFiles((prev) =>
      prev.map((f) => (f.path === activeFile.path ? { ...f, content } : f))
    );
  };

  const handleUpdateFileLanguage = (language: CodingLanguage) => {
    if (!activeFile) return;
    setFiles((prev) =>
      prev.map((f) => (f.path === activeFile.path ? { ...f, language } : f))
    );
  };

  const handleCreateFile = (path: string) => {
    if (files.some((f) => f.path === path)) {
      setActivePath(path);
      return;
    }
    const language = detectLanguageFromPath(path);
    const parentParts = path.split("/").slice(0, -1);
    if (parentParts.length > 0) {
      const parentFolder = parentParts.join("/");
      setFolders((prev) =>
        prev.includes(parentFolder) ? prev : [...prev, parentFolder]
      );
    }
    setFiles((prev) => [...prev, { path, language, content: "" }]);
    setActivePath(path);
  };

  const handleCreateFolder = (folderPath: string) => {
    setFolders((prev) =>
      prev.includes(folderPath) ? prev : [...prev, folderPath]
    );
  };

  const handleDeleteFile = (path: string) => {
    setFiles((prev) => {
      const next = prev.filter((f) => f.path !== path);
      if (path === activePath && next.length > 0) {
        setActivePath(next[0].path);
      }
      return next;
    });
  };

  const handleGenerateProject = async (overridePrompt?: string) => {
    const prompt = (overridePrompt ?? promptInput).trim();
    if (!prompt || isGenerating) return;

    setIsGenerating(true);
    setStudioError("");
    setStudioStatus("Generating multi-file source code with Gemini AI…");

    try {
      const res = await fetch("/api/code/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          category,
          primaryLanguage: primaryLang,
          uiLanguage: explainLang,
        }),
      });

      const data = (await res.json()) as Partial<GeneratedProjectPayload> & {
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.files) || data.files.length === 0) {
        throw new Error(
          data.error || "Could not generate project source code."
        );
      }

      const generatedFolders = new Set<string>();
      for (const f of data.files) {
        const parts = f.path.split("/").slice(0, -1);
        if (parts.length > 0) generatedFolders.add(parts.join("/"));
      }

      setProjectName(data.projectName || "jassi-generated-project");
      setFiles(data.files);
      setFolders(Array.from(generatedFolders));
      setActivePath(data.entryFile || data.files[0].path);
      setStudioStatus(data.summary || "Project source code generated.");

      const hasHtml = data.files.some((f) => f.language === "html");
      setRightPane(hasHtml ? "preview" : "ai");
      setActionResult({
        explanation:
          data.summary ||
          "Project files generated. Inspect files in the explorer.",
        detectedLanguage: explainLang === "hi" || explainLang === "ne" ? explainLang : "en",
      });
      if (overridePrompt) {
        onSpeakText(
          (data.summary || "Your code project is ready in Coding Studio, Boss.").slice(
            0,
            240
          ),
          explainLang === "hi" || explainLang === "ne" ? explainLang : "en"
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to generate code.";
      setStudioError(msg);
      setStudioStatus("");
      if (overridePrompt) {
        onSpeakText(msg, "en");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleRunAiAction = async (
    action: CodeActionType,
    speakSummary = false
  ) => {
    if (actionLoading) return;
    setActionLoading(true);
    setStudioError("");
    setRightPane("ai");

    try {
      const res = await fetch("/api/code/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          code: activeFile?.content || "",
          filePath: activeFile?.path || "main.js",
          codeLanguage: activeFile?.language || primaryLang,
          targetLanguage: convertTargetLang,
          errorMessage: errorInput,
          prompt: promptInput,
          uiLanguage: explainLang,
        }),
      });

      const data = (await res.json()) as Partial<CodeActionPayload> & {
        error?: string;
      };
      if (!res.ok || !data.explanation) {
        throw new Error(data.error || "AI coding analysis failed.");
      }

      setActionResult({
        explanation: data.explanation,
        updatedCode: data.updatedCode,
        suggestedFilePath: data.suggestedFilePath,
        suggestedLanguage: data.suggestedLanguage,
        files: data.files,
        detectedLanguage: data.detectedLanguage ?? "en",
      });
      if (speakSummary) {
        onSpeakText(
          data.explanation.slice(0, 260),
          data.detectedLanguage ?? "en"
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error ? err.message : "AI coding action failed.";
      setStudioError(msg);
      if (speakSummary) {
        onSpeakText(msg, "en");
      }
    } finally {
      setActionLoading(false);
    }
  };

  useEffect(() => {
    if (!voiceCommandTrigger) return;
    if (voiceCommandTrigger.id === lastTriggerIdRef.current) return;
    lastTriggerIdRef.current = voiceCommandTrigger.id;

    if (voiceCommandTrigger.action === "generate" && voiceCommandTrigger.prompt) {
      const nextLang = voiceCommandTrigger.language ?? "html";
      setPrimaryLang(nextLang);
      if (nextLang === "html") setCategory("website");
      setPromptInput(voiceCommandTrigger.prompt);
      void handleGenerateProject(voiceCommandTrigger.prompt);
    } else if (voiceCommandTrigger.action === "find_errors") {
      void handleRunAiAction("fix_bugs", true);
    } else if (voiceCommandTrigger.action === "explain") {
      void handleRunAiAction("explain", true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceCommandTrigger]);

  const handleApplyUpdatedCode = (asNewFile: boolean) => {
    if (!actionResult?.updatedCode) return;
    if (asNewFile && actionResult.suggestedFilePath) {
      const targetPath = actionResult.suggestedFilePath;
      const targetLang =
        actionResult.suggestedLanguage ?? detectLanguageFromPath(targetPath);
      setFiles((prev) => {
        const exists = prev.some((f) => f.path === targetPath);
        if (exists) {
          return prev.map((f) =>
            f.path === targetPath
              ? { ...f, language: targetLang, content: actionResult.updatedCode! }
              : f
          );
        }
        return [
          ...prev,
          {
            path: targetPath,
            language: targetLang,
            content: actionResult.updatedCode!,
          },
        ];
      });
      setActivePath(targetPath);
    } else if (activeFile) {
      setFiles((prev) =>
        prev.map((f) =>
          f.path === activeFile.path
            ? {
                ...f,
                content: actionResult.updatedCode!,
                language: actionResult.suggestedLanguage ?? f.language,
              }
            : f
        )
      );
    }
    setAppliedFlash(true);
    setTimeout(() => setAppliedFlash(false), 1800);
  };

  const handleApplyStructureFiles = () => {
    if (!actionResult?.files || actionResult.files.length === 0) return;
    const folderSet = new Set<string>();
    for (const f of actionResult.files) {
      const parts = f.path.split("/").slice(0, -1);
      if (parts.length > 0) folderSet.add(parts.join("/"));
    }
    setFiles(actionResult.files);
    setFolders(Array.from(folderSet));
    setActivePath(actionResult.files[0].path);
    setAppliedFlash(true);
    setTimeout(() => setAppliedFlash(false), 1800);
  };

  const handleSendCodingChat = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = chatInput.trim();
    if (!text || chatLoading) return;

    const userMsg: CodingChatMessage = {
      id: `cc-u-${Date.now()}`,
      role: "user",
      text,
    };
    const nextHistory = [...chatMessages, userMsg];
    setChatMessages(nextHistory);
    setChatInput("");
    setChatLoading(true);
    setStudioError("");

    try {
      const res = await fetch("/api/code/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: text,
          activeFilePath: activeFile?.path,
          activeFileLanguage: activeFile?.language,
          activeFileCode: activeFile?.content,
          includeFileContext,
          history: chatMessages.slice(-8).map((m) => ({
            role: m.role,
            text: m.text,
          })),
          uiLanguage: explainLang,
        }),
      });

      const data = (await res.json()) as {
        reply?: string;
        detectedLanguage?: "en" | "hi" | "ne";
        error?: string;
      };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || "Coding chat reply failed.");
      }

      setChatMessages((prev) => [
        ...prev,
        {
          id: `cc-a-${Date.now()}`,
          role: "assistant",
          text: data.reply!,
          language: data.detectedLanguage ?? "en",
        },
      ]);
    } catch (err: unknown) {
      setStudioError(
        err instanceof Error ? err.message : "Coding chat request failed."
      );
    } finally {
      setChatLoading(false);
    }
  };

  const handleToggleVoiceCoding = () => {
    if (isVoiceCoding) {
      recognitionRef.current?.stop();
      setIsVoiceCoding(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const RecognitionCtor =
      win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!RecognitionCtor) {
      setStudioError(
        "Speech recognition is not supported in this browser. Please type your program description."
      );
      return;
    }

    const rec = new RecognitionCtor();
    rec.lang =
      explainLang === "hi"
        ? "hi-IN"
        : explainLang === "ne"
          ? "ne-NP"
          : "en-IN";
    rec.interimResults = true;
    rec.continuous = false;

    let captured = "";
    rec.onresult = (event) => {
      let full = "";
      for (let i = 0; i < event.results.length; i++) {
        full += event.results[i][0].transcript;
      }
      captured = full.trim();
      setPromptInput(captured);
    };
    rec.onerror = () => {
      setIsVoiceCoding(false);
    };
    rec.onend = () => {
      setIsVoiceCoding(false);
      if (captured) {
        void handleGenerateProject(captured);
      }
    };

    recognitionRef.current = rec;
    setStudioError("");
    setIsVoiceCoding(true);
    rec.start();
  };

  return (
    <section
      aria-label="JASSI AI Coding Studio"
      className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden rounded-xl border border-cyan-400/35 bg-black/95 p-3 shadow-[0_0_28px_rgba(34,211,238,0.1)]"
    >
      {/* Studio Header + Prompt & Voice Coding Bar */}
      <div className="flex flex-col gap-2 border-b border-cyan-400/25 pb-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Code2 className="h-4 w-4 text-cyan-300" />
            <h2 className="font-display text-sm font-semibold tracking-wider text-white uppercase">
              AI Coding Studio
            </h2>
            <span className="text-[11px] text-cyan-300/80">
              HTML · CSS · JS · React · Python · Java · C · C++ · Kotlin · SQL
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <select
              aria-label="Project Category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ProjectCategory)}
              className="min-h-[32px] cursor-pointer rounded-md border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium text-cyan-200 focus:border-cyan-300 focus:outline-none"
            >
              {PROJECT_CATEGORIES.map((cat) => (
                <option key={cat.id} value={cat.id} className="bg-black">
                  {cat.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Primary Language"
              value={primaryLang}
              onChange={(e) => setPrimaryLang(e.target.value as CodingLanguage)}
              className="min-h-[32px] cursor-pointer rounded-md border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium text-cyan-200 focus:border-cyan-300 focus:outline-none"
            >
              {CODING_LANGUAGES.map((lang) => (
                <option key={lang.id} value={lang.id} className="bg-black">
                  {lang.label}
                </option>
              ))}
            </select>

            {onSaveSnippetToNotes && activeFile && (
              <button
                type="button"
                onClick={() => {
                  onSaveSnippetToNotes(
                    `Code: ${activeFile.path}`,
                    `\`\`\`${activeFile.language}\n${activeFile.content}\n\`\`\``
                  );
                  setStudioStatus(`Saved ${activeFile.path} into Smart Notes.`);
                }}
                className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-md border border-cyan-400/40 bg-black px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-cyan-200 transition-colors hover:border-cyan-300 hover:bg-cyan-500/15"
              >
                <BookmarkPlus className="h-3.5 w-3.5" />
                <span>Save to Notes</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void exportProjectAsZip(projectName, files)}
              className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-cyan-100 transition-colors hover:border-cyan-300 hover:bg-cyan-500/25"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Export ZIP</span>
            </button>
          </div>
        </div>

        {/* Prompt + Voice Coding Generator Row */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleGenerateProject();
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder="Describe a website, Android Kotlin app, game, AI tool, robotics controller, or SQL schema…"
            disabled={isGenerating}
            className="min-h-[38px] flex-1 rounded-lg border border-cyan-400/30 bg-[#050810] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-300 focus:outline-none"
          />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleVoiceCoding}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                isVoiceCoding
                  ? "border-rose-400 bg-rose-500/20 text-rose-200"
                  : "border-cyan-400/35 bg-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
              }`}
            >
              {isVoiceCoding ? (
                <>
                  <MicOff className="h-3.5 w-3.5" />
                  <span>Stop Voice</span>
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Voice Code</span>
                </>
              )}
            </button>

            <button
              type="submit"
              disabled={!promptInput.trim() || isGenerating}
              className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3.5 py-1.5 text-xs font-semibold whitespace-nowrap text-black transition-colors hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Generating…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Generate Code</span>
                </>
              )}
            </button>
          </div>
        </form>

        {(studioStatus || studioError) && (
          <p
            className={`text-[11px] ${
              studioError ? "text-rose-300" : "text-cyan-200"
            }`}
          >
            {studioError || studioStatus}
          </p>
        )}
      </div>

      {/* Main IDE 3-Pane Split: File Explorer · Code Editor · Preview / AI / Chat */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 lg:grid-cols-12">
        {/* Pane 1: File Explorer */}
        <div className="flex min-h-[160px] flex-col lg:col-span-3 lg:min-h-0">
          <FileExplorer
            projectName={projectName}
            files={files}
            folders={folders}
            activePath={activeFile?.path ?? ""}
            onSelectFile={setActivePath}
            onCreateFile={handleCreateFile}
            onCreateFolder={handleCreateFolder}
            onDeleteFile={handleDeleteFile}
          />
        </div>

        {/* Pane 2: Professional Syntax Code Editor */}
        <div className="flex min-h-[260px] flex-col lg:col-span-5 lg:min-h-0">
          <CodeEditor
            file={activeFile}
            onChangeContent={handleUpdateFileContent}
            onChangeLanguage={handleUpdateFileLanguage}
          />
        </div>

        {/* Pane 3: Live Sandbox Preview / AI Coding Tools / Coding Chat */}
        <div className="flex min-h-[280px] flex-col overflow-hidden rounded-xl border border-cyan-400/35 bg-black p-2.5 lg:col-span-4 lg:min-h-0">
          {/* Right Pane Switcher */}
          <div className="mb-2 flex items-center justify-between gap-1 border-b border-cyan-400/20 pb-2">
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setRightPane("preview")}
                className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                  rightPane === "preview"
                    ? "bg-cyan-400/20 text-cyan-200"
                    : "text-slate-400 hover:text-cyan-100"
                }`}
              >
                <Play className="h-3 w-3" />
                <span>Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setRightPane("ai")}
                className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                  rightPane === "ai"
                    ? "bg-cyan-400/20 text-cyan-200"
                    : "text-slate-400 hover:text-cyan-100"
                }`}
              >
                <Wand2 className="h-3 w-3" />
                <span>AI Tools</span>
              </button>
              <button
                type="button"
                onClick={() => setRightPane("chat")}
                className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                  rightPane === "chat"
                    ? "bg-cyan-400/20 text-cyan-200"
                    : "text-slate-400 hover:text-cyan-100"
                }`}
              >
                <MessageSquare className="h-3 w-3" />
                <span>Code Chat</span>
              </button>
            </div>

            <select
              aria-label="Explanation Language"
              value={explainLang}
              onChange={(e) => setExplainLang(e.target.value as LanguageMode)}
              className="min-h-[28px] cursor-pointer rounded border border-cyan-400/25 bg-black px-1.5 py-0.5 text-[11px] text-cyan-200 focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-black">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {/* Tab 1: Sandbox Preview */}
          {rightPane === "preview" && <SandboxPreview files={files} />}

          {/* Tab 2: AI Coding Actions */}
          {rightPane === "ai" && (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => void handleRunAiAction("explain")}
                  className="inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15 disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Explain Code</span>
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => void handleRunAiAction("fix_bugs")}
                  className="inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15 disabled:opacity-50"
                >
                  <Wrench className="h-3 w-3" />
                  <span>Find & Fix Bugs</span>
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => void handleRunAiAction("improve")}
                  className="inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15 disabled:opacity-50"
                >
                  <Wand2 className="h-3 w-3" />
                  <span>Improve Code</span>
                </button>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => void handleRunAiAction("structure")}
                  className="inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15 disabled:opacity-50"
                >
                  <FolderTree className="h-3 w-3" />
                  <span>Project Tree</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (!activeFile) return;
                    const issues = detectBasicSyntaxIssues(
                      activeFile.content,
                      activeFile.language
                    );
                    const explanation =
                      issues.length === 0
                        ? `Offline Syntax Check (${activeFile.path}): No bracket, colon, or unsafe eval() issues found locally.`
                        : `Offline Syntax Check (${activeFile.path}) found ${issues.length} issue(s):\n${issues
                            .map(
                              (iss, i) =>
                                `${i + 1}. [${iss.severity.toUpperCase()}] ${iss.message}`
                            )
                            .join("\n")}`;
                    setActionResult({
                      explanation,
                      detectedLanguage: "en",
                    });
                  }}
                  className="col-span-2 inline-flex min-h-[32px] cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-emerald-400/35 bg-emerald-500/10 px-2 py-1 text-[11px] font-medium text-emerald-200 hover:border-emerald-300"
                >
                  <ShieldAlert className="h-3.5 w-3.5" />
                  <span>Offline Static Syntax Check (Safe Local Scan)</span>
                </button>
              </div>

              {/* Convert Between Languages Row */}
              <div className="flex items-center gap-1.5">
                <select
                  aria-label="Convert to language"
                  value={convertTargetLang}
                  onChange={(e) =>
                    setConvertTargetLang(e.target.value as CodingLanguage)
                  }
                  className="min-h-[32px] flex-1 cursor-pointer rounded-md border border-cyan-400/25 bg-black px-2 py-1 text-[11px] text-cyan-200 focus:outline-none"
                >
                  {CODING_LANGUAGES.map((lang) => (
                    <option key={lang.id} value={lang.id} className="bg-black">
                      Convert to {lang.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => void handleRunAiAction("convert")}
                  className="min-h-[32px] cursor-pointer rounded-md border border-cyan-400/40 bg-cyan-500/15 px-3 py-1 text-[11px] font-semibold whitespace-nowrap text-cyan-100 hover:bg-cyan-500/25 disabled:opacity-50"
                >
                  Convert
                </button>
              </div>

              {/* Explain Error Step-by-Step Row */}
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={errorInput}
                  onChange={(e) => setErrorInput(e.target.value)}
                  placeholder="Paste an error message to explain step by step…"
                  className="min-h-[32px] flex-1 rounded-md border border-cyan-400/25 bg-[#050810] px-2.5 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
                />
                <button
                  type="button"
                  disabled={actionLoading}
                  onClick={() => void handleRunAiAction("explain_error")}
                  className="min-h-[32px] cursor-pointer rounded-md border border-cyan-400/40 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-cyan-100 hover:bg-cyan-500/25 disabled:opacity-50"
                >
                  Explain Error
                </button>
              </div>

              {/* AI Result Output Box */}
              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-cyan-400/25 bg-[#04070e] p-2.5">
                {actionLoading ? (
                  <div className="flex flex-1 items-center justify-center gap-2 text-xs text-cyan-200">
                    <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
                    <span>Analyzing with Gemini AI…</span>
                  </div>
                ) : actionResult ? (
                  <div className="flex min-h-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-cyan-400/15 pb-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onSpeakText(
                            actionResult.explanation,
                            actionResult.detectedLanguage
                          )
                        }
                        className="inline-flex min-h-[26px] cursor-pointer items-center gap-1 rounded border border-cyan-400/30 px-2 py-0.5 text-[11px] text-cyan-200 hover:bg-cyan-500/15"
                      >
                        <Volume2 className="h-3 w-3" />
                        <span>Speak</span>
                      </button>

                      <div className="flex items-center gap-1">
                        {actionResult.updatedCode && (
                          <button
                            type="button"
                            onClick={() => handleApplyUpdatedCode(false)}
                            className="inline-flex min-h-[26px] cursor-pointer items-center gap-1 rounded bg-cyan-400 px-2 py-0.5 text-[11px] font-semibold text-black hover:bg-cyan-300"
                          >
                            {appliedFlash ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>Applied</span>
                              </>
                            ) : (
                              <span>Apply to File</span>
                            )}
                          </button>
                        )}
                        {actionResult.updatedCode &&
                          actionResult.suggestedFilePath && (
                            <button
                              type="button"
                              onClick={() => handleApplyUpdatedCode(true)}
                              className="inline-flex min-h-[26px] cursor-pointer items-center gap-1 rounded border border-cyan-400/40 px-2 py-0.5 text-[11px] font-medium text-cyan-100 hover:bg-cyan-500/15"
                            >
                              Save {actionResult.suggestedFilePath}
                            </button>
                          )}
                        {actionResult.files &&
                          actionResult.files.length > 0 && (
                            <button
                              type="button"
                              onClick={handleApplyStructureFiles}
                              className="inline-flex min-h-[26px] cursor-pointer items-center gap-1 rounded bg-cyan-400 px-2 py-0.5 text-[11px] font-semibold text-black hover:bg-cyan-300"
                            >
                              Load Project Tree
                            </button>
                          )}
                      </div>
                    </div>

                    <div className="prose prose-invert prose-xs max-w-none flex-1 overflow-y-auto text-xs leading-relaxed text-slate-200 prose-headings:text-cyan-200 prose-strong:text-cyan-100 prose-code:text-cyan-300">
                      <ReactMarkdown>{actionResult.explanation}</ReactMarkdown>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed text-slate-400">
                    Choose an AI action above to explain code in Hindi, Nepali,
                    or English, fix bugs, optimize code, convert languages, or
                    generate a project folder structure.
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Tab 3: Coding Chat with Gemini AI */}
          {rightPane === "chat" && (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
              <label className="flex cursor-pointer items-center gap-2 text-[11px] text-cyan-200">
                <input
                  type="checkbox"
                  checked={includeFileContext}
                  onChange={(e) => setIncludeFileContext(e.target.checked)}
                  className="accent-cyan-400"
                />
                <span className="truncate">
                  Include active file ({activeFile?.path || "none"})
                </span>
              </label>

              <div className="flex-1 space-y-2.5 overflow-y-auto rounded-lg border border-cyan-400/20 bg-[#04070e] p-2.5">
                {chatMessages.map((msg) => (
                  <div
                    key={msg.id}
                    className={`flex flex-col ${
                      msg.role === "user" ? "items-end" : "items-start"
                    }`}
                  >
                    <div className="mb-0.5 flex items-center gap-2 text-[10px] text-slate-400">
                      <span className="inline-flex items-center gap-1 font-semibold text-cyan-300">
                        {msg.role === "assistant" && (
                          <Bot className="h-3 w-3" />
                        )}
                        {msg.role === "user" ? "Boss" : "JASSI AI"}
                      </span>
                      {msg.role === "assistant" && (
                        <button
                          type="button"
                          onClick={() => onSpeakText(msg.text, msg.language)}
                          className="cursor-pointer text-cyan-300 hover:text-cyan-100"
                          aria-label="Speak reply"
                        >
                          <Volume2 className="h-3 w-3" />
                        </button>
                      )}
                    </div>
                    <div
                      className={`max-w-[95%] rounded-lg px-2.5 py-2 text-xs leading-relaxed ${
                        msg.role === "user"
                          ? "border border-cyan-400/35 bg-cyan-500/15 text-slate-100"
                          : "border border-cyan-400/20 bg-black text-slate-200"
                      }`}
                    >
                      {msg.role === "user" ? (
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                      ) : (
                        <div className="prose prose-invert prose-xs max-w-none prose-code:text-cyan-300 prose-pre:border prose-pre:border-cyan-400/20 prose-pre:bg-[#02050b]">
                          <ReactMarkdown>{msg.text}</ReactMarkdown>
                        </div>
                      )}
                    </div>
                  </div>
                ))}
                {chatLoading && (
                  <div className="inline-flex items-center gap-1.5 text-xs text-cyan-300">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Thinking…</span>
                  </div>
                )}
              </div>

              <form
                onSubmit={handleSendCodingChat}
                className="flex items-center gap-1.5"
              >
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask Gemini about your code…"
                  disabled={chatLoading}
                  className="min-h-[36px] flex-1 rounded-lg border border-cyan-400/25 bg-[#050810] px-2.5 py-1 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || chatLoading}
                  aria-label="Send coding question"
                  className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg bg-cyan-400 text-black hover:bg-cyan-300 disabled:bg-slate-800 disabled:text-slate-500"
                >
                  <ArrowUp className="h-4 w-4" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>

      {/* Studio Footer */}
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span>JASSI AI Coding Studio · Sandbox Preview for Web Only</span>
        <span className="text-cyan-200">{CREATOR_CREDIT}</span>
      </div>
    </section>
  );
}
