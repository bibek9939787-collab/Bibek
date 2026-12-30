import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  Archive,
  Bug,
  Check,
  Download,
  Globe,
  LayoutTemplate,
  Loader2,
  Mic,
  MicOff,
  Play,
  Sparkles,
  Volume2,
  Wand2,
  Wrench,
} from "lucide-react";
import {
  CREATOR_CREDIT,
  LANGUAGE_OPTIONS,
  WEBSITE_DESIGN_OPTIONS,
  type CodingLanguage,
  type GeneratedProjectPayload,
  type LanguageMode,
  type StudioFile,
  type WebsiteDebugAction,
  type WebsiteDebugPayload,
  type WebsiteDesignType,
} from "../../types";
import {
  detectLanguageFromPath,
  exportProjectAsZip,
} from "../../utils/codingTemplates";
import { getWebsiteDesignTemplate } from "../../utils/websiteTemplates";
import { CodeEditor } from "./CodeEditor";
import { FileExplorer } from "./FileExplorer";
import { SandboxPreview } from "./SandboxPreview";

interface WebsiteStudioModuleProps {
  uiLanguage: LanguageMode;
  onSpeakText: (text: string, lang?: "en" | "hi" | "ne") => void;
}

interface WebsiteStorageState {
  projectName: string;
  designType: WebsiteDesignType;
  files: StudioFile[];
  folders: string[];
  activePath: string;
}

interface BrowserSpeechRecognitionResult {
  0: { transcript: string };
}

interface BrowserSpeechRecognitionEvent {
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

const WEBSITE_STORAGE_KEY = "jassi_ai_website_studio_v1";

function loadWebsiteState(): WebsiteStorageState {
  try {
    const raw = localStorage.getItem(WEBSITE_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<WebsiteStorageState>;
      if (Array.isArray(parsed.files) && parsed.files.length > 0) {
        return {
          projectName: parsed.projectName || "apex-digital-business",
          designType: parsed.designType || "business",
          files: parsed.files,
          folders: Array.isArray(parsed.folders) ? parsed.folders : ["assets"],
          activePath: parsed.activePath || parsed.files[0].path,
        };
      }
    }
  } catch {
    // ignore storage errors
  }

  const starter = getWebsiteDesignTemplate("business");
  return {
    projectName: starter.projectName,
    designType: "business",
    files: starter.files,
    folders: ["assets"],
    activePath: "index.html",
  };
}

function downloadSingleFile(file: StudioFile) {
  const mime =
    file.language === "html"
      ? "text/html;charset=utf-8"
      : file.language === "css"
        ? "text/css;charset=utf-8"
        : "text/javascript;charset=utf-8";
  const blob = new Blob([file.content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = file.path.split("/").pop() || "file.txt";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function WebsiteStudioModule({
  uiLanguage,
  onSpeakText,
}: WebsiteStudioModuleProps) {
  const initialState = useMemo(loadWebsiteState, []);

  const [projectName, setProjectName] = useState<string>(
    initialState.projectName
  );
  const [designType, setDesignType] = useState<WebsiteDesignType>(
    initialState.designType
  );
  const [files, setFiles] = useState<StudioFile[]>(initialState.files);
  const [folders, setFolders] = useState<string[]>(initialState.folders);
  const [activePath, setActivePath] = useState<string>(initialState.activePath);

  const [promptInput, setPromptInput] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState<boolean>(false);
  const [statusMessage, setStatusMessage] = useState<string>("");
  const [errorMessage, setErrorMessage] = useState<string>("");

  const [rightPane, setRightPane] = useState<"preview" | "debugger">("preview");
  const [consoleLogs, setConsoleLogs] = useState<string[]>([]);

  // AI Debugger state
  const [debugLang, setDebugLang] = useState<LanguageMode>(uiLanguage);
  const [customDebugError, setCustomDebugError] = useState<string>("");
  const [isDebugging, setIsDebugging] = useState<boolean>(false);
  const [debugResult, setDebugResult] = useState<WebsiteDebugPayload | null>(
    null
  );
  const [appliedFixFlash, setAppliedFixFlash] = useState<boolean>(false);

  // Voice Website Builder state
  const [isVoiceBuilding, setIsVoiceBuilding] = useState<boolean>(false);
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(
        WEBSITE_STORAGE_KEY,
        JSON.stringify({ projectName, designType, files, folders, activePath })
      );
    } catch {
      // ignore storage errors
    }
  }, [projectName, designType, files, folders, activePath]);

  const activeFile = useMemo(
    () => files.find((f) => f.path === activePath) ?? files[0] ?? null,
    [files, activePath]
  );

  const htmlFile = useMemo(
    () =>
      files.find((f) => f.path.toLowerCase() === "index.html") ??
      files.find((f) => f.language === "html" && !f.path.endsWith(".svg")),
    [files]
  );
  const cssFile = useMemo(
    () =>
      files.find((f) => f.path.toLowerCase() === "style.css") ??
      files.find((f) => f.language === "css"),
    [files]
  );
  const jsFile = useMemo(
    () =>
      files.find((f) => f.path.toLowerCase() === "script.js") ??
      files.find((f) => f.language === "javascript"),
    [files]
  );

  const handleLoadDesignTemplate = (type: WebsiteDesignType) => {
    const tpl = getWebsiteDesignTemplate(type);
    setDesignType(type);
    setProjectName(tpl.projectName);
    setFiles(tpl.files);
    setFolders(["assets"]);
    setActivePath("index.html");
    setErrorMessage("");
    setStatusMessage(`Loaded ${type} website starter template.`);
    setDebugResult(null);
    setRightPane("preview");
  };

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
      const parent = parentParts.join("/");
      setFolders((prev) => (prev.includes(parent) ? prev : [...prev, parent]));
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

  const handleGenerateWebsite = async (overridePrompt?: string) => {
    const prompt = (overridePrompt ?? promptInput).trim();
    if (!prompt || isGenerating) return;

    setIsGenerating(true);
    setErrorMessage("");
    setStatusMessage("Generating responsive HTML, CSS & JS website with Gemini AI…");

    try {
      const res = await fetch("/api/website/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt,
          designType,
          uiLanguage: debugLang,
        }),
      });

      const data = (await res.json()) as Partial<GeneratedProjectPayload> & {
        error?: string;
      };
      if (!res.ok || !Array.isArray(data.files) || data.files.length === 0) {
        throw new Error(data.error || "Could not generate website project.");
      }

      const folderSet = new Set<string>(["assets"]);
      for (const f of data.files) {
        const parts = f.path.split("/").slice(0, -1);
        if (parts.length > 0) folderSet.add(parts.join("/"));
      }

      setProjectName(data.projectName || `jassi-${designType}-website`);
      setFiles(data.files);
      setFolders(Array.from(folderSet));
      setActivePath(data.entryFile || data.files[0].path);
      setStatusMessage(
        data.summary || "Complete website generated and loaded in sandbox."
      );
      setDebugResult(null);
      setRightPane("preview");

      if (overridePrompt && data.summary) {
        const detected =
          debugLang === "hi" || debugLang === "ne" ? debugLang : "en";
        onSpeakText(data.summary, detected);
      }
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Failed to generate website."
      );
      setStatusMessage("");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleToggleVoiceBuilder = () => {
    if (isVoiceBuilding) {
      recognitionRef.current?.stop();
      setIsVoiceBuilding(false);
      return;
    }

    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition;
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition;
    };
    const RecognitionCtor =
      win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!RecognitionCtor) {
      setErrorMessage(
        "Voice recognition is not supported in this browser. Please type your website description."
      );
      return;
    }

    const rec = new RecognitionCtor();
    rec.lang =
      debugLang === "hi"
        ? "hi-IN"
        : debugLang === "ne"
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
      setIsVoiceBuilding(false);
    };
    rec.onend = () => {
      setIsVoiceBuilding(false);
      if (captured) {
        void handleGenerateWebsite(captured);
      }
    };

    recognitionRef.current = rec;
    setErrorMessage("");
    setIsVoiceBuilding(true);
    rec.start();
  };

  const handleRunDebugger = async (action: WebsiteDebugAction) => {
    if (isDebugging) return;
    setIsDebugging(true);
    setErrorMessage("");
    setRightPane("debugger");

    try {
      const res = await fetch("/api/website/debug", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          files,
          consoleLogs,
          errorMessage: customDebugError,
          uiLanguage: debugLang,
        }),
      });

      const data = (await res.json()) as Partial<WebsiteDebugPayload> & {
        error?: string;
      };
      if (!res.ok || !data.summary) {
        throw new Error(data.error || "Website debugger analysis failed.");
      }

      setDebugResult({
        summary: data.summary,
        issues: Array.isArray(data.issues) ? data.issues : [],
        updatedFiles: data.updatedFiles,
        detectedLanguage: data.detectedLanguage ?? "en",
      });
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : "Debugger request failed."
      );
    } finally {
      setIsDebugging(false);
    }
  };

  const handleApplyDebuggerFiles = () => {
    if (!debugResult?.updatedFiles || debugResult.updatedFiles.length === 0) {
      return;
    }
    setFiles((prev) => {
      const map = new Map(prev.map((f) => [f.path, f]));
      for (const updated of debugResult.updatedFiles!) {
        map.set(updated.path, updated);
      }
      return Array.from(map.values());
    });
    setAppliedFixFlash(true);
    setStatusMessage("Applied AI Debugger updates to website files.");
    setTimeout(() => setAppliedFixFlash(false), 1800);
  };

  return (
    <section
      aria-label="JASSI AI Website Studio"
      className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-hidden rounded-xl border border-cyan-400/35 bg-black/95 p-3 shadow-[0_0_28px_rgba(34,211,238,0.1)]"
    >
      {/* Website Studio Header & Export Toolbar */}
      <div className="flex flex-col gap-2 border-b border-cyan-400/25 pb-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Globe className="h-4 w-4 text-cyan-300" />
            <h2 className="font-display text-sm font-semibold tracking-wider text-white uppercase">
              WEBSITE STUDIO
            </h2>
            <span className="text-[11px] text-cyan-300/80">
              HTML · CSS · JavaScript · Live Sandbox
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {htmlFile && (
              <button
                type="button"
                onClick={() => downloadSingleFile(htmlFile)}
                className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium whitespace-nowrap text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
              >
                <Download className="h-3 w-3" />
                <span>HTML</span>
              </button>
            )}
            {cssFile && (
              <button
                type="button"
                onClick={() => downloadSingleFile(cssFile)}
                className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium whitespace-nowrap text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
              >
                <Download className="h-3 w-3" />
                <span>CSS</span>
              </button>
            )}
            {jsFile && (
              <button
                type="button"
                onClick={() => downloadSingleFile(jsFile)}
                className="inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium whitespace-nowrap text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
              >
                <Download className="h-3 w-3" />
                <span>JS</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => void exportProjectAsZip(projectName, files)}
              className="inline-flex min-h-[30px] cursor-pointer items-center gap-1.5 rounded-md border border-cyan-400/45 bg-cyan-500/15 px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap text-cyan-100 transition-colors hover:border-cyan-300 hover:bg-cyan-500/25"
            >
              <Archive className="h-3.5 w-3.5" />
              <span>Export ZIP</span>
            </button>
          </div>
        </div>

        {/* 6 Design Options + Load Template */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400">
            <LayoutTemplate className="h-3.5 w-3.5 text-cyan-400" />
            <span>Design:</span>
          </span>
          {WEBSITE_DESIGN_OPTIONS.map((opt) => {
            const active = designType === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => setDesignType(opt.id)}
                title={opt.description}
                aria-pressed={active}
                className={`min-h-[28px] cursor-pointer rounded-md border px-2.5 py-0.5 text-[11px] font-medium whitespace-nowrap transition-colors ${
                  active
                    ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
                    : "border-cyan-400/20 bg-black text-slate-300 hover:border-cyan-300/60 hover:text-cyan-100"
                }`}
              >
                {opt.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleLoadDesignTemplate(designType)}
            className="min-h-[28px] cursor-pointer rounded-md border border-cyan-400/40 bg-black px-2.5 py-0.5 text-[11px] font-semibold whitespace-nowrap text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
          >
            Load Starter Template
          </button>
        </div>

        {/* AI Website Generator & Voice Website Builder Input Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void handleGenerateWebsite();
          }}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="text"
            value={promptInput}
            onChange={(e) => setPromptInput(e.target.value)}
            placeholder={`Describe your ${designType} website in English, हिन्दी, or नेपाली…`}
            disabled={isGenerating}
            className="min-h-[38px] flex-1 rounded-lg border border-cyan-400/30 bg-[#050810] px-3 py-1.5 text-xs text-slate-100 placeholder-slate-400 focus:border-cyan-300 focus:outline-none"
          />
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handleToggleVoiceBuilder}
              className={`inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition-colors ${
                isVoiceBuilding
                  ? "border-rose-400 bg-rose-500/20 text-rose-200"
                  : "border-cyan-400/35 bg-black text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
              }`}
            >
              {isVoiceBuilding ? (
                <>
                  <MicOff className="h-3.5 w-3.5" />
                  <span>Stop Voice</span>
                </>
              ) : (
                <>
                  <Mic className="h-3.5 w-3.5 text-cyan-300" />
                  <span>Voice Build</span>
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
                  <span>Building…</span>
                </>
              ) : (
                <>
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>Build Website</span>
                </>
              )}
            </button>
          </div>
        </form>

        {(statusMessage || errorMessage) && (
          <p
            className={`text-[11px] ${
              errorMessage ? "text-rose-300" : "text-cyan-200"
            }`}
          >
            {errorMessage || statusMessage}
          </p>
        )}
      </div>

      {/* Responsive 3-Pane Website Studio Workspace */}
      <div className="grid min-h-0 flex-1 grid-cols-1 gap-2.5 lg:grid-cols-12">
        {/* Pane 1: File Manager (index.html, style.css, script.js, assets/) */}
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

        {/* Pane 2: HTML / CSS / JavaScript Code Editor */}
        <div className="flex min-h-[260px] flex-col lg:col-span-5 lg:min-h-0">
          <CodeEditor
            file={activeFile}
            onChangeContent={handleUpdateFileContent}
            onChangeLanguage={handleUpdateFileLanguage}
          />
        </div>

        {/* Pane 3: Live Responsive Sandbox Preview & AI Website Debugger */}
        <div className="flex min-h-[280px] flex-col overflow-hidden rounded-xl border border-cyan-400/35 bg-black p-2.5 lg:col-span-4 lg:min-h-0">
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
                <span>Live Preview</span>
              </button>
              <button
                type="button"
                onClick={() => setRightPane("debugger")}
                className={`inline-flex min-h-[30px] cursor-pointer items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-semibold whitespace-nowrap ${
                  rightPane === "debugger"
                    ? "bg-cyan-400/20 text-cyan-200"
                    : "text-slate-400 hover:text-cyan-100"
                }`}
              >
                <Bug className="h-3 w-3" />
                <span>AI Debugger</span>
              </button>
            </div>

            <select
              aria-label="Debugger language"
              value={debugLang}
              onChange={(e) => setDebugLang(e.target.value as LanguageMode)}
              className="min-h-[28px] cursor-pointer rounded border border-cyan-400/25 bg-black px-1.5 py-0.5 text-[11px] text-cyan-200 focus:outline-none"
            >
              {LANGUAGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id} className="bg-black">
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {rightPane === "preview" && (
            <SandboxPreview
              files={files}
              showViewportControls
              onConsoleLogsChange={setConsoleLogs}
            />
          )}

          {rightPane === "debugger" && (
            <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={isDebugging}
                  onClick={() => void handleRunDebugger("detect")}
                  className="inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15 disabled:opacity-50"
                >
                  <Bug className="h-3 w-3" />
                  <span>Detect Errors</span>
                </button>
                <button
                  type="button"
                  disabled={isDebugging}
                  onClick={() => void handleRunDebugger("explain")}
                  className="inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15 disabled:opacity-50"
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Explain Errors</span>
                </button>
                <button
                  type="button"
                  disabled={isDebugging}
                  onClick={() => void handleRunDebugger("fix")}
                  className="inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15 disabled:opacity-50"
                >
                  <Wrench className="h-3 w-3" />
                  <span>Fix Code</span>
                </button>
                <button
                  type="button"
                  disabled={isDebugging}
                  onClick={() => void handleRunDebugger("improve_design")}
                  className="inline-flex min-h-[34px] cursor-pointer items-center justify-center gap-1 rounded-lg border border-cyan-400/30 bg-black px-2 py-1 text-[11px] font-medium text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15 disabled:opacity-50"
                >
                  <Wand2 className="h-3 w-3" />
                  <span>Improve Design</span>
                </button>
              </div>

              <input
                type="text"
                value={customDebugError}
                onChange={(e) => setCustomDebugError(e.target.value)}
                placeholder="Optional: paste a specific HTML/CSS/JS bug or error…"
                className="min-h-[32px] rounded-md border border-cyan-400/25 bg-[#050810] px-2.5 py-1 text-[11px] text-slate-100 placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
              />

              <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-lg border border-cyan-400/25 bg-[#04070e] p-2.5">
                {isDebugging ? (
                  <div className="flex flex-1 items-center justify-center gap-2 text-xs text-cyan-200">
                    <Loader2 className="h-4 w-4 animate-spin text-cyan-300" />
                    <span>Running AI Website Debugger…</span>
                  </div>
                ) : debugResult ? (
                  <div className="flex min-h-0 flex-1 flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-between gap-1.5 border-b border-cyan-400/15 pb-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onSpeakText(
                            debugResult.summary,
                            debugResult.detectedLanguage
                          )
                        }
                        className="inline-flex min-h-[26px] cursor-pointer items-center gap-1 rounded border border-cyan-400/30 px-2 py-0.5 text-[11px] text-cyan-200 hover:bg-cyan-500/15"
                      >
                        <Volume2 className="h-3 w-3" />
                        <span>Speak</span>
                      </button>

                      {debugResult.updatedFiles &&
                        debugResult.updatedFiles.length > 0 && (
                          <button
                            type="button"
                            onClick={handleApplyDebuggerFiles}
                            className="inline-flex min-h-[26px] cursor-pointer items-center gap-1 rounded bg-cyan-400 px-2.5 py-0.5 text-[11px] font-semibold text-black hover:bg-cyan-300"
                          >
                            {appliedFixFlash ? (
                              <>
                                <Check className="h-3 w-3" />
                                <span>Applied</span>
                              </>
                            ) : (
                              <span>
                                Apply {debugResult.updatedFiles.length} File
                                {debugResult.updatedFiles.length > 1 ? "s" : ""}
                              </span>
                            )}
                          </button>
                        )}
                    </div>

                    <div className="flex-1 space-y-2 overflow-y-auto text-xs leading-relaxed text-slate-200">
                      <div className="prose prose-invert prose-xs max-w-none prose-headings:text-cyan-200 prose-code:text-cyan-300">
                        <ReactMarkdown>{debugResult.summary}</ReactMarkdown>
                      </div>

                      {debugResult.issues.length > 0 && (
                        <div className="rounded-lg border border-cyan-400/20 bg-black p-2">
                          <p className="mb-1 text-[11px] font-semibold text-cyan-300">
                            Findings ({debugResult.issues.length})
                          </p>
                          <ul className="list-disc space-y-1 pl-4 text-[11px] text-slate-300">
                            {debugResult.issues.map((issue, i) => (
                              <li key={i}>{issue}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <p className="text-xs leading-relaxed text-slate-400">
                    Run <strong>Detect Errors</strong>,{" "}
                    <strong>Explain Errors</strong>, <strong>Fix Code</strong>,
                    or <strong>Improve Design</strong> to inspect{" "}
                    <span className="font-mono text-cyan-300">index.html</span>,{" "}
                    <span className="font-mono text-cyan-300">style.css</span>,
                    and{" "}
                    <span className="font-mono text-cyan-300">script.js</span>{" "}
                    along with live sandbox console output.
                  </p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Studio Footer */}
      <div className="flex items-center justify-between text-[11px] text-slate-400">
        <span>JASSI AI WEBSITE STUDIO · Responsive HTML/CSS/JS Builder</span>
        <span className="text-cyan-200">{CREATOR_CREDIT}</span>
      </div>
    </section>
  );
}
