export type VisionMode =
  | "scene"
  | "ocr"
  | "expression"
  | "translate"
  | "diagram";

export interface ImageQualityMetrics {
  width: number;
  height: number;
  brightness: number; // 0..255
  blurScore: number; // Laplacian variance (>80 usually sharp)
  glarePercent: number; // 0..100 fraction of near-white clipped pixels
  isLowLight: boolean;
  isBlurry: boolean;
  hasGlare: boolean;
  warnings: string[];
}

export interface DetectedCodeResult {
  rawValue: string;
  format: string;
  isUrl: boolean;
  isSuspiciousUrl: boolean;
  warning?: string;
  box?: { x: number; y: number; width: number; height: number };
}

export interface FrameDiffResult {
  changePercent: number; // 0..100
  signature: Uint8Array;
  motionBox?: { x: number; y: number; width: number; height: number }; // normalized 0..1
}

export interface PreprocessedFrameResult {
  base64Jpeg: string;
  mimeType: "image/jpeg";
  sizeKb: number;
  quality: ImageQualityMetrics;
  facesBlurred: number;
  faceDetectorSupported: boolean;
}

/**
 * Computes real image brightness, glare, and blur (Laplacian variance) on-device.
 */
export function analyzeImageQuality(
  canvas: HTMLCanvasElement
): ImageQualityMetrics {
  const sampleW = 160;
  const sampleH = Math.max(
    90,
    Math.round((canvas.height / Math.max(1, canvas.width)) * sampleW)
  );
  const probe = document.createElement("canvas");
  probe.width = sampleW;
  probe.height = sampleH;
  const ctx = probe.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return {
      width: canvas.width,
      height: canvas.height,
      brightness: 128,
      blurScore: 100,
      glarePercent: 0,
      isLowLight: false,
      isBlurry: false,
      hasGlare: false,
      warnings: [],
    };
  }
  ctx.drawImage(canvas, 0, 0, sampleW, sampleH);
  const img = ctx.getImageData(0, 0, sampleW, sampleH).data;
  const totalPixels = sampleW * sampleH;
  const gray = new Float32Array(totalPixels);

  let sumLum = 0;
  let glarePixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    const r = img[i * 4];
    const g = img[i * 4 + 1];
    const b = img[i * 4 + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    gray[i] = lum;
    sumLum += lum;
    if (r >= 248 && g >= 248 && b >= 248) glarePixels += 1;
  }

  const brightness = sumLum / Math.max(1, totalPixels);
  const glarePercent = (glarePixels / Math.max(1, totalPixels)) * 100;

  // Discrete 4-neighbor Laplacian variance for sharpness/blur detection
  let lapSum = 0;
  let lapSqSum = 0;
  let lapCount = 0;
  for (let y = 1; y < sampleH - 1; y++) {
    for (let x = 1; x < sampleW - 1; x++) {
      const idx = y * sampleW + x;
      const lap =
        4 * gray[idx] -
        gray[idx - 1] -
        gray[idx + 1] -
        gray[idx - sampleW] -
        gray[idx + sampleW];
      lapSum += lap;
      lapSqSum += lap * lap;
      lapCount += 1;
    }
  }
  const meanLap = lapSum / Math.max(1, lapCount);
  const blurScore = Math.max(
    0,
    lapSqSum / Math.max(1, lapCount) - meanLap * meanLap
  );

  const isLowLight = brightness < 52;
  const isBlurry = blurScore < 42;
  const hasGlare = glarePercent > 12;

  const warnings: string[] = [];
  if (isLowLight) warnings.push("Low light detected — move to brighter lighting.");
  if (isBlurry) warnings.push("Image appears blurry — hold the camera steady.");
  if (hasGlare) warnings.push("Strong glare detected — tilt slightly away from light.");

  return {
    width: canvas.width,
    height: canvas.height,
    brightness: Number(brightness.toFixed(1)),
    blurScore: Number(blurScore.toFixed(1)),
    glarePercent: Number(glarePercent.toFixed(1)),
    isLowLight,
    isBlurry,
    hasGlare,
    warnings,
  };
}

/**
 * Pure helper for unit testing glare/light/blur thresholds.
 */
export function evaluateQualityFlags(
  brightness: number,
  blurScore: number,
  glarePercent: number
): { isLowLight: boolean; isBlurry: boolean; hasGlare: boolean } {
  return {
    isLowLight: brightness < 52,
    isBlurry: blurScore < 42,
    hasGlare: glarePercent > 12,
  };
}

/**
 * Computes scene change percentage and normalized motion bounding box between frames.
 */
export function computeFrameDiff(
  source: HTMLVideoElement | HTMLCanvasElement,
  prevSignature: Uint8Array | null
): FrameDiffResult {
  const w = 32;
  const h = 24;
  const probe = document.createElement("canvas");
  probe.width = w;
  probe.height = h;
  const ctx = probe.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return { changePercent: 0, signature: new Uint8Array(w * h) };
  }
  ctx.drawImage(source, 0, 0, w, h);
  const data = ctx.getImageData(0, 0, w, h).data;
  const sig = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) {
    sig[i] = Math.round(
      0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2]
    );
  }

  if (!prevSignature || prevSignature.length !== sig.length) {
    return { changePercent: 0, signature: sig };
  }

  let changed = 0;
  let minX = w;
  let minY = h;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (Math.abs(sig[idx] - prevSignature[idx]) > 24) {
        changed += 1;
        if (x < minX) minX = x;
        if (y < minY) minY = y;
        if (x > maxX) maxX = x;
        if (y > maxY) maxY = y;
      }
    }
  }

  const changePercent = Number(((changed / sig.length) * 100).toFixed(1));
  const motionBox =
    changed >= 10 && maxX >= minX && maxY >= minY
      ? {
          x: minX / w,
          y: minY / h,
          width: (maxX - minX + 1) / w,
          height: (maxY - minY + 1) / h,
        }
      : undefined;

  return { changePercent, signature: sig, motionBox };
}

/**
 * Classifies scanned QR/barcode strings and flags suspicious URLs.
 */
export function inspectScannedCode(
  rawValue: string,
  format: string,
  box?: { x: number; y: number; width: number; height: number }
): DetectedCodeResult {
  const trimmed = rawValue.trim();
  const isUrl = /^https?:\/\//i.test(trimmed);
  let isSuspiciousUrl = false;
  let warning: string | undefined;

  if (isUrl) {
    try {
      const u = new URL(trimmed);
      const host = u.hostname.toLowerCase();
      if (
        u.protocol === "http:" ||
        /\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}/.test(host) ||
        /(bit\.ly|tinyurl\.com|rb\.gy|cutt\.ly|login-|verify-|free-gift)/i.test(
          trimmed
        ) ||
        host.includes("xn--")
      ) {
        isSuspiciousUrl = true;
        warning =
          u.protocol === "http:"
            ? "Unencrypted HTTP link — verify the domain before opening."
            : "Potentially risky shortened or unfamiliar link — inspect carefully before opening.";
      }
    } catch {
      isSuspiciousUrl = true;
      warning = "Malformed URL detected in scanned code.";
    }
  }

  return {
    rawValue: trimmed,
    format,
    isUrl,
    isSuspiciousUrl,
    warning,
    box,
  };
}

/**
 * Attempts real on-device QR / Barcode scanning using native BarcodeDetector API.
 */
export async function scanBarcodesOnDevice(
  source: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement
): Promise<{ supported: boolean; codes: DetectedCodeResult[] }> {
  const DetectorCtor = (
    window as unknown as {
      BarcodeDetector?: new (opts?: { formats?: string[] }) => {
        detect: (
          el: HTMLVideoElement | HTMLCanvasElement | HTMLImageElement
        ) => Promise<
          Array<{
            rawValue?: string;
            format?: string;
            boundingBox?: {
              x: number;
              y: number;
              width: number;
              height: number;
            };
          }>
        >;
      };
    }
  ).BarcodeDetector;

  if (!DetectorCtor) {
    return { supported: false, codes: [] };
  }

  try {
    const detector = new DetectorCtor({
      formats: [
        "qr_code",
        "ean_13",
        "ean_8",
        "upc_a",
        "upc_e",
        "code_128",
        "code_39",
        "pdf417",
      ],
    });
    const raw = await detector.detect(source);
    const codes = raw
      .filter((r) => typeof r.rawValue === "string" && r.rawValue.trim())
      .map((r) =>
        inspectScannedCode(
          r.rawValue!,
          r.format || "unknown",
          r.boundingBox
            ? {
                x: r.boundingBox.x,
                y: r.boundingBox.y,
                width: r.boundingBox.width,
                height: r.boundingBox.height,
              }
            : undefined
        )
      );
    return { supported: true, codes };
  } catch {
    return { supported: false, codes: [] };
  }
}

/**
 * Optional on-device bystander face blur via native FaceDetector API.
 */
async function blurDetectedFaces(
  canvas: HTMLCanvasElement
): Promise<{ count: number; supported: boolean }> {
  const FaceCtor = (
    window as unknown as {
      FaceDetector?: new (opts?: { fastMode?: boolean }) => {
        detect: (el: HTMLCanvasElement) => Promise<
          Array<{
            boundingBox: {
              x: number;
              y: number;
              width: number;
              height: number;
            };
          }>
        >;
      };
    }
  ).FaceDetector;

  if (!FaceCtor) return { count: 0, supported: false };
  const ctx = canvas.getContext("2d");
  if (!ctx) return { count: 0, supported: false };

  try {
    const detector = new FaceCtor({ fastMode: true });
    const faces = await detector.detect(canvas);
    for (const face of faces) {
      const { x, y, width, height } = face.boundingBox;
      const sx = Math.max(0, Math.floor(x - 6));
      const sy = Math.max(0, Math.floor(y - 6));
      const sw = Math.min(canvas.width - sx, Math.ceil(width + 12));
      const sh = Math.min(canvas.height - sy, Math.ceil(height + 12));
      if (sw <= 4 || sh <= 4) continue;

      const patch = document.createElement("canvas");
      patch.width = sw;
      patch.height = sh;
      const pctx = patch.getContext("2d");
      if (!pctx) continue;
      pctx.filter = "blur(14px)";
      pctx.drawImage(canvas, sx, sy, sw, sh, 0, 0, sw, sh);
      ctx.drawImage(patch, sx, sy);
    }
    return { count: faces.length, supported: true };
  } catch {
    return { count: 0, supported: false };
  }
}

/**
 * Resizes an image/video frame to max 1024px JPEG, checks blur/light/glare,
 * and optionally blurs bystander faces before sending to backend.
 */
export async function preprocessFrameForVision(
  source: HTMLVideoElement | HTMLImageElement,
  options: { maxDim?: number; blurFaces?: boolean; quality?: number } = {}
): Promise<PreprocessedFrameResult> {
  const maxDim = options.maxDim ?? 1024;
  const srcW =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source.naturalWidth || source.width;
  const srcH =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source.naturalHeight || source.height;

  if (!srcW || !srcH) {
    throw new Error("Camera or image frame is not ready yet.");
  }

  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const targetW = Math.max(1, Math.round(srcW * scale));
  const targetH = Math.max(1, Math.round(srcH * scale));

  const canvas = document.createElement("canvas");
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    throw new Error("Canvas rendering is unavailable.");
  }
  ctx.drawImage(source, 0, 0, targetW, targetH);

  const quality = analyzeImageQuality(canvas);
  let facesBlurred = 0;
  let faceDetectorSupported = false;

  if (options.blurFaces) {
    const faceRes = await blurDetectedFaces(canvas);
    facesBlurred = faceRes.count;
    faceDetectorSupported = faceRes.supported;
  }

  const dataUrl = canvas.toDataURL("image/jpeg", options.quality ?? 0.78);
  const base64Jpeg = dataUrl.replace(/^data:image\/jpeg;base64,/, "");
  const sizeKb = Math.round((base64Jpeg.length * 3) / 4 / 1024);

  // Immediately clear canvas pixel buffer from RAM
  ctx.clearRect(0, 0, targetW, targetH);
  canvas.width = 0;
  canvas.height = 0;

  return {
    base64Jpeg,
    mimeType: "image/jpeg",
    sizeKb,
    quality,
    facesBlurred,
    faceDetectorSupported,
  };
}
