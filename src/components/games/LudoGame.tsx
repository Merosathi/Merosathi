import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Dices, Hand, RotateCcw, ShieldCheck, Trophy, Volume2, VolumeX } from 'lucide-react';
import type { Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { soundFx, triggerHaptic } from '../../utils/sound';
import { LudoDice3D } from '../LudoDice3D';

interface LudoGameProps {
  totalWins: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (didWin: boolean, labelNe: string, labelEn: string) => void;
}

type ColorIdx = 0 | 1 | 2 | 3; // 0=Red(You), 1=Green, 2=Yellow, 3=Blue
type LudoMode = 'free' | 'classic';

interface TokenState {
  /** Progress along classic track: -1=base, 0..50=outer, 51..55=home lane, 56=finished */
  progress: number;
  /** Optional custom [row, col] coordinate when dragged/placed freely anywhere on the board */
  freeCoord: [number, number] | null;
}

const COLOR_INFO: Array<{
  nameEn: string;
  nameNe: string;
  hex: string;
  dark: string;
  light: string;
  bgClass: string;
  startTrack: number;
  homeCoords: Array<[number, number]>;
  laneCoords: Array<[number, number]>;
}> = [
  {
    nameEn: 'Red',
    nameNe: 'रातो',
    hex: '#EF4444',
    dark: '#991B1B',
    light: '#FCA5A5',
    bgClass: 'bg-rose-500',
    startTrack: 0,
    homeCoords: [
      [11, 2],
      [11, 3],
      [12, 2],
      [12, 3],
    ],
    laneCoords: [
      [13, 7],
      [12, 7],
      [11, 7],
      [10, 7],
      [9, 7],
    ],
  },
  {
    nameEn: 'Green',
    nameNe: 'हरियो',
    hex: '#10B981',
    dark: '#065F46',
    light: '#6EE7B7',
    bgClass: 'bg-emerald-500',
    startTrack: 13,
    homeCoords: [
      [2, 2],
      [2, 3],
      [3, 2],
      [3, 3],
    ],
    laneCoords: [
      [7, 1],
      [7, 2],
      [7, 3],
      [7, 4],
      [7, 5],
    ],
  },
  {
    nameEn: 'Yellow',
    nameNe: 'पहेंलो',
    hex: '#F59E0B',
    dark: '#92400E',
    light: '#FDE68A',
    bgClass: 'bg-amber-500',
    startTrack: 26,
    homeCoords: [
      [2, 11],
      [2, 12],
      [3, 11],
      [3, 12],
    ],
    laneCoords: [
      [1, 7],
      [2, 7],
      [3, 7],
      [4, 7],
      [5, 7],
    ],
  },
  {
    nameEn: 'Blue',
    nameNe: 'निलो',
    hex: '#3B82F6',
    dark: '#1E40AF',
    light: '#93C5FD',
    bgClass: 'bg-blue-500',
    startTrack: 39,
    homeCoords: [
      [11, 11],
      [11, 12],
      [12, 11],
      [12, 12],
    ],
    laneCoords: [
      [7, 13],
      [7, 12],
      [7, 11],
      [7, 10],
      [7, 9],
    ],
  },
];

// Standard 52-cell clockwise outer Ludo track [row, col] on 15x15 grid
const OUTER_TRACK: Array<[number, number]> = [
  [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  [7, 0], [6, 0],
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  [0, 7], [0, 8],
  [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  [7, 14], [8, 14],
  [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  [14, 7], [14, 6],
];

const SAFE_TRACK_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);

function createInitialTokens(): TokenState[][] {
  return [0, 1, 2, 3].map(() =>
    [0, 1, 2, 3].map(() => ({ progress: -1, freeCoord: null })),
  );
}

function getTokenGridCoord(player: ColorIdx, tokenIdx: number, tok: TokenState): [number, number] {
  if (tok.freeCoord) return tok.freeCoord;
  const p = tok.progress;
  if (p === -1) return COLOR_INFO[player].homeCoords[tokenIdx];
  if (p >= 0 && p <= 50) {
    const absIdx = (COLOR_INFO[player].startTrack + p) % 52;
    return OUTER_TRACK[absIdx];
  }
  if (p >= 51 && p <= 55) {
    return COLOR_INFO[player].laneCoords[p - 51];
  }
  return [7, 7];
}

function isCenterHome(r: number, c: number): boolean {
  return r >= 6 && r <= 8 && c >= 6 && c <= 8;
}

function gridToProgress(player: ColorIdx, r: number, c: number): number | null {
  if (isCenterHome(r, c)) return 56;
  const laneIdx = COLOR_INFO[player].laneCoords.findIndex(([lr, lc]) => lr === r && lc === c);
  if (laneIdx >= 0) return 51 + laneIdx;
  const outerIdx = OUTER_TRACK.findIndex(([or, oc]) => or === r && oc === c);
  if (outerIdx >= 0) {
    return (outerIdx - COLOR_INFO[player].startTrack + 52) % 52;
  }
  const homeIdx = COLOR_INFO[player].homeCoords.findIndex(([hr, hc]) => hr === r && hc === c);
  if (homeIdx >= 0) return -1;
  return null;
}

function canMoveToken(tok: TokenState, dice: number, mode: LudoMode): boolean {
  if (tok.progress === 56) return false;
  if (mode === 'free') return true;
  if (tok.progress === -1) return dice === 6;
  return tok.progress + dice <= 56;
}

export const LudoGame: React.FC<LudoGameProps> = ({
  totalWins,
  language,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const ne = language === 'ne';
  const [humanCount, setHumanCount] = useState<1 | 2 | 3 | 4>(1);
  const [ludoMode, setLudoMode] = useState<LudoMode>('free');
  const [tokens, setTokens] = useState<TokenState[][]>(() => createInitialTokens());
  const [turn, setTurn] = useState<ColorIdx>(0);
  const [dice, setDice] = useState<number | null>(null);
  const [displayDice, setDisplayDice] = useState<number>(6);
  const [rolling, setRolling] = useState(false);
  const [selectedToken, setSelectedToken] = useState<{ p: ColorIdx; t: number } | null>(null);
  const [dragging, setDragging] = useState<{ p: ColorIdx; t: number; x: number; y: number } | null>(
    null,
  );
  const [statusMsg, setStatusMsg] = useState(
    ne
      ? 'गोटी तानेर जता पनि लैजानुहोस् वा पासा फाल्नुहोस्!'
      : 'Drag any token anywhere or roll the dice!',
  );
  const [winner, setWinner] = useState<ColorIdx | null>(null);
  const reportedRef = useRef(false);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragMovedRef = useRef(false);

  const cellSize = 20;

  const seatLabel = useCallback(
    (seat: ColorIdx) => {
      const c = COLOR_INFO[seat];
      const name = ne ? c.nameNe : c.nameEn;
      return seat < humanCount ? `P${seat + 1} (${name})` : `${name} AI`;
    },
    [humanCount, ne],
  );

  const resetGame = useCallback(
    (nextHumans?: 1 | 2 | 3 | 4, nextMode?: LudoMode) => {
      const h = nextHumans ?? humanCount;
      const m = nextMode ?? ludoMode;
      if (nextHumans) setHumanCount(nextHumans);
      if (nextMode) setLudoMode(nextMode);
      setTokens(createInitialTokens());
      setTurn(0);
      setDice(null);
      setRolling(false);
      setSelectedToken(null);
      setDragging(null);
      setWinner(null);
      setStatusMsg(
        m === 'free'
          ? ne
            ? 'फ्री मोड: गोटी तानेर जता पनि दौडाउनुहोस् वा पासा फाल्नुहोस्!'
            : 'Free Move: drag any token anywhere or roll the dice!'
          : ne
            ? h > 1
              ? 'P1 (रातो) को पालो — पासा फाल्नुहोस्!'
              : 'तपाईंको पालो — पासा फाल्नुहोस्!'
            : h > 1
              ? 'P1 (Red) turn — roll the dice!'
              : 'Your turn — roll the dice!',
      );
      reportedRef.current = false;
      soundFx.tap();
    },
    [humanCount, ludoMode, ne],
  );

  const checkWinnerAndCelebrate = useCallback(
    (nextTokens: TokenState[][], actor: ColorIdx) => {
      if (nextTokens[actor].every((v) => v.progress === 56)) {
        setWinner(actor);
        setDice(null);
        setSelectedToken(null);
        setStatusMsg(
          ne
            ? `बधाई छ! ${COLOR_INFO[actor].nameNe} ले जित्यो! 🎉`
            : `Congratulations! ${COLOR_INFO[actor].nameEn} won! 🎉`,
        );
        if (!reportedRef.current) {
          reportedRef.current = true;
          const didWin = actor === 0 || actor < humanCount;
          if (didWin) soundFx.win();
          else soundFx.gameOver();
          triggerHaptic([40, 40, 80]);
          onFinish(
            didWin,
            didWin ? 'लुडो विजेता' : `${COLOR_INFO[actor].nameNe} विजयी`,
            didWin ? 'Won Ludo!' : `${COLOR_INFO[actor].nameEn} won`,
          );
        }
        return true;
      }
      return false;
    },
    [humanCount, ne, onFinish],
  );

  const movableTokens = useMemo(() => {
    if (dice === null || winner !== null) return [];
    const list: number[] = [];
    tokens[turn].forEach((tok, idx) => {
      if (canMoveToken(tok, dice, ludoMode)) list.push(idx);
    });
    return list;
  }, [tokens, turn, dice, winner, ludoMode]);

  const applyTokenMove = useCallback(
    (player: ColorIdx, tokenIdx: number, rolled: number) => {
      let capturedAny = false;
      let reachedHome = false;
      let playerWon = false;

      setTokens((prev) => {
        const next = prev.map((arr) => arr.map((item) => ({ ...item })));
        const curTok = next[player][tokenIdx];
        const rawNext = curTok.progress === -1 ? (ludoMode === 'free' ? rolled - 1 : 0) : curTok.progress + rolled;
        const nextProg = Math.min(56, Math.max(0, rawNext));
        next[player][tokenIdx] = { progress: nextProg, freeCoord: null };

        if (nextProg === 56) {
          reachedHome = true;
        }

        // Check capture on outer track (non-safe cells)
        if (nextProg >= 0 && nextProg <= 50) {
          const absIdx = (COLOR_INFO[player].startTrack + nextProg) % 52;
          if (!SAFE_TRACK_INDICES.has(absIdx)) {
            for (let p = 0; p < 4; p++) {
              if (p === player) continue;
              for (let t = 0; t < 4; t++) {
                const opp = next[p][t];
                if (!opp.freeCoord && opp.progress >= 0 && opp.progress <= 50) {
                  const oppAbs = (COLOR_INFO[p].startTrack + opp.progress) % 52;
                  if (oppAbs === absIdx) {
                    next[p][t] = { progress: -1, freeCoord: null };
                    capturedAny = true;
                  }
                }
              }
            }
          }
        }

        if (next[player].every((v) => v.progress === 56)) {
          playerWon = true;
        }
        return next;
      });

      if (capturedAny) {
        soundFx.capture();
        triggerHaptic([35, 30, 35]);
      } else if (reachedHome) {
        soundFx.coin();
        triggerHaptic([20, 20]);
      } else {
        soundFx.move();
        triggerHaptic(14);
      }

      if (playerWon) {
        setWinner(player);
        setDice(null);
        setSelectedToken(null);
        setStatusMsg(
          ne
            ? `बधाई छ! ${COLOR_INFO[player].nameNe} ले जित्यो! 🎉`
            : `Congratulations! ${COLOR_INFO[player].nameEn} won! 🎉`,
        );
        if (!reportedRef.current) {
          reportedRef.current = true;
          const didWin = player === 0 || player < humanCount;
          if (didWin) soundFx.win();
          else soundFx.gameOver();
          triggerHaptic([50, 40, 90]);
          onFinish(
            didWin,
            didWin ? 'लुडो विजेता' : `${COLOR_INFO[player].nameNe} विजयी`,
            didWin ? 'Won Ludo!' : `${COLOR_INFO[player].nameEn} won`,
          );
        }
        return;
      }

      const bonusTurn = rolled === 6 || capturedAny || reachedHome;
      setDice(null);
      setSelectedToken(null);
      if (bonusTurn) {
        setStatusMsg(
          capturedAny
            ? ne
              ? `${seatLabel(player)} ले गोटी काट्यो! फेरि पालो।`
              : `${seatLabel(player)} captured! Bonus turn.`
            : rolled === 6
              ? ne
                ? `${seatLabel(player)} लाई ६ पर्यो! फेरि पासा फाल्नुहोस्।`
                : `${seatLabel(player)} rolled 6! Roll again.`
              : ne
                ? `${seatLabel(player)} घर पुग्यो! बोनस पालो।`
                : `${seatLabel(player)} reached home! Bonus turn.`,
        );
      } else {
        const nextTurn = ((player + 1) % 4) as ColorIdx;
        setTurn(nextTurn);
        setStatusMsg(ne ? `${seatLabel(nextTurn)} को पालो` : `${seatLabel(nextTurn)} turn`);
      }
    },
    [humanCount, ludoMode, ne, onFinish, seatLabel],
  );

  /** Place any token freely onto ANY board cell [r, c] in Free Mode */
  const moveTokenFreelyToCell = useCallback(
    (player: ColorIdx, tokenIdx: number, targetR: number, targetC: number) => {
      const clampedR = Math.max(0, Math.min(14, targetR));
      const clampedC = Math.max(0, Math.min(14, targetC));
      const mappedProg = gridToProgress(player, clampedR, clampedC);

      let capturedAny = false;
      let reachedHome = false;
      let nextSnapshot: TokenState[][] = [];

      setTokens((prev) => {
        const next = prev.map((arr) => arr.map((item) => ({ ...item })));
        if (mappedProg !== null) {
          next[player][tokenIdx] = { progress: mappedProg, freeCoord: null };
          if (mappedProg === 56) reachedHome = true;
        } else {
          // Put token freely at the exact cell even outside the standard track
          next[player][tokenIdx] = { progress: Math.max(0, next[player][tokenIdx].progress), freeCoord: [clampedR, clampedC] };
        }

        // Capture opponent sitting on the exact same cell
        for (let p = 0; p < 4; p++) {
          if (p === player) continue;
          for (let t = 0; t < 4; t++) {
            const [or, oc] = getTokenGridCoord(p as ColorIdx, t, next[p][t]);
            if (or === clampedR && oc === clampedC && !isCenterHome(clampedR, clampedC)) {
              const isSafe =
                mappedProg !== null &&
                mappedProg >= 0 &&
                mappedProg <= 50 &&
                SAFE_TRACK_INDICES.has((COLOR_INFO[player].startTrack + mappedProg) % 52);
              if (!isSafe) {
                next[p][t] = { progress: -1, freeCoord: null };
                capturedAny = true;
              }
            }
          }
        }
        nextSnapshot = next;
        return next;
      });

      if (capturedAny) {
        soundFx.capture();
        triggerHaptic([35, 25, 35]);
        setStatusMsg(ne ? 'गोटी काटियो! गज्जब चाल!' : 'Captured opponent token!');
      } else if (reachedHome) {
        soundFx.coin();
        triggerHaptic([20, 20]);
        setStatusMsg(ne ? 'गोटी घर पुग्यो!' : 'Token reached center home!');
      } else {
        soundFx.move();
        triggerHaptic(14);
        setStatusMsg(
          ne
            ? 'गोटी सारियो — अर्को गोटी तानेर वा ट्याप गरेर सार्नुहोस्।'
            : 'Token moved — drag or tap any token to keep moving.',
        );
      }

      setSelectedToken(null);
      setDice(null);

      window.setTimeout(() => {
        if (nextSnapshot.length === 4) {
          checkWinnerAndCelebrate(nextSnapshot, player);
        }
      }, 20);
    },
    [checkWinnerAndCelebrate, ne],
  );

  const rollDice = useCallback(
    (player: ColorIdx) => {
      if (rolling || dice !== null || winner !== null) return;
      setRolling(true);
      setSelectedToken(null);
      soundFx.diceRoll();
      const rolled = 1 + Math.floor(Math.random() * 6);
      window.setTimeout(() => {
        setRolling(false);
        setDisplayDice(rolled);
        setDice(rolled);
        const valid = tokens[player]
          .map((tok, i) => (canMoveToken(tok, rolled, ludoMode) ? i : -1))
          .filter((i) => i >= 0);

        if (valid.length === 0) {
          setStatusMsg(
            ne
              ? `${seatLabel(player)} लाई ${formatNum(rolled, 'ne')} पर्यो — चाल छैन।`
              : `${seatLabel(player)} rolled ${rolled} — no move.`,
          );
          window.setTimeout(() => {
            setDice(null);
            const nextTurn = ((player + 1) % 4) as ColorIdx;
            setTurn(nextTurn);
            setStatusMsg(ne ? `${seatLabel(nextTurn)} को पालो` : `${seatLabel(nextTurn)} turn`);
          }, 680);
        } else if (player < humanCount && valid.length === 1 && ludoMode === 'classic') {
          setStatusMsg(
            ne
              ? `${seatLabel(player)} लाई ${formatNum(rolled, 'ne')} पर्यो!`
              : `${seatLabel(player)} rolled ${rolled}!`,
          );
          window.setTimeout(() => {
            applyTokenMove(player, valid[0], rolled);
          }, 340);
        } else {
          setStatusMsg(
            player < humanCount
              ? ne
                ? `${formatNum(rolled, 'ne')} पर्यो! चम्किरहेको गोटी ट्याप गर्नुहोस्`
                : `Rolled ${rolled}! Tap a glowing token`
              : ne
                ? `${seatLabel(player)} लाई ${formatNum(rolled, 'ne')} पर्यो`
                : `${seatLabel(player)} rolled ${rolled}`,
          );
        }
      }, 420);
    },
    [rolling, dice, winner, tokens, ludoMode, ne, seatLabel, humanCount, applyTokenMove],
  );

  // Automatic AI turns (only seats >= humanCount)
  useEffect(() => {
    if (winner !== null || turn < humanCount) return;
    if (dice === null && !rolling) {
      const t = window.setTimeout(() => rollDice(turn), 560);
      return () => window.clearTimeout(t);
    }
    if (dice !== null && movableTokens.length > 0) {
      const t = window.setTimeout(() => {
        let chosen = movableTokens[0];
        let bestWeight = -99;
        for (const ti of movableTokens) {
          const cur = tokens[turn][ti].progress;
          const nextProg = cur === -1 ? (ludoMode === 'free' ? dice - 1 : 0) : Math.min(56, cur + dice);
          let weight = nextProg * 0.4;
          if (cur === -1) weight += 28;
          if (nextProg === 56) weight += 50;
          if (nextProg >= 0 && nextProg <= 50) {
            const absIdx = (COLOR_INFO[turn].startTrack + nextProg) % 52;
            if (!SAFE_TRACK_INDICES.has(absIdx)) {
              for (let p = 0; p < 4; p++) {
                if (p === turn) continue;
                for (let k = 0; k < 4; k++) {
                  const opp = tokens[p][k];
                  if (!opp.freeCoord && opp.progress >= 0 && opp.progress <= 50) {
                    const opAbs = (COLOR_INFO[p].startTrack + opp.progress) % 52;
                    if (opAbs === absIdx) weight += 60;
                  }
                }
              }
            }
          }
          if (weight > bestWeight) {
            bestWeight = weight;
            chosen = ti;
          }
        }
        applyTokenMove(turn, chosen, dice);
      }, 520);
      return () => window.clearTimeout(t);
    }
  }, [turn, humanCount, dice, rolling, winner, movableTokens, tokens, ludoMode, rollDice, applyTokenMove]);

  // Convert pointer coordinates to SVG 300x300 space
  const pointerToSvg = (e: React.PointerEvent): { x: number; y: number } | null => {
    const svg = svgRef.current;
    if (!svg) return null;
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    return {
      x: ((e.clientX - rect.left) / rect.width) * 300,
      y: ((e.clientY - rect.top) / rect.height) * 300,
    };
  };

  const handleTokenPointerDown = (e: React.PointerEvent, pIdx: ColorIdx, tIdx: number) => {
    if (winner !== null) return;
    if (ludoMode === 'free') {
      e.stopPropagation();
      const pt = pointerToSvg(e);
      if (!pt) return;
      dragMovedRef.current = false;
      (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
      setDragging({ p: pIdx, t: tIdx, x: pt.x, y: pt.y });
    }
  };

  const handleSvgPointerMove = (e: React.PointerEvent) => {
    if (!dragging) return;
    const pt = pointerToSvg(e);
    if (!pt) return;
    const dist = Math.hypot(pt.x - dragging.x, pt.y - dragging.y);
    if (dist > 3) dragMovedRef.current = true;
    setDragging((prev) => (prev ? { ...prev, x: pt.x, y: pt.y } : null));
  };

  const handleSvgPointerUp = (e: React.PointerEvent) => {
    if (!dragging) return;
    const pt = pointerToSvg(e);
    const current = dragging;
    setDragging(null);

    if (dragMovedRef.current && pt) {
      const col = Math.floor(pt.x / cellSize);
      const row = Math.floor(pt.y / cellSize);
      moveTokenFreelyToCell(current.p, current.t, row, col);
      return;
    }

    // Short tap on a token
    if (dice !== null && current.p === turn && movableTokens.includes(current.t)) {
      applyTokenMove(current.p, current.t, dice);
      return;
    }
    soundFx.tap();
    if (selectedToken?.p === current.p && selectedToken.t === current.t) {
      setSelectedToken(null);
    } else {
      setSelectedToken({ p: current.p, t: current.t });
      setStatusMsg(
        ne
          ? 'अब बोर्डको जुनसुकै कोठामा ट्याप गर्नुहोस् — गोटी त्यहाँ जान्छ!'
          : 'Tap any cell on the board to move this token there!',
      );
    }
  };

  const handleBoardCellTap = (e: React.MouseEvent) => {
    if (ludoMode !== 'free' || !selectedToken || winner !== null) return;
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 300;
    const y = ((e.clientY - rect.top) / rect.height) * 300;
    const col = Math.floor(x / cellSize);
    const row = Math.floor(y / cellSize);
    moveTokenFreelyToCell(selectedToken.p, selectedToken.t, row, col);
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3 px-4 pb-10 pt-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[42px] items-center gap-2 rounded-xl bg-slate-800/90 px-3.5 text-sm font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{ne ? 'फर्कनुहोस्' : 'Back'}</span>
        </button>

        <div className="text-center">
          <div className="font-display text-base font-bold text-white">{ne ? 'लुडो' : 'Ludo'}</div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            {ne ? `जित: ${formatNum(totalWins, 'ne')}` : `Wins: ${totalWins}`}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          aria-label="Sound"
          className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 hover:bg-slate-700"
        >
          {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
        </button>
      </div>

      {/* Mode Switch: Free Anywhere vs Classic Rules */}
      <div className="grid grid-cols-2 gap-1.5 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
        <button
          type="button"
          onClick={() => resetGame(undefined, 'free')}
          className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
            ludoMode === 'free'
              ? 'bg-emerald-500 text-slate-950'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <Hand className="h-3.5 w-3.5" />
          <span>{ne ? 'जता पनि सार्ने (Free)' : 'Free Move (Anywhere)'}</span>
        </button>
        <button
          type="button"
          onClick={() => resetGame(undefined, 'classic')}
          className={`flex min-h-[38px] items-center justify-center gap-1.5 rounded-lg px-2 text-xs font-semibold transition-colors whitespace-nowrap ${
            ludoMode === 'classic'
              ? 'bg-amber-500 text-slate-950'
              : 'text-slate-300 hover:bg-slate-800'
          }`}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>{ne ? 'नियम अनुसार (Classic)' : 'Classic Rules'}</span>
        </button>
      </div>

      {/* Friends Player Count Mode */}
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
        {([1, 2, 3, 4] as const).map((cnt) => (
          <button
            key={cnt}
            type="button"
            onClick={() => resetGame(cnt)}
            className={`min-h-[36px] rounded-lg px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              humanCount === cnt
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {cnt === 1 ? (ne ? '१P vs AI' : '1P vs AI') : ne ? `${formatNum(cnt, 'ne')}P साथी` : `${cnt}P Friends`}
          </button>
        ))}
      </div>

      {/* Turn / Status */}
      <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-900 px-3.5 py-2.5 text-xs sm:text-sm ring-1 ring-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={`h-3 w-3 rounded-full shrink-0 ring-2 ring-white/50 ${COLOR_INFO[turn].bgClass}`} />
          <span className="truncate font-medium text-slate-100">{statusMsg}</span>
        </div>
        <button
          type="button"
          onClick={() => resetGame()}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>{ne ? 'नयाँ' : 'New'}</span>
        </button>
      </div>

      {/* Congratulations Banner on Win */}
      {winner !== null && (
        <div className="flex flex-col items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500/20 via-emerald-500/20 to-amber-500/20 p-4 text-center ring-2 ring-amber-400/70">
          <div className="flex items-center gap-2 font-display text-xl font-extrabold text-amber-300">
            <Trophy className="h-6 w-6 text-amber-400" />
            <span>Congratulations! 🎉</span>
          </div>
          <div className="text-sm font-semibold text-white">
            {ne
              ? `बधाई छ! ${COLOR_INFO[winner].nameNe} ले लुडो जित्यो!`
              : `${COLOR_INFO[winner].nameEn} won the Ludo match!`}
          </div>
          <button
            type="button"
            onClick={() => resetGame()}
            className="mt-1 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500 px-5 text-xs font-bold text-slate-950 hover:bg-amber-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{ne ? 'फेरि खेल्नुहोस्' : 'Play Again'}</span>
          </button>
        </div>
      )}

      {/* Ludo 15x15 SVG Board */}
      <div className="relative mx-auto aspect-square w-full max-w-[460px] select-none overflow-hidden rounded-2xl bg-[#F8F5EE] p-1.5 shadow-2xl ring-2 ring-amber-700/60">
        <svg
          ref={svgRef}
          viewBox="0 0 300 300"
          onClick={handleBoardCellTap}
          onPointerMove={handleSvgPointerMove}
          onPointerUp={handleSvgPointerUp}
          onPointerCancel={() => setDragging(null)}
          className="h-full w-full touch-none"
        >
          {/* Outer grid base */}
          <rect x="0" y="0" width="300" height="300" fill="#FAF8F5" />

          {/* 4 Base Yards — vivid classic style matching user reference */}
          <rect x="0" y="0" width="120" height="120" fill="#008A00" />
          <rect x="14" y="14" width="92" height="92" rx="14" fill="#FFFFFF" stroke="#065F46" strokeWidth="1.4" />
          <rect x="180" y="0" width="120" height="120" fill="#FACC15" />
          <rect x="194" y="14" width="92" height="92" rx="14" fill="#FFFFFF" stroke="#A16207" strokeWidth="1.4" />
          <rect x="0" y="180" width="120" height="120" fill="#FF0000" />
          <rect x="14" y="194" width="92" height="92" rx="14" fill="#FFFFFF" stroke="#991B1B" strokeWidth="1.4" />
          <rect x="180" y="180" width="120" height="120" fill="#0EA5E9" />
          <rect x="194" y="194" width="92" height="92" rx="14" fill="#FFFFFF" stroke="#0369A1" strokeWidth="1.4" />

          {/* Outer Track Cells */}
          {OUTER_TRACK.map(([r, c], i) => {
            const fill =
              i === 0
                ? '#FCA5A5'
                : i === 13
                  ? '#86EFAC'
                  : i === 26
                    ? '#FEF08A'
                    : i === 39
                      ? '#7DD3FC'
                      : '#ECF6FD';
            return (
              <g key={`track-${i}`}>
                <rect
                  x={c * cellSize}
                  y={r * cellSize}
                  width={cellSize}
                  height={cellSize}
                  fill={fill}
                  stroke="#0F172A"
                  strokeWidth="0.95"
                />
                {SAFE_TRACK_INDICES.has(i) && (
                  <text
                    x={c * cellSize + 10}
                    y={r * cellSize + 13.5}
                    textAnchor="middle"
                    fontSize="11"
                    fill="#334155"
                  >
                    ★
                  </text>
                )}
              </g>
            );
          })}

          {/* Colored Home Lanes */}
          {COLOR_INFO.map((ci, pIdx) =>
            ci.laneCoords.map(([r, c], j) => (
              <rect
                key={`lane-${pIdx}-${j}`}
                x={c * cellSize}
                y={r * cellSize}
                width={cellSize}
                height={cellSize}
                fill={ci.hex}
                stroke="#FFFFFF"
                strokeWidth="1"
              />
            )),
          )}

          {/* Center Goal Triangles */}
          <polygon points="120,120 180,120 150,150" fill="#F59E0B" stroke="#FFFFFF" strokeWidth="0.8" />
          <polygon points="120,180 180,180 150,150" fill="#EF4444" stroke="#FFFFFF" strokeWidth="0.8" />
          <polygon points="120,120 120,180 150,150" fill="#10B981" stroke="#FFFFFF" strokeWidth="0.8" />
          <polygon points="180,120 180,180 150,150" fill="#3B82F6" stroke="#FFFFFF" strokeWidth="0.8" />
          <circle cx="150" cy="150" r="8" fill="#FFFFFF" stroke="#0F172A" strokeWidth="1.2" />
          <text x="150" y="153.5" textAnchor="middle" fontSize="9" fontWeight="bold" fill="#0F172A">
            ★
          </text>

          {/* Base circles */}
          {COLOR_INFO.map((ci, pIdx) =>
            ci.homeCoords.map(([r, c], tIdx) => (
              <circle
                key={`base-${pIdx}-${tIdx}`}
                cx={c * cellSize + 10}
                cy={r * cellSize + 10}
                r="8.8"
                fill="#E2E8F0"
                stroke={ci.dark}
                strokeWidth="1.2"
                strokeDasharray="2 1.5"
              />
            )),
          )}

          {/* Highlighted bold 3D Ludo Tokens (drawn on top so always crystal-clear!) */}
          {tokens.map((playerTokens, pIdx) =>
            playerTokens.map((tok, tIdx) => {
              const isBeingDragged = dragging?.p === pIdx && dragging.t === tIdx;
              const [r, c] = getTokenGridCoord(pIdx as ColorIdx, tIdx, tok);
              const jitterX = (tIdx % 2 === 0 ? -1 : 1) * (tok.progress === -1 || tok.progress === 56 || tok.freeCoord ? 0 : 2.3);
              const jitterY = (tIdx < 2 ? -1 : 1) * (tok.progress === -1 || tok.progress === 56 || tok.freeCoord ? 0 : 2.3);
              const cx = isBeingDragged ? dragging.x : c * cellSize + 10 + jitterX;
              const cy = isBeingDragged ? dragging.y : r * cellSize + 10 + jitterY;
              const isSelected = selectedToken?.p === pIdx && selectedToken.t === tIdx;
              const isMovable =
                pIdx === turn && turn < humanCount && dice !== null && movableTokens.includes(tIdx);
              const color = COLOR_INFO[pIdx];

              return (
                <g
                  key={`tok-${pIdx}-${tIdx}`}
                  onPointerDown={(e) => handleTokenPointerDown(e, pIdx as ColorIdx, tIdx)}
                  onClick={(e) => {
                    if (ludoMode === 'classic' && isMovable && dice !== null) {
                      e.stopPropagation();
                      applyTokenMove(pIdx as ColorIdx, tIdx, dice);
                    }
                  }}
                  className={ludoMode === 'free' || isMovable ? 'cursor-grab active:cursor-grabbing' : ''}
                >
                  {/* Selection / Movable pulsing halo */}
                  {(isSelected || isMovable) && (
                    <circle
                      cx={cx}
                      cy={cy}
                      r={isSelected ? 12.2 : 11.4}
                      fill="none"
                      stroke={isSelected ? '#111827' : '#F59E0B'}
                      strokeWidth="2.6"
                      strokeDasharray="3.2 2"
                    />
                  )}
                  {/* Soft drop shadow for 3D pawn depth */}
                  <ellipse cx={cx} cy={cy + (isBeingDragged ? 5 : 2.4)} rx="7.6" ry="5.5" fill="rgba(15,23,42,0.34)" />
                  {/* Outer dark rim for unmistakable contrast */}
                  <circle
                    cx={cx}
                    cy={cy}
                    r={isBeingDragged ? 9.4 : 8.5}
                    fill={color.dark}
                    stroke="#0F172A"
                    strokeWidth="1.2"
                  />
                  {/* Main glossy pawn body */}
                  <circle
                    cx={cx}
                    cy={cy - 0.8}
                    r={isBeingDragged ? 8.1 : 7.3}
                    fill={color.hex}
                    stroke="#FFFFFF"
                    strokeWidth="1.8"
                  />
                  {/* Gloss highlight */}
                  <ellipse cx={cx - 2.2} cy={cy - 3.6} rx="2.4" ry="1.4" fill="rgba(255,255,255,0.65)" />
                  {/* Crisp pawn number (1..4) */}
                  <text
                    x={cx}
                    y={cy + 2.4}
                    textAnchor="middle"
                    fontSize="8.5"
                    fontWeight="900"
                    fill="#FFFFFF"
                    stroke={color.dark}
                    strokeWidth="0.6"
                    paintOrder="stroke"
                    pointerEvents="none"
                  >
                    {tIdx + 1}
                  </text>
                </g>
              );
            }),
          )}
        </svg>

        {/* Big Dramatic Color-Matched 3D Rolling Dice Overlay right over Board Center while tumbling */}
        {rolling && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-slate-950/15">
            <LudoDice3D
              colorIdx={turn}
              value={displayDice}
              rolling={true}
              disabled={true}
              size={92}
              ariaLabel="Rolling 3D dice"
            />
          </div>
        )}
      </div>

      {/* Interactive 3D Color-Matched Dice Control Bar */}
      <div className="flex items-center justify-center gap-4 rounded-2xl bg-slate-900/80 px-4 py-3 ring-1 ring-slate-800">
        <LudoDice3D
          colorIdx={turn}
          value={dice ?? displayDice}
          rolling={rolling}
          disabled={turn >= humanCount || dice !== null || rolling || winner !== null}
          onClick={() => rollDice(turn)}
          size={58}
          ariaLabel={ne ? '3D पासा फाल्नुहोस्' : 'Roll 3D Dice'}
        />

        <div className="flex flex-col items-start gap-1.5">
          <button
            type="button"
            onClick={() => rollDice(turn)}
            disabled={turn >= humanCount || dice !== null || rolling || winner !== null}
            className={`inline-flex min-h-[46px] items-center gap-2 rounded-xl px-5 text-sm font-bold text-white shadow-lg transition-transform active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 ${
              turn === 0
                ? 'bg-rose-600 hover:bg-rose-500'
                : turn === 1
                  ? 'bg-emerald-600 hover:bg-emerald-500'
                  : turn === 2
                    ? 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                    : 'bg-blue-600 hover:bg-blue-500'
            }`}
          >
            <Dices className={`h-4 w-4 ${rolling ? 'animate-spin' : ''}`} />
            <span>
              {rolling
                ? ne
                  ? 'पासा घुम्दै...'
                  : 'Rolling...'
                : dice !== null && turn < humanCount
                  ? ne
                    ? `${seatLabel(turn)}: ${formatNum(dice, 'ne')}`
                    : `${seatLabel(turn)} rolled ${dice}`
                  : ne
                    ? `${seatLabel(turn)} · पासा फाल्नुहोस्`
                    : `${seatLabel(turn)} · Roll Dice`}
            </span>
          </button>
          <span className="text-[11px] text-slate-400">
            {ne
              ? '3D पासामै ट्याप गर्नुहोस् — पालोको रङ अनुसार रङ फेरिन्छ!'
              : 'Tap the 3D dice — color matches the active player!'}
          </span>
        </div>
      </div>

      {ludoMode === 'free' && (
        <p className="text-center text-[11px] text-slate-400">
          {ne
            ? 'टिप्स: जुनसुकै गोटी (१–४) औंलाले तानेर बोर्डको जुनसुकै ठाउँमा राख्न सकिन्छ, वा गोटी थिचेर अर्को कोठामा थिच्नुहोस्।'
            : 'Tip: Drag any numbered token (1–4) anywhere on the board, or tap a token then tap any cell.'}
        </p>
      )}
    </div>
  );
};
