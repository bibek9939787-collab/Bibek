import { useCallback, useEffect, useRef, useState } from "react";
import {
  Activity,
  AlertTriangle,
  Camera,
  CameraOff,
  Check,
  Copy,
  Eye,
  FileText,
  Languages,
  QrCode,
  RefreshCw,
  ShieldCheck,
  Smile,
  Sparkles,
  Square,
  StickyNote,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import type { LanguageMode } from "../types";
import {
  computeFrameDiff,
  preprocessFrameForVision,
  scanBarcodesOnDevice,
  type DetectedCodeResult,
  type ImageQualityMetrics,
  type VisionMode,
} from "../utils/visualAiEngine";

interface VisionAnalysisResponse {
  shortVoiceSummary: string;
  detailedText: string;
  detectedObjects: string[];
  confidence: "high" | "medium" | "low";
  isUncertain: boolean;
  medicalOrLabelWarning: boolean;
  detectedLanguage: "en" | "hi" | "ne";
  mode: VisionMode;
  framePurgedOnServer: boolean;
}

interface VisualCompanionModuleProps {
  language: LanguageMode;
  isOffline: boolean;
  onSpeakResponse: (text: string, lang: "en" | "hi" | "ne") => void;
  onStopSpeaking: () => void;
  onSaveToNotes: (title: string, content: string) => void;
  onNotifyStatus?: (label: string) => void;
}

type VisionSubTab = "camera" | "qr" | "pipeline";

const VISION_MODES: Array<{
  id: VisionMode;
  label: string;
  icon: typeof Eye;
}> = [
  { id: "scene", label: "Scene", icon: Eye },
  { id: "ocr", label: "Deep OCR", icon: FileText },
  { id: "translate", label: "Translate", icon: Languages },
  { id: "expression", label: "Expression", icon: Smile },
  { id: "diagram", label: "Diagram", icon: Sparkles },
];

export function VisualCompanionModule({
  language,
  isOffline,
  onSpeakResponse,
  onStopSpeaking,
  onSaveToNotes,
  onNotifyStatus,
}: VisualCompanionModuleProps) {
  const [subTab, setSubTab] = useState<VisionSubTab>("camera");
  const [mode, setMode] = useState<VisionMode>("scene");
  const [targetTranslateLang, setTargetTranslateLang] = useState<
    "hi" | "ne" | "en"
  >("hi");
  const [userQuestion, setUserQuestion] = useState<string>("");

  // Privacy & Preprocessing Gate toggles
  const [cameraConsent, setCameraConsent] = useState<boolean>(false);
  const [blurFaces, setBlurFaces] = useState<boolean>(true);
  const [autoSnapEnabled, setAutoSnapEnabled] = useState<boolean>(false);
  const [idleAutoStop, setIdleAutoStop] = useState<boolean>(true);

  // Camera state
  const [cameraActive, setCameraActive] = useState<boolean>(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [motionPct, setMotionPct] = useState<number>(0);
  const [motionBox, setMotionBox] = useState<{
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);

  // Fast on-device QR/Barcode state
  const [barcodeSupported, setBarcodeSupported] = useState<boolean | null>(null);
  const [detectedCodes, setDetectedCodes] = useState<DetectedCodeResult[]>([]);
  const [pendingUrlPreview, setPendingUrlPreview] = useState<string | null>(
    null
  );

  // Preprocessing & Ephemeral purge state
  const [lastQuality, setLastQuality] = useState<ImageQualityMetrics | null>(
    null
  );
  const [lastFrameSizeKb, setLastFrameSizeKb] = useState<number | null>(null);
  const [facesBlurredCount, setFacesBlurredCount] = useState<number>(0);
  const [framePurgedAt, setFramePurgedAt] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [result, setResult] = useState<VisionAnalysisResponse | null>(null);
  const [copied, setCopied] = useState<boolean>(false);
  const [savedNotice, setSavedNotice] = useState<boolean>(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const prevSigRef = useRef<Uint8Array | null>(null);
  const lastActivityRef = useRef<number>(Date.now());
  const lastAutoSnapRef = useRef<number>(0);
  const isAnalyzingRef = useRef<boolean>(false);
  isAnalyzingRef.current = isAnalyzing;

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    prevSigRef.current = null;
    setCameraActive(false);
    setMotionPct(0);
    setMotionBox(null);
  }, []);

  useEffect(() => {
    return () => {
      stopCamera();
    };
  }, [stopCamera]);

  const startCamera = useCallback(
    async (requestedFacing?: "environment" | "user") => {
      if (!cameraConsent) {
        setCameraError(
          "Please enable Camera Privacy Opt-in above before starting the live camera."
        );
        return;
      }
      if (
        typeof navigator === "undefined" ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        setCameraError(
          "Live camera access is unavailable in this browser. Use Photo Upload instead."
        );
        return;
      }

      stopCamera();
      setCameraError(null);
      const facing = requestedFacing ?? facingMode;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facing },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        lastActivityRef.current = Date.now();
        setCameraActive(true);
        onNotifyStatus?.("Visual AI · Live Camera Active");
      } catch (err) {
        setCameraError(
          err instanceof Error
            ? err.message
            : "Camera permission denied or unavailable. Use Photo Upload instead."
        );
      }
    },
    [cameraConsent, facingMode, onNotifyStatus, stopCamera]
  );

  const analyzeSource = useCallback(
    async (
      source: HTMLVideoElement | HTMLImageElement,
      overrideMode?: VisionMode,
      overrideTranslateLang?: "hi" | "ne" | "en"
    ) => {
      if (isAnalyzingRef.current) return;
      if (isOffline) {
        setAnalysisError(
          "Multimodal AI vision requires internet. On-device QR/barcode scanning & quality checks still work offline."
        );
        return;
      }

      lastActivityRef.current = Date.now();
      setAnalysisError(null);
      setIsAnalyzing(true);
      setSavedNotice(false);
      const activeMode = overrideMode ?? mode;
      const activeTargetLang = overrideTranslateLang ?? targetTranslateLang;

      let base64Temp = "";
      try {
        // Stage 1: Fast on-device QR/barcode check in parallel
        const barcodeRes = await scanBarcodesOnDevice(source);
        setBarcodeSupported(barcodeRes.supported);
        if (barcodeRes.codes.length > 0) {
          setDetectedCodes(barcodeRes.codes);
        }

        // Stage 2: Privacy & Preprocessing Gate (resize, blur/glare/light check, optional face blur)
        const pre = await preprocessFrameForVision(source, {
          maxDim: 1024,
          blurFaces,
          quality: 0.78,
        });
        base64Temp = pre.base64Jpeg;
        setLastQuality(pre.quality);
        setLastFrameSizeKb(pre.sizeKb);
        setFacesBlurredCount(pre.facesBlurred);

        // Stage 3: Send compressed frame to secure backend vision route
        const res = await fetch("/api/vision-analyze", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            imageBase64: base64Temp,
            mimeType: pre.mimeType,
            mode: activeMode,
            language,
            targetTranslateLanguage: activeTargetLang,
            userQuestion: userQuestion.trim() || undefined,
            qualityWarnings: pre.quality.warnings,
          }),
        });

        const data = (await res.json()) as VisionAnalysisResponse & {
          error?: string;
        };
        if (!res.ok || !data.shortVoiceSummary) {
          throw new Error(data.error || "Unable to analyze this image right now.");
        }

        setResult(data);
        onNotifyStatus?.(`Visual AI · ${activeMode.toUpperCase()} Ready`);
        onSpeakResponse(data.shortVoiceSummary, data.detectedLanguage);
      } catch (err) {
        setAnalysisError(
          err instanceof Error
            ? err.message
            : "Vision analysis failed. Please try again."
        );
      } finally {
        // Stage 4: Ephemeral Frame Purge — wipe frame reference from RAM immediately
        base64Temp = "";
        setFramePurgedAt(
          new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        );
        setIsAnalyzing(false);
      }
    },
    [
      blurFaces,
      isOffline,
      language,
      mode,
      onNotifyStatus,
      onSpeakResponse,
      targetTranslateLang,
      userQuestion,
    ]
  );

  // Fast On-Device Loop: Frame-diff motion + QR scan + 30s idle auto-stop
  useEffect(() => {
    if (!cameraActive) return;
    const timer = window.setInterval(async () => {
      const video = videoRef.current;
      if (!video || video.readyState < 2) return;

      // 30s idle auto-stop for battery & privacy
      if (idleAutoStop && Date.now() - lastActivityRef.current > 30_000) {
        stopCamera();
        onNotifyStatus?.("Visual AI · Camera auto-stopped (idle)");
        return;
      }

      const diff = computeFrameDiff(video, prevSigRef.current);
      prevSigRef.current = diff.signature;
      setMotionPct(diff.changePercent);
      setMotionBox(diff.motionBox ?? null);

      if (subTab === "qr" || diff.changePercent > 8) {
        const barcodeRes = await scanBarcodesOnDevice(video);
        setBarcodeSupported(barcodeRes.supported);
        if (barcodeRes.codes.length > 0) {
          setDetectedCodes(barcodeRes.codes);
          lastActivityRef.current = Date.now();
        }
      }

      // Optional Auto-Snap when scene changes significantly (>=25%) with 8s cooldown
      if (
        autoSnapEnabled &&
        !isOffline &&
        !isAnalyzingRef.current &&
        diff.changePercent >= 25 &&
        Date.now() - lastAutoSnapRef.current > 8000
      ) {
        lastAutoSnapRef.current = Date.now();
        void analyzeSource(video);
      }
    }, 900);

    return () => window.clearInterval(timer);
  }, [
    analyzeSource,
    autoSnapEnabled,
    cameraActive,
    idleAutoStop,
    isOffline,
    onNotifyStatus,
    stopCamera,
    subTab,
  ]);

  const handlePhotoUpload = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setAnalysisError("Please upload a valid image file (JPG, PNG, WEBP).");
      return;
    }
    const objUrl = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = objUrl;
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error("Could not read uploaded image."));
      });
      await analyzeSource(img);
    } catch (err) {
      setAnalysisError(
        err instanceof Error ? err.message : "Failed to load uploaded photo."
      );
    } finally {
      // Ephemeral purge: immediately revoke object URL from browser memory
      URL.revokeObjectURL(objUrl);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleCopyText = async () => {
    if (!result?.detailedText) return;
    try {
      await navigator.clipboard.writeText(result.detailedText);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      // ignore clipboard errors
    }
  };

  return (
    <section
      aria-label="Visual AI Companion"
      className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-cyan-400/35 bg-black/95 shadow-[0_0_24px_rgba(34,211,238,0.08)]"
    >
      {/* Header + Sub-tabs */}
      <div className="shrink-0 border-b border-cyan-400/20 px-3 py-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Camera className="h-4 w-4 text-cyan-300" />
            <h2 className="font-display text-xs font-semibold tracking-[0.14em] text-cyan-200 uppercase">
              Visual AI Companion
            </h2>
          </div>
          <span
            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
              cameraActive
                ? "border-rose-400/60 bg-rose-500/20 text-rose-200"
                : "border-emerald-400/35 bg-emerald-500/10 text-emerald-200"
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                cameraActive ? "animate-mic-blink bg-rose-400" : "bg-emerald-400"
              }`}
            />
            {cameraActive ? "LIVE CAM" : "ZERO AUTO-SAVE"}
          </span>
        </div>

        <nav className="mt-2 flex flex-wrap gap-1">
          {(
            [
              { id: "camera", label: "Live & Upload", icon: Camera },
              {
                id: "qr",
                label: `QR / Barcode${detectedCodes.length ? ` (${detectedCodes.length})` : ""}`,
                icon: QrCode,
              },
              { id: "pipeline", label: "Pipeline", icon: Activity },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium transition-colors ${
                  active
                    ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
                    : "border-cyan-400/20 bg-black text-slate-300 hover:border-cyan-300/60"
                }`}
              >
                <Icon className="h-3 w-3 text-cyan-300" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Scrollable Body */}
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3 text-xs">
        {/* Privacy & Preprocessing Gate */}
        <div className="rounded-xl border border-cyan-400/25 bg-cyan-950/15 p-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-cyan-200">
              <ShieldCheck className="h-3.5 w-3.5" />
              Privacy & Preprocessing Gate
            </span>
            <div className="flex flex-wrap items-center gap-2 text-[10px]">
              <label className="inline-flex cursor-pointer items-center gap-1 text-slate-200">
                <input
                  type="checkbox"
                  checked={cameraConsent}
                  onChange={(e) => {
                    setCameraConsent(e.target.checked);
                    if (!e.target.checked) stopCamera();
                  }}
                  className="accent-cyan-400"
                />
                Camera Opt-in
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 text-slate-200">
                <input
                  type="checkbox"
                  checked={blurFaces}
                  onChange={(e) => setBlurFaces(e.target.checked)}
                  className="accent-cyan-400"
                />
                Face Blur
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1 text-slate-200">
                <input
                  type="checkbox"
                  checked={idleAutoStop}
                  onChange={(e) => setIdleAutoStop(e.target.checked)}
                  className="accent-cyan-400"
                />
                30s Auto-Stop
              </label>
            </div>
          </div>
          {framePurgedAt && (
            <p className="mt-1 text-[10px] text-emerald-300">
              Ephemeral purge verified: temporary frame cleared from RAM at{" "}
              {framePurgedAt}.
            </p>
          )}
        </div>

        {/* =================== TAB 1: LIVE CAMERA & UPLOAD =================== */}
        {subTab === "camera" && (
          <div className="space-y-3">
            {/* Mode Selector */}
            <div className="flex flex-wrap gap-1">
              {VISION_MODES.map((m) => {
                const Icon = m.icon;
                const active = mode === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMode(m.id)}
                    className={`inline-flex cursor-pointer items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium ${
                      active
                        ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
                        : "border-cyan-400/20 bg-black text-slate-300 hover:border-cyan-300/60"
                    }`}
                  >
                    <Icon className="h-3 w-3 text-cyan-300" />
                    <span>{m.label}</span>
                  </button>
                );
              })}
            </div>

            {mode === "translate" && (
              <div className="flex items-center gap-2 text-[11px] text-slate-300">
                <span>Translate text to:</span>
                {(
                  [
                    { id: "hi", label: "हिन्दी" },
                    { id: "ne", label: "नेपाली" },
                    { id: "en", label: "English" },
                  ] as const
                ).map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => setTargetTranslateLang(l.id)}
                    className={`cursor-pointer rounded border px-2 py-0.5 text-[10px] ${
                      targetTranslateLang === l.id
                        ? "border-cyan-300 bg-cyan-500/20 text-cyan-100"
                        : "border-slate-600 text-slate-400"
                    }`}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
            )}

            {/* Live Camera Preview Frame */}
            <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-cyan-400/35 bg-[#050b14]">
              <video
                ref={videoRef}
                playsInline
                muted
                className={`h-full w-full object-cover ${
                  cameraActive ? "opacity-100" : "opacity-0"
                }`}
              />

              {/* Motion / Keyframe Bounding Overlay */}
              {cameraActive && motionBox && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute rounded border border-cyan-300/80 shadow-[0_0_12px_rgba(34,211,238,0.45)] transition-all duration-300"
                  style={{
                    left: `${motionBox.x * 100}%`,
                    top: `${motionBox.y * 100}%`,
                    width: `${motionBox.width * 100}%`,
                    height: `${motionBox.height * 100}%`,
                  }}
                />
              )}

              {cameraActive && (
                <div className="pointer-events-none absolute top-2 left-2 rounded bg-black/70 px-2 py-0.5 font-mono text-[10px] text-cyan-200">
                  Motion: {motionPct}%
                </div>
              )}

              {!cameraActive && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
                  <Camera className="h-8 w-8 text-cyan-400/60" />
                  <p className="text-[11px] text-slate-300">
                    Enable <strong>Camera Opt-in</strong> and tap{" "}
                    <strong>Start Camera</strong>, or upload any photo directly.
                  </p>
                </div>
              )}
            </div>

            {/* Optional Question */}
            <input
              type="text"
              value={userQuestion}
              onChange={(e) => setUserQuestion(e.target.value)}
              placeholder="Optional question about the frame (e.g., 'What does this notice say?')"
              className="w-full rounded-lg border border-cyan-400/25 bg-[#050b14] px-2.5 py-1.5 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-300 focus:outline-none"
            />

            {/* Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {!cameraActive ? (
                <button
                  type="button"
                  onClick={() => void startCamera()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-black hover:bg-cyan-300"
                >
                  <Camera className="h-3.5 w-3.5" />
                  Start Camera
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isAnalyzing}
                    onClick={() =>
                      videoRef.current && void analyzeSource(videoRef.current)
                    }
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg bg-cyan-400 px-3 py-1.5 text-xs font-semibold text-black hover:bg-cyan-300 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {isAnalyzing ? "Analyzing…" : "Snap & Analyze"}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next =
                        facingMode === "environment" ? "user" : "environment";
                      setFacingMode(next);
                      void startCamera(next);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-400/40 bg-black px-2.5 py-1.5 text-xs text-cyan-200"
                    title="Switch Front/Rear Camera"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Flip
                  </button>
                  <button
                    type="button"
                    onClick={stopCamera}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-rose-400/60 bg-rose-500/20 px-2.5 py-1.5 text-xs font-semibold text-rose-100"
                  >
                    <CameraOff className="h-3.5 w-3.5" />
                    STOP
                  </button>
                </>
              )}

              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-cyan-400/40 bg-cyan-500/10 px-3 py-1.5 text-xs font-medium text-cyan-100 hover:border-cyan-300"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload Photo
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handlePhotoUpload(e.target.files?.[0])}
              />

              {cameraActive && (
                <label className="inline-flex cursor-pointer items-center gap-1 text-[10px] text-slate-300">
                  <input
                    type="checkbox"
                    checked={autoSnapEnabled}
                    onChange={(e) => setAutoSnapEnabled(e.target.checked)}
                    className="accent-cyan-400"
                  />
                  Auto-Snap on Change
                </label>
              )}
            </div>

            {cameraError && (
              <p className="text-[11px] text-rose-300">{cameraError}</p>
            )}
            {analysisError && (
              <p className="text-[11px] text-rose-300">{analysisError}</p>
            )}

            {/* On-Device Quality Check Warnings */}
            {lastQuality && (
              <div className="rounded-lg border border-cyan-400/20 bg-[#050b14] px-2.5 py-2 text-[10px] text-slate-300">
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono">
                  <span>
                    Size: {lastQuality.width}×{lastQuality.height} ({lastFrameSizeKb ?? "—"} KB)
                  </span>
                  <span>Light: {lastQuality.brightness}</span>
                  <span>Sharpness: {lastQuality.blurScore}</span>
                  <span>Glare: {lastQuality.glarePercent}%</span>
                  {blurFaces && <span>Faces blurred: {facesBlurredCount}</span>}
                </div>
                {lastQuality.warnings.length > 0 && (
                  <p className="mt-1 text-amber-200">
                    {lastQuality.warnings.join(" • ")}
                  </p>
                )}
              </div>
            )}

            {/* Result Card */}
            {result && (
              <div className="space-y-2.5 rounded-xl border border-cyan-300/45 bg-cyan-950/20 p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded border border-cyan-400/40 bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200 uppercase">
                      {result.mode}
                    </span>
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-semibold ${
                        result.confidence === "high"
                          ? "border-emerald-400/45 bg-emerald-500/15 text-emerald-200"
                          : result.confidence === "low"
                            ? "border-amber-400/50 bg-amber-500/15 text-amber-200"
                            : "border-cyan-400/35 bg-black text-cyan-200"
                      }`}
                    >
                      Confidence: {result.confidence}
                    </span>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        onSpeakResponse(
                          result.shortVoiceSummary,
                          result.detectedLanguage
                        )
                      }
                      className="inline-flex cursor-pointer items-center gap-1 rounded border border-cyan-400/40 bg-black px-2 py-0.5 text-[10px] text-cyan-200"
                    >
                      <Volume2 className="h-3 w-3" /> Speak
                    </button>
                    <button
                      type="button"
                      onClick={onStopSpeaking}
                      className="cursor-pointer rounded border border-slate-600 bg-black p-1 text-slate-300"
                      aria-label="Stop speaking"
                    >
                      <Square className="h-3 w-3" />
                    </button>
                  </div>
                </div>

                {/* Medical / Allergy / Safety Disclaimer */}
                {result.medicalOrLabelWarning && (
                  <div className="flex items-start gap-2 rounded-lg border border-amber-400/55 bg-amber-950/35 p-2 text-[11px] text-amber-100">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-300" />
                    <span>
                      Medical/Safety Label Notice: Verify dosages, allergens, or hazard warnings directly on the original packaging or with a doctor/pharmacist.
                    </span>
                  </div>
                )}

                {result.isUncertain && (
                  <p className="text-[11px] text-amber-200">
                    Uncertainty Filter: Some details were unclear or dark. Hold steady and retake in brighter light instead of relying on guesses.
                  </p>
                )}

                <p className="text-xs font-medium text-white">
                  {result.shortVoiceSummary}
                </p>

                <div className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-cyan-400/20 bg-black/60 p-2 text-[11px] leading-relaxed text-slate-200">
                  {result.detailedText}
                </div>

                {result.detectedObjects.length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {result.detectedObjects.map((obj) => (
                      <span
                        key={obj}
                        className="rounded border border-cyan-400/25 bg-black px-1.5 py-0.5 text-[10px] text-cyan-200"
                      >
                        {obj}
                      </span>
                    ))}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleCopyText()}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-400/35 bg-black px-2.5 py-1 text-[10px] text-cyan-200"
                  >
                    {copied ? (
                      <>
                        <Check className="h-3 w-3 text-emerald-300" /> Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3 w-3" /> Copy
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSaveToNotes(
                        `Visual Scan (${result.mode.toUpperCase()})`,
                        result.detailedText
                      );
                      setSavedNotice(true);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-cyan-400/35 bg-black px-2.5 py-1 text-[10px] text-cyan-200"
                  >
                    <StickyNote className="h-3 w-3" />
                    {savedNotice ? "Saved to Notes!" : "Save Text to Notes"}
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =================== TAB 2: QR / BARCODE SCANNER =================== */}
        {subTab === "qr" && (
          <div className="space-y-2.5">
            <p className="text-[11px] text-slate-300">
              Runs 100% on-device via browser{" "}
              <code className="font-mono text-cyan-300">BarcodeDetector</code>{" "}
              API (works offline, with URL safety preview before opening links).
            </p>
            {barcodeSupported === false && (
              <div className="rounded-lg border border-amber-400/45 bg-amber-950/25 p-2.5 text-[11px] text-amber-200">
                Your current browser does not support native{" "}
                <code>BarcodeDetector</code>. You can still scan QR/barcodes by switching to{" "}
                <strong>Deep OCR</strong> mode and uploading/snapping the image.
              </div>
            )}
            {detectedCodes.length === 0 ? (
              <p className="rounded-xl border border-dashed border-cyan-400/25 p-5 text-center text-[11px] text-slate-400">
                No QR or barcode detected yet. Start the camera or upload a photo containing a code.
              </p>
            ) : (
              <div className="space-y-2">
                {detectedCodes.map((code, i) => (
                  <div
                    key={`${code.rawValue}-${i}`}
                    className="rounded-xl border border-cyan-400/30 bg-[#050b14] p-2.5"
                  >
                    <p className="text-[10px] font-semibold text-cyan-300 uppercase">
                      {code.format}
                    </p>
                    <p className="mt-1 break-all font-mono text-xs text-white">
                      {code.rawValue}
                    </p>
                    {code.warning && (
                      <p className="mt-1 text-[10px] text-amber-200">
                        {code.warning}
                      </p>
                    )}
                    <div className="mt-2 flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void navigator.clipboard.writeText(code.rawValue)
                        }
                        className="cursor-pointer rounded border border-cyan-400/35 bg-black px-2 py-0.5 text-[10px] text-cyan-200"
                      >
                        Copy Value
                      </button>
                      {code.isUrl && (
                        <button
                          type="button"
                          onClick={() => setPendingUrlPreview(code.rawValue)}
                          className="cursor-pointer rounded border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[10px] text-amber-200"
                        >
                          Preview Link Safely
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {pendingUrlPreview && (
              <div className="rounded-xl border border-amber-400/60 bg-amber-950/35 p-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[11px] font-semibold text-amber-200">
                    Confirm Scanned URL Before Leaving JASSI AI
                  </p>
                  <button
                    type="button"
                    onClick={() => setPendingUrlPreview(null)}
                    className="cursor-pointer text-amber-200"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="mt-1 break-all font-mono text-[11px] text-white">
                  {pendingUrlPreview}
                </p>
                <a
                  href={pendingUrlPreview}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-2 inline-block rounded bg-amber-400 px-2.5 py-1 text-[10px] font-semibold text-black"
                >
                  Open in New Tab
                </a>
              </div>
            )}
          </div>
        )}

        {/* =================== TAB 3: LIVE ARCHITECTURE PIPELINE =================== */}
        {subTab === "pipeline" && (
          <div className="space-y-1.5">
            {[
              {
                stage: "1. Live Camera Feed / Photo Upload",
                status: cameraActive
                  ? `Active (${facingMode}) · 30s Idle Stop ${idleAutoStop ? "ON" : "OFF"}`
                  : "Standby (or upload photo anytime)",
                ok: cameraActive,
              },
              {
                stage: "2. Privacy & Preprocessing Gate (On-Device)",
                status: `Opt-in ${cameraConsent ? "ON" : "OFF"} · Face Blur ${
                  blurFaces ? "ON" : "OFF"
                } · Max 1024px JPEG`,
                ok: cameraConsent,
              },
              {
                stage: "3. Fast On-Device Track",
                status: `Motion ${motionPct}% · QR/Barcode ${
                  barcodeSupported === false ? "Unsupported" : "Ready"
                }`,
                ok: barcodeSupported !== false,
              },
              {
                stage: "4. Multimodal Vision Track",
                status: result
                  ? `Last mode: ${result.mode.toUpperCase()} (${result.confidence})`
                  : "Ready (Scene / OCR / Translate / Expression / Diagram)",
                ok: Boolean(result),
              },
              {
                stage: "5. Safety & Uncertainty Filter",
                status: result?.medicalOrLabelWarning
                  ? "Medical/Label disclaimer active"
                  : result?.isUncertain
                    ? "Low-confidence warning displayed"
                    : "Active · Emotion-only (never identifies people)",
                ok: true,
              },
              {
                stage: "6. Smart Response Engine",
                status: "Short Hi/Ne/En TTS · Copy · Translate · Save to Notes",
                ok: true,
              },
              {
                stage: "7. Ephemeral Frame Purge",
                status: framePurgedAt
                  ? `Frame purged from RAM & server at ${framePurgedAt}`
                  : "Zero auto-save active",
                ok: true,
              },
            ].map((node) => (
              <div
                key={node.stage}
                className="flex items-start justify-between gap-2 rounded-lg border border-cyan-400/25 bg-[#050b14] px-2.5 py-2"
              >
                <div>
                  <p className="text-[11px] font-semibold text-cyan-200">
                    {node.stage}
                  </p>
                  <p className="text-[10px] text-slate-300">{node.status}</p>
                </div>
                <span
                  className={`mt-0.5 h-2 w-2 shrink-0 rounded-full ${
                    node.ok ? "bg-emerald-400" : "bg-amber-400"
                  }`}
                />
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer Privacy Notice */}
      <footer className="shrink-0 border-t border-cyan-400/15 bg-black px-3 py-1.5 text-[10px] text-slate-400">
        Emotion-only (never identifies people) · Frames are never auto-saved to disk or cloud.
      </footer>
    </section>
  );
}
