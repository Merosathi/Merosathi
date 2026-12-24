import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Flame,
  Play,
  RotateCcw,
  Sparkles,
  Star,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { playTone, soundFx, triggerHaptic } from '../../utils/sound';

interface MithaiMatchGameProps {
  bestScore: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (score: number, xp: number, labelNe: string, labelEn: string, didWin: boolean) => void;
}

type SweetKind = 'selroti' | 'laddu' | 'jalebi' | 'momo' | 'barfi' | 'chiya';
type SpecialKind = 'none' | 'row' | 'col' | 'mandala';

interface Cell {
  id: number;
  kind: SweetKind;
  special: SpecialKind;
  pop?: boolean;
  entering?: boolean;
}

interface FloatingText {
  id: number;
  text: string;
  row: number;
  col: number;
  color: string;
}

interface LevelGoal {
  level: number;
  targetScore: number;
  moves: number;
  collectKind: SweetKind;
  collectTarget: number;
}

const GRID_SIZE = 7;
const SWEETS: SweetKind[] = ['selroti', 'laddu', 'jalebi', 'momo', 'barfi', 'chiya'];

const SWEET_META: Record<
  SweetKind,
  { nameEn: string; nameNe: string; bgGlow: string; textColor: string }
> = {
  selroti: {
    nameEn: 'Sel Roti',
    nameNe: 'सेल रोटी',
    bgGlow: 'rgba(245, 158, 11, 0.25)',
    textColor: 'text-amber-300',
  },
  laddu: {
    nameEn: 'Laddu',
    nameNe: 'लड्डु',
    bgGlow: 'rgba(251, 146, 60, 0.25)',
    textColor: 'text-orange-300',
  },
  jalebi: {
    nameEn: 'Jalebi',
    nameNe: 'जलेबी',
    bgGlow: 'rgba(244, 63, 94, 0.25)',
    textColor: 'text-rose-300',
  },
  momo: {
    nameEn: 'Momo',
    nameNe: 'मम',
    bgGlow: 'rgba(226, 232, 240, 0.2)',
    textColor: 'text-slate-100',
  },
  barfi: {
    nameEn: 'Barfi',
    nameNe: 'बर्फी',
    bgGlow: 'rgba(52, 211, 153, 0.25)',
    textColor: 'text-emerald-300',
  },
  chiya: {
    nameEn: 'Chiya',
    nameNe: 'चिया',
    bgGlow: 'rgba(56, 189, 248, 0.22)',
    textColor: 'text-sky-300',
  },
};

function getLevelGoal(level: number): LevelGoal {
  const collectKind = SWEETS[(level - 1) % SWEETS.length];
  return {
    level,
    targetScore: 1100 + (level - 1) * 550,
    moves: Math.min(26, 18 + Math.floor((level - 1) / 2)),
    collectKind,
    collectTarget: 10 + Math.min(18, (level - 1) * 3),
  };
}

let nextCellUid = 1;
function randomKind(): SweetKind {
  return SWEETS[Math.floor(Math.random() * SWEETS.length)];
}

function makeCell(kind?: SweetKind, special: SpecialKind = 'none', entering = false): Cell {
  return {
    id: nextCellUid++,
    kind: kind ?? randomKind(),
    special,
    entering,
  };
}

/** Crisp custom-crafted vector Nepali Sweet art */
const SweetIcon: React.FC<{ kind: SweetKind; special: SpecialKind; compact?: boolean }> = ({
  kind,
  special,
  compact = false,
}) => {
  const cls = compact ? 'h-5 w-5' : 'h-[82%] w-[82%] drop-shadow-[0_3px_5px_rgba(0,0,0,0.45)]';

  if (special === 'mandala') {
    return (
      <svg viewBox="0 0 64 64" className={`${cls} animate-[spin_9s_linear_infinite]`}>
        <defs>
          <radialGradient id="mandalaCore" cx="50%" cy="50%" r="50%">
            <stop offset="0%" stopColor="#FEF08A" />
            <stop offset="45%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#BE123C" />
          </radialGradient>
        </defs>
        {[0, 45, 90, 135, 180, 225, 270, 315].map((deg, idx) => (
          <ellipse
            key={deg}
            cx="32"
            cy="12"
            rx="7"
            ry="12"
            fill={
              idx % 4 === 0
                ? '#FACC15'
                : idx % 4 === 1
                  ? '#FB7185'
                  : idx % 4 === 2
                    ? '#2DD4BF'
                    : '#A78BFA'
            }
            transform={`rotate(${deg} 32 32)`}
            stroke="#FFFBEB"
            strokeWidth="1.2"
          />
        ))}
        <circle cx="32" cy="32" r="14" fill="url(#mandalaCore)" stroke="#FFFBEB" strokeWidth="2.5" />
        <circle cx="32" cy="32" r="6" fill="#FFFFFF" opacity="0.92" />
      </svg>
    );
  }

  let body: React.ReactNode = null;
  if (kind === 'selroti') {
    body = (
      <svg viewBox="0 0 64 64" className={cls}>
        <defs>
          <radialGradient id="selGrad" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#FDE047" />
            <stop offset="48%" stopColor="#F59E0B" />
            <stop offset="100%" stopColor="#92400E" />
          </radialGradient>
        </defs>
        {/* Crispy golden Sel Roti ring */}
        <circle cx="32" cy="33" r="21" fill="none" stroke="#78350F" strokeWidth="14" />
        <circle cx="32" cy="31" r="21" fill="none" stroke="url(#selGrad)" strokeWidth="12.5" />
        <path
          d="M15 24 A19 19 0 0 1 42 15"
          fill="none"
          stroke="#FEF9C3"
          strokeWidth="3.2"
          strokeLinecap="round"
          opacity="0.75"
        />
        {/* Crispy toasted spots */}
        <circle cx="20" cy="40" r="1.8" fill="#FEF08A" />
        <circle cx="48" cy="36" r="1.6" fill="#FEF08A" />
        <circle cx="34" cy="51" r="1.7" fill="#78350F" />
        <circle cx="13" cy="29" r="1.5" fill="#B45309" />
      </svg>
    );
  } else if (kind === 'laddu') {
    body = (
      <svg viewBox="0 0 64 64" className={cls}>
        <defs>
          <radialGradient id="ladGrad" cx="36%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#FDE68A" />
            <stop offset="38%" stopColor="#FB923C" />
            <stop offset="100%" stopColor="#C2410C" />
          </radialGradient>
        </defs>
        <circle cx="32" cy="34" r="22" fill="#9A3412" />
        <circle cx="32" cy="32" r="22" fill="url(#ladGrad)" />
        {/* Boondi sugar pearls texture */}
        <circle cx="23" cy="25" r="2.6" fill="#FDBA74" opacity="0.8" />
        <circle cx="41" cy="26" r="2.4" fill="#FED7AA" opacity="0.7" />
        <circle cx="27" cy="42" r="2.6" fill="#EA580C" opacity="0.75" />
        <circle cx="42" cy="40" r="2.5" fill="#EA580C" opacity="0.6" />
        <circle cx="21" cy="36" r="2.1" fill="#FDE68A" opacity="0.65" />
        <circle cx="36" cy="36" r="2.5" fill="#FDBA74" opacity="0.6" />
        {/* Green pistachio crown */}
        <ellipse cx="32" cy="18" rx="5.5" ry="3.2" fill="#22C55E" stroke="#14532D" strokeWidth="1" />
        <ellipse cx="29" cy="17.5" rx="2" ry="1" fill="#BBF7D0" opacity="0.85" />
      </svg>
    );
  } else if (kind === 'jalebi') {
    body = (
      <svg viewBox="0 0 64 64" className={cls}>
        <defs>
          <linearGradient id="jalGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FDA4AF" />
            <stop offset="40%" stopColor="#E11D48" />
            <stop offset="100%" stopColor="#881337" />
          </linearGradient>
        </defs>
        <path
          d="M32 32 m-3 0 a3 3 0 1 0 6 0 a6 6 0 1 0 -12 0 a10 10 0 1 0 20 0 a14.5 14.5 0 1 0 -29 0 a19 19 0 1 0 38 0"
          fill="none"
          stroke="#4C0519"
          strokeWidth="9.5"
          strokeLinecap="round"
        />
        <path
          d="M32 32 m-3 0 a3 3 0 1 0 6 0 a6 6 0 1 0 -12 0 a10 10 0 1 0 20 0 a14.5 14.5 0 1 0 -29 0 a19 19 0 1 0 38 0"
          fill="none"
          stroke="url(#jalGrad)"
          strokeWidth="6.8"
          strokeLinecap="round"
        />
        <path
          d="M21 20 Q32 11 45 19"
          fill="none"
          stroke="#FFF1F2"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.75"
        />
      </svg>
    );
  } else if (kind === 'momo') {
    body = (
      <svg viewBox="0 0 64 64" className={cls}>
        <defs>
          <radialGradient id="momoGrad" cx="42%" cy="30%" r="72%">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="65%" stopColor="#F1F5F9" />
            <stop offset="100%" stopColor="#CBD5E1" />
          </radialGradient>
        </defs>
        {/* Subtle spicy achar dish base shadow */}
        <ellipse cx="32" cy="49" rx="22" ry="6" fill="#0F172A" opacity="0.45" />
        {/* Plump steamed Momo body */}
        <path
          d="M10 38 C10 22, 22 14, 32 14 C42 14, 54 22, 54 38 C54 47, 44 50, 32 50 C20 50, 10 47, 10 38 Z"
          fill="url(#momoGrad)"
          stroke="#94A3B8"
          strokeWidth="2"
        />
        {/* Signature twisted top knot pleats */}
        <path
          d="M32 15 C27 23, 21 30, 17 39 M32 15 C30 24, 27 32, 25 42 M32 15 C35 24, 37 32, 39 42 M32 15 C38 23, 44 30, 47 39"
          fill="none"
          stroke="#94A3B8"
          strokeWidth="1.9"
          strokeLinecap="round"
        />
        <circle cx="32" cy="14" r="4" fill="#FFFFFF" stroke="#94A3B8" strokeWidth="1.6" />
        {/* Tiny red chili dot on top */}
        <circle cx="32" cy="14" r="1.4" fill="#EF4444" />
      </svg>
    );
  } else if (kind === 'barfi') {
    body = (
      <svg viewBox="0 0 64 64" className={cls}>
        <defs>
          <linearGradient id="barGrad" x1="15%" y1="10%" x2="85%" y2="90%">
            <stop offset="0%" stopColor="#A7F3D0" />
            <stop offset="45%" stopColor="#10B981" />
            <stop offset="100%" stopColor="#065F46" />
          </linearGradient>
        </defs>
        {/* Diamond Pistachio Barfi with 3D side */}
        <polygon points="32,8 55,30 32,54 9,30" fill="#064E3B" />
        <polygon points="32,7 54,28 32,49 10,28" fill="url(#barGrad)" stroke="#D1FAE5" strokeWidth="1.8" />
        {/* Silver vark diagonal sheen */}
        <polygon points="22,18 32,10 42,20 26,35" fill="#FFFFFF" opacity="0.26" />
        {/* Saffron garnish center */}
        <circle cx="32" cy="28" r="4.2" fill="#FBBF24" stroke="#92400E" strokeWidth="1" />
        <circle cx="32" cy="28" r="1.8" fill="#FEF3C7" />
      </svg>
    );
  } else {
    // chiya cup
    body = (
      <svg viewBox="0 0 64 64" className={cls}>
        <defs>
          <linearGradient id="cupGrad" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#7DD3FC" />
            <stop offset="50%" stopColor="#0284C7" />
            <stop offset="100%" stopColor="#0C4A6E" />
          </linearGradient>
        </defs>
        {/* Handle */}
        <path
          d="M46 28 C55 28, 56 42, 45 43"
          fill="none"
          stroke="#38BDF8"
          strokeWidth="5"
          strokeLinecap="round"
        />
        {/* Cup body */}
        <path
          d="M15 24 L48 24 L44 48 C43 52, 39 54, 31.5 54 C24 54, 20 52, 19 48 Z"
          fill="url(#cupGrad)"
          stroke="#E0F2FE"
          strokeWidth="1.8"
        />
        {/* Milky spiced chiya surface */}
        <ellipse cx="31.5" cy="24" rx="16.5" ry="5.5" fill="#B45309" stroke="#FDE68A" strokeWidth="1.6" />
        <ellipse cx="31.5" cy="23.5" rx="12" ry="3.2" fill="#FCD34D" opacity="0.55" />
        {/* Gentle steam wisps */}
        <path
          d="M25 16 Q23 11 26 7 M35 15 Q38 10 35 6"
          fill="none"
          stroke="#E0F2FE"
          strokeWidth="2.2"
          strokeLinecap="round"
          opacity="0.8"
        />
      </svg>
    );
  }

  return (
    <div className="relative flex h-full w-full items-center justify-center">
      {body}
      {special === 'row' && (
        <div className="pointer-events-none absolute inset-x-1 top-1/2 -translate-y-1/2 flex items-center justify-between">
          <span className="h-2.5 w-2.5 rotate-45 bg-amber-300 shadow-[0_0_8px_#FDE047] ring-1 ring-white" />
          <div className="h-[3px] flex-1 bg-gradient-to-r from-amber-300 via-white to-amber-300 shadow-[0_0_8px_#FACC15]" />
          <span className="h-2.5 w-2.5 rotate-45 bg-amber-300 shadow-[0_0_8px_#FDE047] ring-1 ring-white" />
        </div>
      )}
      {special === 'col' && (
        <div className="pointer-events-none absolute inset-y-1 left-1/2 -translate-x-1/2 flex flex-col items-center justify-between">
          <span className="h-2.5 w-2.5 rotate-45 bg-teal-300 shadow-[0_0_8px_#5EEAD4] ring-1 ring-white" />
          <div className="w-[3px] flex-1 bg-gradient-to-b from-teal-300 via-white to-teal-300 shadow-[0_0_8px_#2DD4BF]" />
          <span className="h-2.5 w-2.5 rotate-45 bg-teal-300 shadow-[0_0_8px_#5EEAD4] ring-1 ring-white" />
        </div>
      )}
    </div>
  );
};

interface MatchRun {
  cells: Array<[number, number]>;
  kind: SweetKind;
  orientation: 'h' | 'v';
}

function findMatchRuns(board: Cell[][]): MatchRun[] {
  const runs: MatchRun[] = [];
  // Horizontal
  for (let r = 0; r < GRID_SIZE; r++) {
    let c = 0;
    while (c < GRID_SIZE) {
      const k = board[r][c].kind;
      if (board[r][c].special === 'mandala') {
        c++;
        continue;
      }
      let end = c + 1;
      while (end < GRID_SIZE && board[r][end].special !== 'mandala' && board[r][end].kind === k) {
        end++;
      }
      if (end - c >= 3) {
        const cells: Array<[number, number]> = [];
        for (let i = c; i < end; i++) cells.push([r, i]);
        runs.push({ cells, kind: k, orientation: 'h' });
      }
      c = end;
    }
  }
  // Vertical
  for (let c = 0; c < GRID_SIZE; c++) {
    let r = 0;
    while (r < GRID_SIZE) {
      const k = board[r][c].kind;
      if (board[r][c].special === 'mandala') {
        r++;
        continue;
      }
      let end = r + 1;
      while (end < GRID_SIZE && board[end][c].special !== 'mandala' && board[end][c].kind === k) {
        end++;
      }
      if (end - r >= 3) {
        const cells: Array<[number, number]> = [];
        for (let i = r; i < end; i++) cells.push([i, c]);
        runs.push({ cells, kind: k, orientation: 'v' });
      }
      r = end;
    }
  }
  return runs;
}

function cloneBoard(board: Cell[][]): Cell[][] {
  return board.map((row) => row.map((cell) => ({ ...cell })));
}

function createInitialBoard(): Cell[][] {
  const board: Cell[][] = [];
  for (let r = 0; r < GRID_SIZE; r++) {
    const row: Cell[] = [];
    for (let c = 0; c < GRID_SIZE; c++) {
      let kind = randomKind();
      for (let tries = 0; tries < 10; tries++) {
        const hMatch = c >= 2 && row[c - 1].kind === kind && row[c - 2].kind === kind;
        const vMatch = r >= 2 && board[r - 1][c].kind === kind && board[r - 2][c].kind === kind;
        if (!hMatch && !vMatch) break;
        kind = randomKind();
      }
      row.push(makeCell(kind));
    }
    board.push(row);
  }
  return board;
}

function findValidMove(board: Cell[][]): [[number, number], [number, number]] | null {
  for (let r = 0; r < GRID_SIZE; r++) {
    for (let c = 0; c < GRID_SIZE; c++) {
      if (board[r][c].special === 'mandala') {
        if (c + 1 < GRID_SIZE) return [[r, c], [r, c + 1]];
        if (r + 1 < GRID_SIZE) return [[r, c], [r + 1, c]];
      }
      const dirs: Array<[number, number]> = [
        [0, 1],
        [1, 0],
      ];
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= GRID_SIZE || nc >= GRID_SIZE) continue;
        const test = cloneBoard(board);
        const tmp = test[r][c];
        test[r][c] = test[nr][nc];
        test[nr][nc] = tmp;
        if (findMatchRuns(test).length > 0) {
          return [[r, c], [nr, nc]];
        }
      }
    }
  }
  return null;
}

export const MithaiMatchGame: React.FC<MithaiMatchGameProps> = ({
  bestScore,
  language,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const ne = language === 'ne';
  const [phase, setPhase] = useState<'title' | 'playing' | 'won' | 'lost'>('title');
  const [level, setLevel] = useState(1);
  const goal = getLevelGoal(level);

  const [board, setBoard] = useState<Cell[][]>(() => createInitialBoard());
  const [selected, setSelected] = useState<[number, number] | null>(null);
  const [score, setScore] = useState(0);
  const [movesLeft, setMovesLeft] = useState(goal.moves);
  const [collected, setCollected] = useState(0);
  const [comboBanner, setComboBanner] = useState('');
  const [shaking, setShaking] = useState(false);
  const [floatingTexts, setFloatingTexts] = useState<FloatingText[]>([]);
  const [hintPair, setHintPair] = useState<[[number, number], [number, number]] | null>(null);

  const busyRef = useRef(false);
  const timersRef = useRef<number[]>([]);
  const pointerStartRef = useRef<{ r: number; c: number; x: number; y: number } | null>(null);
  const idleTimerRef = useRef<number | null>(null);
  const scoreRef = useRef(0);
  const collectedRef = useRef(0);
  const movesRef = useRef(goal.moves);
  const floatIdRef = useRef(1);
  const boardRef = useRef<Cell[][]>(board);

  useEffect(() => {
    boardRef.current = board;
  }, [board]);

  const clearAllTimers = useCallback(() => {
    for (const id of timersRef.current) window.clearTimeout(id);
    timersRef.current = [];
    if (idleTimerRef.current !== null) {
      window.clearTimeout(idleTimerRef.current);
      idleTimerRef.current = null;
    }
  }, []);

  const schedule = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const resetHintTimer = useCallback(() => {
    setHintPair(null);
    if (idleTimerRef.current !== null) window.clearTimeout(idleTimerRef.current);
    idleTimerRef.current = window.setTimeout(() => {
      if (!busyRef.current) {
        setHintPair(findValidMove(boardRef.current));
      }
    }, 4500);
  }, []);

  useEffect(() => {
    return () => clearAllTimers();
  }, [clearAllTimers]);

  const addFloat = useCallback((text: string, row: number, col: number, color = '#FDE047') => {
    const id = floatIdRef.current++;
    setFloatingTexts((prev) => [...prev.slice(-6), { id, text, row, col, color }]);
    schedule(() => {
      setFloatingTexts((prev) => prev.filter((f) => f.id !== id));
    }, 950);
  }, [schedule]);

  const startLevel = useCallback(
    (lvl: number) => {
      clearAllTimers();
      const nextGoal = getLevelGoal(lvl);
      const fresh = createInitialBoard();
      setLevel(lvl);
      setBoard(fresh);
      boardRef.current = fresh;
      setSelected(null);
      setScore(0);
      scoreRef.current = 0;
      setCollected(0);
      collectedRef.current = 0;
      setMovesLeft(nextGoal.moves);
      movesRef.current = nextGoal.moves;
      setComboBanner('');
      setFloatingTexts([]);
      setHintPair(null);
      busyRef.current = false;
      setPhase('playing');
      soundFx.tap();
      resetHintTimer();
    },
    [clearAllTimers, resetHintTimer],
  );

  const finalizeLevelCheck = useCallback(
    (lvl: number, finalScore: number, finalCollected: number, remainingMoves: number) => {
      const g = getLevelGoal(lvl);
      if (finalScore >= g.targetScore && finalCollected >= g.collectTarget) {
        const bonus = remainingMoves * 75;
        const total = finalScore + bonus;
        scoreRef.current = total;
        setScore(total);
        setPhase('won');
        busyRef.current = false;
        soundFx.hurray();
        triggerHaptic([35, 60, 45]);
        onFinish(
          total,
          65 + lvl * 20,
          `मिठाई म्याच लेभल ${lvl} जित (${total} अंक)`,
          `Mithai Match Lvl ${lvl} Clear (${total} pts)`,
          true,
        );
        return true;
      }
      if (remainingMoves <= 0) {
        setPhase('lost');
        busyRef.current = false;
        soundFx.sadCry();
        triggerHaptic([60, 50, 80]);
        onFinish(
          finalScore,
          20 + Math.floor(finalScore / 200),
          `मिठाई म्याच लेभल ${lvl} (${finalScore} अंक)`,
          `Mithai Match Lvl ${lvl} (${finalScore} pts)`,
          false,
        );
        return true;
      }
      return false;
    },
    [onFinish],
  );

  const resolveCascade = useCallback(
    (
      initialBoard: Cell[][],
      lvl: number,
      combo: number,
      focusCell?: [number, number],
      forcedClearKeys?: Set<string>,
    ) => {
      const g = getLevelGoal(lvl);
      const runs = findMatchRuns(initialBoard);
      const toClear = new Set<string>(forcedClearKeys ? Array.from(forcedClearKeys) : []);
      const specialsToSpawn: Array<{ r: number; c: number; kind: SweetKind; special: SpecialKind }> = [];

      if (runs.length > 0) {
        for (const run of runs) {
          for (const [r, c] of run.cells) {
            toClear.add(`${r},${c}`);
          }
          if (run.cells.length >= 4) {
            const anchor =
              focusCell && run.cells.some(([rr, cc]) => rr === focusCell[0] && cc === focusCell[1])
                ? focusCell
                : run.cells[Math.floor(run.cells.length / 2)];
            specialsToSpawn.push({
              r: anchor[0],
              c: anchor[1],
              kind: run.kind,
              special: run.cells.length >= 5 ? 'mandala' : run.orientation === 'h' ? 'row' : 'col',
            });
          }
        }
      }

      if (toClear.size === 0) {
        // Check end-of-move win/loss or shuffle if stuck
        if (finalizeLevelCheck(lvl, scoreRef.current, collectedRef.current, movesRef.current)) {
          return;
        }
        if (!findValidMove(initialBoard)) {
          setComboBanner(ne ? 'नयाँ मिठाई सजाउँदै...' : 'Shuffling sweets...');
          const reshuffled = createInitialBoard();
          setBoard(reshuffled);
          boardRef.current = reshuffled;
          schedule(() => setComboBanner(''), 1200);
        } else if (combo <= 1) {
          setComboBanner('');
        }
        busyRef.current = false;
        resetHintTimer();
        return;
      }

      // Chain-trigger any Diyo Row/Col specials caught inside toClear
      const expanded = new Set<string>(toClear);
      let triggeredSpecial = false;
      const queue = Array.from(toClear);
      while (queue.length > 0) {
        const key = queue.pop()!;
        const [r, c] = key.split(',').map(Number);
        const cell = initialBoard[r]?.[c];
        if (!cell) continue;
        if (cell.special === 'row') {
          triggeredSpecial = true;
          for (let cc = 0; cc < GRID_SIZE; cc++) {
            const k2 = `${r},${cc}`;
            if (!expanded.has(k2)) {
              expanded.add(k2);
              queue.push(k2);
            }
          }
        } else if (cell.special === 'col') {
          triggeredSpecial = true;
          for (let rr = 0; rr < GRID_SIZE; rr++) {
            const k2 = `${rr},${c}`;
            if (!expanded.has(k2)) {
              expanded.add(k2);
              queue.push(k2);
            }
          }
        }
      }

      // Score + collect tally
      let newlyCollected = 0;
      const marked = cloneBoard(initialBoard);
      let sumR = 0;
      let sumC = 0;
      let count = 0;
      expanded.forEach((key) => {
        const [r, c] = key.split(',').map(Number);
        const cell = marked[r][c];
        if (cell.kind === g.collectKind) newlyCollected++;
        cell.pop = true;
        sumR += r;
        sumC += c;
        count++;
      });

      const pts = expanded.size * 35 * combo + (triggeredSpecial ? 120 : 0);
      scoreRef.current += pts;
      collectedRef.current += newlyCollected;
      setScore(scoreRef.current);
      setCollected(collectedRef.current);
      setBoard(marked);
      boardRef.current = marked;

      if (count > 0) {
        addFloat(
          `+${pts}${combo > 1 ? ` ×${combo}` : ''}`,
          Math.round(sumR / count),
          Math.round(sumC / count),
          combo >= 3 ? '#FDE047' : combo === 2 ? '#5EEAD4' : '#FFFFFF',
        );
      }

      if (triggeredSpecial) {
        soundFx.bomb();
        setShaking(true);
        triggerHaptic([20, 30, 20]);
        schedule(() => setShaking(false), 260);
      } else {
        playTone(360 + combo * 95, 0.09, 'triangle', 0.075, 520 + combo * 110);
        triggerHaptic(10);
      }

      if (combo >= 4) {
        setComboBanner(ne ? `बबाल कम्बो ×${formatNum(combo, 'ne')}!` : `INCREDIBLE ×${combo}!`);
      } else if (combo === 3) {
        setComboBanner(ne ? 'गज्जब ×३!' : 'AMAZING ×3!');
      } else if (combo === 2) {
        setComboBanner(ne ? 'दामी ×२!' : 'SWEET ×2!');
      } else if (triggeredSpecial) {
        setComboBanner(ne ? 'दियो ब्लास्ट!' : 'DIYO BLAST!');
      }

      // Drop & refill after pop animation
      schedule(() => {
        const next = cloneBoard(marked);
        const spawnMap = new Map<string, { kind: SweetKind; special: SpecialKind }>();
        for (const sp of specialsToSpawn) {
          spawnMap.set(`${sp.r},${sp.c}`, { kind: sp.kind, special: sp.special });
        }

        for (let c = 0; c < GRID_SIZE; c++) {
          const surviving: Cell[] = [];
          for (let r = GRID_SIZE - 1; r >= 0; r--) {
            const key = `${r},${c}`;
            const sp = spawnMap.get(key);
            if (sp) {
              surviving.push(makeCell(sp.kind, sp.special, false));
            } else if (!expanded.has(key)) {
              surviving.push({ ...next[r][c], pop: false, entering: false });
            }
          }
          let rIdx = GRID_SIZE - 1;
          for (const cell of surviving) {
            next[rIdx][c] = cell;
            rIdx--;
          }
          while (rIdx >= 0) {
            next[rIdx][c] = makeCell(undefined, 'none', true);
            rIdx--;
          }
        }

        setBoard(next);
        boardRef.current = next;
        schedule(() => {
          resolveCascade(next, lvl, combo + 1);
        }, 230);
      }, 210);
    },
    [addFloat, finalizeLevelCheck, ne, resetHintTimer, schedule],
  );

  const trySwap = useCallback(
    (r1: number, c1: number, r2: number, c2: number) => {
      if (busyRef.current || phase !== 'playing') return;
      if (Math.abs(r1 - r2) + Math.abs(c1 - c2) !== 1) return;
      if (r2 < 0 || r2 >= GRID_SIZE || c2 < 0 || c2 >= GRID_SIZE) return;

      busyRef.current = true;
      setSelected(null);
      setHintPair(null);

      const swapped = cloneBoard(boardRef.current);
      const a = swapped[r1][c1];
      const b = swapped[r2][c2];
      swapped[r1][c1] = b;
      swapped[r2][c2] = a;

      setBoard(swapped);
      boardRef.current = swapped;

      // Mandala Rainbow special swap clears ALL sweets of the partner color!
      if (a.special === 'mandala' || b.special === 'mandala') {
        movesRef.current -= 1;
        setMovesLeft(movesRef.current);
        const clearKeys = new Set<string>();
        clearKeys.add(`${r1},${c1}`);
        clearKeys.add(`${r2},${c2}`);
        if (a.special === 'mandala' && b.special === 'mandala') {
          for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) clearKeys.add(`${r},${c}`);
          }
        } else {
          const targetKind = a.special === 'mandala' ? b.kind : a.kind;
          for (let r = 0; r < GRID_SIZE; r++) {
            for (let c = 0; c < GRID_SIZE; c++) {
              if (swapped[r][c].kind === targetKind) clearKeys.add(`${r},${c}`);
            }
          }
        }
        setComboBanner(ne ? 'तिहार मण्डला ब्लास्ट!' : 'MANDALA BLAST!');
        schedule(() => resolveCascade(swapped, level, 2, [r2, c2], clearKeys), 160);
        return;
      }

      // Two striped Diyo specials swapped = massive cross blast!
      if (a.special !== 'none' && b.special !== 'none') {
        movesRef.current -= 1;
        setMovesLeft(movesRef.current);
        const clearKeys = new Set<string>();
        for (let i = 0; i < GRID_SIZE; i++) {
          clearKeys.add(`${r2},${i}`);
          clearKeys.add(`${i},${c2}`);
        }
        schedule(() => resolveCascade(swapped, level, 2, [r2, c2], clearKeys), 160);
        return;
      }

      const runs = findMatchRuns(swapped);
      if (runs.length === 0) {
        // Invalid swap: smoothly revert
        soundFx.move();
        schedule(() => {
          const reverted = cloneBoard(swapped);
          const t = reverted[r1][c1];
          reverted[r1][c1] = reverted[r2][c2];
          reverted[r2][c2] = t;
          setBoard(reverted);
          boardRef.current = reverted;
          busyRef.current = false;
          resetHintTimer();
        }, 170);
        return;
      }

      movesRef.current -= 1;
      setMovesLeft(movesRef.current);
      schedule(() => resolveCascade(swapped, level, 1, [r2, c2]), 130);
    },
    [level, ne, phase, resetHintTimer, resolveCascade, schedule],
  );

  const handleCellPointerDown = (r: number, c: number, e: React.PointerEvent<HTMLButtonElement>) => {
    if (busyRef.current || phase !== 'playing') return;
    pointerStartRef.current = { r, c, x: e.clientX, y: e.clientY };
  };

  const handleCellPointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const start = pointerStartRef.current;
    if (!start || busyRef.current || phase !== 'playing') return;
    const dx = e.clientX - start.x;
    const dy = e.clientY - start.y;
    if (Math.hypot(dx, dy) >= 22) {
      pointerStartRef.current = null;
      if (Math.abs(dx) > Math.abs(dy)) {
        trySwap(start.r, start.c, start.r, start.c + (dx > 0 ? 1 : -1));
      } else {
        trySwap(start.r, start.c, start.r + (dy > 0 ? 1 : -1), start.c);
      }
    }
  };

  const handleCellClick = (r: number, c: number) => {
    if (busyRef.current || phase !== 'playing') return;
    if (!selected) {
      soundFx.tap();
      setSelected([r, c]);
      return;
    }
    const [sr, sc] = selected;
    if (sr === r && sc === c) {
      setSelected(null);
      return;
    }
    if (Math.abs(sr - r) + Math.abs(sc - c) === 1) {
      trySwap(sr, sc, r, c);
    } else {
      soundFx.tap();
      setSelected([r, c]);
    }
  };

  const scorePct = Math.min(100, (score / goal.targetScore) * 100);
  const collectDone = Math.min(goal.collectTarget, collected);
  const collectPct = Math.min(100, (collectDone / goal.collectTarget) * 100);
  const stars =
    score >= goal.targetScore * 1.45 ? 3 : score >= goal.targetScore * 1.12 ? 2 : score >= goal.targetScore ? 1 : 0;

  return (
    <div className="relative flex min-h-[100dvh] flex-col items-center bg-[radial-gradient(circle_at_top,#3B1228_0%,#130D24_45%,#090E1A_100%)] text-slate-100 select-none pb-safe">
      {/* Subtle decorative marigold glow orbs */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -left-20 top-10 h-60 w-60 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="absolute -right-16 top-20 h-64 w-64 rounded-full bg-rose-500/10 blur-3xl" />
        <div className="absolute bottom-8 left-1/2 h-56 w-80 -translate-x-1/2 rounded-full bg-teal-500/10 blur-3xl" />
      </div>

      {/* Top Bar */}
      <div className="relative z-10 flex w-full max-w-lg items-center justify-between gap-2 px-3 pt-safe py-3">
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
          className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl bg-slate-950/75 text-slate-100 ring-1 ring-amber-500/30 hover:bg-slate-800"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="text-center">
          <div className="font-display text-lg font-bold tracking-tight text-amber-200 leading-none">
            {ne ? 'मिठाई म्याच' : 'Mithai Match'}
          </div>
          <div className="mt-1 text-[11px] font-medium text-rose-200/80">
            {ne ? `लेभल ${formatNum(level, 'ne')}` : `Level ${level}`}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          aria-label="Sound"
          className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl bg-slate-950/75 text-slate-100 ring-1 ring-amber-500/30 hover:bg-slate-800"
        >
          {soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-slate-500" />}
        </button>
      </div>

      {/* Title Screen */}
      {phase === 'title' ? (
        <div className="relative z-10 flex w-full max-w-md flex-1 flex-col items-center justify-center px-5 pb-10 text-center">
          {/* Festive Sweet Showcase */}
          <div className="mb-5 grid grid-cols-3 gap-3 rounded-3xl bg-slate-950/55 p-4 ring-1 ring-amber-500/35 shadow-2xl backdrop-blur-sm">
            {SWEETS.map((k) => (
              <div
                key={k}
                className="flex flex-col items-center gap-1 rounded-2xl bg-[#1E142D]/90 p-2.5 ring-1 ring-amber-400/20"
              >
                <div className="h-12 w-12">
                  <SweetIcon kind={k} special="none" />
                </div>
                <span className={`text-[11px] font-semibold ${SWEET_META[k].textColor}`}>
                  {ne ? SWEET_META[k].nameNe : SWEET_META[k].nameEn}
                </span>
              </div>
            ))}
          </div>

          <div className="text-xs font-semibold uppercase tracking-widest text-amber-400">
            {ne ? 'नेपाली क्यान्डी क्रस' : 'Nepali Match-3 Festival'}
          </div>
          <h1 className="mt-1 font-display text-4xl font-bold text-white">
            {ne ? 'मिठाई म्याच' : 'Mithai Match'}
          </h1>
          <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
            {ne
              ? 'सेल रोटी, लड्डु, जलेबी, मम, बर्फी र चिया मिलाउनुहोस्! ४ मिलाए दियो ब्लास्ट र ५ मिलाए तिहार मण्डला बन्छ!'
              : 'Swap glossy Sel Roti, Laddu, Jalebi, Momo, Barfi & Chiya! Match 4 for a Diyo Blast and 5 for a rainbow Tihar Mandala!'}
          </p>

          <div className="mt-4 flex items-center gap-4 rounded-2xl bg-slate-950/60 px-5 py-2.5 text-xs ring-1 ring-slate-700/70">
            <span className="text-slate-400">{ne ? 'उच्च अंक' : 'Best Score'}</span>
            <span className="font-mono text-base font-bold tabular-nums text-amber-400">
              {formatNum(bestScore, language)}
            </span>
          </div>

          <button
            type="button"
            onClick={() => startLevel(1)}
            className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-6 text-base font-bold text-slate-950 shadow-xl transition-transform active:scale-[0.98] hover:from-amber-400 hover:to-orange-400"
          >
            <Play className="h-5 w-5 fill-current" />
            <span>{ne ? 'खेल्न सुरु गर्नुहोस्' : 'PLAY MITHAI MATCH'}</span>
          </button>
        </div>
      ) : (
        <div className="relative z-10 flex w-full max-w-lg flex-1 flex-col items-center justify-between gap-3 px-3 pb-4">
          {/* Festive Level HUD Bar */}
          <div className="grid w-full grid-cols-3 gap-2 rounded-2xl bg-[#1A0F28]/90 p-2.5 ring-1 ring-amber-500/35 shadow-xl backdrop-blur-sm">
            {/* Moves remaining */}
            <div className="flex flex-col items-center justify-center rounded-xl bg-slate-950/60 py-1.5 ring-1 ring-rose-500/25">
              <div className="text-[10px] font-medium uppercase tracking-wide text-rose-200/80">
                {ne ? 'चाल' : 'Moves'}
              </div>
              <div
                className={`font-mono text-2xl font-bold tabular-nums leading-tight ${
                  movesLeft <= 4 ? 'text-rose-400 animate-pulse' : 'text-white'
                }`}
              >
                {formatNum(movesLeft, language)}
              </div>
            </div>

            {/* Score & progress bar */}
            <div className="flex flex-col justify-center rounded-xl bg-slate-950/60 px-2.5 py-1.5 ring-1 ring-amber-500/25">
              <div className="flex items-center justify-between text-[10px] font-medium text-amber-200/80">
                <span>{ne ? 'अंक' : 'Score'}</span>
                <span className="font-mono tabular-nums">{formatNum(goal.targetScore, language)}</span>
              </div>
              <div className="font-mono text-lg font-bold tabular-nums text-amber-300 leading-tight">
                {formatNum(score, language)}
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-amber-400 to-rose-400 transition-all duration-300"
                  style={{ width: `${scorePct}%` }}
                />
              </div>
            </div>

            {/* Target Sweet Collection Goal */}
            <div className="flex flex-col items-center justify-center rounded-xl bg-slate-950/60 px-2 py-1.5 ring-1 ring-emerald-500/25">
              <div className="flex items-center gap-1.5">
                <SweetIcon kind={goal.collectKind} special="none" compact />
                <span
                  className={`font-mono text-base font-bold tabular-nums ${
                    collectDone >= goal.collectTarget ? 'text-emerald-400' : 'text-white'
                  }`}
                >
                  {formatNum(collectDone, language)}/{formatNum(goal.collectTarget, language)}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full rounded-full bg-emerald-400 transition-all duration-300"
                  style={{ width: `${collectPct}%` }}
                />
              </div>
            </div>
          </div>

          {/* Dynamic Combo Callout Strip */}
          <div className="flex h-7 items-center justify-center">
            {comboBanner ? (
              <div className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500/25 to-rose-500/25 px-4 py-1 text-xs font-bold tracking-wide text-amber-200 ring-1 ring-amber-400/50 animate-tile-pop">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>{comboBanner}</span>
              </div>
            ) : (
              <div className="flex items-center gap-3 text-[11px] text-amber-100/60">
                <span className="inline-flex items-center gap-1">
                  <Flame className="h-3 w-3 text-amber-400" />
                  {ne ? '४ म्याच = दियो ब्लास्ट' : '4 Match = Diyo Blast'}
                </span>
                <span>·</span>
                <span className="inline-flex items-center gap-1">
                  <Sparkles className="h-3 w-3 text-teal-300" />
                  {ne ? '५ म्याच = मण्डला' : '5 Match = Mandala'}
                </span>
              </div>
            )}
          </div>

          {/* Carved Rosewood & Brass Game Board */}
          <div
            className={`relative w-full max-w-[430px] rounded-[26px] bg-gradient-to-br from-amber-500/55 via-amber-700/40 to-rose-500/50 p-[4px] shadow-[0_20px_50px_rgba(0,0,0,0.65)] ${
              shaking ? 'animate-shake' : ''
            }`}
          >
            <div className="relative grid aspect-square w-full grid-cols-7 grid-rows-7 gap-[3px] rounded-[22px] bg-[#160C20] p-[6px] sm:gap-1 sm:p-2 touch-none">
              {board.map((row, r) =>
                row.map((cell, c) => {
                  const isSel = selected?.[0] === r && selected?.[1] === c;
                  const isHint =
                    hintPair &&
                    ((hintPair[0][0] === r && hintPair[0][1] === c) ||
                      (hintPair[1][0] === r && hintPair[1][1] === c));
                  return (
                    <button
                      key={cell.id}
                      type="button"
                      onPointerDown={(e) => handleCellPointerDown(r, c, e)}
                      onPointerMove={handleCellPointerMove}
                      onPointerUp={() => {
                        pointerStartRef.current = null;
                      }}
                      onClick={() => handleCellClick(r, c)}
                      className={`relative flex items-center justify-center rounded-xl transition-transform duration-150 ${
                        (r + c) % 2 === 0 ? 'bg-[#241536]' : 'bg-[#1D102D]'
                      } ${
                        isSel
                          ? 'z-10 scale-110 ring-2 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.75)]'
                          : isHint
                            ? 'ring-2 ring-teal-300/80 animate-pulse'
                            : 'ring-1 ring-white/5 hover:brightness-110'
                      } ${
                        cell.pop
                          ? 'scale-0 opacity-0 duration-200'
                          : cell.entering
                            ? 'animate-tile-pop'
                            : 'scale-100 opacity-100'
                      }`}
                      style={
                        isSel
                          ? { backgroundColor: SWEET_META[cell.kind].bgGlow }
                          : undefined
                      }
                    >
                      <SweetIcon kind={cell.kind} special={cell.special} />
                    </button>
                  );
                }),
              )}

              {/* Floating Score Popups */}
              {floatingTexts.map((ft) => (
                <div
                  key={ft.id}
                  className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-1/2 font-mono text-sm font-black drop-shadow-[0_2px_4px_rgba(0,0,0,0.9)] animate-float-up"
                  style={{
                    left: `${((ft.col + 0.5) / GRID_SIZE) * 100}%`,
                    top: `${((ft.row + 0.5) / GRID_SIZE) * 100}%`,
                    color: ft.color,
                  }}
                >
                  {ft.text}
                </div>
              ))}
            </div>
          </div>

          {/* Bottom helper bar */}
          <div className="flex w-full max-w-[430px] items-center justify-between gap-3 pt-1">
            <div className="text-xs text-slate-300/85">
              {ne
                ? 'स्वाइप वा ट्याप गरेर मिठाई साट्नुहोस्'
                : 'Swipe or tap 2 adjacent sweets to swap'}
            </div>
            <button
              type="button"
              onClick={() => startLevel(level)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-slate-900/80 px-3 text-xs font-semibold text-amber-200 ring-1 ring-amber-500/30 hover:bg-slate-800"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{ne ? 'फेरि' : 'Restart'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Win / Loss Outcome Modal */}
      {(phase === 'won' || phase === 'lost') && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-[#070B14]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-sm rounded-3xl bg-[#1A1026] p-6 text-center shadow-2xl ring-1 ring-amber-400/40">
            <div
              className={`text-xs font-bold uppercase tracking-widest ${
                phase === 'won' ? 'text-amber-400' : 'text-rose-400'
              }`}
            >
              {phase === 'won'
                ? ne
                  ? 'हुर्रे! लेभल पूरा!'
                  : 'HURRAY! LEVEL CLEAR!'
                : ne
                  ? 'ओहो! चाल सकियो!'
                  : 'OUT OF MOVES!'}
            </div>
            <h2 className="mt-1 font-display text-3xl font-bold text-white">
              {phase === 'won'
                ? ne
                  ? `लेभल ${formatNum(level, 'ne')} जित!`
                  : `Level ${level} Won!`
                : ne
                  ? 'फेरि प्रयास गर्नुहोस्'
                  : 'So Close!'}
            </h2>

            {phase === 'won' && (
              <div className="mt-3 flex items-center justify-center gap-2">
                {[1, 2, 3].map((idx) => (
                  <Star
                    key={idx}
                    className={`h-8 w-8 ${
                      idx <= stars
                        ? 'fill-amber-400 text-amber-300 drop-shadow-[0_0_8px_rgba(251,191,36,0.7)]'
                        : 'text-slate-700'
                    }`}
                  />
                ))}
              </div>
            )}

            <div className="mt-4 grid grid-cols-2 gap-2.5 rounded-2xl bg-slate-950/70 p-3.5 ring-1 ring-slate-800">
              <div>
                <div className="text-[11px] text-slate-400">{ne ? 'अंक' : 'Score'}</div>
                <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-amber-300">
                  {formatNum(score, language)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">
                  {ne ? SWEET_META[goal.collectKind].nameNe : SWEET_META[goal.collectKind].nameEn}
                </div>
                <div className="mt-0.5 font-mono text-xl font-bold tabular-nums text-emerald-400">
                  {formatNum(collectDone, language)}/{formatNum(goal.collectTarget, language)}
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={onBack}
                className="flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-slate-800 px-4 text-sm font-semibold text-slate-100 hover:bg-slate-700"
              >
                {ne ? 'मेनु' : 'Hub'}
              </button>
              <button
                type="button"
                onClick={() => startLevel(phase === 'won' ? level + 1 : level)}
                className="flex min-h-[48px] flex-[1.6] items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-4 text-sm font-bold text-slate-950 hover:from-amber-400 hover:to-orange-400"
              >
                {phase === 'won' ? <Play className="h-4 w-4 fill-current" /> : <RotateCcw className="h-4 w-4" />}
                <span>
                  {phase === 'won'
                    ? ne
                      ? 'अर्को लेभल'
                      : 'Next Level'
                    : ne
                      ? 'फेरि खेल्नुहोस्'
                      : 'Try Again'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
