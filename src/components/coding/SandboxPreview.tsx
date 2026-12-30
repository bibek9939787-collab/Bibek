import { useEffect, useMemo, useState } from "react";
import {
  Monitor,
  Play,
  RefreshCw,
  Smartphone,
  Tablet,
  Terminal,
  Trash2,
} from "lucide-react";
import type { StudioFile } from "../../types";
import { buildSandboxDocument } from "../../utils/codingTemplates";

interface SandboxPreviewProps {
  files: StudioFile[];
  showViewportControls?: boolean;
  onConsoleLogsChange?: (logs: string[]) => void;
}

interface ConsoleEntry {
  id: string;
  level: "log" | "warn" | "error";
  message: string;
}

type ViewportSize = "desktop" | "tablet" | "mobile";

export function SandboxPreview({
  files,
  showViewportControls = false,
  onConsoleLogsChange,
}: SandboxPreviewProps) {
  const [runCounter, setRunCounter] = useState(0);
  const [viewport, setViewport] = useState<ViewportSize>("desktop");
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [consoleEntries, setConsoleEntries] = useState<ConsoleEntry[]>([]);

  const previewToken = useMemo(
    () => `jassi-preview-${runCounter}`,
    [runCounter]
  );

  // Debounce live srcDoc regeneration when autoRefresh is enabled
  const [debouncedFiles, setDebouncedFiles] = useState<StudioFile[]>(files);
  useEffect(() => {
    if (!autoRefresh) return;
    const timer = setTimeout(() => {
      setDebouncedFiles(files);
    }, 350);
    return () => clearTimeout(timer);
  }, [files, autoRefresh]);

  const activeFiles = autoRefresh ? debouncedFiles : debouncedFiles;

  const { srcDoc, hasWebFiles } = useMemo(
    () => buildSandboxDocument(activeFiles, previewToken),
    [activeFiles, previewToken]
  );

  const hasNonBrowserFiles = useMemo(
    () =>
      files.some(
        (f) =>
          f.language !== "html" &&
          f.language !== "css" &&
          f.language !== "javascript"
      ),
    [files]
  );

  useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      const data = event.data as {
        source?: string;
        token?: string;
        level?: "log" | "warn" | "error";
        message?: string;
      } | null;
      if (
        !data ||
        data.source !== "jassi-sandbox" ||
        data.token !== previewToken ||
        typeof data.message !== "string"
      ) {
        return;
      }
      setConsoleEntries((prev) => [
        ...prev.slice(-39),
        {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          level:
            data.level === "warn" || data.level === "error"
              ? data.level
              : "log",
          message: data.message ?? "",
        },
      ]);
    };

    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [previewToken]);

  useEffect(() => {
    if (onConsoleLogsChange) {
      onConsoleLogsChange(
        consoleEntries.map((e) => `[${e.level}] ${e.message}`)
      );
    }
  }, [consoleEntries, onConsoleLogsChange]);

  const handleRefresh = () => {
    setDebouncedFiles(files);
    setConsoleEntries([]);
    setRunCounter((c) => c + 1);
  };

  const frameWidthClass =
    viewport === "mobile"
      ? "w-[360px] max-w-full"
      : viewport === "tablet"
        ? "w-[768px] max-w-full"
        : "w-full";

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyan-400/20 pb-2">
        <div className="flex items-center gap-2 text-xs font-medium text-cyan-200">
          <Play className="h-3.5 w-3.5 text-cyan-300" />
          <span>Live Sandbox</span>
        </div>

        <div className="flex flex-wrap items-center gap-1">
          {showViewportControls && (
            <div
              role="group"
              aria-label="Preview viewport size"
              className="flex items-center rounded-md border border-cyan-400/25 bg-black p-0.5"
            >
              <button
                type="button"
                onClick={() => setViewport("desktop")}
                title="Desktop viewport"
                aria-label="Desktop preview"
                aria-pressed={viewport === "desktop"}
                className={`cursor-pointer rounded p-1 ${
                  viewport === "desktop"
                    ? "bg-cyan-400/20 text-cyan-200"
                    : "text-slate-400 hover:text-cyan-100"
                }`}
              >
                <Monitor className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport("tablet")}
                title="Tablet viewport"
                aria-label="Tablet preview"
                aria-pressed={viewport === "tablet"}
                className={`cursor-pointer rounded p-1 ${
                  viewport === "tablet"
                    ? "bg-cyan-400/20 text-cyan-200"
                    : "text-slate-400 hover:text-cyan-100"
                }`}
              >
                <Tablet className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewport("mobile")}
                title="Mobile viewport"
                aria-label="Mobile preview"
                aria-pressed={viewport === "mobile"}
                className={`cursor-pointer rounded p-1 ${
                  viewport === "mobile"
                    ? "bg-cyan-400/20 text-cyan-200"
                    : "text-slate-400 hover:text-cyan-100"
                }`}
              >
                <Smartphone className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setAutoRefresh((prev) => !prev)}
            className={`min-h-[28px] cursor-pointer rounded-md border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap ${
              autoRefresh
                ? "border-cyan-400/40 bg-cyan-500/15 text-cyan-200"
                : "border-cyan-400/25 bg-black text-slate-400"
            }`}
          >
            {autoRefresh ? "Auto" : "Manual"}
          </button>

          <button
            type="button"
            onClick={handleRefresh}
            className="inline-flex min-h-[28px] cursor-pointer items-center gap-1 rounded-md border border-cyan-400/30 bg-black px-2 py-0.5 text-[11px] font-medium whitespace-nowrap text-cyan-200 hover:border-cyan-300 hover:bg-cyan-500/15"
          >
            <RefreshCw className="h-3 w-3" />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {hasNonBrowserFiles && (
        <p className="rounded-lg border border-cyan-400/20 bg-black px-2.5 py-1.5 text-[11px] leading-relaxed text-slate-300">
          Live sandbox runs browser HTML, CSS, and JavaScript only.
        </p>
      )}

      {hasWebFiles ? (
        <div className="flex min-h-[180px] flex-1 justify-center overflow-auto rounded-lg border border-cyan-400/30 bg-[#050810] p-1">
          <iframe
            key={previewToken}
            title="JASSI AI Secure HTML CSS JS Preview"
            sandbox="allow-scripts"
            srcDoc={srcDoc}
            className={`h-full border-0 bg-white transition-[width] duration-200 ${frameWidthClass}`}
          />
        </div>
      ) : (
        <div className="flex flex-1 items-center justify-center rounded-lg border border-cyan-400/20 bg-black p-4 text-center text-xs text-slate-400">
          Add an <span className="mx-1 font-mono text-cyan-300">index.html</span>
          file to preview live HTML, CSS, and JavaScript inside the sandbox.
        </div>
      )}

      {/* Real Browser Sandbox Console Output */}
      <div className="flex h-24 shrink-0 flex-col overflow-hidden rounded-lg border border-cyan-400/25 bg-black">
        <div className="flex items-center justify-between border-b border-cyan-400/20 px-2.5 py-1 text-[11px] text-slate-400">
          <span className="inline-flex items-center gap-1.5 font-medium text-cyan-300">
            <Terminal className="h-3 w-3" />
            <span>Sandbox Console</span>
          </span>
          {consoleEntries.length > 0 && (
            <button
              type="button"
              onClick={() => setConsoleEntries([])}
              className="inline-flex cursor-pointer items-center gap-1 text-[11px] text-slate-400 hover:text-cyan-200"
            >
              <Trash2 className="h-3 w-3" />
              <span>Clear</span>
            </button>
          )}
        </div>
        <div className="flex-1 space-y-1 overflow-y-auto p-2 font-mono text-[11px]">
          {consoleEntries.length === 0 ? (
            <span className="text-slate-500">
              Console output from your preview appears here.
            </span>
          ) : (
            consoleEntries.map((entry) => (
              <div
                key={entry.id}
                className={
                  entry.level === "error"
                    ? "text-rose-300"
                    : entry.level === "warn"
                      ? "text-amber-300"
                      : "text-cyan-200"
                }
              >
                [{entry.level}] {entry.message}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
