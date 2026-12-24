let audioCtx: AudioContext | null = null;
let isSoundEnabled = true;

export function setSoundEnabled(enabled: boolean): void {
  isSoundEnabled = enabled;
}

export function getSharedAudioContext(force = false): AudioContext | null {
  if ((!isSoundEnabled && !force) || typeof window === 'undefined') return null;
  if (!audioCtx) {
    const AudioContextClass =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return null;
    audioCtx = new AudioContextClass();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function getCtx(): AudioContext | null {
  return getSharedAudioContext(false);
}

export function playTone(
  frequency: number,
  duration = 0.09,
  type: OscillatorType = 'sine',
  volume = 0.08,
  slideTo?: number,
): void {
  const ctx = getCtx();
  if (!ctx) return;

  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(frequency, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(volume, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.03);
  } catch {
    // Ignore audio context edge errors on locked browsers
  }
}

function scheduleNote(
  ctx: AudioContext,
  freq: number,
  startOffset: number,
  duration: number,
  type: OscillatorType,
  volume: number,
  slideTo?: number,
  vibrato = false,
): void {
  const start = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slideTo !== undefined) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(40, slideTo), start + duration);
  }

  if (vibrato) {
    const lfo = ctx.createOscillator();
    const lfoGain = ctx.createGain();
    lfo.frequency.setValueAtTime(6.2, start);
    lfoGain.gain.setValueAtTime(7.5, start);
    lfo.connect(lfoGain);
    lfoGain.connect(osc.frequency);
    lfo.start(start);
    lfo.stop(start + duration + 0.04);
  }

  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.02);
  gain.gain.setValueAtTime(volume * 0.85, start + Math.max(0.02, duration * 0.72));
  gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(start);
  osc.stop(start + duration + 0.04);
}

/**
 * Celebratory "Hurray!" victory fanfare melody with layered major chord flourish
 */
function playHurrayWin(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    // Upbeat brassy melody: C5 -> E5 -> G5 -> C6! (Hur-ray! We won!)
    scheduleNote(ctx, 523.25, 0.0, 0.13, 'triangle', 0.12);
    scheduleNote(ctx, 659.25, 0.12, 0.13, 'triangle', 0.12);
    scheduleNote(ctx, 783.99, 0.24, 0.13, 'triangle', 0.13);
    scheduleNote(ctx, 1046.5, 0.38, 0.42, 'triangle', 0.14);

    // Harmony backing notes for celebratory chord
    scheduleNote(ctx, 523.25, 0.38, 0.42, 'sine', 0.08);
    scheduleNote(ctx, 659.25, 0.38, 0.42, 'sine', 0.08);
    scheduleNote(ctx, 783.99, 0.38, 0.42, 'sine', 0.08);

    // Second joyful cheer cadence ("Hip hip hurray!")
    scheduleNote(ctx, 783.99, 0.82, 0.1, 'triangle', 0.1);
    scheduleNote(ctx, 1046.5, 0.94, 0.12, 'triangle', 0.12);
    scheduleNote(ctx, 1318.5, 1.08, 0.48, 'triangle', 0.13, undefined, true);
    scheduleNote(ctx, 783.99, 1.08, 0.48, 'sine', 0.07);
    scheduleNote(ctx, 1046.5, 1.08, 0.48, 'sine', 0.07);

    // Sparkly cheer bell accents
    scheduleNote(ctx, 1567.98, 1.16, 0.18, 'sine', 0.06);
    scheduleNote(ctx, 2093.0, 1.28, 0.25, 'sine', 0.05);
  } catch {
    // Ignore audio context edge errors
  }
}

/**
 * Expressive sad / crying "wah-wah-waaaah" downward trombone melody
 */
function playSadCryLoss(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    // Classic sad crying trombone + quivering vibratosob
    scheduleNote(ctx, 311.13, 0.0, 0.28, 'sawtooth', 0.065, 293.66); // D#4 -> D4
    scheduleNote(ctx, 293.66, 0.32, 0.28, 'sawtooth', 0.065, 277.18); // D4 -> C#4
    scheduleNote(ctx, 277.18, 0.64, 0.3, 'sawtooth', 0.065, 261.63); // C#4 -> C4
    // Long trembling cry ("waaaaaaah...")
    scheduleNote(ctx, 261.63, 0.98, 0.78, 'sawtooth', 0.07, 220.0, true);
    // Soft sad weeping overtone
    scheduleNote(ctx, 523.25, 0.0, 0.26, 'triangle', 0.04, 493.88);
    scheduleNote(ctx, 493.88, 0.32, 0.26, 'triangle', 0.04, 466.16);
    scheduleNote(ctx, 466.16, 0.64, 0.28, 'triangle', 0.04, 440.0);
    scheduleNote(ctx, 440.0, 0.98, 0.78, 'triangle', 0.045, 349.23, true);
  } catch {
    // Ignore audio context edge errors
  }
}

export const soundFx = {
  tap: () => playTone(520, 0.055, 'triangle', 0.055, 640),
  jump: () => playTone(260, 0.14, 'triangle', 0.07, 560),
  coin: () => {
    playTone(880, 0.07, 'sine', 0.07);
    setTimeout(() => playTone(1174, 0.11, 'sine', 0.06), 55);
  },
  merge: () => playTone(380, 0.1, 'triangle', 0.07, 620),
  move: () => playTone(300, 0.07, 'sine', 0.06, 230),
  capture: () => {
    playTone(220, 0.12, 'sawtooth', 0.06, 120);
    setTimeout(() => playTone(150, 0.15, 'triangle', 0.07, 90), 60);
  },
  bomb: () => playTone(150, 0.25, 'sawtooth', 0.09, 45),
  shoot: () => playTone(460, 0.055, 'sawtooth', 0.055, 110),
  reload: () => {
    playTone(280, 0.06, 'square', 0.035, 340);
    setTimeout(() => playTone(420, 0.06, 'square', 0.035, 520), 110);
  },
  win: playHurrayWin,
  hurray: playHurrayWin,
  gameOver: playSadCryLoss,
  sadCry: playSadCryLoss,
};

export function triggerHaptic(pattern: number | number[] = 12): void {
  if (!isSoundEnabled) return;
  if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(pattern);
    } catch {
      // Vibration blocked or unsupported
    }
  }
}
