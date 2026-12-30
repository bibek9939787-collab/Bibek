import { useEffect, useRef, useState } from "react";
import { Download, Loader2, Sparkles, Wand2 } from "lucide-react";
import type { GeneratedImageItem } from "../types";

export interface AiImageGeneratorVoiceTrigger {
  id: number;
  action: "generate" | "save";
  prompt?: string;
}

interface AiImageGeneratorModuleProps {
  voiceCommandTrigger?: AiImageGeneratorVoiceTrigger | null;
  onSpeakResponse?: (text: string, lang?: "en" | "hi" | "ne") => void;
}

const ASPECT_RATIOS = ["1:1", "16:9", "9:16", "4:3"] as const;

const STYLE_CHIPS = [
  "Cyberpunk neon cyan",
  "Photorealistic",
  "Anime illustration",
  "3D holographic render",
  "Minimalist poster",
];

const PROMPT_IDEAS = [
  "Futuristic glowing cyan AI orb floating inside a sleek dark command room",
  "Himalayan mountains in Nepal at golden sunrise, photorealistic",
  "Modern minimalist school science fair robotics poster",
];

export function AiImageGeneratorModule({
  voiceCommandTrigger = null,
  onSpeakResponse,
}: AiImageGeneratorModuleProps = {}) {
  const lastTriggerIdRef = useRef<number>(0);
  const [prompt, setPrompt] = useState("");
  const [aspectRatio, setAspectRatio] =
    useState<(typeof ASPECT_RATIOS)[number]>("1:1");
  const [selectedStyle, setSelectedStyle] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [currentImage, setCurrentImage] = useState<GeneratedImageItem | null>(
    null
  );
  const [history, setHistory] = useState<GeneratedImageItem[]>([]);

  const handleGenerate = async (promptOverride?: string) => {
    const cleanPrompt = (promptOverride ?? prompt).trim();
    if (!cleanPrompt || isGenerating) return;

    setIsGenerating(true);
    setError(null);

    try {
      const res = await fetch("/api/image-generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: cleanPrompt,
          aspectRatio,
          style: selectedStyle,
        }),
      });
      const data = (await res.json()) as {
        dataUrl?: string;
        mimeType?: string;
        enhancedPrompt?: string;
        aspectRatio?: string;
        provider?: string;
        createdAt?: string;
        error?: string;
      };
      if (!res.ok || !data.dataUrl) {
        throw new Error(
          data.error || "Unable to generate image right now. Please retry."
        );
      }

      const item: GeneratedImageItem = {
        id: `img-${Date.now()}`,
        prompt: cleanPrompt,
        enhancedPrompt: data.enhancedPrompt,
        dataUrl: data.dataUrl,
        mimeType: data.mimeType || "image/jpeg",
        aspectRatio: data.aspectRatio || aspectRatio,
        provider: data.provider || "AI Image Engine",
        createdAt: data.createdAt || new Date().toISOString(),
      };
      setCurrentImage(item);
      setHistory((prev) => [item, ...prev].slice(0, 6));
      if (promptOverride) {
        onSpeakResponse?.(
          `Your AI image for "${cleanPrompt}" is ready, Boss. Say save this image to download it.`,
          "en"
        );
      }
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : "Image generation failed. Please try again.";
      setError(msg);
      if (promptOverride) {
        onSpeakResponse?.(msg, "en");
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const handleDownload = (item: GeneratedImageItem) => {
    const ext = item.mimeType.includes("png")
      ? "png"
      : item.mimeType.includes("webp")
        ? "webp"
        : "jpg";
    const safeSlug = item.prompt
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 36);
    const a = document.createElement("a");
    a.href = item.dataUrl;
    a.download = `jassi-ai-${safeSlug || "generated"}.${ext}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  useEffect(() => {
    if (!voiceCommandTrigger) return;
    if (voiceCommandTrigger.id === lastTriggerIdRef.current) return;
    lastTriggerIdRef.current = voiceCommandTrigger.id;

    if (voiceCommandTrigger.action === "generate" && voiceCommandTrigger.prompt) {
      setPrompt(voiceCommandTrigger.prompt);
      void handleGenerate(voiceCommandTrigger.prompt);
    } else if (voiceCommandTrigger.action === "save") {
      if (currentImage) {
        handleDownload(currentImage);
        onSpeakResponse?.("Saving your generated image now, Boss.", "en");
      } else {
        setError("No generated image is available to save yet. Generate an image first.");
        onSpeakResponse?.(
          "There is no generated image to save yet, Boss. Please describe an image to create first.",
          "en"
        );
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voiceCommandTrigger]);

  return (
    <section
      aria-label="AI Image Generator"
      className="flex min-h-0 flex-1 flex-col gap-3.5 overflow-y-auto rounded-2xl border border-cyan-500/20 bg-[#050810]/90 p-4 backdrop-blur-md sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="font-display text-lg font-semibold text-cyan-200">
            AI Image Generator
          </h2>
          <p className="text-xs text-slate-400">
            Generate artwork from English, Hindi, or Nepali prompts and save directly
          </p>
        </div>
        <span className="rounded-lg border border-cyan-400/35 bg-cyan-500/10 px-2.5 py-1 text-[11px] font-medium text-cyan-200">
          Server-Side AI Art
        </span>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleGenerate();
        }}
        className="space-y-2.5 rounded-xl border border-cyan-500/20 bg-[#04070e] p-3"
      >
        <textarea
          rows={2}
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          maxLength={600}
          placeholder="Describe the image you want to create (e.g., Futuristic glowing cyan dragon over Kathmandu)…"
          className="w-full rounded-xl border border-cyan-500/25 bg-[#080d18] px-3.5 py-2 text-sm text-slate-100 placeholder-slate-400 focus:border-cyan-400 focus:outline-none"
        />

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {ASPECT_RATIOS.map((ratio) => (
              <button
                key={ratio}
                type="button"
                onClick={() => setAspectRatio(ratio)}
                className={`cursor-pointer rounded-lg border px-2.5 py-1 text-[11px] font-medium ${
                  aspectRatio === ratio
                    ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
                    : "border-slate-800 bg-[#080d18] text-slate-400 hover:text-cyan-200"
                }`}
              >
                {ratio}
              </button>
            ))}
          </div>

          <button
            type="submit"
            disabled={!prompt.trim() || isGenerating}
            className="inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-xl bg-cyan-400 px-4 py-2 text-xs font-semibold text-slate-950 hover:bg-cyan-300 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
          >
            {isGenerating ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Wand2 className="h-4 w-4" />
            )}
            <span>{isGenerating ? "Generating…" : "Generate Image"}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {STYLE_CHIPS.map((style) => (
            <button
              key={style}
              type="button"
              onClick={() =>
                setSelectedStyle((prev) => (prev === style ? "" : style))
              }
              className={`cursor-pointer rounded-md border px-2 py-0.5 text-[10px] transition-colors ${
                selectedStyle === style
                  ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
                  : "border-cyan-500/20 bg-[#080d18] text-slate-300 hover:border-cyan-400/50"
              }`}
            >
              {style}
            </button>
          ))}
        </div>
      </form>

      <div className="flex flex-wrap gap-1.5">
        {PROMPT_IDEAS.map((idea) => (
          <button
            key={idea}
            type="button"
            disabled={isGenerating}
            onClick={() => {
              setPrompt(idea);
              void handleGenerate(idea);
            }}
            className="cursor-pointer truncate rounded-lg border border-cyan-500/20 bg-[#080d18] px-2.5 py-1 text-[11px] text-cyan-200 hover:border-cyan-400/50 disabled:opacity-45"
          >
            {idea}
          </button>
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-rose-500/40 bg-rose-950/30 px-4 py-3 text-xs text-rose-200"
        >
          {error}
        </div>
      )}

      {isGenerating && (
        <div className="flex min-h-[180px] flex-col items-center justify-center gap-2 rounded-xl border border-cyan-500/25 bg-[#04070e] p-6 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-cyan-300" />
          <p className="text-sm font-medium text-cyan-100">
            Generating your AI artwork…
          </p>
          <p className="text-xs text-slate-400">
            Refining prompt and rendering high-resolution image on server
          </p>
        </div>
      )}

      {currentImage && !isGenerating && (
        <div className="space-y-2.5 rounded-xl border border-cyan-500/30 bg-[#080d18] p-3">
          <div className="overflow-hidden rounded-lg border border-cyan-500/20 bg-black">
            <img
              src={currentImage.dataUrl}
              alt={currentImage.prompt}
              className="max-h-72 w-full object-contain"
            />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium text-cyan-100">
                {currentImage.prompt}
              </p>
              <p className="truncate text-[10px] text-slate-400">
                {currentImage.provider} · {currentImage.aspectRatio}
                {currentImage.enhancedPrompt
                  ? ` · ${currentImage.enhancedPrompt}`
                  : ""}
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleDownload(currentImage)}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-cyan-300"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Save Image</span>
            </button>
          </div>
        </div>
      )}

      {!currentImage && !isGenerating && !error && (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 rounded-xl border border-slate-800/80 bg-[#04070e] p-6 text-center">
          <Sparkles className="h-8 w-8 text-cyan-400/75" />
          <p className="text-sm font-medium text-slate-200">
            Create Custom AI Images Instantly
          </p>
          <p className="max-w-sm text-xs text-slate-400">
            Enter a description or tap an idea chip above to generate and download artwork cleanly.
          </p>
        </div>
      )}

      {history.length > 1 && (
        <div className="space-y-1.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
            Recent Generations
          </p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
            {history.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setCurrentImage(item)}
                className={`cursor-pointer overflow-hidden rounded-lg border ${
                  currentImage?.id === item.id
                    ? "border-cyan-300"
                    : "border-slate-800 hover:border-cyan-500/40"
                }`}
              >
                <img
                  src={item.dataUrl}
                  alt={item.prompt}
                  className="h-14 w-full object-cover"
                />
              </button>
            ))}
          </div>
        </div>
      )}
    </section>
  );
}
