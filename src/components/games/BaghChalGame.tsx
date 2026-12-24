import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, RotateCcw, Undo2, Volume2, VolumeX } from 'lucide-react';
import type { Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { soundFx, triggerHaptic } from '../../utils/sound';

type Cell = 'empty' | 'tiger' | 'goat';
type Turn = 'goat' | 'tiger';
type Mode = 'goat-vs-ai' | 'tiger-vs-ai' | 'two-player';

interface BaghChalGameProps {
  totalWins: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (didWin: boolean, labelNe: string, labelEn: string) => void;
}

interface Move {
  from: number; // -1 for goat placement
  to: number;
  captured?: number;
}

interface Snapshot {
  board: Cell[];
  turn: Turn;
  goatsPlaced: number;
  captured: number;
}

const SIZE = 5;
const TOTAL_GOATS = 20;
const CAPTURE_TARGET = 5;

const idx = (r: number, c: number) => r * SIZE + c;
const rc = (i: number) => ({ r: Math.floor(i / SIZE), c: i % SIZE });

function buildAdjacency(): number[][] {
  const adj: number[][] = Array.from({ length: 25 }, () => []);
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const u = idx(r, c);
      const dirs: Array<[number, number]> = [
        [0, 1],
        [0, -1],
        [1, 0],
        [-1, 0],
      ];
      if ((r + c) % 2 === 0) {
        dirs.push([1, 1], [1, -1], [-1, 1], [-1, -1]);
      }
      for (const [dr, dc] of dirs) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) {
          adj[u].push(idx(nr, nc));
        }
      }
    }
  }
  return adj;
}

const ADJ = buildAdjacency();

function createInitialBoard(): Cell[] {
  const b: Cell[] = Array(25).fill('empty');
  b[idx(0, 0)] = 'tiger';
  b[idx(0, 4)] = 'tiger';
  b[idx(4, 0)] = 'tiger';
  b[idx(4, 4)] = 'tiger';
  return b;
}

function getTigerMovesFor(board: Cell[], from: number): Move[] {
  const moves: Move[] = [];
  const { r, c } = rc(from);
  for (const neighbor of ADJ[from]) {
    if (board[neighbor] === 'empty') {
      moves.push({ from, to: neighbor });
    } else if (board[neighbor] === 'goat') {
      const nrc = rc(neighbor);
      const dr = nrc.r - r;
      const dc = nrc.c - c;
      const jr = nrc.r + dr;
      const jc = nrc.c + dc;
      if (jr >= 0 && jr < SIZE && jc >= 0 && jc < SIZE) {
        const jump = idx(jr, jc);
        if (ADJ[neighbor].includes(jump) && board[jump] === 'empty') {
          moves.push({ from, to: jump, captured: neighbor });
        }
      }
    }
  }
  return moves;
}

function getLegalMoves(board: Cell[], turn: Turn, goatsPlaced: number): Move[] {
  const moves: Move[] = [];
  if (turn === 'goat') {
    if (goatsPlaced < TOTAL_GOATS) {
      for (let i = 0; i < 25; i++) {
        if (board[i] === 'empty') moves.push({ from: -1, to: i });
      }
    } else {
      for (let i = 0; i < 25; i++) {
        if (board[i] === 'goat') {
          for (const n of ADJ[i]) {
            if (board[n] === 'empty') moves.push({ from: i, to: n });
          }
        }
      }
    }
  } else {
    for (let i = 0; i < 25; i++) {
      if (board[i] === 'tiger') {
        moves.push(...getTigerMovesFor(board, i));
      }
    }
  }
  return moves;
}

function checkWinner(board: Cell[], turn: Turn, goatsPlaced: number, captured: number): Turn | null {
  if (captured >= CAPTURE_TARGET) return 'tiger';
  const tigerMoves = getLegalMoves(board, 'tiger', goatsPlaced);
  if (tigerMoves.length === 0) return 'goat';
  if (turn === 'goat' && getLegalMoves(board, 'goat', goatsPlaced).length === 0) {
    return 'tiger';
  }
  return null;
}

function pickAiMove(board: Cell[], turn: Turn, goatsPlaced: number): Move | null {
  const moves = getLegalMoves(board, turn, goatsPlaced);
  if (moves.length === 0) return null;

  if (turn === 'tiger') {
    const captures = moves.filter((m) => m.captured !== undefined);
    if (captures.length > 0) {
      return captures[Math.floor(Math.random() * captures.length)];
    }
    // Prefer positions with more mobility / closer to center
    const scored = moves.map((m) => {
      const next = [...board];
      next[m.from] = 'empty';
      next[m.to] = 'tiger';
      const mobility = getTigerMovesFor(next, m.to).length;
      const capPotential = getTigerMovesFor(next, m.to).filter((x) => x.captured !== undefined).length;
      const { r, c } = rc(m.to);
      const centerBonus = 4 - (Math.abs(r - 2) + Math.abs(c - 2));
      return { move: m, score: capPotential * 12 + mobility * 2 + centerBonus + Math.random() };
    });
    scored.sort((a, b) => b.score - a.score);
    return scored[0].move;
  }

  // Goat AI: avoid being immediately captured and restrict tiger mobility
  const scored = moves.map((m) => {
    const next = [...board];
    if (m.from >= 0) next[m.from] = 'empty';
    next[m.to] = 'goat';
    const nextTigerMoves = getLegalMoves(next, 'tiger', m.from === -1 ? goatsPlaced + 1 : goatsPlaced);
    const danger = nextTigerMoves.filter((tm) => tm.captured !== undefined).length;
    const isEdge = rc(m.to).r === 0 || rc(m.to).r === 4 || rc(m.to).c === 0 || rc(m.to).c === 4;
    return {
      move: m,
      score: -danger * 20 - nextTigerMoves.length * 1.6 + (isEdge ? 2.5 : 0) + Math.random() * 1.5,
    };
  });
  scored.sort((a, b) => b.score - a.score);
  return scored[0].move;
}

export const BaghChalGame: React.FC<BaghChalGameProps> = ({
  totalWins,
  language,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const ne = language === 'ne';
  const [mode, setMode] = useState<Mode>('goat-vs-ai');
  const [board, setBoard] = useState<Cell[]>(() => createInitialBoard());
  const [turn, setTurn] = useState<Turn>('goat');
  const [goatsPlaced, setGoatsPlaced] = useState(0);
  const [captured, setCaptured] = useState(0);
  const [selected, setSelected] = useState<number | null>(null);
  const [winner, setWinner] = useState<Turn | null>(null);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [aiThinking, setAiThinking] = useState(false);
  const reportedRef = useRef(false);

  const isAiTurn =
    !winner &&
    ((mode === 'goat-vs-ai' && turn === 'tiger') || (mode === 'tiger-vs-ai' && turn === 'goat'));

  const resetGame = useCallback((nextMode?: Mode) => {
    if (nextMode) setMode(nextMode);
    setBoard(createInitialBoard());
    setTurn('goat');
    setGoatsPlaced(0);
    setCaptured(0);
    setSelected(null);
    setWinner(null);
    setHistory([]);
    setAiThinking(false);
    reportedRef.current = false;
    soundFx.tap();
  }, []);

  const applyMove = useCallback(
    (move: Move) => {
      setHistory((prev) => [...prev, { board: [...board], turn, goatsPlaced, captured }]);

      const nextBoard = [...board];
      let nextGoatsPlaced = goatsPlaced;
      let nextCaptured = captured;

      if (move.from === -1) {
        nextBoard[move.to] = 'goat';
        nextGoatsPlaced += 1;
        soundFx.move();
      } else {
        const piece = nextBoard[move.from];
        nextBoard[move.from] = 'empty';
        nextBoard[move.to] = piece;
        if (move.captured !== undefined) {
          nextBoard[move.captured] = 'empty';
          nextCaptured += 1;
          soundFx.capture();
          triggerHaptic([25, 25]);
        } else {
          soundFx.move();
        }
      }

      const nextTurn: Turn = turn === 'goat' ? 'tiger' : 'goat';
      const nextWinner = checkWinner(nextBoard, nextTurn, nextGoatsPlaced, nextCaptured);

      setBoard(nextBoard);
      setGoatsPlaced(nextGoatsPlaced);
      setCaptured(nextCaptured);
      setTurn(nextTurn);
      setSelected(null);

      if (nextWinner) {
        setWinner(nextWinner);
        if (!reportedRef.current) {
          reportedRef.current = true;
          const playerWon =
            mode === 'two-player' ||
            (mode === 'goat-vs-ai' && nextWinner === 'goat') ||
            (mode === 'tiger-vs-ai' && nextWinner === 'tiger');
          if (playerWon) soundFx.win();
          else soundFx.gameOver();
          onFinish(
            playerWon,
            nextWinner === 'goat' ? 'बाख्रा विजयी' : 'बाघ विजयी',
            nextWinner === 'goat' ? 'Goats Won' : 'Tigers Won',
          );
        }
      }
    },
    [board, turn, goatsPlaced, captured, mode, onFinish],
  );

  // Automatic AI turn
  useEffect(() => {
    if (!isAiTurn) {
      setAiThinking(false);
      return;
    }
    setAiThinking(true);
    const timer = window.setTimeout(() => {
      const move = pickAiMove(board, turn, goatsPlaced);
      setAiThinking(false);
      if (move) applyMove(move);
    }, 560);
    return () => window.clearTimeout(timer);
  }, [isAiTurn, board, turn, goatsPlaced, applyMove]);

  const legalDestinations = useMemo(() => {
    const dest = new Map<number, Move>();
    if (winner || isAiTurn) return dest;

    if (turn === 'goat' && goatsPlaced < TOTAL_GOATS) {
      for (let i = 0; i < 25; i++) {
        if (board[i] === 'empty') dest.set(i, { from: -1, to: i });
      }
      return dest;
    }
    if (selected === null) return dest;
    const moves = getLegalMoves(board, turn, goatsPlaced).filter((m) => m.from === selected);
    for (const m of moves) dest.set(m.to, m);
    return dest;
  }, [board, turn, goatsPlaced, selected, winner, isAiTurn]);

  const handleNodeClick = (index: number) => {
    if (winner || isAiTurn) return;

    // Goat placement phase
    if (turn === 'goat' && goatsPlaced < TOTAL_GOATS) {
      if (board[index] === 'empty') {
        applyMove({ from: -1, to: index });
      }
      return;
    }

    // If clicking a legal destination for the selected piece
    const move = legalDestinations.get(index);
    if (move && selected !== null) {
      applyMove(move);
      return;
    }

    // Select own piece
    if (board[index] === turn) {
      setSelected(index === selected ? null : index);
      soundFx.tap();
    }
  };

  const handleUndo = () => {
    if (history.length === 0 || aiThinking) return;
    const stepsBack = mode === 'two-player' || history.length < 2 ? 1 : 2;
    const targetIdx = Math.max(0, history.length - stepsBack);
    const snap = history[targetIdx];
    setBoard(snap.board);
    setTurn(snap.turn);
    setGoatsPlaced(snap.goatsPlaced);
    setCaptured(snap.captured);
    setHistory(history.slice(0, targetIdx));
    setSelected(null);
    setWinner(null);
    reportedRef.current = false;
    soundFx.tap();
  };

  const gridCoord = (p: number) => 36 + p * 62;

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pb-10 pt-4">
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
          <div className="font-display text-base font-bold text-white">
            {ne ? 'बाघ-चाल' : 'Bagh-Chal'}
          </div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            {ne ? `जम्मा जित: ${formatNum(totalWins, 'ne')}` : `Wins: ${totalWins}`}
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

      {/* Mode Switcher */}
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
        {(
          [
            { id: 'goat-vs-ai', labelNe: 'बाख्रा (vs AI)', labelEn: 'Goat vs AI' },
            { id: 'tiger-vs-ai', labelNe: 'बाघ (vs AI)', labelEn: 'Tiger vs AI' },
            { id: 'two-player', labelNe: '२ खेलाडी', labelEn: '2 Players' },
          ] as Array<{ id: Mode; labelNe: string; labelEn: string }>
        ).map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => resetGame(m.id)}
            className={`min-h-[40px] rounded-lg px-2 text-xs font-medium transition-colors whitespace-nowrap truncate ${
              mode === m.id
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            {ne ? m.labelNe : m.labelEn}
          </button>
        ))}
      </div>

      {/* Status Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900/90 px-4 py-3 text-sm ring-1 ring-slate-800">
        <div className="font-medium text-slate-100">
          {winner
            ? ne
              ? winner === 'goat'
                ? 'बाख्राले बाघलाई थुनेर जित्यो'
                : 'बाघले ५ बाख्रा खाएर जित्यो'
              : winner === 'goat'
                ? 'Goats trapped all tigers and won'
                : 'Tigers captured 5 goats and won'
            : aiThinking
              ? ne
                ? 'कम्प्युटर चाल सोच्दैछ...'
                : 'AI thinking...'
              : ne
                ? turn === 'goat'
                  ? goatsPlaced < TOTAL_GOATS
                    ? 'बाख्राको पालो (खाली बिन्दुमा राख्नुहोस्)'
                    : 'बाख्राको पालो (सार्नुहोस्)'
                  : 'बाघको पालो (सार्नुहोस् वा हाम फाल्नुहोस्)'
                : turn === 'goat'
                  ? goatsPlaced < TOTAL_GOATS
                    ? 'Goat turn (place on empty dot)'
                    : 'Goat turn (move 1 step)'
                  : 'Tiger turn (move or jump to capture)'}
        </div>
        <div className="flex items-center gap-2 text-xs text-slate-300 tabular-nums">
          <span>
            {ne
              ? `बाँकी बाख्रा ${formatNum(TOTAL_GOATS - goatsPlaced, 'ne')}`
              : `Left ${TOTAL_GOATS - goatsPlaced}`}
          </span>
          <span aria-hidden="true">·</span>
          <span className="text-amber-400">
            {ne
              ? `खाएको ${formatNum(captured, 'ne')}/५`
              : `Captured ${captured}/5`}
          </span>
        </div>
      </div>

      {/* Carved Wood Board SVG */}
      <div className="relative mx-auto aspect-square w-full max-w-[440px] select-none overflow-hidden rounded-2xl bg-[#2E1D12] p-2 shadow-2xl ring-1 ring-amber-700/40">
        <svg viewBox="0 0 320 320" className="h-full w-full touch-manipulation">
          <defs>
            <radialGradient id="boardWood" cx="50%" cy="45%" r="65%">
              <stop offset="0%" stopColor="#4A2F1D" />
              <stop offset="100%" stopColor="#26160D" />
            </radialGradient>
          </defs>
          <rect x="6" y="6" width="308" height="308" rx="14" fill="url(#boardWood)" stroke="#92602E" strokeWidth="2.5" />

          {/* Grid lines */}
          {[0, 1, 2, 3, 4].map((i) => (
            <React.Fragment key={`grid-${i}`}>
              <line
                x1={gridCoord(0)}
                y1={gridCoord(i)}
                x2={gridCoord(4)}
                y2={gridCoord(i)}
                stroke="#C9974C"
                strokeWidth="2.4"
                strokeOpacity="0.82"
              />
              <line
                x1={gridCoord(i)}
                y1={gridCoord(0)}
                x2={gridCoord(i)}
                y2={gridCoord(4)}
                stroke="#C9974C"
                strokeWidth="2.4"
                strokeOpacity="0.82"
              />
            </React.Fragment>
          ))}

          {/* Authentic Bagh-Chal diagonals */}
          <line x1={gridCoord(0)} y1={gridCoord(0)} x2={gridCoord(4)} y2={gridCoord(4)} stroke="#C9974C" strokeWidth="2.2" strokeOpacity="0.72" />
          <line x1={gridCoord(4)} y1={gridCoord(0)} x2={gridCoord(0)} y2={gridCoord(4)} stroke="#C9974C" strokeWidth="2.2" strokeOpacity="0.72" />
          <line x1={gridCoord(2)} y1={gridCoord(0)} x2={gridCoord(4)} y2={gridCoord(2)} stroke="#C9974C" strokeWidth="2.2" strokeOpacity="0.72" />
          <line x1={gridCoord(4)} y1={gridCoord(2)} x2={gridCoord(2)} y2={gridCoord(4)} stroke="#C9974C" strokeWidth="2.2" strokeOpacity="0.72" />
          <line x1={gridCoord(2)} y1={gridCoord(4)} x2={gridCoord(0)} y2={gridCoord(2)} stroke="#C9974C" strokeWidth="2.2" strokeOpacity="0.72" />
          <line x1={gridCoord(0)} y1={gridCoord(2)} x2={gridCoord(2)} y2={gridCoord(0)} stroke="#C9974C" strokeWidth="2.2" strokeOpacity="0.72" />

          {/* Intersections & Pieces */}
          {board.map((cell, i) => {
            const { r, c } = rc(i);
            const x = gridCoord(c);
            const y = gridCoord(r);
            const isSelected = selected === i;
            const moveOption = legalDestinations.get(i);
            const isCapture = moveOption?.captured !== undefined;
            const showHint =
              Boolean(moveOption) && (turn === 'tiger' || goatsPlaced >= TOTAL_GOATS);

            return (
              <g
                key={`node-${i}`}
                onClick={() => handleNodeClick(i)}
                className="cursor-pointer"
                role="button"
                aria-label={`row ${r + 1} col ${c + 1} ${cell}`}
              >
                {/* Invisible generous 48px touch hitbox */}
                <circle cx={x} cy={y} r="25" fill="transparent" />

                {/* Intersection brass dot */}
                <circle cx={x} cy={y} r="4.5" fill="#D4A359" fillOpacity="0.85" />

                {/* Move highlight */}
                {showHint && (
                  <circle
                    cx={x}
                    cy={y}
                    r="13"
                    fill={isCapture ? 'rgba(239, 68, 68, 0.35)' : 'rgba(20, 184, 166, 0.32)'}
                    stroke={isCapture ? '#EF4444' : '#14B8A6'}
                    strokeWidth="2.2"
                  />
                )}

                {/* Selection ring */}
                {isSelected && (
                  <circle
                    cx={x}
                    cy={y}
                    r="21"
                    fill="none"
                    stroke="#FBBF24"
                    strokeWidth="3"
                  />
                )}

                {/* Tiger Piece */}
                {cell === 'tiger' && (
                  <g transform={`translate(${x}, ${y})`}>
                    <circle r="16.5" fill="#B45309" stroke="#FDE68A" strokeWidth="2.2" />
                    <path
                      d="M-7 -4 L-9 -10 L-3 -7 L3 -7 L9 -10 L7 -4 L9 4 L0 9 L-9 4 Z"
                      fill="#FEF3C7"
                    />
                    <circle cx="-3.5" cy="-1" r="1.4" fill="#451A03" />
                    <circle cx="3.5" cy="-1" r="1.4" fill="#451A03" />
                    <path d="M-2 3.5 L0 5 L2 3.5" stroke="#451A03" strokeWidth="1.4" fill="none" strokeLinecap="round" />
                  </g>
                )}

                {/* Goat Piece */}
                {cell === 'goat' && (
                  <g transform={`translate(${x}, ${y})`}>
                    <circle r="13.5" fill="#F8FAFC" stroke="#CBD5E1" strokeWidth="2" />
                    <circle r="6" fill="#E2E8F0" />
                    <text
                      x="0"
                      y="3.8"
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="700"
                      fill="#334155"
                    >
                      {ne ? 'बा' : 'G'}
                    </text>
                  </g>
                )}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Controls */}
      <div className="flex items-center justify-center gap-3">
        <button
          type="button"
          onClick={handleUndo}
          disabled={history.length === 0 || aiThinking}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-800 px-4 text-sm font-medium text-slate-100 transition-colors hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Undo2 className="h-4 w-4" />
          <span>{ne ? 'अघिल्लो चाल' : 'Undo'}</span>
        </button>
        <button
          type="button"
          onClick={() => resetGame()}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-slate-950 transition-transform active:scale-[0.98] hover:bg-amber-400"
        >
          <RotateCcw className="h-4 w-4" />
          <span>{winner ? (ne ? 'पुनः खेल्नुहोस्' : 'Play Again') : ne ? 'नयाँ खेल' : 'Restart'}</span>
        </button>
      </div>
    </div>
  );
};
