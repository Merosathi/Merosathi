import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Flame,
  Heart,
  Play,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { getSharedAudioContext, soundFx, triggerHaptic } from '../../utils/sound';

interface KathmanduRideGameProps {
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

type GamePhase = 'title' | 'playing' | 'gameover';
type VehicleKind = 'micro' | 'tempo' | 'taxi' | 'bus' | 'scooter';
type PickupKind = 'coin' | 'fuel' | 'shield' | 'chiya';

interface TrafficVehicle {
  id: number;
  kind: VehicleKind;
  x: number; // normalized road X (-1..1, lane centers approx -0.72, -0.24, 0.24, 0.72)
  targetX: number;
  y: number; // world vertical screen ratio (0=horizon..1=bottom)
  speed: number; // relative units/sec (slower than player cruise)
  nearMissed: boolean;
  honked: boolean;
  bodyColor: string;
  accentColor: string;
}

interface RoadPickup {
  id: number;
  kind: PickupKind;
  x: number;
  y: number;
  bob: number;
}

interface Pothole {
  id: number;
  x: number;
  y: number;
  hit: boolean;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatingText {
  x: number;
  y: number;
  text: string;
  color: string;
  life: number;
}

const LANE_CENTERS = [-0.72, -0.24, 0.24, 0.72];

const VEHICLE_SPECS: Record<
  VehicleKind,
  { w: number; h: number; baseSpeed: number; colors: string[]; accent: string }
> = {
  micro: {
    w: 50,
    h: 92,
    baseSpeed: 0.44,
    colors: ['#1D4ED8', '#2563EB', '#0284C7'],
    accent: '#E0F2FE',
  },
  tempo: {
    w: 38,
    h: 64,
    baseSpeed: 0.34,
    colors: ['#16A34A', '#15803D', '#059669'],
    accent: '#FACC15',
  },
  taxi: {
    w: 44,
    h: 78,
    baseSpeed: 0.48,
    colors: ['#F8FAFC', '#F1F5F9'],
    accent: '#0F172A',
  },
  bus: {
    w: 58,
    h: 126,
    baseSpeed: 0.31,
    colors: ['#DC2626', '#EA580C', '#15803D'],
    accent: '#FEF08A',
  },
  scooter: {
    w: 22,
    h: 48,
    baseSpeed: 0.56,
    colors: ['#0EA5E9', '#F59E0B', '#EC4899'],
    accent: '#FFFFFF',
  },
};

function playBikeHorn(): void {
  const ctx = getSharedAudioContext(false);
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const beep = (start: number, dur: number) => {
      [415, 520].forEach((freq) => {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, start);

        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(1600, start);

        g.gain.setValueAtTime(0.0001, start);
        g.gain.linearRampToValueAtTime(0.045, start + 0.012);
        g.gain.setValueAtTime(0.042, start + dur - 0.02);
        g.gain.exponentialRampToValueAtTime(0.0001, start + dur);

        osc.connect(lp);
        lp.connect(g);
        g.connect(ctx.destination);
        osc.start(start);
        osc.stop(start + dur + 0.02);
      });
    };
    beep(now, 0.13);
    beep(now + 0.18, 0.17);
  } catch {
    // ignore
  }
}

function playNearMissSwoosh(): void {
  const ctx = getSharedAudioContext(false);
  if (!ctx) return;
  try {
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(320, now);
    osc.frequency.exponentialRampToValueAtTime(980, now + 0.1);
    osc.frequency.exponentialRampToValueAtTime(520, now + 0.22);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(0.075, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.26);
  } catch {
    // ignore
  }
}

/** Draws the authentic double-triangle crimson & navy-bordered Nepali national flag fluttering smoothly */
function drawNepalFlag(
  ctx: CanvasRenderingContext2D,
  poleX: number,
  poleY: number,
  time: number,
  speedRatio: number,
  scale = 1,
): void {
  const w = 36 * scale;
  const h = 44 * scale;
  const flutterFreq = 7 + speedRatio * 9;
  const wave1 = Math.sin(time * flutterFreq) * (2.6 + speedRatio * 2.8) * scale;
  const wave2 = Math.sin(time * flutterFreq - 1.2) * (3.6 + speedRatio * 3.4) * scale;

  ctx.save();
  // Chrome flagpole
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = Math.max(2, 2.5 * scale);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(poleX, poleY + 12 * scale);
  ctx.lineTo(poleX, poleY - h);
  ctx.stroke();

  // Golden finial tip
  ctx.fillStyle = '#FACC15';
  ctx.beginPath();
  ctx.arc(poleX, poleY - h - 2 * scale, 2.4 * scale, 0, Math.PI * 2);
  ctx.fill();

  const topY = poleY - h;
  const midTipX = poleX + w * 0.92 + wave1 * 0.6;
  const midTipY = topY + h * 0.44 + wave1 * 0.5;
  const notchX = poleX + w * 0.42 + wave1 * 0.35;
  const notchY = topY + h * 0.44 + wave1 * 0.3;
  const botTipX = poleX + w * 1.05 + wave2;
  const botTipY = topY + h + wave2 * 0.35;
  const botBaseY = topY + h * 0.96;

  // Blue outer border shape
  ctx.beginPath();
  ctx.moveTo(poleX, topY);
  ctx.lineTo(midTipX, midTipY);
  ctx.lineTo(notchX, notchY);
  ctx.lineTo(botTipX, botTipY);
  ctx.lineTo(poleX, botBaseY);
  ctx.closePath();
  ctx.fillStyle = '#003893';
  ctx.fill();

  // Inner crimson fill
  const pad = 2.4 * scale;
  ctx.beginPath();
  ctx.moveTo(poleX + pad * 0.6, topY + pad * 1.15);
  ctx.lineTo(midTipX - pad * 1.45, midTipY - pad * 0.45);
  ctx.lineTo(notchX - pad * 0.85, notchY - pad * 0.35);
  ctx.lineTo(botTipX - pad * 1.9, botTipY - pad * 0.72);
  ctx.lineTo(poleX + pad * 0.6, botBaseY - pad * 0.75);
  ctx.closePath();
  ctx.fillStyle = '#DC143C';
  ctx.fill();

  // Upper white crescent moon + subtle star dot
  const moonX = poleX + w * 0.28 + wave1 * 0.2;
  const moonY = topY + h * 0.29 + wave1 * 0.16;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.arc(moonX, moonY, 4.1 * scale, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.quadraticCurveTo(moonX, moonY + 1.1 * scale, moonX - 3.6 * scale, moonY + 1.9 * scale);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(moonX, moonY + 0.5 * scale, 2.2 * scale, 0, Math.PI * 2);
  ctx.fill();

  // Lower white 12-point sun
  const sunX = poleX + w * 0.32 + wave2 * 0.18;
  const sunY = topY + h * 0.72 + wave2 * 0.14;
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  const spikes = 12;
  for (let i = 0; i < spikes * 2; i++) {
    const r = i % 2 === 0 ? 5.2 * scale : 2.9 * scale;
    const ang = (i * Math.PI) / spikes;
    const sx = sunX + Math.cos(ang) * r;
    const sy = sunY + Math.sin(ang) * r;
    if (i === 0) ctx.moveTo(sx, sy);
    else ctx.lineTo(sx, sy);
  }
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

export const KathmanduRideGame: React.FC<KathmanduRideGameProps> = ({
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

  const [phase, setPhase] = useState<GamePhase>('title');
  const [hud, setHud] = useState({
    score: 0,
    speedKmh: 48,
    distanceKm: 0,
    lives: 3,
    fuel: 100,
    shield: false,
    nearMisses: 0,
    combo: 1,
    hornPulse: false,
  });

  // Refs for 60fps loop (zero React re-renders per frame)
  const phaseRef = useRef<GamePhase>('title');
  const scoreRef = useRef(0);
  const distanceRef = useRef(0);
  const livesRef = useRef(3);
  const fuelRef = useRef(100);
  const shieldRef = useRef(false);
  const invulnRef = useRef(0);
  const shakeRef = useRef(0);
  const nearMissRef = useRef(0);
  const comboRef = useRef(1);
  const comboTimerRef = useRef(0);
  const hornCooldownRef = useRef(0);
  const hornWaveRef = useRef(0);
  const scrollRef = useRef(0);
  const timeRef = useRef(0);
  const playerXRef = useRef(0.24);
  const playerVxRef = useRef(0);
  const playerLeanRef = useRef(0);
  const speedRef = useRef(0.76);
  const nextIdRef = useRef(1);
  const spawnTimerRef = useRef(0.6);
  const pickupTimerRef = useRef(1.8);
  const potholeTimerRef = useRef(3.2);
  const vehiclesRef = useRef<TrafficVehicle[]>([]);
  const pickupsRef = useRef<RoadPickup[]>([]);
  const potholesRef = useRef<Pothole[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const floatsRef = useRef<FloatingText[]>([]);
  const keysRef = useRef({ left: false, right: false, boost: false, brake: false });
  const dragTargetRef = useRef<number | null>(null);
  const reportedRef = useRef(false);

  const resetAndStart = useCallback(() => {
    phaseRef.current = 'playing';
    setPhase('playing');
    scoreRef.current = 0;
    distanceRef.current = 0;
    livesRef.current = 3;
    fuelRef.current = 100;
    shieldRef.current = false;
    invulnRef.current = 0;
    shakeRef.current = 0;
    nearMissRef.current = 0;
    comboRef.current = 1;
    comboTimerRef.current = 0;
    hornCooldownRef.current = 0;
    hornWaveRef.current = 0;
    playerXRef.current = 0.24;
    playerVxRef.current = 0;
    playerLeanRef.current = 0;
    speedRef.current = 0.78;
    vehiclesRef.current = [];
    pickupsRef.current = [];
    potholesRef.current = [];
    particlesRef.current = [];
    floatsRef.current = [];
    spawnTimerRef.current = 0.45;
    pickupTimerRef.current = 1.6;
    potholeTimerRef.current = 2.8;
    reportedRef.current = false;
    soundFx.tap();
    triggerHaptic(18);
  }, []);

  const endGame = useCallback(() => {
    if (phaseRef.current === 'gameover') return;
    phaseRef.current = 'gameover';
    setPhase('gameover');
    const finalScore = Math.floor(scoreRef.current);
    const isNewBest = finalScore > bestScore && finalScore > 120;
    if (!reportedRef.current) {
      reportedRef.current = true;
      if (isNewBest) soundFx.win();
      else soundFx.gameOver();
      triggerHaptic([60, 40, 80]);
      onFinish(
        finalScore,
        Math.max(15, Math.floor(finalScore / 22)),
        `काठमाडौं राइड · ${distanceRef.current.toFixed(1)} कि.मि.`,
        `Kathmandu Ride · ${distanceRef.current.toFixed(1)} km`,
        isNewBest,
      );
    }
  }, [bestScore, onFinish]);

  const fireHorn = useCallback(() => {
    if (phaseRef.current !== 'playing' || hornCooldownRef.current > 0) return;
    hornCooldownRef.current = 0.7;
    hornWaveRef.current = 0.55;
    playBikeHorn();
    triggerHaptic(15);

    // Nudge vehicles close ahead slightly out of the rider's lane!
    for (const v of vehiclesRef.current) {
      const distAhead = 0.84 - v.y;
      if (distAhead > 0.04 && distAhead < 0.52 && Math.abs(v.x - playerXRef.current) < 0.44) {
        v.honked = true;
        const nudgeDir = v.x >= playerXRef.current ? 0.34 : -0.34;
        v.targetX = Math.max(-0.82, Math.min(0.82, v.x + nudgeDir));
      }
    }
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = true;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
        keysRef.current.boost = true;
        if (e.key === ' ') e.preventDefault();
      }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.brake = true;
      if (e.key === 'h' || e.key === 'H') fireHorn();
    };
    const up = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keysRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keysRef.current.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') {
        keysRef.current.boost = false;
      }
      if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keysRef.current.brake = false;
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
    };
  }, [fireHorn]);

  // Main 60fps Canvas Loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let lastTs = performance.now();
    let hudTimer = 0;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(320, Math.floor(rect.width * dpr));
      canvas.height = Math.max(320, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const addBurst = (px: number, py: number, color: string, count = 12) => {
      for (let i = 0; i < count; i++) {
        const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
        const spd = 60 + Math.random() * 140;
        particlesRef.current.push({
          x: px,
          y: py,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd - 30,
          life: 0.48 + Math.random() * 0.25,
          maxLife: 0.72,
          size: 2.5 + Math.random() * 3.2,
          color,
        });
      }
    };

    const project = (normX: number, yRatio: number, w: number, h: number) => {
      const horizonY = h * 0.25;
      const roadH = h - horizonY;
      const t = Math.max(0, yRatio);
      const scale = 0.22 + t * 0.94;
      const halfTop = w * 0.14;
      const halfBot = Math.min(w * 0.45, 290);
      const halfW = halfTop + (halfBot - halfTop) * t;
      return {
        x: w * 0.5 + normX * halfW,
        y: horizonY + t * roadH,
        halfW,
        scale,
        horizonY,
      };
    };

    const drawKathmanduBackground = (w: number, h: number, time: number, scroll: number) => {
      const horizonY = h * 0.25;

      // Golden-hour Kathmandu Sunset Sky
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, '#1E1B4B');
      sky.addColorStop(0.38, '#9D174D');
      sky.addColorStop(0.75, '#EA580C');
      sky.addColorStop(1, '#FDE68A');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, horizonY + 8);

      // Sun glow
      const sunX = w * 0.52;
      const sunY = horizonY - 22;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 6, sunX, sunY, 120);
      sunGlow.addColorStop(0, 'rgba(255,251,235,0.95)');
      sunGlow.addColorStop(0.3, 'rgba(251,191,36,0.55)');
      sunGlow.addColorStop(1, 'rgba(251,146,60,0)');
      ctx.fillStyle = sunGlow;
      ctx.fillRect(0, 0, w, horizonY + 4);

      // Distant Snow-Capped Himalayas
      ctx.fillStyle = '#E2E8F0';
      ctx.beginPath();
      ctx.moveTo(0, horizonY);
      const peaks = [0.06, 0.16, 0.28, 0.41, 0.55, 0.69, 0.84, 0.96];
      const heights = [38, 62, 48, 72, 54, 68, 44, 52];
      peaks.forEach((px, i) => {
        ctx.lineTo(px * w, horizonY - heights[i]);
        ctx.lineTo((px + 0.06) * w, horizonY - heights[i] * 0.45);
      });
      ctx.lineTo(w, horizonY);
      ctx.closePath();
      ctx.fill();

      // Warm sunset ridge tint
      ctx.fillStyle = 'rgba(251,146,60,0.22)';
      ctx.fill();

      // Midground Kathmandu skyline (Newari temples & Dharahara white tower)
      ctx.fillStyle = '#2A1822';
      for (let i = 0; i < 14; i++) {
        const bx = (i / 14) * w;
        const bw = w / 12;
        const bh = 16 + ((i * 19) % 28);
        ctx.fillRect(bx, horizonY - bh, bw, bh + 4);
      }

      // Iconic Dharahara-inspired white tower
      const towerX = w * 0.61;
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(towerX - 7, horizonY - 76, 14, 76);
      ctx.fillStyle = '#E2E8F0';
      ctx.fillRect(towerX - 10, horizonY - 56, 20, 5);
      ctx.fillRect(towerX - 9, horizonY - 30, 18, 4);
      ctx.beginPath();
      ctx.arc(towerX, horizonY - 76, 8, Math.PI, 0);
      ctx.fillStyle = '#FEF3C7';
      ctx.fill();
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(towerX - 1.5, horizonY - 91, 3, 10);

      // Ground sidewalk/city base
      const groundGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      groundGrad.addColorStop(0, '#5C2E21');
      groundGrad.addColorStop(0.3, '#44201A');
      groundGrad.addColorStop(1, '#261414');
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, horizonY, w, h - horizonY);

      // Perspective Asphalt Road
      const pTopL = project(-1, 0, w, h);
      const pTopR = project(1, 0, w, h);
      const pBotL = project(-1, 1, w, h);
      const pBotR = project(1, 1, w, h);

      ctx.beginPath();
      ctx.moveTo(pTopL.x, pTopL.y);
      ctx.lineTo(pTopR.x, pTopR.y);
      ctx.lineTo(pBotR.x, pBotR.y);
      ctx.lineTo(pBotL.x, pBotL.y);
      ctx.closePath();
      const roadGrad = ctx.createLinearGradient(0, horizonY, 0, h);
      roadGrad.addColorStop(0, '#334155');
      roadGrad.addColorStop(1, '#1E293B');
      ctx.fillStyle = roadGrad;
      ctx.fill();

      // Road Side Curbs (Kathmandu yellow-and-black painted curb stripes!)
      const curbSegs = 14;
      for (let i = 0; i < curbSegs; i++) {
        const t0 = ((i / curbSegs) + (scroll % (1 / curbSegs))) % 1;
        const t1 = Math.min(1, t0 + 1 / curbSegs);
        const isYellow = Math.floor(i + Math.floor(scroll * curbSegs)) % 2 === 0;
        ctx.fillStyle = isYellow ? '#FACC15' : '#0F172A';
        for (const side of [-1, 1]) {
          const a = project(side * 1.0, t0, w, h);
          const b = project(side * 1.07, t0, w, h);
          const c = project(side * 1.07, t1, w, h);
          const d = project(side * 1.0, t1, w, h);
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(c.x, c.y);
          ctx.lineTo(d.x, d.y);
          ctx.closePath();
          ctx.fill();
        }
      }

      // 4-Lane Dashed Markings
      ctx.strokeStyle = 'rgba(248,250,252,0.68)';
      for (const laneEdge of [-0.48, 0, 0.48]) {
        const dashes = 10;
        for (let i = 0; i < dashes; i++) {
          const t0 = ((i / dashes) + (scroll % (1 / dashes))) % 1;
          const t1 = Math.min(1, t0 + 0.052);
          if (t1 <= t0) continue;
          const p0 = project(laneEdge, t0, w, h);
          const p1 = project(laneEdge, t1, w, h);
          ctx.lineWidth = Math.max(1.2, (laneEdge === 0 ? 4.2 : 2.6) * p0.scale);
          if (laneEdge === 0) ctx.strokeStyle = 'rgba(250,204,21,0.82)';
          else ctx.strokeStyle = 'rgba(248,250,252,0.58)';
          ctx.beginPath();
          ctx.moveTo(p0.x, p0.y);
          ctx.lineTo(p1.x, p1.y);
          ctx.stroke();
        }
      }

      // Periodic Zebra Crossing
      const zebraT = (scroll * 0.42) % 1.4;
      if (zebraT > 0 && zebraT < 1) {
        const z0 = project(-0.92, zebraT, w, h);
        const z1 = project(-0.92, Math.min(1, zebraT + 0.065), w, h);
        for (let i = 0; i < 8; i++) {
          const lx0 = -0.88 + i * 0.23;
          const lx1 = lx0 + 0.13;
          const a = project(lx0, zebraT, w, h);
          const b = project(lx1, zebraT, w, h);
          const c = project(lx1, Math.min(1, zebraT + 0.065), w, h);
          const d = project(lx0, Math.min(1, zebraT + 0.065), w, h);
          ctx.fillStyle = 'rgba(248,250,252,0.34)';
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.lineTo(c.x, c.y);
          ctx.lineTo(d.x, d.y);
          ctx.closePath();
          ctx.fill();
        }
        void z0;
        void z1;
      }

      // Scrolling Terracotta Newari Buildings & Overhead Prayer Flags on Sides
      const propCount = 7;
      for (let i = 0; i < propCount; i++) {
        const t = ((i / propCount) + (scroll * 0.68 % (1 / propCount))) % 1;
        if (t < 0.04) continue;
        for (const side of [-1, 1]) {
          const p = project(side * 1.18, t, w, h);
          const bw = 64 * p.scale;
          const bh = 95 * p.scale;
          const bx = side === -1 ? p.x - bw : p.x;
          const by = p.y - bh;

          // Brick wall
          ctx.fillStyle = i % 2 === 0 ? '#9A3412' : '#7C2D12';
          ctx.fillRect(bx, by, bw, bh + 18 * p.scale);

          // Pagoda-style sloping roof trim
          ctx.fillStyle = '#1E1B18';
          ctx.fillRect(bx - 4 * p.scale, by, bw + 8 * p.scale, 8 * p.scale);

          // Warm lit windows
          ctx.fillStyle = '#FCD34D';
          const winW = 12 * p.scale;
          const winH = 16 * p.scale;
          for (let wr = 0; wr < 2; wr++) {
            for (let wc = 0; wc < 2; wc++) {
              ctx.fillRect(
                bx + (12 + wc * 26) * p.scale,
                by + (20 + wr * 28) * p.scale,
                winW,
                winH,
              );
            }
          }

          // Streetlamp post
          if (i % 2 === 0) {
            const lp = project(side * 1.07, t, w, h);
            ctx.strokeStyle = '#94A3B8';
            ctx.lineWidth = Math.max(1, 2.5 * lp.scale);
            ctx.beginPath();
            ctx.moveTo(lp.x, lp.y);
            ctx.lineTo(lp.x, lp.y - 68 * lp.scale);
            ctx.stroke();
            ctx.fillStyle = '#FEF08A';
            ctx.beginPath();
            ctx.arc(lp.x, lp.y - 68 * lp.scale, 4 * lp.scale, 0, Math.PI * 2);
            ctx.fill();
          }
        }

        // Overhead colorful Nepali prayer flags (Lungta) crossing high above the street!
        if (i % 3 === 0 && t > 0.14 && t < 0.85) {
          const leftAnchor = project(-1.12, t, w, h);
          const rightAnchor = project(1.12, t, w, h);
          const flagY = leftAnchor.y - 82 * leftAnchor.scale;
          const sag = 16 * leftAnchor.scale;
          ctx.strokeStyle = 'rgba(248,250,252,0.55)';
          ctx.lineWidth = Math.max(1, 1.4 * leftAnchor.scale);
          ctx.beginPath();
          ctx.moveTo(leftAnchor.x, flagY);
          ctx.quadraticCurveTo(w * 0.5, flagY + sag, rightAnchor.x, flagY);
          ctx.stroke();

          const flagColors = ['#2563EB', '#F8FAFC', '#DC2626', '#16A34A', '#FACC15'];
          const flags = 12;
          for (let f = 1; f < flags; f++) {
            const u = f / flags;
            const fx = leftAnchor.x + (rightAnchor.x - leftAnchor.x) * u;
            const fy =
              (1 - u) * (1 - u) * flagY +
              2 * (1 - u) * u * (flagY + sag) +
              u * u * flagY;
            const wave = Math.sin(time * 6 + f * 0.8) * 3 * leftAnchor.scale;
            ctx.fillStyle = flagColors[f % flagColors.length];
            ctx.fillRect(
              fx - 5 * leftAnchor.scale,
              fy,
              10 * leftAnchor.scale,
              12 * leftAnchor.scale + wave * 0.4,
            );
          }
        }
      }
    };

    const drawVehicle = (v: TrafficVehicle, w: number, h: number) => {
      const p = project(v.x, v.y, w, h);
      const spec = VEHICLE_SPECS[v.kind];
      const vw = spec.w * p.scale;
      const vh = spec.h * p.scale;
      const x = p.x - vw / 2;
      const y = p.y - vh;

      ctx.save();
      // Ground shadow
      ctx.fillStyle = 'rgba(2,6,23,0.45)';
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + 2, vw * 0.56, Math.max(4, vh * 0.1), 0, 0, Math.PI * 2);
      ctx.fill();

      // Main vehicle body
      ctx.fillStyle = v.bodyColor;
      ctx.beginPath();
      ctx.roundRect(x, y, vw, vh, 6 * p.scale);
      ctx.fill();
      ctx.strokeStyle = 'rgba(15,23,42,0.75)';
      ctx.lineWidth = Math.max(1, 1.5 * p.scale);
      ctx.stroke();

      // Rear windshield / details
      if (v.kind === 'taxi') {
        // Black roof & yellow taxi sign
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(x + vw * 0.14, y + vh * 0.18, vw * 0.72, vh * 0.34);
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(x + vw * 0.34, y + vh * 0.06, vw * 0.32, vh * 0.11);
      } else if (v.kind === 'tempo') {
        // Safa Tempo yellow canopy stripe
        ctx.fillStyle = '#FACC15';
        ctx.fillRect(x + vw * 0.08, y + vh * 0.1, vw * 0.84, vh * 0.24);
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(x + vw * 0.16, y + vh * 0.44, vw * 0.68, vh * 0.22);
      } else if (v.kind === 'micro') {
        // Roof luggage rack & white stripe
        ctx.fillStyle = '#E0F2FE';
        ctx.fillRect(x + vw * 0.1, y + vh * 0.48, vw * 0.8, vh * 0.08);
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(x + vw * 0.14, y + vh * 0.6, vw * 0.72, vh * 0.18);
        ctx.strokeStyle = '#94A3B8';
        ctx.lineWidth = Math.max(1, 1.2 * p.scale);
        ctx.strokeRect(x + vw * 0.18, y + vh * 0.12, vw * 0.64, vh * 0.3);
      } else if (v.kind === 'bus') {
        // Wide city bus with rear glass + destination banner
        ctx.fillStyle = '#FEF08A';
        ctx.fillRect(x + vw * 0.08, y + vh * 0.12, vw * 0.84, vh * 0.12);
        ctx.fillStyle = '#0F172A';
        ctx.fillRect(x + vw * 0.12, y + vh * 0.62, vw * 0.76, vh * 0.18);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(x + vw * 0.06, y + vh * 0.84, vw * 0.88, vh * 0.05);
      } else if (v.kind === 'scooter') {
        // Commuter scooter rider silhouette
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(p.x, y + vh * 0.28, vw * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }

      // Brake / Taillights (glow brighter when honked!)
      const tailColor = v.honked ? '#FF4D5A' : '#EF4444';
      ctx.fillStyle = tailColor;
      ctx.fillRect(x + vw * 0.08, y + vh - 6 * p.scale, vw * 0.22, 4.5 * p.scale);
      ctx.fillRect(x + vw * 0.7, y + vh - 6 * p.scale, vw * 0.22, 4.5 * p.scale);
      if (v.honked) {
        ctx.fillStyle = 'rgba(255,77,90,0.35)';
        ctx.beginPath();
        ctx.arc(x + vw * 0.19, y + vh - 3 * p.scale, 8 * p.scale, 0, Math.PI * 2);
        ctx.arc(x + vw * 0.81, y + vh - 3 * p.scale, 8 * p.scale, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.restore();
    };

    const drawPickup = (pk: RoadPickup, w: number, h: number, time: number) => {
      const p = project(pk.x, pk.y, w, h);
      const bobY = Math.sin(time * 5 + pk.bob) * 5 * p.scale;
      const r = 16 * p.scale;
      const cy = p.y - 18 * p.scale + bobY;

      ctx.save();
      // Glowing ring
      ctx.fillStyle =
        pk.kind === 'coin'
          ? 'rgba(250,204,21,0.28)'
          : pk.kind === 'fuel'
            ? 'rgba(249,115,22,0.28)'
            : pk.kind === 'shield'
              ? 'rgba(56,189,248,0.32)'
              : 'rgba(16,185,129,0.28)';
      ctx.beginPath();
      ctx.arc(p.x, cy, r * 1.45, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle =
        pk.kind === 'coin'
          ? '#FACC15'
          : pk.kind === 'fuel'
            ? '#EA580C'
            : pk.kind === 'shield'
              ? '#0EA5E9'
              : '#10B981';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = Math.max(1.2, 2 * p.scale);
      ctx.beginPath();
      ctx.arc(p.x, cy, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#FFFFFF';
      ctx.font = `bold ${Math.max(10, Math.floor(14 * p.scale))}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        pk.kind === 'coin' ? '₹' : pk.kind === 'fuel' ? 'F' : pk.kind === 'shield' ? 'S' : 'C',
        p.x,
        cy + 1,
      );
      ctx.restore();
    };

    const drawPlayerBike = (w: number, h: number, time: number) => {
      const p = project(playerXRef.current, 0.86, w, h);
      const blink = invulnRef.current > 0 && Math.floor(invulnRef.current * 14) % 2 === 0;
      if (blink) return;

      const lean = playerLeanRef.current;
      const speedNorm = Math.min(1, (speedRef.current - 0.4) / 1.15);

      ctx.save();
      ctx.translate(p.x, p.y);

      // Horn sound wave arc ahead of bike!
      if (hornWaveRef.current > 0) {
        const prog = 1 - hornWaveRef.current / 0.55;
        ctx.strokeStyle = `rgba(250,204,21,${0.85 * (1 - prog)})`;
        ctx.lineWidth = 3.5;
        for (let r = 0; r < 2; r++) {
          ctx.beginPath();
          ctx.arc(0, -34, 24 + prog * 95 + r * 20, Math.PI * 1.18, Math.PI * 1.82);
          ctx.stroke();
        }
      }

      // Shield bubble if active
      if (shieldRef.current) {
        ctx.fillStyle = 'rgba(56,189,248,0.16)';
        ctx.strokeStyle = 'rgba(125,211,252,0.9)';
        ctx.lineWidth = 2.6;
        ctx.beginPath();
        ctx.ellipse(0, -28, 36, 48, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Subtle lean rotation when weaving
      ctx.rotate(lean * 0.24);

      // Bright headlight cone ahead
      const beamGrad = ctx.createLinearGradient(0, -25, 0, -165);
      beamGrad.addColorStop(0, 'rgba(254,249,195,0.42)');
      beamGrad.addColorStop(1, 'rgba(254,249,195,0)');
      ctx.fillStyle = beamGrad;
      ctx.beginPath();
      ctx.moveTo(-10, -32);
      ctx.lineTo(-48, -160);
      ctx.lineTo(48, -160);
      ctx.lineTo(10, -32);
      ctx.closePath();
      ctx.fill();

      // Contact shadow
      ctx.fillStyle = 'rgba(2,6,23,0.52)';
      ctx.beginPath();
      ctx.ellipse(0, 4, 22, 10, 0, 0, Math.PI * 2);
      ctx.fill();

      // Rear fat tire
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.roundRect(-8, -16, 16, 26, 6);
      ctx.fill();

      // Dual chrome exhaust pipes + boost flame
      ctx.fillStyle = '#CBD5E1';
      ctx.fillRect(-13, -10, 5, 16);
      ctx.fillRect(8, -10, 5, 16);
      if (keysRef.current.boost && fuelRef.current > 0) {
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(-12, 6);
        ctx.lineTo(-10.5, 22 + Math.random() * 12);
        ctx.lineTo(-9, 6);
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(9, 6);
        ctx.lineTo(10.5, 22 + Math.random() * 12);
        ctx.lineTo(12, 6);
        ctx.fill();
      }

      // Motorcycle frame & rear crimson body
      ctx.fillStyle = '#DC2626';
      ctx.beginPath();
      ctx.roundRect(-14, -44, 28, 34, 8);
      ctx.fill();
      ctx.strokeStyle = '#7F1D1D';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Glowing red taillight
      ctx.fillStyle = '#FF4D5A';
      ctx.fillRect(-8, -12, 16, 5);

      // Handlebars
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(-24, -48);
      ctx.lineTo(24, -48);
      ctx.stroke();
      // Mirrors
      ctx.fillStyle = '#94A3B8';
      ctx.beginPath();
      ctx.arc(-26, -54, 4, 0, Math.PI * 2);
      ctx.arc(26, -54, 4, 0, Math.PI * 2);
      ctx.fill();

      // Rider torso (red/charcoal jacket)
      ctx.fillStyle = '#1E293B';
      ctx.beginPath();
      ctx.roundRect(-15, -62, 30, 32, 9);
      ctx.fill();
      ctx.fillStyle = '#EF4444';
      ctx.fillRect(-13, -58, 26, 8);

      // Helmet with subtle gold/white Dhaka stripe
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(0, -68, 12.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#FACC15';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, -68, 10, Math.PI * 1.15, Math.PI * 1.85);
      ctx.stroke();

      // Real Fluttering NEPALI FLAG mounted proudly on the rear right carrier!
      drawNepalFlag(ctx, 13, -24, time, speedNorm, 1.05);

      ctx.restore();
    };

    const tick = (ts: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      timeRef.current += dt;

      const w = container.clientWidth || 360;
      const h = container.clientHeight || 520;

      // Update simulation
      if (phaseRef.current === 'title') {
        scrollRef.current += dt * 0.42;
        playerXRef.current = Math.sin(timeRef.current * 0.7) * 0.25;
        playerLeanRef.current = Math.cos(timeRef.current * 0.7) * 0.35;
      } else if (phaseRef.current === 'playing') {
        const difficulty = Math.min(1, distanceRef.current / 3.8);
        const baseTarget = 0.74 + difficulty * 0.45;
        const targetSpeed =
          keysRef.current.boost && fuelRef.current > 0
            ? baseTarget + 0.56
            : keysRef.current.brake
              ? Math.max(0.36, baseTarget - 0.36)
              : baseTarget;

        speedRef.current += (targetSpeed - speedRef.current) * Math.min(1, dt * 4.2);
        scrollRef.current += dt * speedRef.current;
        distanceRef.current += dt * speedRef.current * 0.042;
        scoreRef.current += dt * speedRef.current * 24;

        // Fuel consumption
        fuelRef.current = Math.max(
          0,
          fuelRef.current - dt * (keysRef.current.boost ? 3.8 : 1.75),
        );
        if (fuelRef.current <= 0) {
          endGame();
        }

        if (invulnRef.current > 0) invulnRef.current = Math.max(0, invulnRef.current - dt);
        if (shakeRef.current > 0) shakeRef.current = Math.max(0, shakeRef.current - dt * 18);
        if (hornCooldownRef.current > 0) hornCooldownRef.current = Math.max(0, hornCooldownRef.current - dt);
        if (hornWaveRef.current > 0) hornWaveRef.current = Math.max(0, hornWaveRef.current - dt);
        if (comboTimerRef.current > 0) {
          comboTimerRef.current -= dt;
          if (comboTimerRef.current <= 0) comboRef.current = 1;
        }

        // Smooth horizontal steering
        let steer = 0;
        if (keysRef.current.left) steer -= 1;
        if (keysRef.current.right) steer += 1;
        if (dragTargetRef.current !== null && steer === 0) {
          const diff = dragTargetRef.current - playerXRef.current;
          steer = Math.max(-1, Math.min(1, diff * 4.8));
        }

        const targetVx = steer * 1.95;
        playerVxRef.current += (targetVx - playerVxRef.current) * Math.min(1, dt * 12);
        playerXRef.current = Math.max(-0.88, Math.min(0.88, playerXRef.current + playerVxRef.current * dt));
        playerLeanRef.current += (steer - playerLeanRef.current) * Math.min(1, dt * 10);

        // Spawn authentic Kathmandu traffic
        spawnTimerRef.current -= dt;
        if (spawnTimerRef.current <= 0) {
          const laneIdx = Math.floor(Math.random() * 4);
          const lx = LANE_CENTERS[laneIdx];
          const crowded = vehiclesRef.current.some((v) => Math.abs(v.x - lx) < 0.35 && v.y < 0.32);
          if (!crowded) {
            const roll = Math.random();
            const kind: VehicleKind =
              roll < 0.24
                ? 'micro'
                : roll < 0.46
                  ? 'tempo'
                  : roll < 0.68
                    ? 'taxi'
                    : roll < 0.84
                      ? 'scooter'
                      : 'bus';
            const spec = VEHICLE_SPECS[kind];
            vehiclesRef.current.push({
              id: nextIdRef.current++,
              kind,
              x: lx,
              targetX: lx,
              y: 0.01,
              speed: spec.baseSpeed + Math.random() * 0.08,
              nearMissed: false,
              honked: false,
              bodyColor: spec.colors[Math.floor(Math.random() * spec.colors.length)],
              accentColor: spec.accent,
            });
          }
          spawnTimerRef.current = Math.max(0.42, 0.96 - difficulty * 0.46) + Math.random() * 0.28;
        }

        // Spawn pickups (coins, fuel, shield, chiya)
        pickupTimerRef.current -= dt;
        if (pickupTimerRef.current <= 0) {
          const roll = Math.random();
          const kind: PickupKind =
            fuelRef.current < 42 && roll < 0.48
              ? 'fuel'
              : roll < 0.56
                ? 'coin'
                : roll < 0.74
                  ? 'chiya'
                  : roll < 0.88
                    ? 'fuel'
                    : 'shield';
          pickupsRef.current.push({
            id: nextIdRef.current++,
            kind,
            x: LANE_CENTERS[Math.floor(Math.random() * 4)],
            y: 0.02,
            bob: Math.random() * Math.PI * 2,
          });
          pickupTimerRef.current = 1.4 + Math.random() * 1.1;
        }

        // Spawn road potholes
        potholeTimerRef.current -= dt;
        if (potholeTimerRef.current <= 0) {
          potholesRef.current.push({
            id: nextIdRef.current++,
            x: LANE_CENTERS[Math.floor(Math.random() * 4)],
            y: 0.02,
            hit: false,
          });
          potholeTimerRef.current = 3.1 + Math.random() * 2.2;
        }

        // Update vehicles + collisions + near misses
        const playerPos = project(playerXRef.current, 0.86, w, h);
        for (const v of vehiclesRef.current) {
          v.y += (speedRef.current - v.speed * 0.52) * dt;
          v.x += (v.targetX - v.x) * Math.min(1, dt * 4.5);

          // Near-miss bonus!
          if (!v.nearMissed && v.y > 0.84 && v.y < 0.94) {
            const dx = Math.abs(v.x - playerXRef.current);
            if (dx >= 0.24 && dx <= 0.48) {
              v.nearMissed = true;
              nearMissRef.current += 1;
              comboRef.current = Math.min(5, comboRef.current + 1);
              comboTimerRef.current = 3.5;
              const bonus = 50 * comboRef.current;
              scoreRef.current += bonus;
              playNearMissSwoosh();
              floatsRef.current.push({
                x: playerPos.x,
                y: playerPos.y - 84,
                text: `+${bonus}`,
                color: '#FDE047',
                life: 0.85,
              });
            }
          }

          // Crash check
          if (invulnRef.current <= 0 && v.y > 0.78 && v.y < 0.91) {
            const hitX = v.kind === 'bus' ? 0.26 : v.kind === 'scooter' ? 0.16 : 0.22;
            if (Math.abs(v.x - playerXRef.current) < hitX) {
              if (shieldRef.current) {
                shieldRef.current = false;
                invulnRef.current = 1.2;
                shakeRef.current = 6;
                soundFx.capture();
                addBurst(playerPos.x, playerPos.y - 30, '#38BDF8', 16);
                floatsRef.current.push({
                  x: playerPos.x,
                  y: playerPos.y - 90,
                  text: ne ? 'शिल्डले बचायो!' : 'Shield Saved!',
                  color: '#7DD3FC',
                  life: 0.95,
                });
              } else {
                livesRef.current -= 1;
                invulnRef.current = 1.65;
                shakeRef.current = 12;
                comboRef.current = 1;
                speedRef.current = Math.max(0.45, speedRef.current * 0.55);
                soundFx.bomb();
                triggerHaptic([60, 40]);
                addBurst(playerPos.x, playerPos.y - 24, '#FB7185', 18);
                v.y = 1.3; // push away after hit
                if (livesRef.current <= 0) {
                  endGame();
                }
              }
            }
          }
        }
        vehiclesRef.current = vehiclesRef.current.filter((v) => v.y < 1.28);

        // Update pickups
        for (const pk of pickupsRef.current) {
          pk.y += speedRef.current * dt * 0.86;
          if (pk.y > 0.79 && pk.y < 0.93 && Math.abs(pk.x - playerXRef.current) < 0.23) {
            const pp = project(pk.x, pk.y, w, h);
            if (pk.kind === 'coin') {
              scoreRef.current += 25 * comboRef.current;
              soundFx.coin();
              addBurst(pp.x, pp.y - 16, '#FACC15', 10);
              floatsRef.current.push({ x: pp.x, y: pp.y - 40, text: `+${25 * comboRef.current}`, color: '#FACC15', life: 0.7 });
            } else if (pk.kind === 'fuel') {
              fuelRef.current = Math.min(100, fuelRef.current + 34);
              soundFx.coin();
              addBurst(pp.x, pp.y - 16, '#FB923C', 10);
              floatsRef.current.push({ x: pp.x, y: pp.y - 40, text: ne ? 'पेट्रोल +' : 'Fuel +', color: '#FDBA74', life: 0.8 });
            } else if (pk.kind === 'chiya') {
              fuelRef.current = Math.min(100, fuelRef.current + 18);
              scoreRef.current += 40;
              soundFx.coin();
              addBurst(pp.x, pp.y - 16, '#34D399', 10);
              floatsRef.current.push({ x: pp.x, y: pp.y - 40, text: ne ? 'चिया +40' : 'Chiya +40', color: '#6EE7B7', life: 0.8 });
            } else {
              shieldRef.current = true;
              soundFx.merge();
              addBurst(pp.x, pp.y - 16, '#38BDF8', 12);
              floatsRef.current.push({ x: pp.x, y: pp.y - 40, text: ne ? 'शिल्ड!' : 'Shield!', color: '#7DD3FC', life: 0.85 });
            }
            pk.y = 2;
          }
        }
        pickupsRef.current = pickupsRef.current.filter((pk) => pk.y < 1.2);

        // Update potholes
        for (const ph of potholesRef.current) {
          ph.y += speedRef.current * dt * 0.86;
          if (!ph.hit && ph.y > 0.81 && ph.y < 0.9 && Math.abs(ph.x - playerXRef.current) < 0.17) {
            ph.hit = true;
            shakeRef.current = 6;
            speedRef.current = Math.max(0.42, speedRef.current * 0.72);
            triggerHaptic(24);
          }
        }
        potholesRef.current = potholesRef.current.filter((ph) => ph.y < 1.18);
      }

      // Particles & floating labels
      for (const pt of particlesRef.current) {
        pt.x += pt.vx * dt;
        pt.y += pt.vy * dt;
        pt.vy += 240 * dt;
        pt.life -= dt;
      }
      particlesRef.current = particlesRef.current.filter((pt) => pt.life > 0);
      for (const ft of floatsRef.current) {
        ft.y -= 48 * dt;
        ft.life -= dt;
      }
      floatsRef.current = floatsRef.current.filter((ft) => ft.life > 0);

      // ---- Render Frame ----
      ctx.save();
      if (shakeRef.current > 0) {
        ctx.translate(
          (Math.random() - 0.5) * shakeRef.current * 1.4,
          (Math.random() - 0.5) * shakeRef.current,
        );
      }

      drawKathmanduBackground(w, h, timeRef.current, scrollRef.current);

      // Draw potholes
      for (const ph of potholesRef.current) {
        const p = project(ph.x, ph.y, w, h);
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.ellipse(p.x, p.y, 18 * p.scale, 8 * p.scale, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = 'rgba(148,163,184,0.35)';
        ctx.lineWidth = 1.5 * p.scale;
        ctx.stroke();
      }

      // Sort vehicles & pickups by depth
      const sortedVehicles = [...vehiclesRef.current].sort((a, b) => a.y - b.y);
      for (const v of sortedVehicles) {
        if (v.y < 0.87) drawVehicle(v, w, h);
      }
      for (const pk of pickupsRef.current) drawPickup(pk, w, h, timeRef.current);

      // Draw hero motorcycle with fluttering Nepal flag
      drawPlayerBike(w, h, timeRef.current);

      // Foreground vehicles closer than bike
      for (const v of sortedVehicles) {
        if (v.y >= 0.87) drawVehicle(v, w, h);
      }

      // Speed lines during boost
      if (phaseRef.current === 'playing' && keysRef.current.boost && fuelRef.current > 0) {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 8; i++) {
          const sx = ((i * 137 + timeRef.current * 900) % w);
          const sy = ((i * 97 + timeRef.current * 1400) % h);
          ctx.beginPath();
          ctx.moveTo(sx, sy);
          ctx.lineTo(sx, sy + 32);
          ctx.stroke();
        }
      }

      // Particles
      for (const pt of particlesRef.current) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Floating texts
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      for (const ft of floatsRef.current) {
        ctx.globalAlpha = Math.min(1, ft.life * 1.4);
        ctx.fillStyle = '#0F172A';
        ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, ft.x, ft.y);
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      // Throttle HUD state sync (~12Hz)
      hudTimer += dt;
      if (hudTimer >= 0.08) {
        hudTimer = 0;
        setHud({
          score: Math.floor(scoreRef.current),
          speedKmh: Math.round(speedRef.current * 72),
          distanceKm: distanceRef.current,
          lives: livesRef.current,
          fuel: Math.round(fuelRef.current),
          shield: shieldRef.current,
          nearMisses: nearMissRef.current,
          combo: comboRef.current,
          hornPulse: hornWaveRef.current > 0,
        });
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [endGame, ne]);

  const handleCanvasPointer = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (phaseRef.current !== 'playing') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const norm = ((e.clientX - rect.left) / rect.width - 0.5) * 2.15;
    dragTargetRef.current = Math.max(-0.88, Math.min(0.88, norm));
  };

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[#0B1220] text-slate-100 select-none touch-none">
      {/* Compact Top Bar */}
      <div className="flex h-[50px] shrink-0 items-center justify-between gap-2 border-b border-slate-800/80 bg-[#0B1220]/95 px-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-slate-800/90 px-3 text-xs font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{ne ? 'फर्कनुहोस्' : 'Back'}</span>
        </button>

        <div className="text-center leading-tight">
          <div className="font-display text-sm font-bold text-white">
            {ne ? 'काठमाडौं राइड' : 'Kathmandu Bike Rush'}
          </div>
          <div className="text-[11px] text-amber-400 tabular-nums">
            {ne ? `उच्च अंक: ${formatNum(bestScore, 'ne')}` : `Best: ${formatNum(bestScore, 'en')}`}
          </div>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          aria-label="Sound"
          className="flex min-h-[38px] min-w-[38px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 hover:bg-slate-700"
        >
          {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
        </button>
      </div>

      {/* Main Play Canvas */}
      <div ref={containerRef} className="relative min-h-0 flex-1 overflow-hidden">
        <canvas
          ref={canvasRef}
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture?.(e.pointerId);
            handleCanvasPointer(e);
          }}
          onPointerMove={(e) => {
            if (e.buttons > 0 || e.pointerType === 'touch') handleCanvasPointer(e);
          }}
          onPointerUp={() => {
            dragTargetRef.current = null;
          }}
          onPointerCancel={() => {
            dragTargetRef.current = null;
          }}
          className="block h-full w-full"
        />

        {/* Active HUD Strip */}
        {phase === 'playing' && (
          <div className="pointer-events-none absolute left-3 right-3 top-2.5 flex items-start justify-between gap-2">
            <div className="rounded-xl bg-slate-950/75 px-3 py-1.5 backdrop-blur-sm ring-1 ring-white/10">
              <div className="font-mono text-base font-extrabold text-amber-300 tabular-nums leading-none">
                {formatNum(hud.score, language)}
              </div>
              <div className="mt-1 flex items-center gap-2 text-[10px] text-slate-300 tabular-nums">
                <span>{hud.speedKmh} km/h</span>
                <span>·</span>
                <span>{hud.distanceKm.toFixed(1)} km</span>
                {hud.combo > 1 && <span className="font-bold text-emerald-300">×{hud.combo}</span>}
              </div>
            </div>

            <div className="flex flex-col items-end gap-1.5">
              <div className="flex items-center gap-1 rounded-xl bg-slate-950/75 px-2.5 py-1 backdrop-blur-sm ring-1 ring-white/10">
                {[0, 1, 2].map((i) => (
                  <Heart
                    key={i}
                    className={`h-4 w-4 ${
                      i < hud.lives ? 'fill-rose-500 text-rose-500' : 'text-slate-600'
                    }`}
                  />
                ))}
                {hud.shield && <Shield className="ml-1 h-4 w-4 fill-sky-400/40 text-sky-300" />}
              </div>
              <div className="flex items-center gap-1.5 rounded-lg bg-slate-950/75 px-2 py-1 ring-1 ring-white/10">
                <Flame className={`h-3.5 w-3.5 ${hud.fuel < 28 ? 'text-rose-400 animate-pulse' : 'text-amber-400'}`} />
                <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all ${
                      hud.fuel < 28 ? 'bg-rose-500' : 'bg-gradient-to-r from-amber-500 to-emerald-400'
                    }`}
                    style={{ width: `${Math.max(2, hud.fuel)}%` }}
                  />
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Title Overlay */}
        {phase === 'title' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/45 p-5 text-center backdrop-blur-[2px]">
            <h1 className="font-display text-3xl font-extrabold tracking-tight text-white drop-shadow-lg sm:text-4xl">
              {ne ? 'काठमाडौं राइड' : 'Kathmandu Bike Rush'}
            </h1>
            <p className="mt-2 max-w-sm text-sm text-slate-100 drop-shadow">
              {ne
                ? 'नेपालको झन्डा फहराउँदै काठमाडौंको व्यस्त सडकमा माइक्रोबस, टेम्पो र ट्याक्सी छल्दै कुद्नुहोस्।'
                : 'Ride with the fluttering Nepali flag through busy Kathmandu traffic — dodge microbuses, tempos, and taxis!'}
            </p>
            <button
              type="button"
              onClick={resetAndStart}
              className="mt-6 inline-flex min-h-[52px] items-center gap-2 rounded-2xl bg-amber-500 px-8 text-base font-bold text-slate-950 shadow-2xl transition-transform active:scale-95 hover:bg-amber-400"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>{ne ? 'यात्रा सुरु गर्नुहोस्' : 'Start Ride'}</span>
            </button>
            <div className="mt-4 text-xs text-slate-200/90">
              {ne
                ? 'स्लाइड / बटन: बायाँ–दायाँ · Space/Boost: गति · H/हर्न: गाडी सार्न'
                : 'Slide / Arrows: Steer · Space/Boost: Turbo · H/Horn: Clear traffic'}
            </div>
          </div>
        )}

        {/* Game Over Overlay */}
        {phase === 'gameover' && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-950/65 p-5 backdrop-blur-sm">
            <div className="w-full max-w-xs rounded-2xl bg-slate-900 p-6 text-center shadow-2xl ring-1 ring-amber-500/40">
              <h2 className="font-display text-2xl font-extrabold text-white">
                {hud.fuel <= 0
                  ? ne
                    ? 'पेट्रोल सकियो!'
                    : 'Out of Fuel!'
                  : ne
                    ? 'दुर्घटना भयो!'
                    : 'Crash!'}
              </h2>
              <div className="mt-4 grid grid-cols-2 gap-3 text-left">
                <div className="rounded-xl bg-slate-950 p-3 ring-1 ring-slate-800">
                  <div className="text-[11px] text-slate-400">{ne ? 'अंक' : 'Score'}</div>
                  <div className="font-mono text-xl font-bold text-amber-400 tabular-nums">
                    {formatNum(hud.score, language)}
                  </div>
                </div>
                <div className="rounded-xl bg-slate-950 p-3 ring-1 ring-slate-800">
                  <div className="text-[11px] text-slate-400">{ne ? 'दूरी' : 'Distance'}</div>
                  <div className="font-mono text-xl font-bold text-teal-400 tabular-nums">
                    {hud.distanceKm.toFixed(1)} km
                  </div>
                </div>
              </div>
              <div className="mt-2 text-xs text-slate-400">
                {ne
                  ? `नजिकै छलेको: ${formatNum(hud.nearMisses, 'ne')} पटक`
                  : `Near Misses: ${hud.nearMisses}`}
              </div>
              <div className="mt-5 flex gap-2.5">
                <button
                  type="button"
                  onClick={resetAndStart}
                  className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-amber-500 px-4 text-sm font-bold text-slate-950 hover:bg-amber-400"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>{ne ? 'फेरि खेल्नुहोस्' : 'Ride Again'}</span>
                </button>
                <button
                  type="button"
                  onClick={onBack}
                  className="min-h-[46px] rounded-xl bg-slate-800 px-4 text-sm font-medium text-slate-200 hover:bg-slate-700"
                >
                  {ne ? 'बन्द' : 'Exit'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Ergonomic Touch Controls */}
      <div className="grid shrink-0 grid-cols-5 items-center gap-2 border-t border-slate-800/80 bg-[#080E1A]/95 px-3 py-2.5 pb-safe">
        <button
          type="button"
          onPointerDown={() => { keysRef.current.left = true; }}
          onPointerUp={() => { keysRef.current.left = false; }}
          onPointerLeave={() => { keysRef.current.left = false; }}
          onPointerCancel={() => { keysRef.current.left = false; }}
          aria-label="Steer Left"
          className="flex min-h-[48px] items-center justify-center rounded-xl bg-slate-800 text-white active:bg-amber-500 active:text-slate-950"
        >
          <ChevronLeft className="h-6 w-6" />
        </button>

        <button
          type="button"
          onPointerDown={() => { keysRef.current.right = true; }}
          onPointerUp={() => { keysRef.current.right = false; }}
          onPointerLeave={() => { keysRef.current.right = false; }}
          onPointerCancel={() => { keysRef.current.right = false; }}
          aria-label="Steer Right"
          className="flex min-h-[48px] items-center justify-center rounded-xl bg-slate-800 text-white active:bg-amber-500 active:text-slate-950"
        >
          <ChevronRight className="h-6 w-6" />
        </button>

        <button
          type="button"
          onClick={fireHorn}
          className={`flex min-h-[48px] items-center justify-center rounded-xl text-xs font-bold transition-colors ${
            hud.hornPulse
              ? 'bg-amber-400 text-slate-950'
              : 'bg-slate-800 text-amber-300 active:bg-amber-500 active:text-slate-950'
          }`}
        >
          {ne ? 'हर्न' : 'Horn'}
        </button>

        <button
          type="button"
          onPointerDown={() => { keysRef.current.brake = true; }}
          onPointerUp={() => { keysRef.current.brake = false; }}
          onPointerLeave={() => { keysRef.current.brake = false; }}
          onPointerCancel={() => { keysRef.current.brake = false; }}
          className="flex min-h-[48px] items-center justify-center rounded-xl bg-rose-950/80 text-xs font-bold text-rose-200 ring-1 ring-rose-500/35 active:bg-rose-600 active:text-white"
        >
          {ne ? 'ब्रेक' : 'Brake'}
        </button>

        <button
          type="button"
          onPointerDown={() => { keysRef.current.boost = true; }}
          onPointerUp={() => { keysRef.current.boost = false; }}
          onPointerLeave={() => { keysRef.current.boost = false; }}
          onPointerCancel={() => { keysRef.current.boost = false; }}
          className="flex min-h-[48px] items-center justify-center gap-1 rounded-xl bg-emerald-600 text-xs font-bold text-white active:bg-emerald-400 active:text-slate-950"
        >
          <Zap className="h-4 w-4" />
          <span>{ne ? 'गति' : 'Boost'}</span>
        </button>
      </div>
    </div>
  );
};
