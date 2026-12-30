import { useEffect, useRef } from "react";
import type { AssistantPhase } from "../types";

interface VoiceWaveformProps {
  phase: AssistantPhase;
  frequencyData: Uint8Array | null;
  audioLevel: number;
}

export function VoiceWaveform({
  phase,
  frequencyData,
  audioLevel,
}: VoiceWaveformProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const frequencyRef = useRef<Uint8Array | null>(frequencyData);
  const levelRef = useRef<number>(audioLevel);
  const phaseRef = useRef<AssistantPhase>(phase);

  frequencyRef.current = frequencyData;
  levelRef.current = audioLevel;
  phaseRef.current = phase;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let animationFrameId = 0;
    let tick = 0;

    const render = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      const width = Math.max(rect.width, 220);
      const height = Math.max(rect.height, 52);

      if (
        canvas.width !== Math.floor(width * dpr) ||
        canvas.height !== Math.floor(height * dpr)
      ) {
        canvas.width = Math.floor(width * dpr);
        canvas.height = Math.floor(height * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const barCount = 40;
      const gap = 3.5;
      const barWidth = Math.max(2, (width - gap * (barCount - 1)) / barCount);
      const centerY = height / 2;
      const currentPhase = phaseRef.current;
      const bins = frequencyRef.current;
      const currentLevel = levelRef.current;

      tick += prefersReducedMotion ? 0.01 : 0.095;

      // 1. Harmonic glowing frequency bars
      for (let i = 0; i < barCount; i++) {
        const normDist =
          Math.abs(i - (barCount - 1) / 2) / ((barCount - 1) / 2);
        const envelope = 1 - normDist * 0.64;

        let amplitude = 0.07;

        if (currentPhase === "listening") {
          if (bins && bins.length > 0) {
            const binIdx = Math.min(
              bins.length - 1,
              Math.floor((i / barCount) * (bins.length * 0.65))
            );
            const raw = bins[binIdx] / 255;
            amplitude = Math.max(
              0.14,
              raw * 0.92 * envelope +
                (Math.sin(tick * 2.1 + i * 0.42) * 0.08 + 0.08) *
                  Math.max(0.28, currentLevel)
            );
          } else {
            amplitude =
              (0.22 + Math.abs(Math.sin(tick * 1.9 + i * 0.48)) * 0.56) *
              envelope;
          }
        } else if (currentPhase === "speaking") {
          amplitude =
            (0.2 +
              Math.abs(Math.sin(tick * 2.3 + i * 0.4)) * 0.46 +
              Math.abs(Math.cos(tick * 1.5 - i * 0.28)) * 0.24) *
            envelope;
        } else if (currentPhase === "thinking") {
          const wave = Math.sin(tick * 1.7 - i * 0.34);
          amplitude = (0.14 + Math.max(0, wave) * 0.42) * envelope;
        } else if (currentPhase === "wake_standby") {
          amplitude =
            (0.11 + Math.abs(Math.sin(tick * 0.85 + i * 0.32)) * 0.16) *
            envelope;
        } else {
          amplitude = 0.07 + Math.abs(Math.sin(tick * 0.45 + i * 0.24)) * 0.035;
        }

        const barHeight = Math.max(
          2.5,
          Math.min(height - 8, amplitude * height)
        );
        const x = i * (barWidth + gap);
        const y = centerY - barHeight / 2;

        const alpha =
          currentPhase === "idle"
            ? 0.26
            : currentPhase === "wake_standby"
              ? 0.58
              : 0.92;

        const grad = ctx.createLinearGradient(x, y, x, y + barHeight);
        grad.addColorStop(0, `rgba(165, 243, 252, ${alpha})`);
        grad.addColorStop(0.5, `rgba(34, 211, 238, ${alpha})`);
        grad.addColorStop(1, `rgba(6, 182, 212, ${alpha * 0.65})`);

        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, barHeight, barWidth / 2);
        ctx.fill();
      }

      // 2. Smooth neon harmonic ribbon crest during active voice phases
      if (currentPhase !== "idle") {
        const waveAmp =
          currentPhase === "listening"
            ? Math.max(8, currentLevel * 18)
            : currentPhase === "speaking"
              ? 13
              : currentPhase === "thinking"
                ? 8
                : 4;

        ctx.beginPath();
        for (let x = 0; x <= width; x += 4) {
          const normX = x / width;
          const bell = Math.sin(normX * Math.PI);
          const y =
            centerY +
            Math.sin(normX * 10 - tick * 2.4) *
              waveAmp *
              bell *
              0.7 +
            Math.cos(normX * 18 + tick * 1.5) * waveAmp * bell * 0.3;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle =
          currentPhase === "wake_standby"
            ? "rgba(103, 232, 249, 0.35)"
            : "rgba(165, 243, 252, 0.72)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.restore();

      if (!prefersReducedMotion || currentPhase !== "idle") {
        animationFrameId = requestAnimationFrame(render);
      }
    };

    animationFrameId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animationFrameId);
    };
  }, []);

  return (
    <div className="w-full px-1">
      <canvas
        ref={canvasRef}
        aria-label="Voice waveform visualization"
        className="h-13 w-full"
      />
    </div>
  );
}
