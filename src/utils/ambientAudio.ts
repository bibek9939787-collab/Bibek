export type AmbientSoundId = "rain" | "ocean" | "warm_drone";

interface ActiveSoundNodes {
  ctx: AudioContext;
  gain: GainNode;
  sources: AudioNode[];
  timers: number[];
}

let activeSound: ActiveSoundNodes | null = null;
let currentSoundId: AmbientSoundId | null = null;

function createNoiseBuffer(
  ctx: AudioContext,
  type: "pink" | "brown"
): AudioBuffer {
  const sampleRate = ctx.sampleRate;
  const length = sampleRate * 3;
  const buffer = ctx.createBuffer(1, length, sampleRate);
  const data = buffer.getChannelData(0);

  if (type === "brown") {
    let lastOut = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      data[i] = (lastOut + 0.02 * white) / 1.02;
      lastOut = data[i];
      data[i] *= 3.2;
    }
  } else {
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.969 * b2 + white * 0.153852;
      b3 = 0.8665 * b3 + white * 0.3104856;
      b4 = 0.55 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.016898;
      data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.08;
      b6 = white * 0.115926;
    }
  }

  return buffer;
}

export function stopAmbientSound(): void {
  if (!activeSound) return;
  try {
    activeSound.timers.forEach((id) => window.clearInterval(id));
    activeSound.gain.gain.setTargetAtTime(
      0.0001,
      activeSound.ctx.currentTime,
      0.15
    );
    const ctxToClose = activeSound.ctx;
    window.setTimeout(() => {
      try {
        void ctxToClose.close();
      } catch {
        // ignore
      }
    }, 350);
  } catch {
    // ignore cleanup errors
  } finally {
    activeSound = null;
    currentSoundId = null;
  }
}

export function getActiveAmbientSound(): AmbientSoundId | null {
  return currentSoundId;
}

export function startAmbientSound(
  soundId: AmbientSoundId,
  volume = 0.35
): boolean {
  stopAmbientSound();
  if (typeof window === "undefined") return false;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return false;

  const ctx = new AudioCtx();
  const masterGain = ctx.createGain();
  masterGain.gain.setValueAtTime(0.001, ctx.currentTime);
  masterGain.gain.exponentialRampToValueAtTime(
    Math.max(0.02, Math.min(0.8, volume)),
    ctx.currentTime + 0.8
  );
  masterGain.connect(ctx.destination);

  const sources: AudioNode[] = [];
  const timers: number[] = [];

  if (soundId === "rain") {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, "pink");
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 1400;

    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 220;

    src.connect(highpass);
    highpass.connect(filter);
    filter.connect(masterGain);
    src.start();
    sources.push(src);
  } else if (soundId === "ocean") {
    const src = ctx.createBufferSource();
    src.buffer = createNoiseBuffer(ctx, "brown");
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 480;

    const waveGain = ctx.createGain();
    waveGain.gain.value = 0.55;

    const lfo = ctx.createOscillator();
    lfo.type = "sine";
    lfo.frequency.value = 0.12; // ~8.3s gentle ocean wave cycle

    const lfoAmp = ctx.createGain();
    lfoAmp.gain.value = 0.35;

    lfo.connect(lfoAmp);
    lfoAmp.connect(waveGain.gain);

    src.connect(filter);
    filter.connect(waveGain);
    waveGain.connect(masterGain);
    src.start();
    lfo.start();
    sources.push(src, lfo);
  } else {
    // Soft warm harmonic pad (C3, G3, E4, B4)
    const freqs = [130.81, 196.0, 261.63, 329.63];
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass";
    filter.frequency.value = 620;
    filter.Q.value = 0.8;
    filter.connect(masterGain);

    freqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? "sine" : "triangle";
      osc.frequency.value = f;
      osc.detune.value = (idx - 1.5) * 4;
      const g = ctx.createGain();
      g.gain.value = idx < 2 ? 0.16 : 0.08;
      osc.connect(g);
      g.connect(filter);
      osc.start();
      sources.push(osc);
    });
  }

  activeSound = { ctx, gain: masterGain, sources, timers };
  currentSoundId = soundId;
  return true;
}

export function playBreathingChime(phase: "inhale" | "hold" | "exhale"): void {
  if (typeof window === "undefined") return;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext })
      .webkitAudioContext;
  if (!AudioCtx) return;

  try {
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.value =
      phase === "inhale" ? 432 : phase === "hold" ? 528 : 349.23;

    gain.gain.setValueAtTime(0.0001, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.08, ctx.currentTime + 0.08);
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.9);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.95);
    window.setTimeout(() => {
      void ctx.close();
    }, 1100);
  } catch {
    // ignore audio block errors
  }
}
