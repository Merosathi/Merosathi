import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Heart, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { GameState, Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { soundFx, triggerHaptic } from '../../utils/sound';

type ItemType = 'momo' | 'star' | 'bomb';

interface SlotItem {
  id: number;
  type: ItemType;
}

interface Popup {
  id: number;
  slot: number;
  text: string;
  color: string;
}

interface MomoTapGameProps {
  bestScore: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (score: number, xp: number, labelNe: string, labelEn: string) => void;
}

const GAME_DURATION = 30;
const SLOT_COUNT = 9;

const MomoIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-14 w-14">
    <path d="M22 14 C20 8, 25 7, 23 3" stroke="#E2E8F0" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.7" />
    <path d="M32 12 C30 6, 35 5, 33 2" stroke="#E2E8F0" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.85" />
    <path d="M42 14 C40 8, 45 7, 43 3" stroke="#E2E8F0" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.7" />
    <ellipse cx="32" cy="50" rx="22" ry="6" fill="#0F172A" opacity="0.45" />
    <path
      d="M10 42 C10 27, 24 20, 32 17 C40 20, 54 27, 54 42 C54 49, 44 52, 32 52 C20 52, 10 49, 10 42 Z"
      fill="#FEF3C7"
      stroke="#D97706"
      strokeWidth="2.2"
    />
    <path d="M23 23 Q28 31 32 19 Q36 31 41 23" fill="none" stroke="#D97706" strokeWidth="1.8" strokeLinecap="round" />
    <circle cx="25" cy="39" r="2.3" fill="#1E293B" />
    <circle cx="39" cy="39" r="2.3" fill="#1E293B" />
    <path d="M28.5 43 Q32 46 35.5 43" fill="none" stroke="#B45309" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const StarIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-14 w-14">
    <path
      d="M32 7 L39.5 22.8 L57 25.2 L44.2 37.5 L47.4 55 L32 46.7 L16.6 55 L19.8 37.5 L7 25.2 L24.5 22.8 Z"
      fill="#F59E0B"
      stroke="#FEF08A"
      strokeWidth="2.5"
      strokeLinejoin="round"
    />
    <circle cx="27" cy="27" r="3" fill="#FEF9C3" opacity="0.7" />
  </svg>
);

const BombIcon: React.FC = () => (
  <svg viewBox="0 0 64 64" className="h-14 w-14">
    <circle cx="31" cy="38" r="18" fill="#1E293B" stroke="#EF4444" strokeWidth="2.2" />
    <circle cx="25" cy="32" r="4" fill="#475569" />
    <path d="M35 21 C38 14, 46 13, 49 16" fill="none" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round" />
    <path d="M49 9 L51 14 L56 15 L52 19 L53 24 L48 21 L43 24 L45 19 L41 15 L46 14 Z" fill="#F97316" />
  </svg>
);

export const MomoTapGame: React.FC<MomoTapGameProps> = ({
  bestScore,
  language,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const ne = language === 'ne';
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(GAME_DURATION);
  const [lives, setLives] = useState(3);
  const [combo, setCombo] = useState(0);
  const [slots, setSlots] = useState<Array<SlotItem | null>>(() => Array(SLOT_COUNT).fill(null));
  const [popups, setPopups] = useState<Popup[]>([]);
  const [shake, setShake] = useState(false);

  const itemCounterRef = useRef(0);
  const popupCounterRef = useRef(0);
  const scoreRef = useRef(0);
  const livesRef = useRef(3);
  const reportedRef = useRef(false);
  const comboRef = useRef(0);
  const timeLeftRef = useRef(GAME_DURATION);

  const endGame = useCallback(() => {
    setGameState('GAME_OVER');
    setSlots(Array(SLOT_COUNT).fill(null));
    if (!reportedRef.current) {
      reportedRef.current = true;
      const finalScore = Math.max(0, scoreRef.current);
      if (finalScore > 0) soundFx.win();
      else soundFx.gameOver();
      onFinish(
        finalScore,
        Math.min(85, 12 + Math.floor(finalScore / 5)),
        `${formatNum(finalScore, 'ne')} अंक संकलन`,
        `${finalScore} points scored`,
      );
    }
  }, [onFinish]);

  const startGame = useCallback(() => {
    scoreRef.current = 0;
    livesRef.current = 3;
    comboRef.current = 0;
    timeLeftRef.current = GAME_DURATION;
    reportedRef.current = false;
    setScore(0);
    setTimeLeft(GAME_DURATION);
    setLives(3);
    setCombo(0);
    setSlots(Array(SLOT_COUNT).fill(null));
    setPopups([]);
    setShake(false);
    setGameState('PLAYING');
    soundFx.tap();
  }, []);

  // Countdown timer
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          timeLeftRef.current = 0;
          window.clearInterval(timer);
          endGame();
          return 0;
        }
        timeLeftRef.current = prev - 1;
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [gameState, endGame]);

  // Spawner loop (speeds up dynamically as time drops)
  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    let alive = true;
    const timers: number[] = [];

    const scheduleSpawn = () => {
      if (!alive) return;
      const elapsed = GAME_DURATION - timeLeftRef.current;
      const speedFactor = Math.min(1, elapsed / GAME_DURATION);
      const delay = Math.max(360, 760 - speedFactor * 360);

      const spawnId = window.setTimeout(() => {
        if (!alive) return;
        const slotIndex = Math.floor(Math.random() * SLOT_COUNT);
        const roll = Math.random();
        const type: ItemType = roll < 0.24 ? 'bomb' : roll < 0.43 ? 'star' : 'momo';
        const id = ++itemCounterRef.current;

        setSlots((prev) => {
          const next = [...prev];
          if (!next[slotIndex]) {
            next[slotIndex] = { id, type };
          }
          return next;
        });

        const ttl = Math.max(680, 1280 - speedFactor * 480);
        const clearId = window.setTimeout(() => {
          if (!alive) return;
          setSlots((prev) => {
            if (prev[slotIndex]?.id !== id) return prev;
            const next = [...prev];
            next[slotIndex] = null;
            return next;
          });
        }, ttl);
        timers.push(clearId);

        scheduleSpawn();
      }, delay);
      timers.push(spawnId);
    };

    scheduleSpawn();
    return () => {
      alive = false;
      for (const id of timers) window.clearTimeout(id);
    };
  }, [gameState]);

  const showPopup = (slot: number, text: string, color: string) => {
    const id = ++popupCounterRef.current;
    setPopups((prev) => [...prev, { id, slot, text, color }]);
    window.setTimeout(() => {
      setPopups((prev) => prev.filter((p) => p.id !== id));
    }, 580);
  };

  const handleTapSlot = (slotIndex: number) => {
    if (gameState !== 'PLAYING') return;
    const item = slots[slotIndex];
    if (!item) return;

    setSlots((prev) => {
      const next = [...prev];
      next[slotIndex] = null;
      return next;
    });

    if (item.type === 'bomb') {
      comboRef.current = 0;
      setCombo(0);
      livesRef.current = Math.max(0, livesRef.current - 1);
      setLives(livesRef.current);
      scoreRef.current = Math.max(0, scoreRef.current - 15);
      setScore(scoreRef.current);
      setShake(true);
      window.setTimeout(() => setShake(false), 260);
      showPopup(slotIndex, ne ? '-१५ बम' : '-15 Bomb', 'text-rose-400');
      soundFx.bomb();
      triggerHaptic([60, 40, 60]);
      if (livesRef.current <= 0) {
        endGame();
      }
      return;
    }

    comboRef.current += 1;
    setCombo(comboRef.current);
    const mult = comboRef.current >= 8 ? 3 : comboRef.current >= 4 ? 2 : 1;
    const base = item.type === 'star' ? 25 : 10;
    const gain = base * mult;
    scoreRef.current += gain;
    setScore(scoreRef.current);
    showPopup(
      slotIndex,
      `+${formatNum(gain, language)}${mult > 1 ? ` ×${formatNum(mult, language)}` : ''}`,
      item.type === 'star' ? 'text-amber-300' : 'text-teal-300',
    );
    if (item.type === 'star') soundFx.coin();
    else soundFx.tap();
    triggerHaptic(10);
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
            <div className="text-[11px] text-slate-400">{ne ? 'समय' : 'Time'}</div>
            <div
              className={`font-mono text-base font-bold ${
                timeLeft <= 6 ? 'text-rose-400' : 'text-slate-100'
              }`}
            >
              {formatNum(timeLeft, language)}
              {ne ? ' से.' : 's'}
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

      {/* Lives & Combo Strip */}
      <div className="flex items-center justify-between px-1 text-xs text-slate-300">
        <div className="flex items-center gap-1.5" aria-label={`Lives ${lives}`}>
          {[0, 1, 2].map((i) => (
            <Heart
              key={i}
              className={`h-4 w-4 ${
                i < lives ? 'fill-rose-500 text-rose-500' : 'text-slate-700'
              }`}
            />
          ))}
        </div>
        <div className="tabular-nums">
          {combo >= 4 ? (
            <span className="font-semibold text-amber-400">
              {ne
                ? `कम्बो ×${formatNum(combo >= 8 ? 3 : 2, 'ne')} (${formatNum(combo, 'ne')})`
                : `Combo ×${combo >= 8 ? 3 : 2} (${combo})`}
            </span>
          ) : (
            <span>
              {ne
                ? `उच्च स्कोर: ${formatNum(Math.max(bestScore, score), 'ne')}`
                : `Best: ${Math.max(bestScore, score)}`}
            </span>
          )}
        </div>
      </div>

      {/* 3x3 Arcade Board */}
      <div
        className={`relative mx-auto grid aspect-square w-full max-w-[390px] grid-cols-3 grid-rows-3 gap-3 rounded-2xl bg-[#271911] p-3.5 ring-1 ring-amber-700/40 ${
          shake ? 'animate-shake' : ''
        }`}
      >
        {slots.map((item, i) => (
          <button
            key={i}
            type="button"
            onPointerDown={(ev) => {
              ev.preventDefault();
              handleTapSlot(i);
            }}
            aria-label={item ? item.type : 'empty'}
            className="relative flex items-center justify-center overflow-hidden rounded-xl bg-[#3A2519] shadow-inner ring-1 ring-amber-900/60 transition-transform active:scale-95"
          >
            {item && (
              <div key={item.id} className="animate-tile-pop">
                {item.type === 'momo' && <MomoIcon />}
                {item.type === 'star' && <StarIcon />}
                {item.type === 'bomb' && <BombIcon />}
              </div>
            )}
            {popups
              .filter((p) => p.slot === i)
              .map((p) => (
                <span
                  key={p.id}
                  className={`pointer-events-none absolute top-2 text-sm font-bold animate-float-up ${p.color}`}
                >
                  {p.text}
                </span>
              ))}
          </button>
        ))}

        {/* Start Overlay */}
        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-slate-950/75 px-6 text-center backdrop-blur-sm">
            <h2 className="font-display text-2xl font-bold text-white">
              {ne ? 'मोमो ट्याप' : 'Momo Tap'}
            </h2>
            <p className="mt-2 max-w-[260px] text-xs leading-relaxed text-slate-300">
              {ne
                ? 'तातो मोमो (+१०) र सुनौलो तारा (+२५) छिटो ट्याप गर्नुहोस्। बमबाट बच्नुहोस्।'
                : 'Tap steaming momos (+10) and stars (+25) fast. Avoid the sparkler bombs.'}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{ne ? 'सुरु गर्नुहोस्' : 'Start Game'}</span>
            </button>
          </div>
        )}

        {/* Game Over Overlay */}
        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center rounded-2xl bg-slate-950/80 px-6 text-center backdrop-blur-sm">
            <div className="text-xs font-medium text-amber-400">
              {score >= bestScore && score > 0
                ? ne
                  ? 'नयाँ उच्च स्कोर'
                  : 'New Best Score'
                : ne
                  ? 'समय समाप्त'
                  : 'Time Up'}
            </div>
            <div className="mt-1 font-mono text-4xl font-bold tabular-nums text-white">
              {formatNum(score, language)}
            </div>
            <button
              type="button"
              onClick={startGame}
              className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{ne ? 'पुनः खेल्नुहोस्' : 'Play Again'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Legend */}
      <div className="flex items-center justify-center gap-4 text-xs text-slate-400">
        <span>{ne ? 'मोमो +१०' : 'Momo +10'}</span>
        <span aria-hidden="true">·</span>
        <span className="text-amber-300">{ne ? 'तारा +२५' : 'Star +25'}</span>
        <span aria-hidden="true">·</span>
        <span className="text-rose-400">{ne ? 'बम -१५' : 'Bomb -15'}</span>
      </div>
    </div>
  );
};
