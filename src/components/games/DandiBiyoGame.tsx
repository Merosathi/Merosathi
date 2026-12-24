import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { soundFx, triggerHaptic } from '../../utils/sound';

type Phase = 'ready' | 'flipping' | 'flying' | 'landed' | 'finished';

interface DandiBiyoGameProps {
  bestScore: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (totalMeters: number, xp: number, labelNe: string, labelEn: string) => void;
}

const TOTAL_SHOTS = 3;

export const DandiBiyoGame: React.FC<DandiBiyoGameProps> = ({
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

  const [playerCount, setPlayerCount] = useState<1 | 2 | 3 | 4>(1);
  const [activePlayer, setActivePlayer] = useState(0);
  const [playerTotals, setPlayerTotals] = useState<number[]>([0]);
  const [phase, setPhase] = useState<Phase>('ready');
  const [shotIndex, setShotIndex] = useState(0);
  const [shotDistances, setShotDistances] = useState<number[]>([]);
  const [lastCallout, setLastCallout] = useState<string>('');
  const [currentDist, setCurrentDist] = useState(0);

  const simRef = useRef({
    phase: 'ready' as Phase,
    biyoX: 90,
    biyoY: 0,
    biyoVx: 0,
    biyoVy: 0,
    biyoRot: 0,
    groundY: 260,
    width: 600,
    height: 320,
    swingAnim: 0,
    cameraX: 0,
    sweetMeter: 0, // 0..1 bounce meter during flip
    sweetDir: 1,
    strikePower: 0,
    meters: 0,
    trail: [] as Array<{ x: number; y: number }>,
  });

  const reportedRef = useRef(false);
  const totalMeters = shotDistances.reduce((a, b) => a + b, 0);

  const startShot = useCallback(() => {
    const s = simRef.current;
    s.phase = 'flipping';
    s.biyoX = 95;
    s.biyoY = s.groundY - 12;
    s.biyoVx = 0;
    s.biyoVy = -340;
    s.biyoRot = 0;
    s.swingAnim = 0.2;
    s.cameraX = 0;
    s.sweetMeter = 0.15;
    s.sweetDir = 1;
    s.meters = 0;
    s.trail = [];
    setCurrentDist(0);
    setLastCallout(ne ? 'सुनौलो भागमा ट्याप!' : 'Tap inside the golden zone!');
    setPhase('flipping');
    soundFx.jump();
  }, [ne]);

  const strikeBiyo = useCallback(() => {
    const s = simRef.current;
    if (s.phase !== 'flipping') return;

    // Sweet spot around biyo at optimal height (0.48..0.62)
    const distFromSweet = Math.abs(s.sweetMeter - 0.56);
    let power = 0.35;
    let label = ne ? 'हल्का प्रहार' : 'Light Hit';

    if (distFromSweet < 0.08) {
      power = 1.0 + Math.random() * 0.12;
      label = ne ? 'शानदार प्रहार!' : 'Perfect Strike!';
      soundFx.coin();
      triggerHaptic([30, 20]);
    } else if (distFromSweet < 0.18) {
      power = 0.78 + Math.random() * 0.12;
      label = ne ? 'राम्रो शट!' : 'Great Hit!';
      soundFx.merge();
      triggerHaptic(18);
    } else if (distFromSweet < 0.3) {
      power = 0.52 + Math.random() * 0.1;
      label = ne ? 'ठीकै शट' : 'Good Hit';
      soundFx.tap();
    } else {
      power = 0.28 + Math.random() * 0.08;
      label = ne ? 'चुक्यो!' : 'Weak Tip';
      soundFx.move();
    }

    s.strikePower = power;
    s.biyoVx = 280 + power * 470;
    s.biyoVy = -(260 + power * 360);
    s.swingAnim = 1;
    s.phase = 'flying';
    setLastCallout(label);
    setPhase('flying');
  }, [ne]);

  const handleActionTap = useCallback(() => {
    const s = simRef.current;
    if (s.phase === 'ready' || s.phase === 'landed') {
      startShot();
    } else if (s.phase === 'flipping') {
      strikeBiyo();
    }
  }, [startShot, strikeBiyo]);

  const resetAll = useCallback((nextCount?: 1 | 2 | 3 | 4) => {
    const cnt = nextCount ?? playerCount;
    if (nextCount) setPlayerCount(nextCount);
    setActivePlayer(0);
    setPlayerTotals(Array(cnt).fill(0));
    setShotIndex(0);
    setShotDistances([]);
    setLastCallout('');
    setCurrentDist(0);
    reportedRef.current = false;
    const s = simRef.current;
    s.phase = 'ready';
    s.cameraX = 0;
    s.biyoX = 95;
    s.biyoY = s.groundY - 12;
    s.trail = [];
    setPhase('ready');
    soundFx.tap();
  }, [playerCount]);

  // Spacebar shortcut
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.code === 'Space') {
        e.preventDefault();
        if (phase === 'finished') resetAll();
        else handleActionTap();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [phase, handleActionTap, resetAll]);

  // Finish shot callback
  const handleShotLanded = useCallback(
    (meters: number) => {
      const rounded = Math.max(4, Math.round(meters));
      setCurrentDist(rounded);
      setShotDistances((prev) => {
        const next = [...prev, rounded];
        const totalForPlayer = next.reduce((a, b) => a + b, 0);
        if (next.length >= TOTAL_SHOTS) {
          setPlayerTotals((totalsPrev) => {
            const updatedTotals = totalsPrev.map((v, i) =>
              i === activePlayer ? totalForPlayer : v,
            );
            if (activePlayer + 1 < playerCount) {
              setActivePlayer(activePlayer + 1);
              setShotIndex(0);
              setLastCallout(`P${activePlayer + 1} finished: ${totalForPlayer}m · Pass to P${activePlayer + 2}!`);
              setPhase('landed');
              simRef.current.phase = 'landed';
            } else {
              setPhase('finished');
              simRef.current.phase = 'finished';
              if (!reportedRef.current) {
                reportedRef.current = true;
                const bestTotal = Math.max(...updatedTotals);
                soundFx.hurray();
                onFinish(
                  bestTotal,
                  Math.min(90, 18 + Math.floor(bestTotal / 3)),
                  `${playerCount} खेलाडी · ${formatNum(bestTotal, 'ne')} मि.`,
                  `${playerCount}P Best: ${bestTotal}m`,
                );
              }
            }
            return updatedTotals;
          });
          return [];
        }
        setShotIndex(next.length);
        setPhase('landed');
        simRef.current.phase = 'landed';
        return next;
      });
    },
    [activePlayer, playerCount, onFinish],
  );

  // Canvas renderer + physics
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width));
      const h = Math.max(260, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const s = simRef.current;
      s.width = w;
      s.height = h;
      s.groundY = Math.round(h * 0.78);
      if (s.phase === 'ready') s.biyoY = s.groundY - 12;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const draw = (s: typeof simRef.current) => {
      const { width: w, height: h, groundY, cameraX } = s;

      // Sunny Himalayan village sky
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, '#1D4ED8');
      sky.addColorStop(0.55, '#38BDF8');
      sky.addColorStop(1, '#FEF3C7');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, groundY);

      // Sun
      ctx.fillStyle = 'rgba(254, 240, 138, 0.92)';
      ctx.beginPath();
      ctx.arc(w * 0.8, groundY * 0.25, 28, 0, Math.PI * 2);
      ctx.fill();

      // Far mountains (slow parallax)
      const mSpan = 200;
      const mOff = -((cameraX * 0.12) % mSpan);
      ctx.fillStyle = '#64748B';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      for (let x = mOff - mSpan; x <= w + mSpan; x += mSpan) {
        ctx.lineTo(x + mSpan * 0.5, groundY - 110);
        ctx.lineTo(x + mSpan, groundY - 30);
      }
      ctx.lineTo(w, groundY);
      ctx.closePath();
      ctx.fill();

      // Snow tops
      ctx.fillStyle = '#F8FAFC';
      for (let x = mOff - mSpan; x <= w + mSpan; x += mSpan) {
        const px = x + mSpan * 0.5;
        const py = groundY - 110;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 22, py + 30);
        ctx.lineTo(px + 22, py + 28);
        ctx.closePath();
        ctx.fill();
      }

      // Green village hills
      const hSpan = 160;
      const hOff = -((cameraX * 0.35) % hSpan);
      ctx.fillStyle = '#15803D';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      for (let x = hOff - hSpan; x <= w + hSpan; x += hSpan) {
        ctx.quadraticCurveTo(x + hSpan * 0.5, groundY - 62, x + hSpan, groundY - 18);
      }
      ctx.lineTo(w, groundY);
      ctx.closePath();
      ctx.fill();

      // Terrace ground field
      ctx.fillStyle = '#4D7C0F';
      ctx.fillRect(0, groundY, w, h - groundY);
      ctx.fillStyle = '#65A30D';
      ctx.fillRect(0, groundY, w, 10);

      // Distance markers every 10m (18px per meter)
      const pxPerMeter = 18;
      const startM = Math.max(0, Math.floor((cameraX - 100) / pxPerMeter / 10) * 10);
      ctx.fillStyle = '#ECFCCB';
      ctx.font = '600 11px JetBrains Mono, monospace';
      ctx.textAlign = 'center';
      for (let m = startM; m <= startM + 60; m += 10) {
        const mx = 95 + m * pxPerMeter - cameraX;
        if (mx < -20 || mx > w + 20) continue;
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(mx - 1, groundY, 2, 16);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillText(`${m}m`, mx, groundY + 30);
      }

      // Launch circle pit (khopi)
      const pitX = 95 - cameraX;
      if (pitX > -60 && pitX < w + 60) {
        ctx.fillStyle = '#78350F';
        ctx.beginPath();
        ctx.ellipse(pitX, groundY + 4, 22, 6, 0, 0, Math.PI * 2);
        ctx.fill();

        // Player silhouette holding Dandi stick
        const px = pitX - 28;
        const py = groundY;
        // Legs
        ctx.strokeStyle = '#1E293B';
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(px, py - 24);
        ctx.lineTo(px - 6, py);
        ctx.moveTo(px + 4, py - 24);
        ctx.lineTo(px + 10, py);
        ctx.stroke();
        // Kurta / torso
        ctx.fillStyle = '#0EA5E9';
        ctx.beginPath();
        ctx.roundRect(px - 7, py - 48, 18, 26, 5);
        ctx.fill();
        // Head + Dhaka topi
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.arc(px + 3, py - 56, 8.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#DC2626';
        ctx.beginPath();
        ctx.moveTo(px - 6, py - 61);
        ctx.lineTo(px + 12, py - 61);
        ctx.lineTo(px + 10, py - 69);
        ctx.lineTo(px - 4, py - 67);
        ctx.closePath();
        ctx.fill();
        // Dandi wooden stick
        const stickAngle = s.swingAnim > 0 ? -0.95 + s.swingAnim * 1.45 : 0.45;
        ctx.save();
        ctx.translate(px + 8, py - 38);
        ctx.rotate(stickAngle);
        ctx.strokeStyle = '#92400E';
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(42, 0);
        ctx.stroke();
        ctx.restore();
      }

      // Flight trail
      if (s.trail.length > 1) {
        ctx.strokeStyle = 'rgba(254, 240, 138, 0.8)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        s.trail.forEach((pt, idx) => {
          const tx = pt.x - cameraX;
          if (idx === 0) ctx.moveTo(tx, pt.y);
          else ctx.lineTo(tx, pt.y);
        });
        ctx.stroke();
      }

      // Biyo tapered wooden peg
      const bx = s.biyoX - cameraX;
      const by = s.biyoY;
      ctx.save();
      ctx.translate(bx, by);
      ctx.rotate(s.biyoRot);
      ctx.fillStyle = '#D97706';
      ctx.strokeStyle = '#451A03';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-16, 0);
      ctx.lineTo(-9, -4.5);
      ctx.lineTo(9, -4.5);
      ctx.lineTo(16, 0);
      ctx.lineTo(9, 4.5);
      ctx.lineTo(-9, 4.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      // Sweet-spot vertical timing bar during flipping phase
      if (s.phase === 'flipping') {
        const barW = 16;
        const barH = 148;
        const barX = w - 38;
        const barY = 30;
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
        ctx.beginPath();
        ctx.roundRect(barX, barY, barW, barH, 8);
        ctx.fill();

        // Golden sweet zone
        ctx.fillStyle = 'rgba(245, 158, 11, 0.88)';
        ctx.fillRect(barX + 2, barY + barH * (1 - 0.64), barW - 4, barH * 0.16);

        // Moving marker
        const my = barY + barH * (1 - s.sweetMeter);
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.roundRect(barX - 4, my - 3, barW + 8, 6, 3);
        ctx.fill();
      }
    };

    const tick = (now: number) => {
      if (!lastRef.current) lastRef.current = now;
      const dt = Math.min(0.05, (now - lastRef.current) / 1000);
      lastRef.current = now;

      const s = simRef.current;

      if (s.phase === 'flipping') {
        s.sweetMeter += s.sweetDir * dt * 1.15;
        if (s.sweetMeter >= 1) {
          s.sweetMeter = 1;
          s.sweetDir = -1;
        } else if (s.sweetMeter <= 0.05) {
          s.sweetMeter = 0.05;
          s.sweetDir = 1;
        }
        s.biyoY = s.groundY - 12 - s.sweetMeter * 125;
        s.biyoRot += dt * 9;
      } else if (s.phase === 'flying') {
        s.swingAnim = Math.max(0.15, s.swingAnim - dt * 2.5);
        s.biyoVy += 560 * dt;
        s.biyoX += s.biyoVx * dt;
        s.biyoY += s.biyoVy * dt;
        s.biyoRot += dt * (8 + s.strikePower * 10);
        s.trail.push({ x: s.biyoX, y: s.biyoY });
        if (s.trail.length > 28) s.trail.shift();

        // Smooth camera tracking
        const targetCam = Math.max(0, s.biyoX - s.width * 0.32);
        s.cameraX += (targetCam - s.cameraX) * Math.min(1, dt * 8);

        const meters = Math.max(0, (s.biyoX - 95) / 18);
        setCurrentDist(Math.round(meters));

        if (s.biyoY >= s.groundY - 5) {
          s.biyoY = s.groundY - 5;
          if (Math.abs(s.biyoVy) > 120) {
            s.biyoVy = -s.biyoVy * 0.35;
            s.biyoVx *= 0.62;
            soundFx.move();
          } else {
            s.biyoVx = 0;
            s.biyoVy = 0;
            s.phase = 'landed';
            handleShotLanded(meters);
          }
        }
      } else {
        s.swingAnim = Math.max(0, s.swingAnim - dt * 3);
      }

      draw(s);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      ro.disconnect();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [handleShotLanded]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 pb-10 pt-4">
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
            <div className="text-[11px] text-slate-400">{ne ? 'जम्मा दूरी' : 'Total'}</div>
            <div className="font-mono text-base font-bold text-amber-400">
              {formatNum(totalMeters, language)}m
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-400">{ne ? 'उच्च' : 'Best'}</div>
            <div className="font-mono text-base font-semibold text-slate-200">
              {formatNum(Math.max(bestScore, totalMeters), language)}m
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

      {/* Friends Player Count Selector */}
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
        {([1, 2, 3, 4] as const).map((cnt) => (
          <button
            key={cnt}
            type="button"
            onClick={() => resetAll(cnt)}
            className={`min-h-[38px] rounded-lg px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              playerCount === cnt
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {cnt === 1 ? '1P Solo' : `${cnt}P Friends`}
          </button>
        ))}
      </div>

      {/* Shot Progress */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-900 px-4 py-2.5 text-xs text-slate-300 ring-1 ring-slate-800 tabular-nums">
        <span>
          {playerCount > 1 ? `P${activePlayer + 1} · ` : ''}
          Shot {Math.min(TOTAL_SHOTS, shotIndex + 1)} of {TOTAL_SHOTS}
        </span>
        <div className="flex items-center gap-3 font-mono text-amber-300">
          {playerCount > 1
            ? playerTotals.map((t, i) => (
                <span key={i} className={i === activePlayer ? 'text-white font-bold' : ''}>
                  P{i + 1}: {t}m
                </span>
              ))
            : [0, 1, 2].map((i) => (
                <span key={i}>
                  {shotDistances[i] !== undefined ? `${shotDistances[i]}m` : '--'}
                </span>
              ))}
        </div>
      </div>

      {/* Canvas */}
      <div
        ref={containerRef}
        onPointerDown={(ev) => {
          if (phase === 'flipping' || phase === 'ready' || phase === 'landed') {
            ev.preventDefault();
            handleActionTap();
          }
        }}
        className="relative h-[50dvh] min-h-[300px] max-h-[440px] w-full select-none overflow-hidden rounded-2xl bg-sky-900 ring-1 ring-slate-700"
      >
        <canvas ref={canvasRef} className="block h-full w-full touch-none" />

        {phase === 'flying' && (
          <div className="pointer-events-none absolute left-4 top-3 font-mono text-2xl font-bold text-white drop-shadow">
            {currentDist}m
          </div>
        )}

        {lastCallout && phase !== 'ready' && phase !== 'finished' && (
          <div className="pointer-events-none absolute left-1/2 top-4 -translate-x-1/2 rounded-xl bg-slate-950/75 px-4 py-1.5 text-xs font-semibold text-amber-300 backdrop-blur-sm">
            {lastCallout}
          </div>
        )}

        {phase === 'ready' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/55 px-6 text-center backdrop-blur-[2px]">
            <h2 className="font-display text-3xl font-bold text-white">
              {ne ? 'डण्डी बियो' : 'Dandi Biyo'}
            </h2>
            <p className="mt-2 max-w-sm text-sm text-slate-200">
              {ne
                ? 'पहिलो ट्यापमा बियो उफाल्नुहोस्। सुनौलो भागमा पुग्दा फेरि ट्याप गरेर हान्नुहोस्।'
                : 'Tap to flip the biyo up, then tap inside the golden bar to strike it across the valley.'}
            </p>
            <button
              type="button"
              onClick={startShot}
              className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{ne ? 'बियो उफाल्नुहोस्' : 'Flip Biyo'}</span>
            </button>
          </div>
        )}

        {phase === 'landed' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/45 px-6 text-center backdrop-blur-[1px]">
            <div className="font-mono text-4xl font-bold text-amber-400">{currentDist}m</div>
            <div className="mt-1 text-sm font-medium text-white">{lastCallout}</div>
            <button
              type="button"
              onClick={startShot}
              className="mt-5 inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-amber-500 px-6 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{ne ? 'अर्को प्रहार' : 'Next Shot'}</span>
            </button>
          </div>
        )}

        {phase === 'finished' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 px-6 text-center backdrop-blur-sm">
            <div className="text-xs font-medium text-amber-400">
              {playerCount > 1
                ? `Hurray! Winner: Player ${playerTotals.indexOf(Math.max(...playerTotals)) + 1}`
                : totalMeters >= bestScore && totalMeters > 0
                  ? 'New Best Total!'
                  : 'Round Complete'}
            </div>
            <div className="mt-1 font-mono text-4xl font-bold tabular-nums text-white">
              {playerCount > 1 ? `${Math.max(...playerTotals)}m` : `${totalMeters}m`}
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-center gap-3 text-xs text-slate-300 tabular-nums">
              {playerCount > 1
                ? playerTotals.map((t, i) => (
                    <span key={i}>P{i + 1}: {t}m</span>
                  ))
                : shotDistances.map((d, i) => (
                    <span key={i}>Shot {i + 1}: {d}m</span>
                  ))}
            </div>
            <button
              type="button"
              onClick={() => resetAll()}
              className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{ne ? 'पुनः खेल्नुहोस्' : 'Play Again'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Explicit Strike Button */}
      <div className="flex justify-center">
        <button
          type="button"
          onPointerDown={(ev) => {
            ev.preventDefault();
            if (phase === 'finished') resetAll();
            else handleActionTap();
          }}
          className="min-h-[52px] w-full max-w-xs rounded-xl bg-amber-500 text-sm font-bold text-slate-950 shadow-lg active:scale-[0.98] hover:bg-amber-400"
        >
          {phase === 'flipping'
            ? ne
              ? 'डण्डीले हान्नुहोस्!'
              : 'Strike Now!'
            : phase === 'flying'
              ? ne
                ? 'उड्दैछ...'
                : 'In Flight...'
              : phase === 'finished'
                ? ne
                  ? 'फेरि खेल्नुहोस्'
                  : 'Play Again'
                : ne
                  ? 'बियो उफाल्नुहोस्'
                  : 'Flip Biyo'}
        </button>
      </div>
    </div>
  );
};
