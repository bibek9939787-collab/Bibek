export interface AcousticProsodyMetrics {
  available: boolean;
  durationSec: number;
  avgPitchHz: number;
  pitchVarianceHz: number;
  energyRms: number;
  pauseRatio: number; // 0..1 fraction of silent frames
  speakingRateWpm: number;
  voicedFrames: number;
  summary: string;
}

export interface ProsodyCaptureSession {
  stop: (transcriptText: string) => AcousticProsodyMetrics;
  cancel: () => void;
}

function estimatePitchAutocorrelation(
  buf: Float32Array,
  sampleRate: number
): number | null {
  let rms = 0;
  for (let i = 0; i < buf.length; i++) {
    rms += buf[i] * buf[i];
  }
  rms = Math.sqrt(rms / buf.length);
  if (rms < 0.015) return null;

  const minLag = Math.floor(sampleRate / 420); // max ~420Hz human speech F0
  const maxLag = Math.floor(sampleRate / 70); // min ~70Hz human speech F0
  if (maxLag >= buf.length) return null;

  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let sum = 0;
    let norm1 = 0;
    let norm2 = 0;
    const limit = buf.length - lag;
    for (let i = 0; i < limit; i++) {
      const a = buf[i];
      const b = buf[i + lag];
      sum += a * b;
      norm1 += a * a;
      norm2 += b * b;
    }
    const denom = Math.sqrt(norm1 * norm2);
    const corr = denom > 0 ? sum / denom : 0;
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }

  if (bestLag > 0 && bestCorr > 0.45) {
    return sampleRate / bestLag;
  }
  return null;
}

/**
 * Captures acoustic prosody features strictly on-device via Web Audio API.
 * Raw audio is never persisted or transmitted to any server.
 */
export async function startProsodyCapture(
  onLiveMetrics?: (level: number, pitchHz: number | null) => void
): Promise<ProsodyCaptureSession> {
  if (
    typeof navigator === "undefined" ||
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {
    throw new Error("Microphone audio analysis is not supported in this browser.");
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: false,
    },
  });

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error("Web Audio API is unavailable in this browser.");
  }

  const ctx = new AudioCtx();
  const source = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 2048;
  source.connect(analyser);

  const timeData = new Float32Array(analyser.fftSize);
  const startedAt = performance.now();

  const pitchSamples: number[] = [];
  const energySamples: number[] = [];
  let silentFrames = 0;
  let totalFrames = 0;
  let closed = false;

  const sampleTimer = window.setInterval(() => {
    if (closed) return;
    analyser.getFloatTimeDomainData(timeData);

    let sumSq = 0;
    for (let i = 0; i < timeData.length; i++) {
      sumSq += timeData[i] * timeData[i];
    }
    const rms = Math.sqrt(sumSq / timeData.length);
    energySamples.push(rms);
    totalFrames += 1;

    let pitch: number | null = null;
    if (rms < 0.018) {
      silentFrames += 1;
    } else {
      pitch = estimatePitchAutocorrelation(timeData, ctx.sampleRate);
      if (pitch !== null && pitch >= 70 && pitch <= 420) {
        pitchSamples.push(pitch);
      }
    }

    onLiveMetrics?.(Math.min(1, rms * 8), pitch);
  }, 85);

  const cleanup = () => {
    if (closed) return;
    closed = true;
    window.clearInterval(sampleTimer);
    stream.getTracks().forEach((t) => t.stop());
    void ctx.close().catch(() => {});
  };

  return {
    stop(transcriptText: string): AcousticProsodyMetrics {
      const durationSec = Math.max(0.5, (performance.now() - startedAt) / 1000);
      cleanup();

      const avgEnergy =
        energySamples.length > 0
          ? energySamples.reduce((a, b) => a + b, 0) / energySamples.length
          : 0;
      const pauseRatio = totalFrames > 0 ? silentFrames / totalFrames : 1;

      const avgPitch =
        pitchSamples.length > 0
          ? pitchSamples.reduce((a, b) => a + b, 0) / pitchSamples.length
          : 0;
      const pitchVariance =
        pitchSamples.length > 1
          ? Math.sqrt(
              pitchSamples.reduce((acc, p) => acc + (p - avgPitch) ** 2, 0) /
                pitchSamples.length
            )
          : 0;

      const wordCount = transcriptText
        .trim()
        .split(/\s+/)
        .filter(Boolean).length;
      const speakingRateWpm =
        wordCount > 0 ? Math.round((wordCount / durationSec) * 60) : 0;

      const available = totalFrames >= 4 && (pitchSamples.length >= 2 || avgEnergy > 0.012);

      const summary = available
        ? `Pitch ${avgPitch ? Math.round(avgPitch) : "—"}Hz (var ±${Math.round(
            pitchVariance
          )}Hz), Energy ${(avgEnergy * 100).toFixed(1)}%, Pauses ${Math.round(
            pauseRatio * 100
          )}%, Rate ${speakingRateWpm || "—"} WPM`
        : "Insufficient voiced audio for prosody; using text analysis.";

      return {
        available,
        durationSec: Number(durationSec.toFixed(1)),
        avgPitchHz: Math.round(avgPitch),
        pitchVarianceHz: Math.round(pitchVariance),
        energyRms: Number(avgEnergy.toFixed(4)),
        pauseRatio: Number(pauseRatio.toFixed(2)),
        speakingRateWpm,
        voicedFrames: pitchSamples.length,
        summary,
      };
    },
    cancel() {
      cleanup();
    },
  };
}
