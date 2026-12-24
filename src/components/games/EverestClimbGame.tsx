import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, ChevronLeft, ChevronRight, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { GameState, Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { soundFx, triggerHaptic } from '../../utils/sound';

interface EverestClimbGameProps {
  bestAltitude: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (altitude: number, xp: number, labelNe: string, labelEn: string) => void;
}

interface Ledge {
  x: number;
  y: number;
  w: number;
  fragile: boolean;
  broken: boolean;
  hasOxygen: boolean;
}

const BASE_CAMP = 5364;
const SUMMIT = 8848;

export const EverestClimbGame: React.FC<EverestClimbGameProps> = ({
  bestAltitude,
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

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [altitude, setAltitude] = useState(BASE_CAMP);
  const [oxygen, setOxygen] = useState(100);
  const [summitReached, setSummitReached] = useState(false);

  const steerRef = useRef(0); // -1 left, 0 neutral, 1 right

  const engRef = useRef({
    phase: 'TITLE_MENU' as GameState,
    w: 380,
    h: 480,
    px: 190,
    py: 380,
    vx: 0,
    vy: 0,
    highestY: 380,
    altitude: BASE_CAMP,
    oxygen: 100,
    ledges: [] as Ledge[],
    snow: Array.from({ length: 28 }, () => ({
      x: Math.random() * 400,
      y: Math.random() * 500,
      s: 1.5 + Math.random() * 2.5,
      sp: 20 + Math.random() * 35,
    })),
  });

  const buildInitialLedges = (w: number, h: number): Ledge[] => {
    const ledges: Ledge[] = [
      { x: w * 0.5 - 55, y: h - 55, w: 110, fragile: false, broken: false, hasOxygen: false },
    ];
    for (let i = 1; i <= 14; i++) {
      const lw = 76;
      ledges.push({
        x: 20 + Math.random() * (w - lw - 40),
        y: h - 55 - i * 74,
        w: lw,
        fragile: i > 3 && Math.random() < 0.18,
        broken: false,
        hasOxygen: Math.random() < 0.2,
      });
    }
    return ledges;
  };

  const startGame = useCallback(() => {
    const e = engRef.current;
    e.phase = 'PLAYING';
    e.px = e.w * 0.5;
    e.py = e.h - 90;
    e.vx = 0;
    e.vy = -590;
    e.highestY = e.py;
    e.altitude = BASE_CAMP;
    e.oxygen = 100;
    e.ledges = buildInitialLedges(e.w, e.h);
    reportedRef.current = false;
    setAltitude(BASE_CAMP);
    setOxygen(100);
    setSummitReached(false);
    setGameState('PLAYING');
    soundFx.jump();
  }, []);

  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.key === 'ArrowLeft' || ev.key === 'a' || ev.key === 'A') steerRef.current = -1;
      if (ev.key === 'ArrowRight' || ev.key === 'd' || ev.key === 'D') steerRef.current = 1;
    };
    const onKeyUp = (ev: KeyboardEvent) => {
      if (['ArrowLeft', 'ArrowRight', 'a', 'A', 'd', 'D'].includes(ev.key)) steerRef.current = 0;
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, []);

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
      if (engRef.current.ledges.length === 0) {
        engRef.current.ledges = buildInitialLedges(w, h);
        engRef.current.px = w * 0.5;
        engRef.current.py = h - 90;
      }
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const finishRun = (alt: number, won: boolean) => {
      engRef.current.phase = 'GAME_OVER';
      setGameState('GAME_OVER');
      setSummitReached(won);
      if (!reportedRef.current) {
        reportedRef.current = true;
        if (won) soundFx.win();
        else soundFx.gameOver();
        onFinish(
          alt,
          won ? 120 : Math.min(90, 15 + Math.floor((alt - BASE_CAMP) / 50)),
          won ? 'सगरमाथा शिखर पुगियो!' : `${formatNum(alt, 'ne')} मि. आरोहण`,
          won ? 'Reached Everest Summit!' : `Reached ${alt}m`,
        );
      }
    };

    const draw = (e: typeof engRef.current) => {
      const { w, h } = e;
      const progress = Math.min(1, (e.altitude - BASE_CAMP) / (SUMMIT - BASE_CAMP));

      // Altitude sky shifts from twilight blue to summit sunrise gold
      const sky = ctx.createLinearGradient(0, 0, 0, h);
      sky.addColorStop(0, progress > 0.7 ? '#0B1120' : '#0F172A');
      sky.addColorStop(0.55, progress > 0.5 ? '#1E3A5F' : '#1E293B');
      sky.addColorStop(1, progress > 0.65 ? '#B45309' : '#334155');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, h);

      // Distant summit silhouette
      ctx.fillStyle = 'rgba(241, 245, 249, 0.14)';
      ctx.beginPath();
      ctx.moveTo(0, h);
      ctx.lineTo(w * 0.25, h * 0.58);
      ctx.lineTo(w * 0.5, h * 0.34);
      ctx.lineTo(w * 0.78, h * 0.56);
      ctx.lineTo(w, h);
      ctx.closePath();
      ctx.fill();

      // Falling snow
      ctx.fillStyle = 'rgba(255, 255, 255, 0.5)';
      for (const fl of e.snow) {
        ctx.beginPath();
        ctx.arc(fl.x, fl.y, fl.s, 0, Math.PI * 2);
        ctx.fill();
      }

      // Ice ledges
      for (const l of e.ledges) {
        if (l.broken) continue;
        ctx.fillStyle = l.fragile ? '#94A3B8' : '#E0F2FE';
        ctx.beginPath();
        ctx.roundRect(l.x, l.y, l.w, 12, 5);
        ctx.fill();
        ctx.fillStyle = l.fragile ? '#475569' : '#38BDF8';
        ctx.fillRect(l.x + 2, l.y + 8, l.w - 4, 4);

        if (l.hasOxygen) {
          ctx.fillStyle = '#14B8A6';
          ctx.beginPath();
          ctx.roundRect(l.x + l.w * 0.5 - 6, l.y - 19, 12, 17, 3);
          ctx.fill();
          ctx.fillStyle = '#F0FDFA';
          ctx.fillRect(l.x + l.w * 0.5 - 3, l.y - 14, 6, 4);
        }
      }

      // Mountaineer sprite
      ctx.save();
      ctx.translate(e.px, e.py);
      // Backpack
      ctx.fillStyle = '#78350F';
      ctx.fillRect(-13, -12, 8, 16);
      // Jacket
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.roundRect(-8, -14, 16, 20, 4);
      ctx.fill();
      // Legs
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-7, 6, 5, 10);
      ctx.fillRect(2, 6, 5, 10);
      // Helmet/head
      ctx.fillStyle = '#FEF3C7';
      ctx.beginPath();
      ctx.arc(0, -20, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.arc(0, -22, 7.5, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    };

    const tick = (now: number) => {
      if (!lastRef.current) lastRef.current = now;
      const dt = Math.min(0.05, (now - lastRef.current) / 1000);
      lastRef.current = now;

      const e = engRef.current;

      // Snow update
      for (const fl of e.snow) {
        fl.y += fl.sp * dt;
        if (fl.y > e.h) {
          fl.y = -4;
          fl.x = Math.random() * e.w;
        }
      }

      if (e.phase === 'PLAYING') {
        e.vx = steerRef.current * 300;
        e.px += e.vx * dt;
        if (e.px < 0) e.px = e.w;
        if (e.px > e.w) e.px = 0;

        e.vy += 980 * dt;
        const prevPy = e.py;
        e.py += e.vy * dt;

        // Oxygen gently drains at high altitude
        e.oxygen = Math.max(0, e.oxygen - dt * 2.2);
        if (e.oxygen <= 0) {
          finishRun(e.altitude, false);
        }

        // Landing on ledges while falling
        if (e.vy > 0) {
          for (const l of e.ledges) {
            if (l.broken) continue;
            if (
              prevPy + 16 <= l.y + 8 &&
              e.py + 16 >= l.y &&
              e.px + 10 >= l.x &&
              e.px - 10 <= l.x + l.w
            ) {
              e.vy = -590;
              if (l.hasOxygen) {
                l.hasOxygen = false;
                e.oxygen = Math.min(100, e.oxygen + 30);
                soundFx.coin();
              } else {
                soundFx.jump();
              }
              if (l.fragile) {
                l.broken = true;
              }
              triggerHaptic(8);
              break;
            }
          }
        }

        // Camera scroll up when climbing above mid-screen
        if (e.py < e.h * 0.44) {
          const shift = e.h * 0.44 - e.py;
          e.py = e.h * 0.44;
          e.altitude = Math.min(SUMMIT, Math.round(e.altitude + shift * 2.2));
          for (const l of e.ledges) {
            l.y += shift;
          }
          // Recycle ledges below viewport
          const topMost = Math.min(...e.ledges.map((l) => l.y));
          for (const l of e.ledges) {
            if (l.y > e.h + 20) {
              l.y = topMost - 72 - Math.random() * 14;
              l.x = 20 + Math.random() * (e.w - l.w - 40);
              l.fragile = Math.random() < 0.22;
              l.broken = false;
              l.hasOxygen = Math.random() < 0.22;
            }
          }
        }

        setAltitude(e.altitude);
        setOxygen(Math.round(e.oxygen));

        if (e.altitude >= SUMMIT) {
          finishRun(SUMMIT, true);
        } else if (e.py > e.h + 40) {
          finishRun(e.altitude, false);
        }
      }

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

        <div className="flex items-center gap-4 tabular-nums">
          <div className="text-right">
            <div className="text-[11px] text-slate-400">Altitude</div>
            <div className="font-mono text-base font-bold text-amber-400">
              {formatNum(altitude, language)}m
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-400">O₂</div>
            <div className={`font-mono text-base font-bold ${oxygen < 30 ? 'text-rose-400' : 'text-teal-400'}`}>
              {oxygen}%
            </div>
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

      {/* Canvas */}
      <div
        ref={containerRef}
        onPointerMove={(e) => {
          if (gameState !== 'PLAYING' || e.buttons === 0) return;
          const rect = e.currentTarget.getBoundingClientRect();
          steerRef.current = e.clientX - rect.left < rect.width * 0.5 ? -1 : 1;
        }}
        onPointerDown={(e) => {
          if (gameState !== 'PLAYING') return;
          const rect = e.currentTarget.getBoundingClientRect();
          steerRef.current = e.clientX - rect.left < rect.width * 0.5 ? -1 : 1;
        }}
        onPointerUp={() => {
          steerRef.current = 0;
        }}
        onPointerLeave={() => {
          steerRef.current = 0;
        }}
        className="relative h-[60dvh] min-h-[380px] max-h-[540px] w-full select-none overflow-hidden rounded-2xl bg-slate-900 ring-1 ring-slate-700"
      >
        <canvas ref={canvasRef} className="block h-full w-full touch-none" />

        {gameState === 'PLAYING' && (
          <div className="pointer-events-none absolute left-4 right-4 top-3 flex items-center justify-between text-[11px] font-medium text-slate-200 tabular-nums">
            <span>Base Camp {BASE_CAMP}m</span>
            <span>Summit {SUMMIT}m</span>
          </div>
        )}

        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/65 px-6 text-center backdrop-blur-sm">
            <h2 className="font-display text-3xl font-bold text-white">Everest Climb</h2>
            <p className="mt-2 max-w-xs text-sm text-slate-200">
              Jump from ice ledge to ice ledge from Base Camp (5,364m) to the Summit (8,848m). Grab green O₂ tanks along the way.
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>Start Climb</span>
            </button>
          </div>
        )}

        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/80 px-6 text-center backdrop-blur-sm">
            <div className="text-xs font-medium text-amber-400">
              {summitReached ? 'Summit Reached!' : 'Expedition Ended'}
            </div>
            <div className="mt-1 font-mono text-4xl font-bold tabular-nums text-white">
              {formatNum(altitude, language)}m
            </div>
            <div className="mt-1 text-xs text-slate-300 tabular-nums">
              Best Altitude: {formatNum(Math.max(bestAltitude, altitude), language)}m
            </div>
            <button
              type="button"
              onClick={startGame}
              className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Climb Again</span>
            </button>
          </div>
        )}
      </div>

      {/* Mobile Left / Right Controls */}
      <div className="grid grid-cols-2 gap-3">
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            steerRef.current = -1;
          }}
          onPointerUp={() => {
            steerRef.current = 0;
          }}
          onPointerLeave={() => {
            steerRef.current = 0;
          }}
          className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-xl bg-slate-800 text-sm font-semibold text-white active:bg-slate-700"
        >
          <ChevronLeft className="h-5 w-5" />
          <span>Left</span>
        </button>
        <button
          type="button"
          onPointerDown={(e) => {
            e.preventDefault();
            steerRef.current = 1;
          }}
          onPointerUp={() => {
            steerRef.current = 0;
          }}
          onPointerLeave={() => {
            steerRef.current = 0;
          }}
          className="flex min-h-[50px] items-center justify-center gap-1.5 rounded-xl bg-slate-800 text-sm font-semibold text-white active:bg-slate-700"
        >
          <span>Right</span>
          <ChevronRight className="h-5 w-5" />
        </button>
      </div>
    </div>
  );
};
