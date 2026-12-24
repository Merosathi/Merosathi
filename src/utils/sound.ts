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

export function speakCongratulations(message = 'Congratulations! You won!'): void {
  if (!isSoundEnabled || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(message);
    utter.lang = 'en-US';
    utter.rate = 0.96;
    utter.pitch = 1.12;
    utter.volume = 1;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => /en[-_](US|GB)/i.test(v.lang) && /natural|google|samantha|aria|zira/i.test(v.name)) ||
      voices.find((v) => /en[-_]/i.test(v.lang));
    if (preferred) {
      utter.voice = preferred;
    }

    window.speechSynthesis.speak(utter);
  } catch {
    // Ignore speech synthesis errors on restricted browsers
  }
}

/**
 * Celebratory "Congratulations!" victory fanfare melody + joyful spoken cheer
 */
function playHurrayWin(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    // Grand upbeat brassy fanfare: C5 -> E5 -> G5 -> C6!
    scheduleNote(ctx, 523.25, 0.0, 0.12, 'triangle', 0.14);
    scheduleNote(ctx, 659.25, 0.11, 0.12, 'triangle', 0.14);
    scheduleNote(ctx, 783.99, 0.22, 0.12, 'triangle', 0.15);
    scheduleNote(ctx, 1046.5, 0.34, 0.48, 'triangle', 0.16, undefined, true);

    // Warm layered triumph chord
    scheduleNote(ctx, 523.25, 0.34, 0.5, 'sine', 0.09);
    scheduleNote(ctx, 659.25, 0.34, 0.5, 'sine', 0.09);
    scheduleNote(ctx, 783.99, 0.34, 0.5, 'sine', 0.09);

    // Joyful ascending finale cheer
    scheduleNote(ctx, 783.99, 0.84, 0.11, 'triangle', 0.12);
    scheduleNote(ctx, 987.77, 0.95, 0.11, 'triangle', 0.13);
    scheduleNote(ctx, 1046.5, 1.06, 0.12, 'triangle', 0.14);
    scheduleNote(ctx, 1318.5, 1.19, 0.55, 'triangle', 0.15, undefined, true);
    scheduleNote(ctx, 783.99, 1.19, 0.55, 'sine', 0.08);
    scheduleNote(ctx, 1046.5, 1.19, 0.55, 'sine', 0.08);

    // Shimmering celebration bells
    scheduleNote(ctx, 1567.98, 1.24, 0.22, 'sine', 0.07);
    scheduleNote(ctx, 2093.0, 1.38, 0.32, 'sine', 0.06);
  } catch {
    // Ignore audio context edge errors
  }

  // Cheerful spoken "Congratulations!" right as the fanfare peaks
  window.setTimeout(() => {
    speakCongratulations('Congratulations! Hurray, you won!');
  }, 420);
}

/**
 * Satisfying crisp board-game wooden token hop/clack sound
 */
function playTokenMove(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    // Warm wooden "tock" resonance
    scheduleNote(ctx, 290, 0.0, 0.065, 'triangle', 0.14, 175);
    // Crisp marble snap / hop bounce
    scheduleNote(ctx, 560, 0.015, 0.085, 'sine', 0.1, 860);
    // Subtle sparkling chime landing
    scheduleNote(ctx, 980, 0.075, 0.09, 'triangle', 0.065, 1180);
  } catch {
    // Ignore audio context edge errors
  }
}

/**
 * Tactile multi-tick wooden dice rattle
 */
function playDiceRoll(): void {
  const ctx = getCtx();
  if (!ctx) return;
  try {
    const offsets = [0, 0.065, 0.135, 0.21, 0.29];
    offsets.forEach((off, i) => {
      const pitch = 360 + (i % 2 === 0 ? 110 : -40) + Math.random() * 90;
      scheduleNote(ctx, pitch, off, 0.045, 'triangle', 0.09, pitch * 0.55);
    });
    // Final crisp dice settle pop
    scheduleNote(ctx, 640, 0.36, 0.08, 'sine', 0.11, 480);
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
    playTone(880, 0.07, 'sine', 0.08);
    setTimeout(() => playTone(1174, 0.12, 'sine', 0.07), 55);
  },
  merge: () => playTone(380, 0.1, 'triangle', 0.07, 620),
  move: playTokenMove,
  tokenMove: playTokenMove,
  diceRoll: playDiceRoll,
  capture: () => {
    const ctx = getCtx();
    if (!ctx) return;
    try {
      scheduleNote(ctx, 320, 0, 0.11, 'sawtooth', 0.08, 120);
      scheduleNote(ctx, 180, 0.05, 0.16, 'triangle', 0.11, 75);
      scheduleNote(ctx, 740, 0.12, 0.14, 'sine', 0.08, 1040);
    } catch {
      // ignore
    }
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
