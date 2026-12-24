import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  RotateCcw,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { soundFx, triggerHaptic } from '../../utils/sound';

type Direction = 'left' | 'right' | 'up' | 'down';

interface TileMergeGameProps {
  bestScore: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (score: number, xp: number, labelNe: string, labelEn: string) => void;
}

const SIZE = 4;

function emptyGrid(): number[][] {
  return Array.from({ length: SIZE }, () => Array(SIZE).fill(0));
}

function cloneGrid(g: number[][]): number[][] {
  return g.map((row) => [...row]);
}

function addRandomTile(grid: number[][]): { grid: number[][]; pos: string | null } {
  const empties: Array<[number, number]> = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] === 0) empties.push([r, c]);
    }
  }
  if (empties.length === 0) return { grid, pos: null };
  const [r, c] = empties[Math.floor(Math.random() * empties.length)];
  const next = cloneGrid(grid);
  next[r][c] = Math.random() < 0.88 ? 2 : 4;
  return { grid: next, pos: `${r}-${c}` };
}

function slideRowLeft(row: number[]): { row: number[]; gained: number; merged: boolean } {
  const nonZero = row.filter((v) => v !== 0);
  const out: number[] = [];
  let gained = 0;
  let merged = false;
  let i = 0;
  while (i < nonZero.length) {
    if (i + 1 < nonZero.length && nonZero[i] === nonZero[i + 1]) {
      const val = nonZero[i] * 2;
      out.push(val);
      gained += val;
      merged = true;
      i += 2;
    } else {
      out.push(nonZero[i]);
      i += 1;
    }
  }
  while (out.length < SIZE) out.push(0);
  return { row: out, gained, merged };
}

function rotateGridCW(g: number[][]): number[][] {
  const res = emptyGrid();
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      res[c][SIZE - 1 - r] = g[r][c];
    }
  }
  return res;
}

function moveGrid(
  grid: number[][],
  dir: Direction,
): { grid: number[][]; gained: number; moved: boolean; merged: boolean } {
  // Rotate so every move becomes "left"
  let rotations = 0;
  if (dir === 'down') rotations = 1;
  else if (dir === 'right') rotations = 2;
  else if (dir === 'up') rotations = 3;

  let working = cloneGrid(grid);
  for (let i = 0; i < rotations; i++) working = rotateGridCW(working);

  let gained = 0;
  let moved = false;
  let merged = false;
  const processed = working.map((row) => {
    const res = slideRowLeft(row);
    if (res.row.some((v, idx) => v !== row[idx])) moved = true;
    gained += res.gained;
    if (res.merged) merged = true;
    return res.row;
  });

  let finalGrid = processed;
  const backRotations = (4 - rotations) % 4;
  for (let i = 0; i < backRotations; i++) finalGrid = rotateGridCW(finalGrid);

  return { grid: finalGrid, gained, moved, merged };
}

function hasAnyMove(grid: number[][]): boolean {
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (grid[r][c] === 0) return true;
      if (c + 1 < SIZE && grid[r][c] === grid[r][c + 1]) return true;
      if (r + 1 < SIZE && grid[r][c] === grid[r + 1][c]) return true;
    }
  }
  return false;
}

function getMaxTile(grid: number[][]): number {
  let max = 0;
  for (const row of grid) {
    for (const v of row) if (v > max) max = v;
  }
  return max;
}

function tileStyle(value: number): string {
  switch (value) {
    case 0:
      return 'bg-slate-800/70 text-transparent';
    case 2:
      return 'bg-slate-200 text-slate-900';
    case 4:
      return 'bg-amber-100 text-slate-900';
    case 8:
      return 'bg-amber-300 text-slate-950';
    case 16:
      return 'bg-amber-500 text-slate-950';
    case 32:
      return 'bg-orange-500 text-white';
    case 64:
      return 'bg-rose-500 text-white';
    case 128:
      return 'bg-teal-500 text-slate-950';
    case 256:
      return 'bg-teal-400 text-slate-950';
    case 512:
      return 'bg-cyan-400 text-slate-950';
    case 1024:
      return 'bg-yellow-300 text-slate-950';
    default:
      return 'bg-amber-400 text-slate-950 ring-2 ring-yellow-200';
  }
}

export const TileMergeGame: React.FC<TileMergeGameProps> = ({
  bestScore,
  language,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const ne = language === 'ne';
  const createStartGrid = () => {
    const g1 = addRandomTile(emptyGrid()).grid;
    return addRandomTile(g1).grid;
  };

  const [grid, setGrid] = useState<number[][]>(() => createStartGrid());
  const [score, setScore] = useState(0);
  const [undoState, setUndoState] = useState<{ grid: number[][]; score: number } | null>(null);
  const [gameOver, setGameOver] = useState(false);
  const [wonShown, setWonShown] = useState(false);
  const [spawnedKey, setSpawnedKey] = useState<string | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const reportedRef = useRef(false);

  const resetGame = useCallback(() => {
    setGrid(createStartGrid());
    setScore(0);
    setUndoState(null);
    setGameOver(false);
    setWonShown(false);
    setSpawnedKey(null);
    reportedRef.current = false;
    soundFx.tap();
  }, []);

  const performMove = useCallback(
    (dir: Direction) => {
      if (gameOver) return;
      const result = moveGrid(grid, dir);
      if (!result.moved) return;

      setUndoState({ grid: cloneGrid(grid), score });
      const withTile = addRandomTile(result.grid);
      const nextScore = score + result.gained;

      setGrid(withTile.grid);
      setScore(nextScore);
      setSpawnedKey(withTile.pos);

      if (result.merged) {
        soundFx.merge();
        triggerHaptic(8);
      } else {
        soundFx.move();
      }

      const maxTile = getMaxTile(withTile.grid);
      if (maxTile >= 2048 && !wonShown) {
        setWonShown(true);
        soundFx.win();
      }

      if (!hasAnyMove(withTile.grid)) {
        setGameOver(true);
        soundFx.gameOver();
        if (!reportedRef.current) {
          reportedRef.current = true;
          onFinish(
            nextScore,
            Math.min(100, 15 + Math.floor(nextScore / 35)),
            `ठूलो टाइल ${formatNum(maxTile, 'ne')}`,
            `Max tile ${maxTile}`,
          );
        }
      }
    },
    [grid, score, gameOver, wonShown, onFinish],
  );

  const handleUndo = () => {
    if (!undoState) return;
    setGrid(undoState.grid);
    setScore(undoState.score);
    setUndoState(null);
    setGameOver(false);
    soundFx.tap();
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') {
        e.preventDefault();
        performMove('left');
      } else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') {
        e.preventDefault();
        performMove('right');
      } else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') {
        e.preventDefault();
        performMove('up');
      } else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') {
        e.preventDefault();
        performMove('down');
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [performMove]);

  const handleTouchStart = (e: React.TouchEvent) => {
    const t = e.touches[0];
    if (!t) return;
    touchStartRef.current = { x: t.clientX, y: t.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const t = e.changedTouches[0];
    if (!t) return;
    const dx = t.clientX - start.x;
    const dy = t.clientY - start.y;
    const threshold = 24;
    if (Math.abs(dx) < threshold && Math.abs(dy) < threshold) return;
    if (Math.abs(dx) > Math.abs(dy)) {
      performMove(dx > 0 ? 'right' : 'left');
    } else {
      performMove(dy > 0 ? 'down' : 'up');
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-4 px-4 pb-10 pt-4">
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

        <div className="flex items-center gap-4 tabular-nums">
          <div className="text-right">
            <div className="text-[11px] text-slate-400">{ne ? 'अंक' : 'Score'}</div>
            <div className="font-mono text-base font-bold text-amber-400">
              {formatNum(score, language)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-400">{ne ? 'उच्च' : 'Best'}</div>
            <div className="font-mono text-base font-semibold text-slate-200">
              {formatNum(Math.max(bestScore, score), language)}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          aria-label={ne ? 'आवाज' : 'Sound'}
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 hover:bg-slate-700"
        >
          {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
        </button>
      </div>

      {/* Board Info & Action Bar */}
      <div className="flex items-center justify-between gap-2 text-xs text-slate-300">
        <span>
          {ne ? 'टाइल स्वाइप गरेर २०४८ बनाउनुहोस्' : 'Swipe matching tiles to reach 2048'}
        </span>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleUndo}
            disabled={!undoState}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-slate-800 px-3 text-xs font-medium text-slate-100 hover:bg-slate-700 disabled:opacity-40"
          >
            <Undo2 className="h-3.5 w-3.5" />
            <span>{ne ? 'पूर्ववत' : 'Undo'}</span>
          </button>
          <button
            type="button"
            onClick={resetGame}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-amber-500 px-3 text-xs font-semibold text-slate-950 hover:bg-amber-400"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>{ne ? 'नयाँ' : 'New'}</span>
          </button>
        </div>
      </div>

      {/* 4x4 Grid */}
      <div
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        className="relative mx-auto grid aspect-square w-full max-w-[400px] grid-cols-4 grid-rows-4 gap-2.5 rounded-2xl bg-slate-900 p-3 touch-none select-none ring-1 ring-slate-700/80"
      >
        {grid.map((row, r) =>
          row.map((val, c) => {
            const key = `${r}-${c}`;
            const isNew = key === spawnedKey;
            const fontClass =
              val >= 1024 ? 'text-xl sm:text-2xl' : val >= 128 ? 'text-2xl sm:text-3xl' : 'text-3xl';
            return (
              <div
                key={key}
                className={`flex items-center justify-center rounded-xl font-mono font-bold tabular-nums transition-colors duration-150 ${tileStyle(
                  val,
                )} ${fontClass} ${isNew && val > 0 ? 'animate-tile-pop' : ''}`}
              >
                {val > 0 ? formatNum(val, language) : ''}
              </div>
            );
          }),
        )}

        {gameOver && (
          <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-slate-950/80 px-6 text-center backdrop-blur-sm">
            <div className="text-xs font-medium text-amber-400">
              {ne ? 'कुनै चाल बाँकी छैन' : 'No Moves Left'}
            </div>
            <div className="mt-1 font-mono text-4xl font-bold tabular-nums text-white">
              {formatNum(score, language)}
            </div>
            <button
              type="button"
              onClick={resetGame}
              className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{ne ? 'पुनः खेल्नुहोस्' : 'Play Again'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Optional On-Screen Directional Pad for Easy Thumb Control */}
      <div className="mx-auto grid w-48 grid-cols-3 gap-2 pt-1">
        <div />
        <button
          type="button"
          onClick={() => performMove('up')}
          aria-label="Up"
          className="flex min-h-[48px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 active:scale-95 hover:bg-slate-700"
        >
          <ArrowUp className="h-5 w-5" />
        </button>
        <div />
        <button
          type="button"
          onClick={() => performMove('left')}
          aria-label="Left"
          className="flex min-h-[48px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 active:scale-95 hover:bg-slate-700"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => performMove('down')}
          aria-label="Down"
          className="flex min-h-[48px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 active:scale-95 hover:bg-slate-700"
        >
          <ArrowDown className="h-5 w-5" />
        </button>
        <button
          type="button"
          onClick={() => performMove('right')}
          aria-label="Right"
          className="flex min-h-[48px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 active:scale-95 hover:bg-slate-700"
        >
          <ArrowRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
};
