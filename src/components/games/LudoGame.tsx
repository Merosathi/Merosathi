import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Dices, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { soundFx, triggerHaptic } from '../../utils/sound';

interface LudoGameProps {
  totalWins: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (didWin: boolean, labelNe: string, labelEn: string) => void;
}

type ColorIdx = 0 | 1 | 2 | 3; // 0=Red(You), 1=Green, 2=Yellow, 3=Blue

const COLOR_INFO: Array<{
  name: string;
  hex: string;
  light: string;
  bgClass: string;
  startTrack: number;
  homeCoords: Array<[number, number]>;
  laneCoords: Array<[number, number]>;
}> = [
  {
    name: 'You (Red)',
    hex: '#EF4444',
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
    name: 'Green AI',
    hex: '#10B981',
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
    name: 'Yellow AI',
    hex: '#F59E0B',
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
    name: 'Blue AI',
    hex: '#3B82F6',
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

function getTokenGridCoord(player: ColorIdx, tokenIdx: number, progress: number): [number, number] {
  if (progress === -1) return COLOR_INFO[player].homeCoords[tokenIdx];
  if (progress >= 0 && progress <= 50) {
    const absIdx = (COLOR_INFO[player].startTrack + progress) % 52;
    return OUTER_TRACK[absIdx];
  }
  if (progress >= 51 && progress <= 55) {
    return COLOR_INFO[player].laneCoords[progress - 51];
  }
  return [7, 7];
}

function canMoveToken(progress: number, dice: number): boolean {
  if (progress === 56) return false;
  if (progress === -1) return dice === 6;
  return progress + dice <= 56;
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
  // progress per token: -1=base, 0..50=outer, 51..55=home lane, 56=finished
  const [tokens, setTokens] = useState<number[][]>([
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
  ]);
  const [turn, setTurn] = useState<ColorIdx>(0);
  const [dice, setDice] = useState<number | null>(null);
  const [rolling, setRolling] = useState(false);
  const [statusMsg, setStatusMsg] = useState('Player 1 (Red) — roll the dice!');
  const [winner, setWinner] = useState<ColorIdx | null>(null);
  const reportedRef = useRef(false);

  const isHumanSeat = (seat: ColorIdx) => seat < humanCount;
  const seatLabel = (seat: ColorIdx) => {
    const colorNames = ['Red', 'Green', 'Yellow', 'Blue'];
    return isHumanSeat(seat)
      ? `P${seat + 1} (${colorNames[seat]})`
      : `${colorNames[seat]} AI`;
  };

  const resetGame = useCallback((nextHumans?: 1 | 2 | 3 | 4) => {
    const h = nextHumans ?? humanCount;
    if (nextHumans) setHumanCount(nextHumans);
    setTokens([
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
      [-1, -1, -1, -1],
    ]);
    setTurn(0);
    setDice(null);
    setRolling(false);
    setWinner(null);
    setStatusMsg(h > 1 ? 'P1 (Red) turn — roll the dice!' : 'Your turn — roll the dice!');
    reportedRef.current = false;
    soundFx.tap();
  }, [humanCount]);

  const movableTokens = useMemo(() => {
    if (dice === null || winner !== null) return [];
    const list: number[] = [];
    tokens[turn].forEach((p, idx) => {
      if (canMoveToken(p, dice)) list.push(idx);
    });
    return list;
  }, [tokens, turn, dice, winner]);

  const applyTokenMove = useCallback(
    (player: ColorIdx, tokenIdx: number, rolled: number) => {
      let capturedAny = false;
      let reachedHome = false;
      let playerWon = false;

      setTokens((prev) => {
        const next = prev.map((arr) => [...arr]);
        const cur = next[player][tokenIdx];
        const nextProg = cur === -1 ? 0 : cur + rolled;
        next[player][tokenIdx] = nextProg;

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
                const oppProg = next[p][t];
                if (oppProg >= 0 && oppProg <= 50) {
                  const oppAbs = (COLOR_INFO[p].startTrack + oppProg) % 52;
                  if (oppAbs === absIdx) {
                    next[p][t] = -1;
                    capturedAny = true;
                  }
                }
              }
            }
          }
        }

        if (next[player].every((v) => v === 56)) {
          playerWon = true;
        }
        return next;
      });

      if (capturedAny) {
        soundFx.capture();
        triggerHaptic([30, 30]);
      } else if (reachedHome) {
        soundFx.coin();
      } else {
        soundFx.move();
      }

      if (playerWon) {
        setWinner(player);
        setDice(null);
        setStatusMsg(`${COLOR_INFO[player].name} won the match!`);
        if (!reportedRef.current) {
          reportedRef.current = true;
          const didWin = player === 0;
          if (didWin) soundFx.win();
          else soundFx.gameOver();
          onFinish(
            didWin,
            didWin ? 'लुडो विजेता' : `${COLOR_INFO[player].name} विजयी`,
            didWin ? 'Won Ludo!' : `${COLOR_INFO[player].name} won`,
          );
        }
        return;
      }

      const bonusTurn = rolled === 6 || capturedAny || reachedHome;
      setDice(null);
      if (bonusTurn) {
        setStatusMsg(
          capturedAny
            ? `${COLOR_INFO[player].name} captured! Bonus turn.`
            : rolled === 6
              ? `${COLOR_INFO[player].name} rolled 6! Roll again.`
              : `${COLOR_INFO[player].name} reached home! Bonus turn.`,
        );
      } else {
        const nextTurn = ((player + 1) % 4) as ColorIdx;
        setTurn(nextTurn);
        setStatusMsg(`${COLOR_INFO[nextTurn].name} turn`);
      }
    },
    [onFinish],
  );

  const rollDice = useCallback(
    (player: ColorIdx) => {
      if (rolling || dice !== null || winner !== null) return;
      setRolling(true);
      soundFx.tap();
      const rolled = 1 + Math.floor(Math.random() * 6);
      window.setTimeout(() => {
        setRolling(false);
        setDice(rolled);
        const valid = tokens[player]
          .map((p, i) => (canMoveToken(p, rolled) ? i : -1))
          .filter((i) => i >= 0);

        if (valid.length === 0) {
          setStatusMsg(`${seatLabel(player)} rolled ${rolled} — no move.`);
          window.setTimeout(() => {
            setDice(null);
            const nextTurn = ((player + 1) % 4) as ColorIdx;
            setTurn(nextTurn);
            setStatusMsg(`${seatLabel(nextTurn)} turn`);
          }, 700);
        } else if (player < humanCount && valid.length === 1) {
          setStatusMsg(`${seatLabel(player)} rolled ${rolled}!`);
          window.setTimeout(() => {
            applyTokenMove(player, valid[0], rolled);
          }, 360);
        } else {
          setStatusMsg(
            player < humanCount
              ? `${seatLabel(player)} rolled ${rolled} — tap a glowing token`
              : `${seatLabel(player)} rolled ${rolled}`,
          );
        }
      }, 380);
    },
    [rolling, dice, winner, tokens, applyTokenMove, humanCount],
  );

  // Automatic AI turns (only seats >= humanCount)
  useEffect(() => {
    if (winner !== null || turn < humanCount) return;
    if (dice === null && !rolling) {
      const t = window.setTimeout(() => rollDice(turn), 520);
      return () => window.clearTimeout(t);
    }
    if (dice !== null && movableTokens.length > 0) {
      const t = window.setTimeout(() => {
        // AI heuristic: prefer capture > leave base > closest to finish
        let chosen = movableTokens[0];
        let bestWeight = -99;
        for (const ti of movableTokens) {
          const cur = tokens[turn][ti];
          const nextProg = cur === -1 ? 0 : cur + dice;
          let weight = nextProg * 0.4;
          if (cur === -1) weight += 28;
          if (nextProg === 56) weight += 50;
          if (nextProg >= 0 && nextProg <= 50) {
            const absIdx = (COLOR_INFO[turn].startTrack + nextProg) % 52;
            if (!SAFE_TRACK_INDICES.has(absIdx)) {
              for (let p = 0; p < 4; p++) {
                if (p === turn) continue;
                for (let k = 0; k < 4; k++) {
                  const op = tokens[p][k];
                  if (op >= 0 && op <= 50) {
                    const opAbs = (COLOR_INFO[p].startTrack + op) % 52;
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
  }, [turn, dice, rolling, winner, movableTokens, tokens, rollDice, applyTokenMove]);

  const cellSize = 20;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-3.5 px-4 pb-10 pt-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-800/90 px-3.5 text-sm font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{ne ? 'फर्कनुहोस्' : 'Back'}</span>
        </button>

        <div className="text-center">
          <div className="font-display text-base font-bold text-white">Ludo</div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            Wins: {formatNum(totalWins, language)}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          aria-label="Sound"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 hover:bg-slate-700"
        >
          {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
        </button>
      </div>

      {/* Friends Player Count Mode */}
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
        {([1, 2, 3, 4] as const).map((cnt) => (
          <button
            key={cnt}
            type="button"
            onClick={() => resetGame(cnt)}
            className={`min-h-[38px] rounded-lg px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              humanCount === cnt
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {cnt === 1 ? '1P vs AI' : `${cnt}P Friends`}
          </button>
        ))}
      </div>

      {/* Turn / Status */}
      <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-900 px-4 py-2.5 text-sm ring-1 ring-slate-800">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className={`h-3 w-3 rounded-full shrink-0 ${COLOR_INFO[turn].bgClass}`} />
          <span className="truncate font-medium text-slate-100">{statusMsg}</span>
        </div>
        <button
          type="button"
          onClick={() => resetGame()}
          className="inline-flex min-h-[34px] items-center gap-1 rounded-lg bg-slate-800 px-2.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap shrink-0"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          <span>New</span>
        </button>
      </div>

      {/* Ludo 15x15 SVG Board */}
      <div className="relative mx-auto aspect-square w-full max-w-[440px] select-none overflow-hidden rounded-2xl bg-[#F8F5EE] p-1.5 shadow-2xl ring-2 ring-amber-700/50">
        <svg viewBox="0 0 300 300" className="h-full w-full touch-manipulation">
          {/* Outer grid base */}
          <rect x="0" y="0" width="300" height="300" fill="#FAF8F5" />

          {/* 4 Base Yards */}
          <rect x="0" y="0" width="120" height="120" fill="#10B981" />
          <rect x="16" y="16" width="88" height="88" rx="10" fill="#FFFFFF" />
          <rect x="180" y="0" width="120" height="120" fill="#F59E0B" />
          <rect x="196" y="16" width="88" height="88" rx="10" fill="#FFFFFF" />
          <rect x="0" y="180" width="120" height="120" fill="#EF4444" />
          <rect x="16" y="196" width="88" height="88" rx="10" fill="#FFFFFF" />
          <rect x="180" y="180" width="120" height="120" fill="#3B82F6" />
          <rect x="196" y="196" width="88" height="88" rx="10" fill="#FFFFFF" />

          {/* Outer Track Cells */}
          {OUTER_TRACK.map(([r, c], i) => {
            const fill =
              i === 0
                ? '#FCA5A5'
                : i === 13
                  ? '#6EE7B7'
                  : i === 26
                    ? '#FDE68A'
                    : i === 39
                      ? '#93C5FD'
                      : '#FFFFFF';
            return (
              <g key={`track-${i}`}>
                <rect
                  x={c * cellSize}
                  y={r * cellSize}
                  width={cellSize}
                  height={cellSize}
                  fill={fill}
                  stroke="#CBD5E1"
                  strokeWidth="0.9"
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
          <polygon points="120,120 180,120 150,150" fill="#F59E0B" />
          <polygon points="120,180 180,180 150,150" fill="#EF4444" />
          <polygon points="120,120 120,180 150,150" fill="#10B981" />
          <polygon points="180,120 180,180 150,150" fill="#3B82F6" />

          {/* Base circles */}
          {COLOR_INFO.map((ci, pIdx) =>
            ci.homeCoords.map(([r, c], tIdx) => (
              <circle
                key={`base-${pIdx}-${tIdx}`}
                cx={c * cellSize + 10}
                cy={r * cellSize + 10}
                r="8"
                fill="#F1F5F9"
                stroke={ci.hex}
                strokeWidth="1.5"
              />
            )),
          )}

          {/* Tokens */}
          {tokens.map((playerTokens, pIdx) =>
            playerTokens.map((prog, tIdx) => {
              const [r, c] = getTokenGridCoord(pIdx as ColorIdx, tIdx, prog);
              const jitterX = (tIdx % 2 === 0 ? -1 : 1) * (prog === -1 || prog === 56 ? 0 : 2.2);
              const jitterY = (tIdx < 2 ? -1 : 1) * (prog === -1 || prog === 56 ? 0 : 2.2);
              const cx = c * cellSize + 10 + jitterX;
              const cy = r * cellSize + 10 + jitterY;
              const isMovable =
                pIdx === turn && turn < humanCount && dice !== null && movableTokens.includes(tIdx);

              return (
                <g
                  key={`tok-${pIdx}-${tIdx}`}
                  onClick={() => {
                    if (isMovable && dice !== null) applyTokenMove(pIdx as ColorIdx, tIdx, dice);
                  }}
                  className={isMovable ? 'cursor-pointer' : ''}
                >
                  {isMovable && (
                    <circle cx={cx} cy={cy} r="11" fill="none" stroke="#0F172A" strokeWidth="2.5" strokeDasharray="3 2" />
                  )}
                  <circle
                    cx={cx}
                    cy={cy}
                    r="7.4"
                    fill={COLOR_INFO[pIdx].hex}
                    stroke="#FFFFFF"
                    strokeWidth="2"
                  />
                  <circle cx={cx - 1.5} cy={cy - 1.8} r="2" fill="rgba(255,255,255,0.55)" />
                </g>
              );
            }),
          )}
        </svg>
      </div>

      {/* Dice Control Bar */}
      <div className="flex items-center justify-center gap-4">
        <button
          type="button"
          onClick={() => rollDice(turn)}
          disabled={turn >= humanCount || dice !== null || rolling || winner !== null}
          className="inline-flex min-h-[52px] items-center gap-2.5 rounded-xl bg-amber-500 px-8 text-sm font-bold text-slate-950 shadow-lg transition-transform active:scale-[0.98] hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-45"
        >
          <Dices className="h-5 w-5" />
          <span>
            {rolling
              ? 'Rolling...'
              : dice !== null && turn < humanCount
                ? `${seatLabel(turn)} rolled ${dice}`
                : `${seatLabel(turn)} · Roll Dice`}
          </span>
        </button>

        {dice !== null && (
          <div className="flex h-[52px] w-[52px] items-center justify-center rounded-xl bg-slate-100 font-mono text-2xl font-bold text-slate-950 shadow">
            {dice}
          </div>
        )}
      </div>
    </div>
  );
};
