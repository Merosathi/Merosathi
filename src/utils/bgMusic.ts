import type { GameId, MusicTrackId } from '../types/game';
import { getSharedAudioContext } from './sound';

export interface MusicTrackMeta {
  id: MusicTrackId;
  titleNe: string;
  titleEn: string;
  bpm: number;
}

export const MUSIC_TRACKS: MusicTrackMeta[] = [
  {
    id: 'himal_pulse',
    titleNe: 'हिमालय बिट',
    titleEn: 'Himal Pulse',
    bpm: 124,
  },
  {
    id: 'tihar_fest',
    titleNe: 'तिहार मादल',
    titleEn: 'Tihar Madal',
    bpm: 112,
  },
  {
    id: 'pahadi_folk',
    titleNe: 'पहाडी बाँसुरी',
    titleEn: 'Pahadi Flute',
    bpm: 94,
  },
  {
    id: 'card_lounge',
    titleNe: 'तास लाउञ्ज',
    titleEn: 'Card Lounge',
    bpm: 90,
  },
  {
    id: 'zen_focus',
    titleNe: 'ध्यान धुन',
    titleEn: 'Calm Focus',
    bpm: 84,
  },
];

export const TRACK_META_MAP: Record<MusicTrackId, MusicTrackMeta> = {
  himal_pulse: MUSIC_TRACKS[0],
  tihar_fest: MUSIC_TRACKS[1],
  pahadi_folk: MUSIC_TRACKS[2],
  card_lounge: MUSIC_TRACKS[3],
  zen_focus: MUSIC_TRACKS[4],
};

export function getDefaultTrackForGame(gameId: GameId): MusicTrackId {
  switch (gameId) {
    case 'kathmandu-ride':
    case 'himal-royale':
    case 'car-racing':
      return 'himal_pulse';
    case 'mithai-match':
    case 'dandi-biyo':
      return 'tihar_fest';
    case 'bagh-chal':
    case 'ludo':
    case 'everest-climb':
      return 'pahadi_folk';
    case 'swastika-piano':
    case 'iq-test':
      return 'zen_focus';
    case 'call-break':
    case 'teen-patti':
    case 'marriage':
    case 'satra':
    case 'jutpatti':
    default:
      return 'card_lounge';
  }
}

// MIDI note helper (A4 = 69 = 440Hz)
function m2f(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

const LOOKAHEAD_MS = 28;
const SCHEDULE_AHEAD_SEC = 0.16;

// Reusable noise buffer for crisp hats, snares, and madal slaps
let noiseBuffer: AudioBuffer | null = null;
function getNoiseBuffer(ctx: AudioContext): AudioBuffer {
  if (noiseBuffer && noiseBuffer.sampleRate === ctx.sampleRate) {
    return noiseBuffer;
  }
  const length = Math.floor(ctx.sampleRate * 0.6);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buffer;
  return buffer;
}

class ProceduralBgMusicEngine {
  private timerId: number | null = null;
  private currentTrack: MusicTrackId | null = null;
  private desiredTrack: MusicTrackId | null = null;
  private isPlaying = false;
  private isHidden = false;
  private nextStepTime = 0;
  private stepIndex = 0;

  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private boundCtx: AudioContext | null = null;
  private targetVolume = 0.3;

  private ensureBus(ctx: AudioContext): AudioNode {
    if (this.boundCtx !== ctx || !this.masterGain || !this.compressor) {
      this.boundCtx = ctx;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -16;
      comp.knee.value = 18;
      comp.ratio.value = 3.5;
      comp.attack.value = 0.01;
      comp.release.value = 0.18;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.0001, ctx.currentTime);

      comp.connect(gain);
      gain.connect(ctx.destination);
      this.compressor = comp;
      this.masterGain = gain;
    }
    return this.compressor;
  }

  public unlock(): void {
    if (!this.desiredTrack || this.isHidden) return;
    const ctx = getSharedAudioContext(true);
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }
    if (!this.isPlaying) {
      this.startInternal(this.desiredTrack);
    }
  }

  public setVisibilityHidden(hidden: boolean): void {
    this.isHidden = hidden;
    if (hidden) {
      this.fadeOutAndPause();
    } else if (this.desiredTrack) {
      this.startInternal(this.desiredTrack);
    }
  }

  public setTrack(track: MusicTrackId | null): void {
    this.desiredTrack = track;
    if (!track) {
      this.stop();
      return;
    }
    if (this.isHidden) return;
    if (this.currentTrack === track && this.isPlaying) {
      // Ensure gain is up if it was paused
      if (this.boundCtx && this.masterGain) {
        const now = this.boundCtx.currentTime;
        this.masterGain.gain.cancelScheduledValues(now);
        this.masterGain.gain.setTargetAtTime(this.targetVolume, now, 0.18);
      }
      return;
    }
    this.startInternal(track);
  }

  private startInternal(track: MusicTrackId): void {
    const ctx = getSharedAudioContext(true);
    if (!ctx) return;

    this.ensureBus(ctx);
    const switching = this.currentTrack !== track;
    this.currentTrack = track;
    this.isPlaying = true;

    if (switching) {
      this.stepIndex = 0;
    }
    this.nextStepTime = ctx.currentTime + 0.06;

    if (this.masterGain) {
      const now = ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.linearRampToValueAtTime(this.targetVolume, now + 0.45);
    }

    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
    }
    this.timerId = window.setInterval(() => this.schedulerTick(), LOOKAHEAD_MS);
  }

  private fadeOutAndPause(): void {
    if (this.timerId !== null) {
      window.clearInterval(this.timerId);
      this.timerId = null;
    }
    this.isPlaying = false;
    if (this.boundCtx && this.masterGain) {
      const now = this.boundCtx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setValueAtTime(Math.max(0.0001, this.masterGain.gain.value), now);
      this.masterGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.25);
    }
  }

  public stop(): void {
    this.desiredTrack = null;
    this.currentTrack = null;
    this.fadeOutAndPause();
  }

  private schedulerTick(): void {
    if (!this.isPlaying || !this.currentTrack || this.isHidden) return;
    const ctx = this.boundCtx;
    if (!ctx || ctx.state !== 'running') return;

    const meta = TRACK_META_MAP[this.currentTrack];
    // 16th-note step duration
    const stepDur = 60 / meta.bpm / 4;

    // Catch up cleanly if tab lagged
    if (this.nextStepTime < ctx.currentTime - 0.12) {
      this.nextStepTime = ctx.currentTime + 0.04;
    }

    const out = this.ensureBus(ctx);
    while (this.nextStepTime < ctx.currentTime + SCHEDULE_AHEAD_SEC) {
      this.scheduleStep(ctx, out, this.currentTrack, this.stepIndex, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
      this.stepIndex = (this.stepIndex + 1) % 64; // 4-bar looping phrase
    }
  }

  // ---- Synthesized Instruments ----

  private kick(ctx: AudioContext, out: AudioNode, t: number, vol = 0.42, startHz = 148, endHz = 44): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startHz, t);
    osc.frequency.exponentialRampToValueAtTime(endHz, t + 0.11);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.26);

    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.28);
  }

  private snare(ctx: AudioContext, out: AudioNode, t: number, vol = 0.16, tone = 1900): void {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(tone, t);
    filter.Q.setValueAtTime(1.1, t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);

    src.connect(filter);
    filter.connect(g);
    g.connect(out);
    src.start(t);
    src.stop(t + 0.15);
  }

  private hat(ctx: AudioContext, out: AudioNode, t: number, vol = 0.055, open = false): void {
    const src = ctx.createBufferSource();
    src.buffer = getNoiseBuffer(ctx);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.setValueAtTime(7800, t);

    const dur = open ? 0.14 : 0.045;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.002);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    src.connect(hp);
    hp.connect(g);
    g.connect(out);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  /** Nepali Madal bass ("Dhing" — resonant warm left-head boom) */
  private madalDhing(ctx: AudioContext, out: AudioNode, t: number, vol = 0.34, pitch = 104): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(pitch * 1.48, t);
    osc.frequency.exponentialRampToValueAtTime(pitch, t + 0.045);
    osc.frequency.exponentialRampToValueAtTime(pitch * 0.88, t + 0.28);

    const ov = ctx.createOscillator();
    const ovG = ctx.createGain();
    ov.type = 'triangle';
    ov.frequency.setValueAtTime(pitch * 2.02, t);
    ov.frequency.exponentialRampToValueAtTime(pitch * 1.85, t + 0.09);
    ovG.gain.setValueAtTime(vol * 0.22, t);
    ovG.gain.exponentialRampToValueAtTime(0.0001, t + 0.11);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.007);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.3);

    osc.connect(g);
    ov.connect(ovG);
    ovG.connect(out);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.33);
    ov.start(t);
    ov.stop(t + 0.13);
  }

  /** Nepali Madal treble ("Tang / Na" — crisp melodic right-head slap) */
  private madalTang(ctx: AudioContext, out: AudioNode, t: number, vol = 0.18, pitch = 295): void {
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(pitch * 1.15, t);
    osc.frequency.exponentialRampToValueAtTime(pitch, t + 0.02);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.003);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.13);

    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.15);

    // Subtle skin slap transient
    this.snare(ctx, out, t, vol * 0.32, 3200);
  }

  /** Warm bassline tone */
  private bass(
    ctx: AudioContext,
    out: AudioNode,
    t: number,
    midi: number,
    dur: number,
    vol = 0.22,
    type: OscillatorType = 'triangle',
    cutoff = 420,
  ): void {
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(m2f(midi), t);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoff * 1.7, t);
    lp.frequency.exponentialRampToValueAtTime(cutoff, t + Math.min(dur, 0.15));
    lp.Q.value = 1.2;

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.012);
    g.gain.setValueAtTime(vol * 0.8, t + Math.max(0.02, dur * 0.6));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(lp);
    lp.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  /** Plucked marimba / kalimba / chime note */
  private pluck(
    ctx: AudioContext,
    out: AudioNode,
    t: number,
    midi: number,
    dur: number,
    vol = 0.13,
    bright = 2400,
    wave: OscillatorType = 'triangle',
  ): void {
    const osc = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();
    osc.type = wave;
    osc.frequency.setValueAtTime(m2f(midi), t);

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(bright, t);
    lp.frequency.exponentialRampToValueAtTime(Math.max(480, bright * 0.4), t + dur);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(lp);
    lp.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.03);
  }

  /** Expressive Bansuri-style Nepali bamboo flute */
  private bansuri(
    ctx: AudioContext,
    out: AudioNode,
    t: number,
    midi: number,
    dur: number,
    vol = 0.15,
  ): void {
    const freq = m2f(midi);
    const osc = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const lp = ctx.createBiquadFilter();
    const g = ctx.createGain();

    osc.type = 'sine';
    osc2.type = 'triangle';
    osc.frequency.setValueAtTime(freq, t);
    osc2.frequency.setValueAtTime(freq, t);

    // Gentle breathy vibrato entering slightly after attack
    const lfo = ctx.createOscillator();
    const lfoG = ctx.createGain();
    lfo.frequency.setValueAtTime(5.1, t);
    lfoG.gain.setValueAtTime(0.0001, t);
    lfoG.gain.linearRampToValueAtTime(freq * 0.011, t + Math.min(0.18, dur * 0.45));
    lfo.connect(lfoG);
    lfoG.connect(osc.frequency);
    lfoG.connect(osc2.frequency);

    const mix2 = ctx.createGain();
    mix2.gain.value = 0.22;

    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1900, t);

    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.065);
    g.gain.setValueAtTime(vol * 0.88, t + Math.max(0.08, dur * 0.72));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    osc.connect(lp);
    osc2.connect(mix2);
    mix2.connect(lp);
    lp.connect(g);
    g.connect(out);

    lfo.start(t);
    osc.start(t);
    osc2.start(t);
    lfo.stop(t + dur + 0.04);
    osc.stop(t + dur + 0.04);
    osc2.stop(t + dur + 0.04);
  }

  /** Warm lush chord pad */
  private padChord(
    ctx: AudioContext,
    out: AudioNode,
    t: number,
    midis: number[],
    dur: number,
    vol = 0.055,
    cutoff = 1150,
  ): void {
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(cutoff, t);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(vol, t + Math.min(0.32, dur * 0.25));
    g.gain.setValueAtTime(vol * 0.85, t + Math.max(0.35, dur * 0.72));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    lp.connect(g);
    g.connect(out);

    midis.forEach((m, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(m2f(m), t);
      osc.detune.setValueAtTime((idx - 1) * 4.5, t);
      osc.connect(lp);
      osc.start(t);
      osc.stop(t + dur + 0.04);
    });
  }

  /** Soft lead synth with rhythmic echo repeat */
  private leadEcho(
    ctx: AudioContext,
    out: AudioNode,
    t: number,
    midi: number,
    dur: number,
    stepDur: number,
    vol = 0.11,
  ): void {
    this.pluck(ctx, out, t, midi, dur, vol, 2600, 'sawtooth');
    this.pluck(ctx, out, t + stepDur * 3, midi, dur * 0.9, vol * 0.34, 1600, 'triangle');
  }

  // ---- 5 Distinct Soundtrack Arrangements ----

  private scheduleStep(
    ctx: AudioContext,
    out: AudioNode,
    track: MusicTrackId,
    step: number,
    t: number,
    sd: number,
  ): void {
    const bar = Math.floor(step / 16);
    const s = step % 16;

    if (track === 'himal_pulse') {
      // Energetic Himalayan Battle/Race Groove (D minor pentatonic, 124 BPM)
      const kickHits = [0, 6, 8, 14];
      const snareHits = [4, 12];
      if (kickHits.includes(s)) this.kick(ctx, out, t, s === 0 ? 0.44 : 0.34, 155, 42);
      if (snareHits.includes(s)) this.snare(ctx, out, t, 0.15, 2100);
      if (s % 2 === 0) this.hat(ctx, out, t, s % 4 === 2 ? 0.068 : 0.036, s === 10);
      else if (s === 15) this.hat(ctx, out, t, 0.042, false);

      // Driving bass progression: Dm -> Bb -> C -> Am
      const bassRoots = [38, 34, 36, 33];
      const root = bassRoots[bar];
      if ([0, 3, 6, 8, 10, 12, 14].includes(s)) {
        const oct = s === 6 || s === 14 ? 12 : 0;
        this.bass(ctx, out, t, root + oct, sd * 1.75, 0.22, 'sawtooth', 520);
      }

      // Heroic atmospheric pad per bar
      const pads: number[][] = [
        [50, 53, 57, 62],
        [46, 50, 53, 58],
        [48, 52, 55, 60],
        [45, 48, 52, 57],
      ];
      if (s === 0) this.padChord(ctx, out, t, pads[bar], sd * 16.5, 0.048, 1100);

      // Soaring D-minor heroic hook
      const melody: Record<number, Array<[number, number]>> = {
        0: [[0, 62], [3, 65], [6, 69], [8, 67], [12, 65]],
        1: [[0, 62], [4, 65], [6, 67], [8, 70], [12, 69]],
        2: [[0, 72], [3, 69], [6, 67], [8, 65], [12, 67]],
        3: [[0, 69], [4, 67], [8, 65], [12, 62], [14, 64]],
      };
      const hit = melody[bar]?.find(([idx]) => idx === s);
      if (hit) this.leadEcho(ctx, out, t, hit[1], sd * 2.8, sd, 0.088);
      return;
    }

    if (track === 'tihar_fest') {
      // Joyful Tihar Festive Madal Groove (D major pentatonic, 112 BPM)
      // Classic Nepali Jhyaure/Festive-inspired 16-step madal feel
      if (s === 0 || s === 8) this.madalDhing(ctx, out, t, 0.36, 108);
      if (s === 6 || s === 14) this.madalDhing(ctx, out, t, 0.24, 122);
      if (s === 3 || s === 11) this.madalTang(ctx, out, t, 0.16, 305);
      if (s === 4 || s === 12) this.madalTang(ctx, out, t, 0.2, 330);
      if (s === 15 && bar % 2 === 1) this.madalTang(ctx, out, t, 0.15, 360);
      if (s % 2 === 0) this.hat(ctx, out, t, s % 4 === 2 ? 0.048 : 0.025, false);

      // Bouncy festive bass: D -> G -> A -> D
      const bassRoots = [38, 43, 45, 38];
      const root = bassRoots[bar];
      if (s === 0 || s === 8) this.bass(ctx, out, t, root, sd * 2.8, 0.22, 'triangle', 460);
      if (s === 6 || s === 14) this.bass(ctx, out, t, root + 7, sd * 1.6, 0.17, 'triangle', 500);

      // Sparkling marigold/diyo chords
      const chords: number[][] = [
        [62, 66, 69],
        [62, 67, 71],
        [64, 69, 73],
        [62, 66, 69],
      ];
      if (s === 0) this.padChord(ctx, out, t, chords[bar], sd * 15, 0.042, 1300);

      // Catchy cheerful marimba melody
      const melody: Record<number, Array<[number, number]>> = {
        0: [[0, 74], [2, 76], [4, 78], [6, 81], [8, 78], [10, 76], [12, 74], [14, 69]],
        1: [[0, 71], [2, 74], [4, 79], [8, 78], [10, 74], [12, 71], [14, 74]],
        2: [[0, 76], [2, 78], [4, 81], [6, 83], [8, 81], [10, 78], [12, 76], [14, 73]],
        3: [[0, 74], [4, 78], [6, 81], [8, 86], [12, 81], [14, 78]],
      };
      const hit = melody[bar]?.find(([idx]) => idx === s);
      if (hit) this.pluck(ctx, out, t, hit[1], sd * 2.4, 0.135, 3200, 'triangle');

      // Festive bell sparkle on phrase turnaround
      if (s === 0 || (bar === 3 && s === 8)) {
        this.pluck(ctx, out, t, bar === 3 ? 86 : 81, sd * 4.5, 0.055, 4200, 'sine');
      }
      return;
    }

    if (track === 'pahadi_folk') {
      // Soulful Nepali Mountain Bansuri + Madal + Tanpura Drone (94 BPM)
      // Gentle drone every 2 bars on D2 + A2
      if (s === 0 && bar % 2 === 0) {
        this.padChord(ctx, out, t, [38, 45, 50], sd * 32.5, 0.052, 620);
      }
      // Soft rolling madal accompaniment
      if (s === 0) this.madalDhing(ctx, out, t, 0.28, 98);
      if (s === 8) this.madalDhing(ctx, out, t, 0.2, 108);
      if (s === 4 || s === 12) this.madalTang(ctx, out, t, 0.13, 285);
      if (s === 10 || s === 14) this.madalTang(ctx, out, t, 0.085, 310);

      // Lyrical Pahadi-inspired Bansuri flute melody
      const flute: Record<number, Array<[number, number, number]>> = {
        // [step, midi, durationInSteps]
        0: [[0, 69, 4], [4, 71, 2], [6, 74, 6], [12, 71, 4]],
        1: [[0, 69, 4], [4, 66, 4], [8, 64, 4], [12, 66, 4]],
        2: [[0, 69, 3], [3, 71, 3], [6, 74, 4], [10, 76, 3], [13, 74, 3]],
        3: [[0, 71, 4], [4, 69, 4], [8, 66, 4], [12, 62, 4]],
      };
      const note = flute[bar]?.find(([idx]) => idx === s);
      if (note) {
        this.bansuri(ctx, out, t, note[1], sd * (note[2] + 0.35), 0.16);
      }

      // Delicate sarangi/harp plucked counter-notes
      if (s === 2 || s === 10) {
        const arp = [62, 66, 69, 74];
        const m = arp[(bar + (s === 10 ? 1 : 0)) % arp.length];
        this.pluck(ctx, out, t, m, sd * 3.5, 0.055, 1900, 'sine');
      }
      return;
    }

    if (track === 'card_lounge') {
      // Smooth Golden-Hour Card Table Groove (Dm9 -> G13 -> Cmaj9 -> A7, 90 BPM)
      const chords: number[][] = [
        [53, 57, 60, 64], // Dm9 upper
        [53, 59, 62, 64], // G13
        [52, 55, 59, 62], // Cmaj9
        [52, 55, 58, 61], // A7b9-ish warm tension
      ];
      const bassLines: Array<Array<[number, number]>> = [
        [[0, 38], [6, 45], [10, 41], [14, 43]],
        [[0, 43], [6, 47], [10, 45], [14, 41]],
        [[0, 36], [6, 43], [10, 40], [14, 38]],
        [[0, 33], [6, 40], [10, 37], [14, 36]],
      ];

      // Gentle brushed pocket
      if (s === 0 || s === 10) this.kick(ctx, out, t, 0.24, 118, 46);
      if (s === 4 || s === 12) this.snare(ctx, out, t, 0.065, 1750);
      if (s % 2 === 0) this.hat(ctx, out, t, s % 4 === 2 ? 0.036 : 0.018, false);

      // Warm electric piano comping chords
      if (s === 0 || s === 11) {
        this.padChord(ctx, out, t, chords[bar], sd * (s === 0 ? 9.5 : 5.2), s === 0 ? 0.062 : 0.044, 1280);
      }
      // Walking warm bass
      const bNote = bassLines[bar].find(([idx]) => idx === s);
      if (bNote) this.bass(ctx, out, t, bNote[1], sd * 3.8, 0.2, 'sine', 340);

      // Sparse tasteful lounge bell motif
      const bell: Record<number, Array<[number, number]>> = {
        0: [[4, 72], [8, 76]],
        1: [[6, 74], [14, 71]],
        2: [[4, 71], [10, 74]],
        3: [[6, 73], [12, 69]],
      };
      const hit = bell[bar]?.find(([idx]) => idx === s);
      if (hit) this.pluck(ctx, out, t, hit[1], sd * 4.5, 0.065, 2200, 'sine');
      return;
    }

    // zen_focus — Calm, bright, inspiring puzzle music (84 BPM)
    const chords: number[][] = [
      [48, 55, 59, 64], // Cmaj7
      [45, 52, 55, 60], // Am7
      [41, 48, 52, 57], // Fmaj7
      [43, 50, 55, 59], // G6
    ];
    if (s === 0) this.padChord(ctx, out, t, chords[bar], sd * 16.2, 0.06, 980);
    if (s === 0 || s === 8) this.kick(ctx, out, t, 0.14, 96, 48);

    const arps: number[][] = [
      [64, 67, 71, 76, 71, 67, 64, 67],
      [60, 64, 67, 72, 67, 64, 60, 64],
      [57, 60, 64, 69, 64, 60, 57, 60],
      [59, 62, 67, 71, 67, 62, 59, 62],
    ];
    if (s % 2 === 0) {
      const m = arps[bar][(s / 2) % 8];
      this.pluck(ctx, out, t, m, sd * 3.8, 0.072, 2100, 'sine');
    }
  }
}

export const bgMusic = new ProceduralBgMusicEngine();
