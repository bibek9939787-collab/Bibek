import { useEffect, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import {
  FileSearch,
  FileText,
  ImagePlus,
  Loader2,
  ScanText,
  Sparkles,
  Volume2,
} from "lucide-react";
import type { LanguageMode } from "../types";

export interface ImageVisionVoiceTrigger {
  id: number;
  task: "ocr" | "summarize" | "diagram" | "custom";
  openPickerIfEmpty: boolean;
}

interface ImageVisionModuleProps {
  language: LanguageMode;
  onSpeakResponse: (text: string, lang?: "en" | "hi" | "ne") => void;
  voiceCommandTrigger?: ImageVisionVoiceTrigger | null;
}

type DocAnalysisTask = "ocr" | "summarize" | "diagram" | "custom";

const TASK_PRESETS: Array<{
  task: DocAnalysisTask;
  label: string;
  prompt: string;
}> = [
  {
    task: "ocr",
    label: "Read Text (OCR)",
    prompt:
      "Perform accurate OCR: extract ALL visible text from this image or document cleanly, preserving numbers, headings, and formulas.",
  },
  {
    task: "summarize",
    label: "Summarize Document",
    prompt:
      "Summarize this document clearly with bullet-point key takeaways, important facts, and dates.",
  },
  {
    task: "diagram",
    label: "Explain Diagram",
    prompt:
      "Explain this diagram, chart, or educational image step by step in clear simple terms.",
  },
  {
    task: "custom",
    label: "Hindi / Nepali Explain",
    prompt:
      "Explain the content and key text in this file simply in the user's preferred language (Hindi, Nepali, or English).",
  },
];

export function ImageVisionModule({
  language,
  onSpeakResponse,
  voiceCommandTrigger = null,
}: ImageVisionModuleProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lastTriggerIdRef = useRef<number>(0);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [fileSizeLabel, setFileSizeLabel] = useState<string>("");
  const [fileBase64, setFileBase64] = useState<string>("");
  const [textContent, setTextContent] = useState<string>("");
  const [mimeType, setMimeType] = useState<string>("image/jpeg");
  const [prompt, setPrompt] = useState<string>(
    "Extract text (OCR) and explain everything in this file clearly."
  );
  const [analysis, setAnalysis] = useState<string>("");
  const [detectedLang, setDetectedLang] = useState<"en" | "hi" | "ne">("en");
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [voiceNotice, setVoiceNotice] = useState<string | null>(null);

  const isImage = mimeType.startsWith("image/");
  const isPdf =
    mimeType === "application/pdf" || fileName.toLowerCase().endsWith(".pdf");
  const hasFile = Boolean(fileBase64 || textContent);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const lower = file.name.toLowerCase();
    const detectedMime =
      file.type ||
      (lower.endsWith(".pdf")
        ? "application/pdf"
        : lower.endsWith(".md")
          ? "text/markdown"
          : lower.endsWith(".csv")
            ? "text/csv"
            : "text/plain");

    const allowed =
      detectedMime.startsWith("image/") ||
      detectedMime === "application/pdf" ||
      detectedMime.startsWith("text/") ||
      /\.(txt|md|csv|pdf)$/i.test(lower);

    if (!allowed) {
      setError(
        "Please select a photo (PNG/JPG/WebP), PDF document, or text file (.txt, .md, .csv)."
      );
      return;
    }

    if (file.size > 10 * 1024 * 1024) {
      setError("File is larger than 10 MB. Please choose a smaller PDF or photo.");
      return;
    }

    setError(null);
    setAnalysis("");
    setFileName(file.name);
    setFileSizeLabel(`${Math.max(1, Math.round(file.size / 1024))} KB`);
    setMimeType(detectedMime);

    if (detectedMime.startsWith("text/") || /\.(txt|md|csv)$/i.test(lower)) {
      const reader = new FileReader();
      reader.onload = () => {
        setPreviewUrl(null);
        setFileBase64("");
        setTextContent(String(reader.result || ""));
      };
      reader.readAsText(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || "");
      setTextContent("");
      setPreviewUrl(detectedMime.startsWith("image/") ? dataUrl : null);
      const commaIdx = dataUrl.indexOf(",");
      setFileBase64(commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : "");
    };
    reader.readAsDataURL(file);
  };

  const handleAnalyze = async (
    task: DocAnalysisTask = "custom",
    customPrompt?: string
  ) => {
    const activePrompt = (customPrompt ?? prompt).trim();
    if (!hasFile || isLoading) return;

    setIsLoading(true);
    setError(null);

    try {
      const res = await fetch("/api/document-analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileBase64: fileBase64 || undefined,
          textContent: textContent || undefined,
          mimeType,
          fileName,
          task,
          prompt: activePrompt,
          language,
        }),
      });
      const data = (await res.json()) as {
        reply?: string;
        detectedLanguage?: "en" | "hi" | "ne";
        error?: string;
      };
      if (!res.ok || !data.reply) {
        throw new Error(
          data.error || "Unable to analyze this document or image right now."
        );
      }
      setAnalysis(data.reply);
      const lang = data.detectedLanguage ?? "en";
      setDetectedLang(lang);
      onSpeakResponse(data.reply, lang);
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : "Document and image analysis failed. Please try again."
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!voiceCommandTrigger) return;
    if (voiceCommandTrigger.id === lastTriggerIdRef.current) return;
    lastTriggerIdRef.current = voiceCommandTrigger.id;

    const preset = TASK_PRESETS.find((p) => p.task === voiceCommandTrigger.task);
    if (preset) {
      setPrompt(preset.prompt);
    }

    if (hasFile) {
      setVoiceNotice(null);
      void handleAnalyze(voiceCommandTrigger.task, preset?.prompt);
    } else if (voiceCommandTrigger.openPickerIfEmpty) {
      setVoiceNotice(
        "No file selected yet — tap Upload Photo / PDF to pick a document or photo for analysis."
      );
      onSpeakResponse(
        "No document or image is loaded yet, Boss. Please choose a photo or PDF file so I can analyze it.",
        "en"
      );
      try {
        fileInputRef.current?.click();
      } catch {
        // Browser may block programmatic file dialog outside click gesture; notice stays visible
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceCommandTrigger]);

  return (
    <section
      aria-label="Document and Image Analysis"
      className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-lg font-semibold text-cyan-200">
            Document &amp; Image Analysis
          </h2>
          <p className="text-xs text-slate-400">
            Upload photos or PDFs · Read text via OCR · Summarize documents · Explain diagrams
          </p>
        </div>
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="inline-flex min-h-[42px] cursor-pointer items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 transition-colors hover:bg-cyan-300"
        >
          <ImagePlus className="h-4 w-4" />
          <span>{hasFile ? "Change File" : "Upload Photo / PDF"}</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*,application/pdf,.pdf,.txt,.md,.csv"
          onChange={handleFileChange}
          className="hidden"
        />
      </div>

      {voiceNotice && !hasFile && (
        <div
          role="status"
          className="rounded-xl border border-amber-500/40 bg-amber-950/25 px-3.5 py-2.5 text-xs text-amber-200"
        >
          {voiceNotice}
        </div>
      )}

      {hasFile ? (
        isImage && previewUrl ? (
          <div className="overflow-hidden rounded-xl border border-cyan-500/25 bg-[#020408]">
            <img
              src={previewUrl}
              alt="Uploaded preview for OCR and vision analysis"
              className="max-h-52 w-full object-contain"
            />
            <div className="flex items-center justify-between border-t border-cyan-500/15 px-3 py-1.5 text-[11px] text-slate-400">
              <span className="truncate text-cyan-200">{fileName}</span>
              <span>{fileSizeLabel}</span>
            </div>
          </div>
        ) : (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-cyan-500/30 bg-[#04070e] p-4">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-cyan-400/40 bg-cyan-500/15 text-cyan-300">
                <FileText className="h-5 w-5" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-cyan-100">
                  {fileName}
                </p>
                <p className="text-xs text-slate-400">
                  {isPdf ? "PDF Document" : "Text Document"} · {fileSizeLabel} · Ready for Gemini Analysis
                </p>
              </div>
            </div>
            <ScanText className="h-5 w-5 shrink-0 text-cyan-400" />
          </div>
        )
      ) : (
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="flex min-h-[148px] cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-cyan-500/35 bg-[#04070e] p-5 text-center transition-colors hover:border-cyan-400/70"
        >
          <FileSearch className="h-8 w-8 text-cyan-300" />
          <span className="text-sm font-medium text-slate-200">
            Select a Photo, PDF, or Study Document
          </span>
          <span className="text-xs text-slate-400">
            Supports OCR text extraction, PDF summaries, science diagrams &amp; handwritten notes
          </span>
        </button>
      )}

      {/* Prompt + OCR / Summary / Diagram Actions */}
      <div className="space-y-2.5">
        <div className="flex gap-2">
          <input
            type="text"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            placeholder="Ask JASSI AI to extract OCR text, summarize, or explain…"
            className="min-h-[42px] flex-1 rounded-xl border border-cyan-500/25 bg-[#080d18] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
          />
          <button
            type="button"
            disabled={!hasFile || isLoading}
            onClick={() => void handleAnalyze("custom")}
            className="inline-flex min-h-[42px] cursor-pointer items-center gap-1.5 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Sparkles className="h-4 w-4" />
            )}
            <span>Analyze</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2">
          {TASK_PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              disabled={!hasFile || isLoading}
              onClick={() => {
                setPrompt(preset.prompt);
                void handleAnalyze(preset.task, preset.prompt);
              }}
              className="min-h-[38px] cursor-pointer rounded-lg border border-cyan-500/20 bg-[#080d18] px-3 py-1.5 text-left text-xs font-medium text-cyan-200 hover:border-cyan-400/55 disabled:opacity-45"
            >
              {preset.label}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {analysis && (
        <div className="rounded-xl border border-cyan-500/25 bg-[#080d18] p-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-xs font-semibold text-cyan-300">
              OCR &amp; Document Analysis Result
            </span>
            <button
              type="button"
              onClick={() => onSpeakResponse(analysis, detectedLang)}
              className="inline-flex min-h-[32px] cursor-pointer items-center gap-1 text-xs font-medium text-cyan-300 hover:text-cyan-100"
            >
              <Volume2 className="h-3.5 w-3.5" />
              <span>Speak</span>
            </button>
          </div>
          <div className="prose prose-invert prose-sm max-w-none text-slate-100">
            <ReactMarkdown>{analysis}</ReactMarkdown>
          </div>
        </div>
      )}
    </section>
  );
}
