import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { GameState, Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { soundFx, triggerHaptic } from '../../utils/sound';

interface CarRacingGameProps {
  bestScore: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (score: number, xp: number, labelNe: string, labelEn: string) => void;
}

interface TrafficItem {
  id: number;
  lane: number; // 0, 1, 2
  y: number;
  kind: 'car' | 'truck' | 'coin' | 'fuel';
  color: string;
  speedFactor: number;
}

interface Spark {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  color: string;
}

const CAR_COLORS = ['#3B82F6', '#EF4444', '#10B981', '#E2E8F0', '#8B5CF6'];

export const CarRacingGame: React.FC<CarRacingGameProps> = ({
  bestScore,
  language,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const ne = language === 'ne';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastRef = useRef<number>(0);
  const reportedRef = useRef(false);
  const touchStartXRef = useRef<number | null>(null);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [score, setScore] = useState(0);
  const [speedKmh, setSpeedKmh] = useState(90);
  const [fuel, setFuel] = useState(100);
  const [coins, setCoins] = useState(0);

  const engRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    w: 380,
    h: 500,
    lane: 1, // 0, 1, 2
    displayX: 190,
    roadScroll: 0,
    speed: 330,
    score: 0,
    distance: 0,
    coins: 0,
    fuel: 100,
    spawnTimer: 0.7,
    pickupTimer: 1.4,
    idSeq: 0,
    items: [] as TrafficItem[],
    sparks: [] as Spark[],
    shake: 0,
  });

  const getLaneCenterX = (w: number, lane: number) => {
    const roadW = Math.min(w - 44, 300);
    const roadLeft = (w - roadW) * 0.5;
    const laneW = roadW / 3;
    return roadLeft + laneW * lane + laneW * 0.5;
  };

  const changeLane = useCallback((dir: -1 | 1) => {
    const e = engRef.current;
    if (e.phase !== 'PLAYING') return;
    const next = Math.max(0, Math.min(2, e.lane + dir));
    if (next !== e.lane) {
      e.lane = next;
      soundFx.tap();
      triggerHaptic(6);
    }
  }, []);

  const startGame = useCallback(() => {
    const e = engRef.current;
    e.phase = 'PLAYING';
    e.lane = 1;
    e.displayX = getLaneCenterX(e.w, 1);
    e.speed = 330;
    e.score = 0;
    e.distance = 0;
    e.coins = 0;
    e.fuel = 100;
    e.spawnTimer = 0.7;
    e.pickupTimer = 1.2;
    e.items = [];
    e.sparks = [];
    e.shake = 0;
    reportedRef.current = false;
    lastRef.current = performance.now();
    setScore(0);
    setSpeedKmh(90);
    setFuel(100);
    setCoins(0);
    setGameState('PLAYING');
    soundFx.jump();
  }, []);

  const togglePause = useCallback(() => {
    const e = engRef.current;
    if (e.phase === 'PLAYING') {
      e.phase = 'PAUSED';
      setGameState('PAUSED');
      soundFx.tap();
    } else if (e.phase === 'PAUSED') {
      e.phase = 'PLAYING';
      lastRef.current = performance.now();
      setGameState('PLAYING');
      soundFx.tap();
    }
  }, []);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') {
        ev.preventDefault();
        changeLane(-1);
      } else if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') {
        ev.preventDefault();
        changeLane(1);
      } else if (ev.key === 'p' || ev.key === 'P') {
        togglePause();
      } else if (ev.code === 'Space' && engRef.current.phase !== 'PLAYING') {
        ev.preventDefault();
        startGame();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [changeLane, togglePause, startGame]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width));
      const h = Math.max(380, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      engRef.current.w = w;
      engRef.current.h = h;
      engRef.current.displayX = getLaneCenterX(w, engRef.current.lane);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const drawCar = (x: number, y: number, w: number, h: number, color: string, isPlayer: boolean) => {
      ctx.save();
      ctx.translate(x, y);
      // Shadow
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.beginPath();
      ctx.roundRect(-w * 0.5 + 3, -h * 0.5 + 5, w, h, 8);
      ctx.fill();
      // Body
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.roundRect(-w * 0.5, -h * 0.5, w, h, 8);
      ctx.fill();
      // Racing stripe for player
      if (isPlayer) {
        ctx.fillStyle = '#FEF3C7';
        ctx.fillRect(-3, -h * 0.5, 6, h);
      }
      // Windshield
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(-w * 0.36, isPlayer ? -h * 0.25 : h * 0.03, w * 0.72, h * 0.22, 3);
      ctx.fill();
      // Rear window
      ctx.beginPath();
      ctx.roundRect(-w * 0.32, isPlayer ? h * 0.14 : -h * 0.32, w * 0.64, h * 0.16, 3);
      ctx.fill();
      // Lights
      ctx.fillStyle = isPlayer ? '#FEF08A' : '#FCA5A5';
      const ly = isPlayer ? -h * 0.48 : h * 0.42;
      ctx.fillRect(-w * 0.4, ly, 8, 4);
      ctx.fillRect(w * 0.4 - 8, ly, 8, 4);
      ctx.restore();
    };

    const draw = (e: typeof engRef.current) => {
      const { w, h } = e;
      const roadW = Math.min(w - 44, 300);
      const roadLeft = (w - roadW) * 0.5;
      const laneW = roadW / 3;

      ctx.save();
      if (e.shake > 0) {
        ctx.translate((Math.random() - 0.5) * e.shake, (Math.random() - 0.5) * e.shake);
      }

      // Grass/mountain shoulders
      ctx.fillStyle = '#14532D';
      ctx.fillRect(0, 0, w, h);

      // Shoulder trees/posts scrolling
      const postGap = 68;
      const postOff = e.roadScroll % postGap;
      for (let y = -postGap + postOff; y < h + postGap; y += postGap) {
        ctx.fillStyle = '#166534';
        ctx.beginPath();
        ctx.arc(roadLeft * 0.5, y, 12, 0, Math.PI * 2);
        ctx.arc(w - roadLeft * 0.5, y + 30, 12, 0, Math.PI * 2);
        ctx.fill();
      }

      // Asphalt Highway
      ctx.fillStyle = '#1E293B';
      ctx.fillRect(roadLeft, 0, roadW, h);

      // Curb edges
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(roadLeft - 5, 0, 5, h);
      ctx.fillRect(roadLeft + roadW, 0, 5, h);

      // Dashed lane dividers
      const dashGap = 48;
      const dashOff = e.roadScroll % dashGap;
      ctx.fillStyle = 'rgba(241, 245, 249, 0.55)';
      for (let lane = 1; lane <= 2; lane++) {
        const lx = roadLeft + laneW * lane - 2;
        for (let y = -dashGap + dashOff; y < h + dashGap; y += dashGap) {
          ctx.fillRect(lx, y, 4, 26);
        }
      }

      // Traffic & pickups
      for (const item of e.items) {
        const ix = getLaneCenterX(w, item.lane);
        if (item.kind === 'coin') {
          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.arc(ix, item.y, 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = '#FEF08A';
          ctx.lineWidth = 2.5;
          ctx.stroke();
        } else if (item.kind === 'fuel') {
          ctx.fillStyle = '#10B981';
          ctx.beginPath();
          ctx.roundRect(ix - 11, item.y - 13, 22, 26, 4);
          ctx.fill();
          ctx.fillStyle = '#ECFDF5';
          ctx.font = '700 11px JetBrains Mono, monospace';
          ctx.textAlign = 'center';
          ctx.fillText('F', ix, item.y + 4);
        } else if (item.kind === 'truck') {
          drawCar(ix, item.y, 44, 86, item.color, false);
        } else {
          drawCar(ix, item.y, 38, 66, item.color, false);
        }
      }

      // Player sports car
      const py = h - 78;
      drawCar(e.displayX, py, 40, 70, '#F59E0B', true);

      // Sparks
      for (const s of e.sparks) {
        ctx.globalAlpha = Math.max(0, s.life);
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(s.x, s.y, 3.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();
    };

    const spawnBurst = (x: number, y: number, color: string) => {
      for (let i = 0; i < 16; i++) {
        engRef.current.sparks.push({
          x,
          y,
          vx: (Math.random() - 0.5) * 260,
          vy: (Math.random() - 0.5) * 260,
          life: 1,
          color,
        });
      }
    };

    const tick = (now: number) => {
      if (!lastRef.current) lastRef.current = now;
      const dt = Math.min(0.05, (now - lastRef.current) / 1000);
      lastRef.current = now;

      const e = engRef.current;

      if (e.phase === 'PLAYING') {
        e.speed = Math.min(680, 330 + e.distance * 0.14);
        e.roadScroll += e.speed * dt;
        e.distance += e.speed * dt * 0.1;
        e.score = Math.floor(e.distance) + e.coins * 15;
        e.fuel = Math.max(0, e.fuel - dt * 2.8);

        // Smooth lane interpolation
        const targetX = getLaneCenterX(e.w, e.lane);
        e.displayX += (targetX - e.displayX) * Math.min(1, dt * 16);

        // Spawn traffic (leave at least 1 lane clear)
        e.spawnTimer -= dt;
        if (e.spawnTimer <= 0) {
          const lane = Math.floor(Math.random() * 3);
          const blocked = e.items.some((it) => it.lane === lane && it.y < 140);
          if (!blocked) {
            const isTruck = Math.random() < 0.28;
            e.items.push({
              id: ++e.idSeq,
              lane,
              y: -90,
              kind: isTruck ? 'truck' : 'car',
              color: CAR_COLORS[Math.floor(Math.random() * CAR_COLORS.length)],
              speedFactor: isTruck ? 0.5 : 0.62 + Math.random() * 0.18,
            });
          }
          e.spawnTimer = Math.max(0.45, 0.92 - e.speed * 0.00065);
        }

        // Spawn coins & fuel
        e.pickupTimer -= dt;
        if (e.pickupTimer <= 0) {
          const lane = Math.floor(Math.random() * 3);
          const kind = e.fuel < 55 && Math.random() < 0.5 ? 'fuel' : 'coin';
          e.items.push({
            id: ++e.idSeq,
            lane,
            y: -40,
            kind,
            color: kind === 'fuel' ? '#10B981' : '#F59E0B',
            speedFactor: 0.92,
          });
          e.pickupTimer = 1.6 + Math.random() * 1.1;
        }

        const py = e.h - 78;
        const removeIds = new Set<number>();

        for (const it of e.items) {
          it.y += e.speed * it.speedFactor * dt;
          if (it.y > e.h + 110) {
            removeIds.add(it.id);
            continue;
          }

          const ix = getLaneCenterX(e.w, it.lane);
          const dx = Math.abs(e.displayX - ix);
          const dy = Math.abs(py - it.y);

          if (it.kind === 'coin' || it.kind === 'fuel') {
            if (dx < 30 && dy < 40) {
              removeIds.add(it.id);
              if (it.kind === 'coin') {
                e.coins += 1;
                spawnBurst(ix, it.y, '#FDE047');
                soundFx.coin();
              } else {
                e.fuel = Math.min(100, e.fuel + 35);
                spawnBurst(ix, it.y, '#34D399');
                soundFx.merge();
              }
            }
          } else {
            const hitH = it.kind === 'truck' ? 68 : 56;
            if (dx < 30 && dy < hitH) {
              e.phase = 'GAME_OVER';
              e.shake = 12;
              spawnBurst(e.displayX, py - 10, '#EF4444');
              soundFx.bomb();
              triggerHaptic([60, 40, 80]);
              setGameState('GAME_OVER');
              if (!reportedRef.current) {
                reportedRef.current = true;
                onFinish(
                  e.score,
                  Math.min(95, 15 + Math.floor(e.score / 10)),
                  `${formatNum(e.score, 'ne')} अंक · ${e.coins} सिक्का`,
                  `${e.score} pts · ${e.coins} coins`,
                );
              }
            }
          }
        }

        e.items = e.items.filter((it) => !removeIds.has(it.id));

        if (e.fuel <= 0 && e.phase === 'PLAYING') {
          e.phase = 'GAME_OVER';
          soundFx.gameOver();
          setGameState('GAME_OVER');
          if (!reportedRef.current) {
            reportedRef.current = true;
            onFinish(e.score, 25, 'इन्धन सकियो', `Out of fuel · ${e.score} pts`);
          }
        }

        setScore(e.score);
        setCoins(e.coins);
        setFuel(Math.round(e.fuel));
        setSpeedKmh(Math.round(e.speed * 0.31));
      } else if (e.phase === 'TITLE_MENU') {
        e.roadScroll += 180 * dt;
      }

      e.shake = Math.max(0, e.shake - dt * 32);
      for (const s of e.sparks) {
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.life -= dt * 2.2;
      }
      e.sparks = e.sparks.filter((s) => s.life > 0);

      draw(e);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      ro.disconnect();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [onFinish]);

  return (
    <div className="mx-auto flex w-full max-w-lg flex-col gap-3 px-4 pb-10 pt-4">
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

        <div className="flex items-center gap-3.5 tabular-nums text-right">
          <div>
            <div className="text-[10px] text-slate-400">Score</div>
            <div className="font-mono text-base font-bold text-amber-400">
              {formatNum(score, language)}
            </div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Speed</div>
            <div className="font-mono text-base font-semibold text-slate-100">{speedKmh}</div>
          </div>
          <div>
            <div className="text-[10px] text-slate-400">Fuel</div>
            <div className={`font-mono text-base font-bold ${fuel < 25 ? 'text-rose-400' : 'text-emerald-400'}`}>
              {fuel}%
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {gameState === 'PLAYING' || gameState === 'PAUSED' ? (
            <button
              type="button"
              onClick={togglePause}
              aria-label="Pause"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 hover:bg-slate-700"
            >
              {gameState === 'PAUSED' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onToggleSound}
            aria-label="Sound"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 hover:bg-slate-700"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
          </button>
        </div>
      </div>

      {/* Highway Canvas */}
      <div
        ref={containerRef}
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const sx = touchStartXRef.current;
          touchStartXRef.current = null;
          if (sx === null || !e.changedTouches[0]) return;
          const dx = e.changedTouches[0].clientX - sx;
          if (Math.abs(dx) > 22) changeLane(dx > 0 ? 1 : -1);
        }}
        onPointerDown={(e) => {
          if (gameState !== 'PLAYING') return;
          const rect = e.currentTarget.getBoundingClientRect();
          changeLane(e.clientX - rect.left < rect.width * 0.5 ? -1 : 1);
        }}
        className="relative h-[58dvh] min-h-[380px] max-h-[520px] w-full select-none overflow-hidden rounded-2xl bg-slate-900 ring-1 ring-slate-700"
      >
        <canvas ref={canvasRef} className="block h-full w-full touch-none" />

        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/65 px-6 text-center backdrop-blur-sm">
            <h2 className="font-display text-3xl font-bold text-white">Car Racing</h2>
            <p className="mt-2 max-w-xs text-sm text-slate-200">
              Dodge traffic across 3 lanes, grab gold coins and green fuel cans (F), and beat your high score.
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start Race</span>
            </button>
          </div>
        )}

        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 px-6 text-center backdrop-blur-sm">
            <h3 className="text-2xl font-bold text-white">Paused</h3>
            <button
              type="button"
              onClick={togglePause}
              className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-amber-500 px-6 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Resume</span>
            </button>
          </div>
        )}

        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 px-6 text-center backdrop-blur-sm">
            <div className="text-xs font-medium text-amber-400">
              {score >= bestScore && score > 0 ? 'New Best Score!' : 'Race Over'}
            </div>
            <div className="mt-1 font-mono text-4xl font-bold tabular-nums text-white">
              {formatNum(score, language)}
            </div>
            <div className="mt-2 text-xs text-slate-300 tabular-nums">
              Coins: {coins} · Best: {formatNum(Math.max(bestScore, score), language)}
            </div>
            <button
              type="button"
              onClick={startGame}
              className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Race Again</span>
            </button>
          </div>
        )}
      </div>

      {/* Explicit Left / Right Lane Buttons */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            changeLane(-1);
          }}
          className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl bg-slate-800 text-sm font-semibold text-white active:scale-[0.98] hover:bg-slate-700"
        >
          <ChevronLeft className="h-5 w-5" />
          <span>Left</span>
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            changeLane(1);
          }}
          className="flex min-h-[52px] items-center justify-center gap-1.5 rounded-xl bg-slate-800 text-sm font-semibold text-white active:scale-[0.98] hover:bg-slate-700"
        >
          <span>Right</span>
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
};
