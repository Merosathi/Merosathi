import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Circle,
  Music2,
  Play,
  RotateCcw,
  Square,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { getSharedAudioContext, soundFx, triggerHaptic } from '../../utils/sound';

interface SwastikaPianoGameProps {
  bestScore: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (
    score: number,
    xp: number,
    labelNe: string,
    labelEn: string,
    didWin: boolean,
  ) => void;
}

type VoiceId = 'grand' | 'electric' | 'bansuri' | 'xylophone';
type LabelMode = 'abc' | 'sargam' | 'none';
type OctaveSpan = 1 | 2;

interface KeyDef {
  midi: number;
  noteName: string; // e.g. 'C', 'C#'
  sargam: string; // Nepali sargam relative to C
  isBlack: boolean;
  octave: number;
  color: string;
  kbd?: string;
}

interface SongStep {
  midi: number;
  durationMs: number;
}

interface PianoSong {
  id: string;
  titleEn: string;
  titleNe: string;
  difficultyEn: string;
  difficultyNe: string;
  tempoNote: string;
  steps: SongStep[];
}

interface RecordedNote {
  midi: number;
  offsetMs: number;
  durationMs: number;
}

interface ActiveVoice {
  stop: () => void;
}

interface FloatingPulse {
  id: number;
  noteLabel: string;
  color: string;
  leftPct: number;
}

const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SARGAM_NAMES = ['सा', 'रे♭', 'रे', 'ग♭', 'ग', 'म', 'म#', 'प', 'ध♭', 'ध', 'नि♭', 'नि'];
const NOTE_COLORS: Record<number, string> = {
  0: '#E11D48', // C / Sa - crimson
  1: '#9F1239',
  2: '#EA580C', // D / Re - tangerine
  3: '#C2410C',
  4: '#CA8A04', // E / Ga - marigold
  5: '#059669', // F / Ma - emerald
  6: '#047857',
  7: '#0D9488', // G / Pa - teal
  8: '#0F766E',
  9: '#2563EB', // A / Dha - royal blue
  10: '#1D4ED8',
  11: '#7C3AED', // B / Ni - violet
};

const KBD_ORDER = [
  'a', 'w', 's', 'e', 'd', 'f', 't', 'g', 'y', 'h', 'u', 'j',
  'k', 'o', 'l', 'p', ';', "'",
];

function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

// MIDI note shortcuts for readable song scores: C4 = 60
const N = {
  G3: 55, A3: 57, B3: 59,
  C4: 60, D4: 62, E4: 64, F4: 65, G4: 67, A4: 69, B4: 71,
  C5: 72, D5: 74, E5: 76, F5: 77, G5: 79,
};

const SONGS: PianoSong[] = [
  {
    id: 'sa-re-ga-ma',
    titleEn: 'Sa Re Ga Ma',
    titleNe: 'सा रे ग म अभ्यास',
    difficultyEn: 'Easy',
    difficultyNe: 'सजिलो',
    tempoNote: '1 Octave',
    steps: [
      { midi: N.C4, durationMs: 360 }, { midi: N.D4, durationMs: 360 },
      { midi: N.E4, durationMs: 360 }, { midi: N.F4, durationMs: 360 },
      { midi: N.G4, durationMs: 360 }, { midi: N.A4, durationMs: 360 },
      { midi: N.B4, durationMs: 360 }, { midi: N.C5, durationMs: 620 },
      { midi: N.C5, durationMs: 360 }, { midi: N.B4, durationMs: 360 },
      { midi: N.A4, durationMs: 360 }, { midi: N.G4, durationMs: 360 },
      { midi: N.F4, durationMs: 360 }, { midi: N.E4, durationMs: 360 },
      { midi: N.D4, durationMs: 360 }, { midi: N.C4, durationMs: 700 },
    ],
  },
  {
    id: 'twinkle',
    titleEn: 'Twinkle Star',
    titleNe: 'ट्विंकल स्टार',
    difficultyEn: 'Easy',
    difficultyNe: 'सजिलो',
    tempoNote: 'Classic',
    steps: [
      { midi: N.C4, durationMs: 360 }, { midi: N.C4, durationMs: 360 },
      { midi: N.G4, durationMs: 360 }, { midi: N.G4, durationMs: 360 },
      { midi: N.A4, durationMs: 360 }, { midi: N.A4, durationMs: 360 },
      { midi: N.G4, durationMs: 640 },
      { midi: N.F4, durationMs: 360 }, { midi: N.F4, durationMs: 360 },
      { midi: N.E4, durationMs: 360 }, { midi: N.E4, durationMs: 360 },
      { midi: N.D4, durationMs: 360 }, { midi: N.D4, durationMs: 360 },
      { midi: N.C4, durationMs: 680 },
    ],
  },
  {
    id: 'resham-firiri',
    titleEn: 'Resham Firiri',
    titleNe: 'रेशम फिरिरी',
    difficultyEn: 'Nepali Folk',
    difficultyNe: 'नेपाली लोक',
    tempoNote: 'Melody',
    steps: [
      { midi: N.E4, durationMs: 320 }, { midi: N.G4, durationMs: 320 },
      { midi: N.A4, durationMs: 340 }, { midi: N.A4, durationMs: 340 },
      { midi: N.G4, durationMs: 340 }, { midi: N.E4, durationMs: 420 },
      { midi: N.D4, durationMs: 320 }, { midi: N.E4, durationMs: 320 },
      { midi: N.G4, durationMs: 360 }, { midi: N.E4, durationMs: 320 },
      { midi: N.D4, durationMs: 320 }, { midi: N.C4, durationMs: 560 },
      { midi: N.E4, durationMs: 320 }, { midi: N.G4, durationMs: 320 },
      { midi: N.A4, durationMs: 360 }, { midi: N.C5, durationMs: 520 },
      { midi: N.A4, durationMs: 320 }, { midi: N.G4, durationMs: 320 },
      { midi: N.E4, durationMs: 380 }, { midi: N.D4, durationMs: 320 },
      { midi: N.C4, durationMs: 680 },
    ],
  },
  {
    id: 'happy-birthday',
    titleEn: 'Happy Birthday',
    titleNe: 'ह्याप्पी बर्थडे',
    difficultyEn: 'Fun',
    difficultyNe: 'रमाइलो',
    tempoNote: 'Celebration',
    steps: [
      { midi: N.C4, durationMs: 280 }, { midi: N.C4, durationMs: 220 },
      { midi: N.D4, durationMs: 420 }, { midi: N.C4, durationMs: 420 },
      { midi: N.F4, durationMs: 420 }, { midi: N.E4, durationMs: 640 },
      { midi: N.C4, durationMs: 280 }, { midi: N.C4, durationMs: 220 },
      { midi: N.D4, durationMs: 420 }, { midi: N.C4, durationMs: 420 },
      { midi: N.G4, durationMs: 420 }, { midi: N.F4, durationMs: 640 },
      { midi: N.C4, durationMs: 280 }, { midi: N.C4, durationMs: 220 },
      { midi: N.C5, durationMs: 420 }, { midi: N.A4, durationMs: 420 },
      { midi: N.F4, durationMs: 380 }, { midi: N.E4, durationMs: 380 },
      { midi: N.D4, durationMs: 620 },
    ],
  },
  {
    id: 'ode-to-joy',
    titleEn: 'Ode to Joy',
    titleNe: 'ओड टु जोय',
    difficultyEn: 'Classic',
    difficultyNe: 'क्लासिक',
    tempoNote: 'Beethoven',
    steps: [
      { midi: N.E4, durationMs: 340 }, { midi: N.E4, durationMs: 340 },
      { midi: N.F4, durationMs: 340 }, { midi: N.G4, durationMs: 340 },
      { midi: N.G4, durationMs: 340 }, { midi: N.F4, durationMs: 340 },
      { midi: N.E4, durationMs: 340 }, { midi: N.D4, durationMs: 340 },
      { midi: N.C4, durationMs: 340 }, { midi: N.C4, durationMs: 340 },
      { midi: N.D4, durationMs: 340 }, { midi: N.E4, durationMs: 340 },
      { midi: N.E4, durationMs: 480 }, { midi: N.D4, durationMs: 220 },
      { midi: N.D4, durationMs: 660 },
    ],
  },
  {
    id: 'jingle-bells',
    titleEn: 'Jingle Bells',
    titleNe: 'जिंगल बेल्स',
    difficultyEn: 'Upbeat',
    difficultyNe: 'छिटो',
    tempoNote: 'Joyful',
    steps: [
      { midi: N.E4, durationMs: 280 }, { midi: N.E4, durationMs: 280 },
      { midi: N.E4, durationMs: 520 },
      { midi: N.E4, durationMs: 280 }, { midi: N.E4, durationMs: 280 },
      { midi: N.E4, durationMs: 520 },
      { midi: N.E4, durationMs: 280 }, { midi: N.G4, durationMs: 280 },
      { midi: N.C4, durationMs: 380 }, { midi: N.D4, durationMs: 220 },
      { midi: N.E4, durationMs: 620 },
      { midi: N.F4, durationMs: 280 }, { midi: N.F4, durationMs: 280 },
      { midi: N.F4, durationMs: 380 }, { midi: N.F4, durationMs: 220 },
      { midi: N.F4, durationMs: 280 }, { midi: N.E4, durationMs: 280 },
      { midi: N.E4, durationMs: 280 }, { midi: N.E4, durationMs: 200 },
      { midi: N.G4, durationMs: 280 }, { midi: N.G4, durationMs: 280 },
      { midi: N.F4, durationMs: 280 }, { midi: N.D4, durationMs: 280 },
      { midi: N.C4, durationMs: 680 },
    ],
  },
];

function startPianoTone(
  midi: number,
  voice: VoiceId,
  sustain: boolean,
  forceAudio = false,
): ActiveVoice | null {
  const ctx = getSharedAudioContext(forceAudio);
  if (!ctx) return null;

  const now = ctx.currentTime;
  const freq = midiToFreq(midi);
  const master = ctx.createGain();
  master.gain.setValueAtTime(0.0001, now);
  master.connect(ctx.destination);

  const stopFns: Array<() => void> = [];
  let stopped = false;

  if (voice === 'grand') {
    // Rich acoustic grand piano approximation with warm lowpass hammer transient
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(7200, freq * 8.5), now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(480, freq * 2.1), now + 0.85);
    filter.connect(master);

    const osc1 = ctx.createOscillator();
    osc1.type = 'triangle';
    osc1.frequency.setValueAtTime(freq, now);
    const g1 = ctx.createGain();
    g1.gain.value = 0.62;
    osc1.connect(g1).connect(filter);

    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.setValueAtTime(freq * 2, now);
    osc2.detune.value = 1.8;
    const g2 = ctx.createGain();
    g2.gain.value = 0.24;
    osc2.connect(g2).connect(filter);

    const osc3 = ctx.createOscillator();
    osc3.type = 'sawtooth';
    osc3.frequency.setValueAtTime(freq, now);
    osc3.detune.value = -2.4;
    const g3 = ctx.createGain();
    g3.gain.value = 0.1;
    osc3.connect(g3).connect(filter);

    master.gain.linearRampToValueAtTime(0.32, now + 0.008);
    master.gain.exponentialRampToValueAtTime(0.11, now + 0.35);
    master.gain.exponentialRampToValueAtTime(0.0001, now + (sustain ? 3.2 : 1.75));

    osc1.start(now);
    osc2.start(now);
    osc3.start(now);
    stopFns.push(
      () => { try { osc1.stop(); } catch { /* noop */ } },
      () => { try { osc2.stop(); } catch { /* noop */ } },
      () => { try { osc3.stop(); } catch { /* noop */ } },
    );
  } else if (voice === 'electric') {
    // Warm sparkling electric piano / Rhodes-style tine bell
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const tine = ctx.createOscillator();
    tine.type = 'triangle';
    tine.frequency.setValueAtTime(freq * 3, now);
    const tineG = ctx.createGain();
    tineG.gain.setValueAtTime(0.18, now);
    tineG.gain.exponentialRampToValueAtTime(0.0001, now + 0.28);

    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(freq * 2, now);
    sub.detune.value = 3;
    const subG = ctx.createGain();
    subG.gain.value = 0.12;

    osc.connect(master);
    tine.connect(tineG).connect(master);
    sub.connect(subG).connect(master);

    master.gain.linearRampToValueAtTime(0.3, now + 0.01);
    master.gain.exponentialRampToValueAtTime(0.0001, now + (sustain ? 2.8 : 1.55));

    osc.start(now);
    tine.start(now);
    sub.start(now);
    stopFns.push(
      () => { try { osc.stop(); } catch { /* noop */ } },
      () => { try { tine.stop(); } catch { /* noop */ } },
      () => { try { sub.stop(); } catch { /* noop */ } },
    );
  } else if (voice === 'bansuri') {
    // Gentle Nepali bamboo flute with subtle breathy vibrato
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(3400, freq * 4.5);
    filter.connect(master);

    const osc1 = ctx.createOscillator();
    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    const osc2 = ctx.createOscillator();
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq, now);
    const g2 = ctx.createGain();
    g2.gain.value = 0.22;

    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.2;
    const lfoG = ctx.createGain();
    lfoG.gain.setValueAtTime(0.0001, now);
    lfoG.gain.linearRampToValueAtTime(freq * 0.011, now + 0.18);
    lfo.connect(lfoG);
    lfoG.connect(osc1.frequency);
    lfoG.connect(osc2.frequency);

    osc1.connect(filter);
    osc2.connect(g2).connect(filter);

    master.gain.linearRampToValueAtTime(0.26, now + 0.055);
    master.gain.exponentialRampToValueAtTime(0.18, now + 0.22);
    master.gain.exponentialRampToValueAtTime(0.0001, now + (sustain ? 2.4 : 1.25));

    lfo.start(now);
    osc1.start(now);
    osc2.start(now);
    stopFns.push(
      () => { try { lfo.stop(); } catch { /* noop */ } },
      () => { try { osc1.stop(); } catch { /* noop */ } },
      () => { try { osc2.stop(); } catch { /* noop */ } },
    );
  } else {
    // Bright cheerful xylophone / marimba bell
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, now);

    const harmonic = ctx.createOscillator();
    harmonic.type = 'sine';
    harmonic.frequency.setValueAtTime(freq * 4, now);
    const hG = ctx.createGain();
    hG.gain.setValueAtTime(0.16, now);
    hG.gain.exponentialRampToValueAtTime(0.0001, now + 0.12);

    osc.connect(master);
    harmonic.connect(hG).connect(master);

    master.gain.linearRampToValueAtTime(0.34, now + 0.004);
    master.gain.exponentialRampToValueAtTime(0.0001, now + (sustain ? 1.45 : 0.72));

    osc.start(now);
    harmonic.start(now);
    stopFns.push(
      () => { try { osc.stop(); } catch { /* noop */ } },
      () => { try { harmonic.stop(); } catch { /* noop */ } },
    );
  }

  return {
    stop: () => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      const release = sustain ? 0.55 : voice === 'bansuri' ? 0.18 : 0.24;
      try {
        master.gain.cancelScheduledValues(t);
        master.gain.setValueAtTime(Math.max(0.0001, master.gain.value), t);
        master.gain.exponentialRampToValueAtTime(0.0001, t + release);
      } catch {
        // noop
      }
      window.setTimeout(() => {
        stopFns.forEach((fn) => fn());
      }, release * 1000 + 40);
    },
  };
}

export const SwastikaPianoGame: React.FC<SwastikaPianoGameProps> = ({
  bestScore,
  language,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const ne = language === 'ne';

  const [voice, setVoice] = useState<VoiceId>('grand');
  const [labelMode, setLabelMode] = useState<LabelMode>('sargam');
  const [baseOctave, setBaseOctave] = useState<number>(4);
  const [octaveSpan, setOctaveSpan] = useState<OctaveSpan>(() =>
    typeof window !== 'undefined' && window.innerWidth < 640 ? 1 : 2,
  );
  const [sustain, setSustain] = useState<boolean>(true);
  const [activeMidis, setActiveMidis] = useState<Set<number>>(() => new Set());
  const [selectedSongId, setSelectedSongId] = useState<string>('resham-firiri');
  const [songStepIdx, setSongStepIdx] = useState<number>(0);
  const [completedSongTitle, setCompletedSongTitle] = useState<string | null>(null);
  const [sessionStars, setSessionStars] = useState<number>(0);
  const [lastNoteLabel, setLastNoteLabel] = useState<string>('');
  const [pulses, setPulses] = useState<FloatingPulse[]>([]);

  // Demo playback state
  const [isPlayingDemo, setIsPlayingDemo] = useState<boolean>(false);
  const demoTimersRef = useRef<number[]>([]);

  // Recorder state
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isPlayingRec, setIsPlayingRec] = useState<boolean>(false);
  const [recordedNotes, setRecordedNotes] = useState<RecordedNote[]>([]);
  const recordStartRef = useRef<number>(0);
  const recTimersRef = useRef<number[]>([]);

  // Polyphonic audio voice & pointer tracking refs
  const activeVoicesRef = useRef<Map<number, ActiveVoice>>(new Map());
  const pointerNotesRef = useRef<Map<number, number>>(new Map());
  const kbdNotesRef = useRef<Map<string, number>>(new Map());
  const pulseIdRef = useRef<number>(1);
  const keyAreaRef = useRef<HTMLDivElement | null>(null);

  const selectedSong = useMemo(
    () => SONGS.find((s) => s.id === selectedSongId) ?? null,
    [selectedSongId],
  );

  // Build visible keys list
  const keys = useMemo<KeyDef[]>(() => {
    const startMidi = (baseOctave + 1) * 12; // C4 = 60 when baseOctave = 4
    const totalSemitones = octaveSpan === 1 ? 13 : 25; // C..C or C..C''
    const list: KeyDef[] = [];
    for (let i = 0; i < totalSemitones; i++) {
      const midi = startMidi + i;
      const semitone = midi % 12;
      const noteName = NOTE_NAMES[semitone];
      list.push({
        midi,
        noteName,
        sargam: SARGAM_NAMES[semitone],
        isBlack: noteName.includes('#'),
        octave: Math.floor(midi / 12) - 1,
        color: NOTE_COLORS[semitone],
        kbd: i < KBD_ORDER.length ? KBD_ORDER[i].toUpperCase() : undefined,
      });
    }
    return list;
  }, [baseOctave, octaveSpan]);

  const whiteKeys = useMemo(() => keys.filter((k) => !k.isBlack), [keys]);
  const blackKeys = useMemo(() => {
    // Compute exact centered left % relative to white keys
    const totalWhite = whiteKeys.length;
    const result: Array<KeyDef & { leftPct: number }> = [];
    let whiteIdx = -1;
    for (const k of keys) {
      if (!k.isBlack) {
        whiteIdx++;
      } else {
        const leftPct = ((whiteIdx + 1) / totalWhite) * 100;
        result.push({ ...k, leftPct });
      }
    }
    return result;
  }, [keys, whiteKeys.length]);

  const kbdToMidi = useMemo(() => {
    const map = new Map<string, number>();
    keys.forEach((k) => {
      if (k.kbd) map.set(k.kbd.toLowerCase(), k.midi);
    });
    return map;
  }, [keys]);

  const targetMidi =
    selectedSong && !completedSongTitle && !isPlayingDemo
      ? selectedSong.steps[songStepIdx]?.midi ?? null
      : null;

  // Keep user octave aligned when choosing a song so target note is always visible
  useEffect(() => {
    if (targetMidi === null) return;
    const minVisible = keys[0]?.midi ?? 60;
    const maxVisible = keys[keys.length - 1]?.midi ?? 84;
    if (targetMidi < minVisible) {
      setBaseOctave(Math.max(2, Math.floor(targetMidi / 12) - 1));
    } else if (targetMidi > maxVisible) {
      setBaseOctave(Math.min(5, Math.floor(targetMidi / 12) - octaveSpan));
    }
  }, [targetMidi, keys, octaveSpan]);

  const clearDemoTimers = useCallback(() => {
    demoTimersRef.current.forEach((id) => window.clearTimeout(id));
    demoTimersRef.current = [];
  }, []);

  const clearRecTimers = useCallback(() => {
    recTimersRef.current.forEach((id) => window.clearTimeout(id));
    recTimersRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearDemoTimers();
      clearRecTimers();
      activeVoicesRef.current.forEach((v) => v.stop());
      activeVoicesRef.current.clear();
    };
  }, [clearDemoTimers, clearRecTimers]);

  const spawnPulse = useCallback(
    (midi: number) => {
      const semitone = midi % 12;
      const whiteIndexBefore = keys.filter((k) => !k.isBlack && k.midi <= midi).length - 1;
      const leftPct = ((Math.max(0, whiteIndexBefore) + 0.5) / Math.max(1, whiteKeys.length)) * 100;
      const id = pulseIdRef.current++;
      const noteLabel = labelMode === 'sargam' ? SARGAM_NAMES[semitone] : NOTE_NAMES[semitone];
      setPulses((prev) => [...prev.slice(-10), { id, noteLabel, color: NOTE_COLORS[semitone], leftPct }]);
      window.setTimeout(() => {
        setPulses((prev) => prev.filter((p) => p.id !== id));
      }, 680);
    },
    [keys, whiteKeys.length, labelMode],
  );

  const releaseNote = useCallback((midi: number) => {
    const active = activeVoicesRef.current.get(midi);
    if (active) {
      active.stop();
      activeVoicesRef.current.delete(midi);
    }
    setActiveMidis((prev) => {
      if (!prev.has(midi)) return prev;
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
  }, []);

  const pressNote = useCallback(
    (midi: number, options?: { fromDemo?: boolean; fromRec?: boolean }) => {
      // Stop any previous voice on same midi cleanly
      const prevVoice = activeVoicesRef.current.get(midi);
      if (prevVoice) prevVoice.stop();

      if (soundEnabled) {
        const started = startPianoTone(midi, voice, sustain, false);
        if (started) activeVoicesRef.current.set(midi, started);
      }

      if (!options?.fromDemo && !options?.fromRec) {
        triggerHaptic(6);
      }

      const semitone = midi % 12;
      const octave = Math.floor(midi / 12) - 1;
      setLastNoteLabel(`${SARGAM_NAMES[semitone]} · ${NOTE_NAMES[semitone]}${octave}`);
      spawnPulse(midi);

      setActiveMidis((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });

      // Record user performance
      if (isRecording && !options?.fromDemo && !options?.fromRec) {
        const offsetMs = Math.max(0, Math.round(performance.now() - recordStartRef.current));
        setRecordedNotes((prev) => [...prev, { midi, offsetMs, durationMs: 360 }]);
      }

      // Guided song teacher progression
      if (selectedSong && !options?.fromDemo && !options?.fromRec && !completedSongTitle) {
        const expected = selectedSong.steps[songStepIdx]?.midi;
        if (expected === midi) {
          const nextIdx = songStepIdx + 1;
          if (nextIdx >= selectedSong.steps.length) {
            setCompletedSongTitle(ne ? selectedSong.titleNe : selectedSong.titleEn);
            setSongStepIdx(0);
            setSessionStars((s) => s + 1);
            soundFx.win();
            onFinish(
              Math.max(100, selectedSong.steps.length * 10),
              50,
              `स्वास्तिका पियानो: ${selectedSong.titleNe}`,
              `Swastika Piano: ${selectedSong.titleEn}`,
              true,
            );
          } else {
            setSongStepIdx(nextIdx);
          }
        }
      }
    },
    [
      soundEnabled,
      voice,
      sustain,
      spawnPulse,
      isRecording,
      selectedSong,
      completedSongTitle,
      songStepIdx,
      ne,
      onFinish,
    ],
  );

  const handleStopDemo = useCallback(() => {
    clearDemoTimers();
    setIsPlayingDemo(false);
    activeVoicesRef.current.forEach((v) => v.stop());
    activeVoicesRef.current.clear();
    setActiveMidis(new Set());
  }, [clearDemoTimers]);

  const handlePlayDemo = useCallback(() => {
    if (!selectedSong) return;
    if (isPlayingDemo) {
      handleStopDemo();
      return;
    }
    clearRecTimers();
    setIsPlayingRec(false);
    setCompletedSongTitle(null);
    setIsPlayingDemo(true);
    setSongStepIdx(0);

    let elapsed = 80;
    selectedSong.steps.forEach((step, idx) => {
      const tStart = window.setTimeout(() => {
        setSongStepIdx(idx);
        pressNote(step.midi, { fromDemo: true });
      }, elapsed);
      const tEnd = window.setTimeout(() => {
        releaseNote(step.midi);
      }, elapsed + Math.max(180, step.durationMs - 45));
      demoTimersRef.current.push(tStart, tEnd);
      elapsed += step.durationMs;
    });

    const tDone = window.setTimeout(() => {
      setIsPlayingDemo(false);
      setSongStepIdx(0);
    }, elapsed + 160);
    demoTimersRef.current.push(tDone);
  }, [selectedSong, isPlayingDemo, handleStopDemo, clearRecTimers, pressNote, releaseNote]);

  const handleToggleRecord = useCallback(() => {
    if (isRecording) {
      setIsRecording(false);
      soundFx.tap();
    } else {
      handleStopDemo();
      clearRecTimers();
      setIsPlayingRec(false);
      setRecordedNotes([]);
      recordStartRef.current = performance.now();
      setIsRecording(true);
      soundFx.tap();
    }
  }, [isRecording, handleStopDemo, clearRecTimers]);

  const handlePlayRecording = useCallback(() => {
    if (recordedNotes.length === 0) return;
    if (isPlayingRec) {
      clearRecTimers();
      setIsPlayingRec(false);
      setActiveMidis(new Set());
      return;
    }
    handleStopDemo();
    setIsRecording(false);
    setIsPlayingRec(true);

    let maxEnd = 0;
    recordedNotes.forEach((note) => {
      const tStart = window.setTimeout(() => {
        pressNote(note.midi, { fromRec: true });
      }, note.offsetMs);
      const tEnd = window.setTimeout(() => {
        releaseNote(note.midi);
      }, note.offsetMs + note.durationMs);
      recTimersRef.current.push(tStart, tEnd);
      maxEnd = Math.max(maxEnd, note.offsetMs + note.durationMs);
    });
    const tDone = window.setTimeout(() => {
      setIsPlayingRec(false);
    }, maxEnd + 180);
    recTimersRef.current.push(tDone);
  }, [recordedNotes, isPlayingRec, clearRecTimers, handleStopDemo, pressNote, releaseNote]);

  const handleSelectSong = useCallback(
    (songId: string) => {
      soundFx.tap();
      handleStopDemo();
      setSelectedSongId(songId);
      setSongStepIdx(0);
      setCompletedSongTitle(null);
    },
    [handleStopDemo],
  );

  // Computer keyboard listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const midi = kbdToMidi.get(key);
      if (midi === undefined) return;
      e.preventDefault();
      kbdNotesRef.current.set(key, midi);
      pressNote(midi);
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      const midi = kbdNotesRef.current.get(key);
      if (midi === undefined) return;
      kbdNotesRef.current.delete(key);
      releaseNote(midi);
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [kbdToMidi, pressNote, releaseNote]);

  // Smooth multi-touch + drag glissando pointer handlers
  const resolveMidiFromPoint = (clientX: number, clientY: number): number | null => {
    const el = document.elementFromPoint(clientX, clientY) as HTMLElement | null;
    const keyEl = el?.closest<HTMLElement>('[data-midi]');
    if (!keyEl) return null;
    const parsed = Number(keyEl.dataset.midi);
    return Number.isFinite(parsed) ? parsed : null;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const midi = resolveMidiFromPoint(e.clientX, e.clientY);
    if (midi === null) return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointerNotesRef.current.set(e.pointerId, midi);
    pressNote(midi);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!pointerNotesRef.current.has(e.pointerId)) return;
    const nextMidi = resolveMidiFromPoint(e.clientX, e.clientY);
    const prevMidi = pointerNotesRef.current.get(e.pointerId);
    if (nextMidi !== prevMidi) {
      if (prevMidi !== undefined) releaseNote(prevMidi);
      if (nextMidi !== null) {
        pointerNotesRef.current.set(e.pointerId, nextMidi);
        pressNote(nextMidi);
      } else {
        pointerNotesRef.current.delete(e.pointerId);
      }
    }
  };

  const handlePointerUpOrCancel = (e: React.PointerEvent<HTMLDivElement>) => {
    const prevMidi = pointerNotesRef.current.get(e.pointerId);
    if (prevMidi !== undefined) {
      pointerNotesRef.current.delete(e.pointerId);
      releaseNote(prevMidi);
    }
  };

  const voices: Array<{ id: VoiceId; labelEn: string; labelNe: string }> = [
    { id: 'grand', labelEn: 'Grand', labelNe: 'ग्रान्ड' },
    { id: 'electric', labelEn: 'E-Piano', labelNe: 'इ-पियानो' },
    { id: 'bansuri', labelEn: 'Bansuri', labelNe: 'बाँसुरी' },
    { id: 'xylophone', labelEn: 'Bell', labelNe: 'घण्टी' },
  ];

  const totalStars = Math.max(sessionStars, Math.floor(bestScore / 100));

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#120C08] text-amber-50 select-none">
      {/* Compact Header */}
      <header className="flex h-12 shrink-0 items-center justify-between border-b border-amber-900/40 bg-[#1B120C] px-3 pt-safe sm:px-5">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => {
              handleStopDemo();
              clearRecTimers();
              onBack();
            }}
            aria-label={ne ? 'पछाडि' : 'Back'}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-amber-200 hover:bg-amber-950/70"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex items-baseline gap-2 min-w-0">
            <h1 className="truncate font-display text-base font-bold tracking-tight text-amber-200 sm:text-lg">
              Swastika Piano
            </h1>
            <span className="hidden text-xs text-amber-400/75 sm:inline">
              {ne ? '· बाल संगीत स्टुडियो' : '· Kids Music Studio'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1 text-xs font-medium text-amber-300 tabular-nums">
            <Star className="h-4 w-4 fill-amber-400 text-amber-400" />
            <span>{formatNum(totalStars, language)}</span>
          </div>
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={ne ? 'आवाज' : 'Sound'}
            className="flex h-9 w-9 items-center justify-center rounded-xl text-amber-200 hover:bg-amber-950/70"
          >
            {soundEnabled ? (
              <Volume2 className="h-5 w-5" />
            ) : (
              <VolumeX className="h-5 w-5 text-amber-200/40" />
            )}
          </button>
        </div>
      </header>

      {/* Song Teacher Bar */}
      <section className="shrink-0 border-b border-amber-900/40 bg-[#17100B] px-3 py-2 sm:px-5">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
            <button
              type="button"
              onClick={() => handleSelectSong('free')}
              className={`min-h-[34px] shrink-0 rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap ${
                !selectedSong
                  ? 'bg-amber-500 text-slate-950'
                  : 'bg-[#261A12] text-amber-100/80 hover:bg-[#332318]'
              }`}
            >
              {ne ? 'खुला बजाऊ' : 'Free Play'}
            </button>
            {SONGS.map((song) => {
              const active = selectedSongId === song.id;
              return (
                <button
                  key={song.id}
                  type="button"
                  onClick={() => handleSelectSong(song.id)}
                  className={`min-h-[34px] shrink-0 rounded-lg px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-amber-500 text-slate-950 font-semibold'
                      : 'bg-[#261A12] text-amber-100/80 hover:bg-[#332318]'
                  }`}
                >
                  {ne ? song.titleNe : song.titleEn}
                </button>
              );
            })}
          </div>

          {/* Interactive Guided Melody Ribbon */}
          {selectedSong && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#221710] px-3 py-2 ring-1 ring-amber-800/35">
              <div className="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
                <button
                  type="button"
                  onClick={handlePlayDemo}
                  className="inline-flex min-h-[34px] shrink-0 items-center gap-1.5 rounded-lg bg-amber-500/20 px-3 text-xs font-semibold text-amber-300 hover:bg-amber-500/30"
                >
                  {isPlayingDemo ? (
                    <>
                      <Square className="h-3.5 w-3.5 fill-current" />
                      <span>{ne ? 'रोक्नुहोस्' : 'Stop'}</span>
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" />
                      <span>{ne ? 'सुन्नुहोस्' : 'Listen'}</span>
                    </>
                  )}
                </button>

                {completedSongTitle ? (
                  <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                    <span>
                      {ne
                        ? `शाबास! "${completedSongTitle}" पूरा भयो!`
                        : `Bravo! You finished "${completedSongTitle}"!`}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setCompletedSongTitle(null);
                        setSongStepIdx(0);
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-500/20 px-2 py-1 text-[11px] font-semibold text-emerald-200 hover:bg-emerald-500/30"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{ne ? 'फेरि' : 'Again'}</span>
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center gap-1.5 overflow-hidden">
                    {selectedSong.steps.slice(songStepIdx, songStepIdx + 7).map((st, idx) => {
                      const semi = st.midi % 12;
                      const isCurrent = idx === 0;
                      const txt =
                        labelMode === 'abc'
                          ? `${NOTE_NAMES[semi]}${Math.floor(st.midi / 12) - 1}`
                          : SARGAM_NAMES[semi];
                      return (
                        <span
                          key={`${songStepIdx + idx}-${st.midi}`}
                          className={`inline-flex shrink-0 items-center justify-center rounded-md px-2 py-1 font-mono text-xs font-bold tabular-nums transition-all ${
                            isCurrent
                              ? 'scale-105 bg-amber-400 text-slate-950 shadow-[0_0_12px_rgba(251,191,36,0.65)]'
                              : 'bg-[#2E2017] text-amber-100/65'
                          }`}
                        >
                          {txt}
                        </span>
                      );
                    })}
                  </div>
                )}
              </div>

              <div className="shrink-0 font-mono text-xs text-amber-300/80 tabular-nums">
                {formatNum(songStepIdx, language)}/{formatNum(selectedSong.steps.length, language)}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Main Centered Acoustic Piano Cabinet */}
      <main className="flex min-h-0 flex-1 flex-col justify-end px-1 pb-2 pt-2 sm:px-4 sm:pb-4 sm:pt-3">
        <div className="mx-auto flex h-full w-full max-w-6xl flex-col overflow-hidden rounded-2xl border border-amber-700/40 bg-gradient-to-b from-[#3A2216] via-[#24150E] to-[#170D08] shadow-[0_24px_60px_rgba(0,0,0,0.75)] sm:rounded-3xl">
          {/* Walnut Instrument Control Console */}
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-amber-900/50 bg-[#23140D]/90 px-3 py-2 sm:px-5">
            {/* Voices */}
            <div className="flex items-center gap-1 rounded-xl bg-[#140B07] p-0.5 ring-1 ring-amber-900/50">
              {voices.map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    soundFx.tap();
                    setVoice(v.id);
                  }}
                  className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-semibold transition-colors whitespace-nowrap sm:px-3 sm:text-xs ${
                    voice === v.id
                      ? 'bg-amber-500 text-slate-950'
                      : 'text-amber-100/75 hover:bg-[#2A1910] hover:text-amber-50'
                  }`}
                >
                  {ne ? v.labelNe : v.labelEn}
                </button>
              ))}
            </div>

            {/* Secondary Controls: Label, Octave, Span, Sustain, Recorder */}
            <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
              {/* Labels Mode */}
              <button
                type="button"
                onClick={() => {
                  soundFx.tap();
                  setLabelMode((prev) =>
                    prev === 'sargam' ? 'abc' : prev === 'abc' ? 'none' : 'sargam',
                  );
                }}
                className="min-h-[32px] rounded-lg bg-[#140B07] px-2.5 text-[11px] font-semibold text-amber-200 ring-1 ring-amber-800/50 hover:bg-[#2A1910] sm:text-xs"
                title={ne ? 'अक्षर बदल्नुहोस्' : 'Switch note labels'}
              >
                {labelMode === 'sargam' ? 'सा रे ग' : labelMode === 'abc' ? 'ABC' : ne ? 'लुकाऊ' : 'Clean'}
              </button>

              {/* Octave Shift */}
              <div className="flex items-center overflow-hidden rounded-lg bg-[#140B07] ring-1 ring-amber-800/50">
                <button
                  type="button"
                  onClick={() => setBaseOctave((o) => Math.max(2, o - 1))}
                  className="h-8 w-7 text-xs font-bold text-amber-200 hover:bg-[#2A1910]"
                  aria-label="Octave down"
                >
                  −
                </button>
                <span className="px-1.5 font-mono text-[11px] font-semibold text-amber-300 tabular-nums">
                  C{baseOctave}
                </span>
                <button
                  type="button"
                  onClick={() => setBaseOctave((o) => Math.min(5, o + 1))}
                  className="h-8 w-7 text-xs font-bold text-amber-200 hover:bg-[#2A1910]"
                  aria-label="Octave up"
                >
                  +
                </button>
              </div>

              {/* 1 Oct / 2 Oct */}
              <button
                type="button"
                onClick={() => {
                  soundFx.tap();
                  setOctaveSpan((s) => (s === 1 ? 2 : 1));
                }}
                className="min-h-[32px] rounded-lg bg-[#140B07] px-2.5 font-mono text-[11px] font-semibold text-amber-200 ring-1 ring-amber-800/50 hover:bg-[#2A1910] sm:text-xs"
              >
                {octaveSpan === 1 ? (ne ? '१ अक्टेभ' : '8 Keys') : ne ? '२ अक्टेभ' : '15 Keys'}
              </button>

              {/* Sustain Pedal */}
              <button
                type="button"
                onClick={() => {
                  soundFx.tap();
                  setSustain((s) => !s);
                }}
                className={`min-h-[32px] rounded-lg px-2.5 text-[11px] font-semibold ring-1 transition-colors sm:text-xs ${
                  sustain
                    ? 'bg-teal-500/20 text-teal-200 ring-teal-500/60'
                    : 'bg-[#140B07] text-amber-100/60 ring-amber-800/50 hover:bg-[#2A1910]'
                }`}
              >
                {ne ? 'सस्टेन' : 'Sustain'}
              </button>

              {/* Record & Playback */}
              <button
                type="button"
                onClick={handleToggleRecord}
                className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-lg px-2.5 text-[11px] font-semibold ring-1 transition-colors sm:text-xs ${
                  isRecording
                    ? 'bg-rose-600 text-white ring-rose-400 animate-pulse'
                    : 'bg-[#140B07] text-rose-200 ring-amber-800/50 hover:bg-[#2A1910]'
                }`}
              >
                <Circle className={`h-2.5 w-2.5 ${isRecording ? 'fill-white' : 'fill-rose-500 text-rose-500'}`} />
                <span>{isRecording ? (ne ? 'रोक' : 'Stop') : ne ? 'रेकर्ड' : 'Rec'}</span>
              </button>

              {recordedNotes.length > 0 && (
                <button
                  type="button"
                  onClick={handlePlayRecording}
                  className="inline-flex min-h-[32px] items-center gap-1 rounded-lg bg-amber-500/20 px-2.5 text-[11px] font-semibold text-amber-200 ring-1 ring-amber-500/50 hover:bg-amber-500/30 sm:text-xs"
                >
                  {isPlayingRec ? (
                    <Square className="h-3 w-3 fill-current" />
                  ) : (
                    <Play className="h-3 w-3 fill-current" />
                  )}
                  <span>{ne ? 'बजाऊ' : 'Replay'}</span>
                </button>
              )}
            </div>
          </div>

          {/* Signature Walnut Fallboard with Brushed-Gold "SWASTIKA PIANO" Nameplate */}
          <div className="relative flex min-h-[68px] flex-1 max-h-[168px] flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,#4A2A1A_0%,#2A160E_68%,#1A0D08_100%)] px-4">
            {/* Subtle wood grain lines */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 opacity-20"
              style={{
                backgroundImage:
                  'repeating-linear-gradient(2deg, transparent 0px, transparent 6px, rgba(255,210,160,0.09) 7px)',
              }}
            />

            {/* Floating live note ripples */}
            <div className="pointer-events-none absolute inset-x-0 bottom-0 top-0 overflow-hidden">
              {pulses.map((p) => (
                <div
                  key={p.id}
                  style={{ left: `${p.leftPct}%`, backgroundColor: p.color }}
                  className="absolute bottom-1 -translate-x-1/2 rounded-full px-2 py-0.5 text-[11px] font-bold text-white shadow-lg opacity-90 animate-bounce"
                >
                  {p.noteLabel}
                </div>
              ))}
            </div>

            {/* Engraved Brushed-Gold Nameplate */}
            <div className="relative z-10 flex flex-col items-center">
              <div className="flex items-center gap-3">
                <span className="hidden h-[1px] w-10 bg-gradient-to-r from-transparent to-amber-300/70 sm:block" />
                <Music2 className="h-4 w-4 text-amber-300/85" />
                <div
                  className="font-display text-2xl font-bold tracking-[0.14em] text-transparent bg-clip-text bg-gradient-to-b from-[#FFF3C4] via-[#EAB656] to-[#B67E26] drop-shadow-[0_2px_8px_rgba(0,0,0,0.65)] sm:text-3xl md:text-4xl"
                  style={{ fontVariant: 'small-caps' }}
                >
                  Swastika Piano
                </div>
                <Music2 className="h-4 w-4 text-amber-300/85" />
                <span className="hidden h-[1px] w-10 bg-gradient-to-l from-transparent to-amber-300/70 sm:block" />
              </div>

              <div className="mt-1 flex items-center gap-2 text-[11px] tracking-wide text-amber-200/70">
                <span>{lastNoteLabel || (ne ? 'की थिच्नुहोस् वा औंलाले सार्नुहोस्' : 'Tap keys or slide your finger to play')}</span>
              </div>
            </div>

            {/* Thin brushed brass inlay trim */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-4 bottom-2 h-[1px] bg-gradient-to-r from-transparent via-amber-400/50 to-transparent"
            />
          </div>

          {/* Iconic Crimson Acoustic Piano Felt Strip */}
          <div
            aria-hidden="true"
            className="h-2 shrink-0 bg-gradient-to-b from-[#6B1217] via-[#9E1F24] to-[#4A0B0E] shadow-[inset_0_1px_2px_rgba(255,255,255,0.2)]"
          />

          {/* Interactive 3D Tactile Keyboard Bed */}
          <div
            ref={keyAreaRef}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUpOrCancel}
            onPointerCancel={handlePointerUpOrCancel}
            onContextMenu={(e) => e.preventDefault()}
            className="relative flex min-h-[215px] flex-[2.2] touch-none bg-[#0D0806] px-1 pb-2 sm:min-h-[250px] sm:px-1.5 sm:pb-2.5"
          >
            {/* White Keys */}
            <div className="relative flex h-full w-full gap-[2px] sm:gap-[3px]">
              {whiteKeys.map((k) => {
                const isActive = activeMidis.has(k.midi);
                const isTarget = targetMidi === k.midi;
                return (
                  <div
                    key={k.midi}
                    data-midi={k.midi}
                    role="button"
                    aria-label={`${k.noteName}${k.octave}`}
                    className={`relative flex h-full flex-1 flex-col items-center justify-end rounded-b-lg pb-2.5 transition-[transform,box-shadow,background] duration-75 sm:rounded-b-xl sm:pb-3.5 ${
                      isActive
                        ? 'translate-y-[4px] bg-gradient-to-b from-[#F5E7C6] via-[#F2E0B4] to-[#E8CB88] shadow-[inset_0_5px_10px_rgba(0,0,0,0.24)]'
                        : isTarget
                          ? 'bg-gradient-to-b from-[#FFFDF4] via-[#FEF1B8] to-[#FCD34D] shadow-[inset_0_-6px_0_rgba(217,119,6,0.45),0_0_18px_rgba(251,191,36,0.55)]'
                          : 'bg-gradient-to-b from-[#FFFFFF] via-[#FAF7F0] to-[#EAE3D5] shadow-[inset_0_-6px_0_rgba(180,168,148,0.65),0_4px_6px_rgba(0,0,0,0.45)]'
                    }`}
                  >
                    {/* Target glowing dot for Song Teacher */}
                    {isTarget && (
                      <div className="absolute top-1/2 -translate-y-1/2 h-4 w-4 rounded-full bg-amber-500 ring-4 ring-amber-300/60 animate-ping pointer-events-none" />
                    )}

                    {/* Keyboard shortcut hint on desktop */}
                    {k.kbd && (
                      <span className="pointer-events-none mb-1 hidden font-mono text-[10px] font-medium text-slate-400 md:inline">
                        {k.kbd}
                      </span>
                    )}

                    {/* Color-coded gentle rainbow learning dot */}
                    {labelMode !== 'none' && (
                      <span
                        className="pointer-events-none mb-1 h-2.5 w-2.5 rounded-full shadow-sm sm:h-3 sm:w-3"
                        style={{ backgroundColor: k.color }}
                      />
                    )}

                    {/* Note label */}
                    {labelMode !== 'none' && (
                      <span
                        className={`pointer-events-none text-[11px] font-bold leading-none sm:text-xs ${
                          isTarget ? 'text-slate-950' : 'text-slate-800'
                        }`}
                      >
                        {labelMode === 'sargam' ? k.sargam : `${k.noteName}${k.octave === 4 && k.noteName === 'C' ? '4' : ''}`}
                      </span>
                    )}
                  </div>
                );
              })}

              {/* Black Keys Overlay */}
              {blackKeys.map((k) => {
                const isActive = activeMidis.has(k.midi);
                const isTarget = targetMidi === k.midi;
                const widthPct = (0.64 / whiteKeys.length) * 100;
                return (
                  <div
                    key={k.midi}
                    data-midi={k.midi}
                    role="button"
                    aria-label={`${k.noteName}${k.octave}`}
                    style={{
                      left: `calc(${k.leftPct}% - ${widthPct / 2}%)`,
                      width: `${widthPct}%`,
                    }}
                    className={`absolute top-0 z-10 flex h-[60%] flex-col items-center justify-end rounded-b-md pb-2 transition-[transform,box-shadow,background] duration-75 sm:h-[62%] sm:rounded-b-lg ${
                      isActive
                        ? 'translate-y-[3px] bg-gradient-to-b from-[#2E2520] to-[#1A1411] shadow-[inset_0_3px_6px_rgba(0,0,0,0.6)]'
                        : isTarget
                          ? 'bg-gradient-to-b from-[#92400E] via-[#B45309] to-[#F59E0B] shadow-[0_0_16px_rgba(251,191,36,0.75)]'
                          : 'bg-gradient-to-b from-[#3A3532] via-[#1C1917] to-[#0D0B0A] shadow-[inset_0_-4px_0_rgba(0,0,0,0.8),inset_0_2px_2px_rgba(255,255,255,0.18),0_5px_8px_rgba(0,0,0,0.65)]'
                    }`}
                  >
                    {isTarget && (
                      <span className="pointer-events-none mb-1.5 h-2.5 w-2.5 rounded-full bg-amber-200 animate-ping" />
                    )}
                    {labelMode !== 'none' && (
                      <span className="pointer-events-none hidden text-[9px] font-semibold text-amber-100/70 sm:inline">
                        {labelMode === 'sargam' ? k.sargam : k.noteName}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quiet bottom hint bar for desktop keyboard players */}
          <div className="hidden shrink-0 items-center justify-between border-t border-amber-900/30 bg-[#120A06] px-5 py-1.5 text-[11px] text-amber-200/55 sm:flex">
            <span>
              {ne
                ? 'कम्प्युटर किबोर्डबाट पनि बजाउन मिल्छ: A S D F G H J K'
                : 'Laptop keyboard: A S D F G H J K (white) · W E T Y U (black)'}
            </span>
            <span>{ne ? 'स्वास्तिका पियानो · अफलाइन चल्छ' : 'Swastika Piano · Works Offline'}</span>
          </div>
        </div>
      </main>
    </div>
  );
};
