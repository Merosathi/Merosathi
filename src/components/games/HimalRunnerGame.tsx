import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, Pause, Play, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { GameState, Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { soundFx, triggerHaptic } from '../../utils/sound';

interface HimalRunnerGameProps {
  bestScore: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (score: number, xp: number, labelNe: string, labelEn: string) => void;
}

interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  type: 'rock' | 'tallRock' | 'eagle';
  wingPhase: number;
}

interface Coin {
  x: number;
  y: number;
  r: number;
  collected: boolean;
  bobOffset: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  size: number;
}

interface EngineState {
  phase: GameState;
  width: number;
  height: number;
  groundY: number;
  distance: number;
  coins: number;
  speed: number;
  playerY: number;
  playerVy: number;
  jumpsLeft: number;
  runCycle: number;
  squash: number;
  spawnTimer: number;
  coinTimer: number;
  flagScroll: number;
  mountainScroll: number;
  obstacles: Obstacle[];
  coinList: Coin[];
  particles: Particle[];
  flashAlpha: number;
}

const PLAYER_W = 34;
const PLAYER_H = 48;
const GRAVITY = 2100;
const JUMP_VELOCITY = -720;

export const HimalRunnerGame: React.FC<HimalRunnerGameProps> = ({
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
  const lastTimeRef = useRef<number>(0);
  const reportedRef = useRef<boolean>(false);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [scoreDisplay, setScoreDisplay] = useState(0);
  const [coinsDisplay, setCoinsDisplay] = useState(0);
  const [jumpsLeftUi, setJumpsLeftUi] = useState(2);

  const engineRef = useRef<EngineState>({
    phase: 'TITLE_MENU',
    width: 640,
    height: 360,
    groundY: 292,
    distance: 0,
    coins: 0,
    speed: 310,
    playerY: 292 - PLAYER_H,
    playerVy: 0,
    jumpsLeft: 2,
    runCycle: 0,
    squash: 1,
    spawnTimer: 1.1,
    coinTimer: 0.7,
    flagScroll: 0,
    mountainScroll: 0,
    obstacles: [],
    coinList: [],
    particles: [],
    flashAlpha: 0,
  });

  const resetEngine = useCallback((nextPhase: GameState) => {
    const e = engineRef.current;
    e.phase = nextPhase;
    e.distance = 0;
    e.coins = 0;
    e.speed = 315;
    e.playerY = e.groundY - PLAYER_H;
    e.playerVy = 0;
    e.jumpsLeft = 2;
    e.runCycle = 0;
    e.squash = 1;
    e.spawnTimer = 1.05;
    e.coinTimer = 0.65;
    e.obstacles = [];
    e.coinList = [];
    e.particles = [];
    e.flashAlpha = 0;
    reportedRef.current = false;
    setScoreDisplay(0);
    setCoinsDisplay(0);
    setJumpsLeftUi(2);
    setGameState(nextPhase);
  }, []);

  const startGame = useCallback(() => {
    soundFx.tap();
    resetEngine('PLAYING');
  }, [resetEngine]);

  const togglePause = useCallback(() => {
    const e = engineRef.current;
    if (e.phase === 'PLAYING') {
      e.phase = 'PAUSED';
      setGameState('PAUSED');
      soundFx.tap();
    } else if (e.phase === 'PAUSED') {
      e.phase = 'PLAYING';
      lastTimeRef.current = performance.now();
      setGameState('PLAYING');
      soundFx.tap();
    }
  }, []);

  const spawnDust = (e: EngineState, x: number, y: number, color: string, count: number) => {
    for (let i = 0; i < count; i++) {
      e.particles.push({
        x,
        y,
        vx: -80 + (Math.random() - 0.5) * 140,
        vy: -40 - Math.random() * 140,
        life: 0,
        maxLife: 0.28 + Math.random() * 0.22,
        color,
        size: 3 + Math.random() * 3,
      });
    }
  };

  const handleJump = useCallback(() => {
    const e = engineRef.current;
    if (e.phase === 'TITLE_MENU') {
      startGame();
      return;
    }
    if (e.phase !== 'PLAYING') return;
    if (e.jumpsLeft > 0) {
      const isDouble = e.jumpsLeft === 1;
      e.playerVy = isDouble ? JUMP_VELOCITY * 0.92 : JUMP_VELOCITY;
      e.jumpsLeft -= 1;
      e.squash = 1.24;
      setJumpsLeftUi(e.jumpsLeft);
      const px = e.width * 0.16 + PLAYER_W * 0.5;
      spawnDust(e, px, e.playerY + PLAYER_H, isDouble ? '#14B8A6' : '#F59E0B', isDouble ? 8 : 6);
      soundFx.jump();
      triggerHaptic(10);
    }
  }, [startGame]);

  // Keyboard support
  useEffect(() => {
    const onKeyDown = (ev: KeyboardEvent) => {
      if (ev.code === 'Space' || ev.code === 'ArrowUp') {
        ev.preventDefault();
        if (engineRef.current.phase === 'GAME_OVER') {
          startGame();
        } else {
          handleJump();
        }
      } else if (ev.code === 'KeyP') {
        togglePause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleJump, startGame, togglePause]);

  // Canvas resize observer + render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const updateSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width));
      const h = Math.max(260, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = w * dpr;
      canvas.height = h * dpr;
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const e = engineRef.current;
      const prevGround = e.groundY;
      e.width = w;
      e.height = h;
      e.groundY = Math.round(h * 0.8);
      if (e.playerY >= prevGround - PLAYER_H - 2) {
        e.playerY = e.groundY - PLAYER_H;
      } else {
        e.playerY = Math.min(e.playerY, e.groundY - PLAYER_H);
      }
    };

    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(container);

    const drawScene = (e: EngineState) => {
      const { width: w, height: h, groundY } = e;

      // Sky gradient (warm dusk Himalayan atmosphere)
      const sky = ctx.createLinearGradient(0, 0, 0, groundY);
      sky.addColorStop(0, '#0B162C');
      sky.addColorStop(0.58, '#1B2E4E');
      sky.addColorStop(0.86, '#594246');
      sky.addColorStop(1, '#C57B45');
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, w, groundY);

      // Subtle sun disc
      const sunX = w * 0.72;
      const sunY = groundY * 0.7;
      const sunGlow = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 110);
      sunGlow.addColorStop(0, 'rgba(254, 240, 138, 0.9)');
      sunGlow.addColorStop(0.35, 'rgba(245, 158, 11, 0.35)');
      sunGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = sunGlow;
      ctx.beginPath();
      ctx.arc(sunX, sunY, 110, 0, Math.PI * 2);
      ctx.fill();

      // Distant stars
      ctx.fillStyle = 'rgba(248, 250, 252, 0.55)';
      for (let i = 0; i < 18; i++) {
        const sx = ((i * 97.3) % w);
        const sy = 16 + ((i * 41.7) % (groundY * 0.42));
        ctx.fillRect(sx, sy, 2, 2);
      }

      // Far snow-capped peaks (slow parallax)
      const mScroll = e.mountainScroll * 0.18;
      ctx.fillStyle = '#253959';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      const peakSpan = 190;
      const offset = -(mScroll % peakSpan);
      for (let x = offset - peakSpan; x <= w + peakSpan; x += peakSpan) {
        ctx.lineTo(x + peakSpan * 0.5, groundY - 125);
        ctx.lineTo(x + peakSpan, groundY - 38);
      }
      ctx.lineTo(w, groundY);
      ctx.closePath();
      ctx.fill();

      // Snow caps
      ctx.fillStyle = 'rgba(241, 245, 249, 0.85)';
      for (let x = offset - peakSpan; x <= w + peakSpan; x += peakSpan) {
        const px = x + peakSpan * 0.5;
        const py = groundY - 125;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px - 26, py + 34);
        ctx.lineTo(px - 7, py + 26);
        ctx.lineTo(px + 6, py + 36);
        ctx.lineTo(px + 25, py + 32);
        ctx.closePath();
        ctx.fill();
      }

      // Mid-ground dark ridge
      const midScroll = e.mountainScroll * 0.48;
      const midSpan = 140;
      const midOff = -(midScroll % midSpan);
      ctx.fillStyle = '#152238';
      ctx.beginPath();
      ctx.moveTo(0, groundY);
      for (let x = midOff - midSpan; x <= w + midSpan; x += midSpan) {
        ctx.lineTo(x + midSpan * 0.45, groundY - 62);
        ctx.lineTo(x + midSpan, groundY - 16);
      }
      ctx.lineTo(w, groundY);
      ctx.closePath();
      ctx.fill();

      // Prayer flag rope in background
      const flagColors = ['#3B82F6', '#F8FAFC', '#EF4444', '#10B981', '#F59E0B'];
      const ropeY = groundY - 94;
      const flagGap = 24;
      const flagOff = -(e.flagScroll % (flagGap * flagColors.length));
      ctx.strokeStyle = 'rgba(226, 232, 240, 0.25)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, ropeY);
      ctx.quadraticCurveTo(w * 0.5, ropeY + 18, w, ropeY - 4);
      ctx.stroke();

      for (let i = 0; i < Math.ceil(w / flagGap) + 6; i++) {
        const fx = flagOff + i * flagGap;
        if (fx < -flagGap || fx > w + flagGap) continue;
        const t = fx / Math.max(1, w);
        const fy = ropeY + 4 * 18 * t * (1 - t) - 4 * t;
        ctx.fillStyle = flagColors[i % flagColors.length];
        ctx.globalAlpha = 0.65;
        ctx.fillRect(fx, fy, 11, 13);
      }
      ctx.globalAlpha = 1;

      // Ground trail surface
      ctx.fillStyle = '#2A221E';
      ctx.fillRect(0, groundY, w, h - groundY);
      ctx.fillStyle = '#4B3A2F';
      ctx.fillRect(0, groundY, w, 10);
      ctx.fillStyle = '#65A30D';
      ctx.fillRect(0, groundY, w, 3);

      // Trail stones
      ctx.fillStyle = '#3D3028';
      const stoneOff = -(e.flagScroll % 64);
      for (let x = stoneOff; x < w + 64; x += 64) {
        ctx.fillRect(x, groundY + 18, 22, 6);
        ctx.fillRect(x + 32, groundY + 34, 14, 5);
      }

      // Coins
      const timeSec = performance.now() / 1000;
      for (const coin of e.coinList) {
        if (coin.collected) continue;
        const bob = Math.sin(timeSec * 5 + coin.bobOffset) * 4;
        const cy = coin.y + bob;
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.arc(coin.x, cy, coin.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#FEF08A';
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = '#FEF3C7';
        ctx.beginPath();
        ctx.arc(coin.x - 2, cy - 2, coin.r * 0.28, 0, Math.PI * 2);
        ctx.fill();
      }

      // Obstacles
      for (const obs of e.obstacles) {
        if (obs.type === 'eagle') {
          const cx = obs.x + obs.w * 0.5;
          const cy = obs.y + obs.h * 0.5;
          const flap = Math.sin(obs.wingPhase) * 10;
          ctx.strokeStyle = '#1E293B';
          ctx.fillStyle = '#92400E';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(cx - 22, cy - flap);
          ctx.quadraticCurveTo(cx - 10, cy - 12, cx, cy);
          ctx.quadraticCurveTo(cx + 10, cy - 12, cx + 22, cy - flap);
          ctx.stroke();
          // Body
          ctx.beginPath();
          ctx.ellipse(cx, cy + 2, 13, 8, 0, 0, Math.PI * 2);
          ctx.fill();
          // Beak
          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.moveTo(cx - 12, cy + 2);
          ctx.lineTo(cx - 20, cy + 5);
          ctx.lineTo(cx - 12, cy + 7);
          ctx.closePath();
          ctx.fill();
        } else {
          // Mossy boulder
          ctx.fillStyle = '#475569';
          ctx.beginPath();
          ctx.moveTo(obs.x, obs.y + obs.h);
          ctx.lineTo(obs.x + 5, obs.y + 9);
          ctx.lineTo(obs.x + obs.w * 0.42, obs.y);
          ctx.lineTo(obs.x + obs.w * 0.85, obs.y + 10);
          ctx.lineTo(obs.x + obs.w, obs.y + obs.h);
          ctx.closePath();
          ctx.fill();
          // Highlight
          ctx.fillStyle = '#64748B';
          ctx.beginPath();
          ctx.moveTo(obs.x + obs.w * 0.42, obs.y);
          ctx.lineTo(obs.x + obs.w * 0.72, obs.y + 12);
          ctx.lineTo(obs.x + obs.w * 0.42, obs.y + 20);
          ctx.closePath();
          ctx.fill();
          // Moss cap
          ctx.fillStyle = '#84CC16';
          ctx.beginPath();
          ctx.ellipse(obs.x + obs.w * 0.45, obs.y + 6, obs.w * 0.25, 4.5, -0.15, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Player (Himalayan hiker in saffron jacket)
      const px = w * 0.16;
      const py = e.playerY;
      const onGround = py >= groundY - PLAYER_H - 1;
      const legSwing = onGround ? Math.sin(e.runCycle) * 10 : 7;

      // Ground shadow
      const airHeight = Math.max(0, groundY - (py + PLAYER_H));
      const shadowScale = Math.max(0.35, 1 - airHeight / 160);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      ctx.beginPath();
      ctx.ellipse(px + PLAYER_W * 0.5, groundY + 4, 18 * shadowScale, 5 * shadowScale, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.translate(px + PLAYER_W * 0.5, py + PLAYER_H);
      ctx.scale(2 - e.squash, e.squash);
      ctx.translate(-(PLAYER_W * 0.5), -PLAYER_H);

      // Backpack
      ctx.fillStyle = '#78350F';
      ctx.fillRect(0, 16, 11, 18);

      // Scarf fluttering
      ctx.strokeStyle = '#14B8A6';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(14, 15);
      ctx.quadraticCurveTo(2, 14 + Math.sin(e.runCycle * 1.4) * 4, -8, 18);
      ctx.stroke();

      // Legs
      ctx.strokeStyle = '#1E293B';
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(15, 32);
      ctx.lineTo(15 + legSwing, 45);
      ctx.moveTo(19, 32);
      ctx.lineTo(19 - legSwing, 45);
      ctx.stroke();

      // Jacket torso
      ctx.fillStyle = '#F59E0B';
      ctx.beginPath();
      ctx.roundRect(9, 14, 18, 21, 5);
      ctx.fill();

      // Head
      ctx.fillStyle = '#FDE68A';
      ctx.beginPath();
      ctx.arc(19, 9, 9, 0, Math.PI * 2);
      ctx.fill();

      // Hair / beanie
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(18, 7, 9, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#F59E0B';
      ctx.fillRect(10, 4, 16, 3);

      // Eye
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.arc(23, 9, 1.5, 0, Math.PI * 2);
      ctx.fill();

      ctx.restore();

      // Particles
      for (const p of e.particles) {
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * alpha, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      if (e.flashAlpha > 0) {
        ctx.fillStyle = `rgba(239, 68, 68, ${e.flashAlpha})`;
        ctx.fillRect(0, 0, w, h);
      }
    };

    const tick = (now: number) => {
      if (!lastTimeRef.current) lastTimeRef.current = now;
      const dt = Math.min(0.05, (now - lastTimeRef.current) / 1000);
      lastTimeRef.current = now;

      const e = engineRef.current;

      if (e.phase === 'PLAYING') {
        e.speed = Math.min(590, 315 + e.distance * 0.65);
        e.distance += e.speed * dt * 0.08;
        e.mountainScroll += e.speed * dt;
        e.flagScroll += e.speed * dt;
        e.runCycle += dt * (e.speed / 24);
        e.squash += (1 - e.squash) * Math.min(1, dt * 12);

        // Physics
        e.playerVy += GRAVITY * dt;
        e.playerY += e.playerVy * dt;
        if (e.playerY >= e.groundY - PLAYER_H) {
          if (e.jumpsLeft < 2 && e.playerVy > 150) {
            e.squash = 0.82;
            spawnDust(e, e.width * 0.16 + 16, e.groundY, '#D6C4B0', 4);
          }
          e.playerY = e.groundY - PLAYER_H;
          e.playerVy = 0;
          if (e.jumpsLeft !== 2) {
            e.jumpsLeft = 2;
            setJumpsLeftUi(2);
          }
        }

        // Spawn obstacles
        e.spawnTimer -= dt;
        if (e.spawnTimer <= 0) {
          const canEagle = e.distance > 40;
          const roll = Math.random();
          if (canEagle && roll < 0.28) {
            e.obstacles.push({
              x: e.width + 30,
              y: e.groundY - 96 - (Math.random() > 0.5 ? 24 : 0),
              w: 40,
              h: 24,
              type: 'eagle',
              wingPhase: Math.random() * Math.PI * 2,
            });
          } else if (roll < 0.64) {
            e.obstacles.push({
              x: e.width + 30,
              y: e.groundY - 34,
              w: 36,
              h: 34,
              type: 'rock',
              wingPhase: 0,
            });
          } else {
            e.obstacles.push({
              x: e.width + 30,
              y: e.groundY - 48,
              w: 42,
              h: 48,
              type: 'tallRock',
              wingPhase: 0,
            });
          }
          const minGap = Math.max(0.75, 1.48 - e.speed * 0.0011);
          e.spawnTimer = minGap + Math.random() * 0.65;
        }

        // Spawn coins
        e.coinTimer -= dt;
        if (e.coinTimer <= 0) {
          const baseY = e.groundY - 56 - Math.random() * 72;
          const count = 3 + Math.floor(Math.random() * 2);
          for (let i = 0; i < count; i++) {
            e.coinList.push({
              x: e.width + 20 + i * 32,
              y: baseY - Math.sin((i / Math.max(1, count - 1)) * Math.PI) * 28,
              r: 9,
              collected: false,
              bobOffset: i * 0.6,
            });
          }
          e.coinTimer = 1.9 + Math.random() * 1.4;
        }

        // Move & check obstacles
        const px = e.width * 0.16;
        const pHit = { x: px + 6, y: e.playerY + 6, w: PLAYER_W - 10, h: PLAYER_H - 10 };

        for (const obs of e.obstacles) {
          obs.x -= e.speed * dt;
          if (obs.type === 'eagle') {
            obs.x -= 40 * dt;
            obs.wingPhase += dt * 11;
          }
          const oHit = { x: obs.x + 5, y: obs.y + 6, w: obs.w - 10, h: obs.h - 10 };
          if (
            pHit.x < oHit.x + oHit.w &&
            pHit.x + pHit.w > oHit.x &&
            pHit.y < oHit.y + oHit.h &&
            pHit.y + pHit.h > oHit.y
          ) {
            e.phase = 'GAME_OVER';
            e.flashAlpha = 0.45;
            spawnDust(e, px + 16, e.playerY + 24, '#EF4444', 14);
            soundFx.gameOver();
            triggerHaptic([40, 40, 80]);
            setGameState('GAME_OVER');
            const finalScore = Math.floor(e.distance) + e.coins * 10;
            setScoreDisplay(finalScore);
            setCoinsDisplay(e.coins);
            if (!reportedRef.current) {
              reportedRef.current = true;
              onFinish(
                finalScore,
                Math.min(90, 15 + Math.floor(finalScore / 8)),
                `${formatNum(Math.floor(e.distance), 'ne')} मि. · ${formatNum(e.coins, 'ne')} सिक्का`,
                `${Math.floor(e.distance)}m · ${e.coins} coins`,
              );
            }
          }
        }
        e.obstacles = e.obstacles.filter((o) => o.x + o.w > -40);

        // Move & check coins
        for (const coin of e.coinList) {
          coin.x -= e.speed * dt;
          if (!coin.collected) {
            const dx = px + PLAYER_W * 0.5 - coin.x;
            const dy = e.playerY + PLAYER_H * 0.5 - coin.y;
            if (dx * dx + dy * dy < 32 * 32) {
              coin.collected = true;
              e.coins += 1;
              spawnDust(e, coin.x, coin.y, '#FDE047', 6);
              soundFx.coin();
            }
          }
        }
        e.coinList = e.coinList.filter((c) => !c.collected && c.x > -30);

        const totalScore = Math.floor(e.distance) + e.coins * 10;
        setScoreDisplay(totalScore);
        setCoinsDisplay(e.coins);
      } else if (e.phase === 'TITLE_MENU') {
        e.mountainScroll += 70 * dt;
        e.flagScroll += 70 * dt;
        e.runCycle += dt * 7;
      }

      // Particles & flash decay
      for (const p of e.particles) {
        p.life += dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vy += 420 * dt;
      }
      e.particles = e.particles.filter((p) => p.life < p.maxLife);
      e.flashAlpha = Math.max(0, e.flashAlpha - dt * 1.6);

      drawScene(e);
      rafRef.current = requestAnimationFrame(tick);
    };

    rafRef.current = requestAnimationFrame(tick);
    return () => {
      ro.disconnect();
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    };
  }, [onFinish]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 pb-8 pt-4">
      {/* Compact Game Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-800/90 px-3.5 text-sm font-medium text-slate-100 transition-colors hover:bg-slate-700 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>{ne ? 'फर्कनुहोस्' : 'Back'}</span>
        </button>

        <div className="flex items-center gap-4 text-sm tabular-nums">
          <div className="text-right">
            <div className="text-[11px] text-slate-400">{ne ? 'अंक' : 'Score'}</div>
            <div className="font-mono text-base font-bold text-amber-400">
              {formatNum(scoreDisplay, language)}
            </div>
          </div>
          <div className="text-right">
            <div className="text-[11px] text-slate-400">{ne ? 'उच्च' : 'Best'}</div>
            <div className="font-mono text-base font-semibold text-slate-200">
              {formatNum(Math.max(bestScore, scoreDisplay), language)}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {gameState === 'PLAYING' || gameState === 'PAUSED' ? (
            <button
              type="button"
              onClick={togglePause}
              aria-label={ne ? 'रोक्नुहोस्' : 'Pause'}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 hover:bg-slate-700"
            >
              {gameState === 'PAUSED' ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>
          ) : null}
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={ne ? 'आवाज' : 'Sound'}
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 hover:bg-slate-700"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
          </button>
        </div>
      </div>

      {/* Canvas Play Area */}
      <div
        ref={containerRef}
        onPointerDown={(ev) => {
          if (gameState === 'PLAYING') {
            ev.preventDefault();
            handleJump();
          }
        }}
        className="relative h-[58dvh] min-h-[320px] max-h-[500px] w-full select-none overflow-hidden rounded-2xl bg-[#0B162C] ring-1 ring-slate-700/80"
      >
        <canvas ref={canvasRef} className="block h-full w-full touch-none" />

        {/* Subtle HUD Strip Inside Play Area */}
        {gameState === 'PLAYING' && (
          <div className="pointer-events-none absolute left-4 right-4 top-3 flex items-center justify-between text-xs font-medium text-slate-100/90">
            <span className="tabular-nums">
              {ne ? `सिक्का: ${formatNum(coinsDisplay, 'ne')}` : `Coins: ${coinsDisplay}`}
            </span>
            <span className="tabular-nums">
              {ne
                ? `उफ्रिने क्षमता: ${formatNum(jumpsLeftUi, 'ne')}/२`
                : `Jumps: ${jumpsLeftUi}/2`}
            </span>
          </div>
        )}

        {/* Title Menu Overlay */}
        {gameState === 'TITLE_MENU' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/60 px-6 text-center backdrop-blur-[2px]">
            <h2 className="font-display text-3xl font-bold tracking-tight text-white">
              {ne ? 'हिमाल रनर' : 'Himal Runner'}
            </h2>
            <p className="mt-2 max-w-sm text-sm leading-relaxed text-slate-200">
              {ne
                ? 'उफ्रिन स्क्रिनमा ट्याप गर्नुहोस्। हावामा फेरि ट्याप गरेर डबल जम्प गर्न सकिन्छ।'
                : 'Tap anywhere or press Space to jump. Tap again mid-air for a double jump.'}
            </p>
            <button
              type="button"
              onClick={startGame}
              className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-semibold text-slate-950 transition-transform active:scale-[0.98] hover:bg-amber-400"
            >
              <Play className="h-4 w-4 fill-current" />
              <span>{ne ? 'खेल सुरु गर्नुहोस्' : 'Start Game'}</span>
            </button>
          </div>
        )}

        {/* Paused Overlay */}
        {gameState === 'PAUSED' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/70 px-6 text-center backdrop-blur-sm">
            <h3 className="text-2xl font-bold text-white">{ne ? 'खेल रोकिएको छ' : 'Paused'}</h3>
            <div className="mt-5 flex items-center gap-3">
              <button
                type="button"
                onClick={togglePause}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-amber-500 px-6 text-sm font-semibold text-slate-950 hover:bg-amber-400"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>{ne ? 'जारी राख्नुहोस्' : 'Resume'}</span>
              </button>
              <button
                type="button"
                onClick={startGame}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-slate-800 px-5 text-sm font-medium text-slate-100 hover:bg-slate-700"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{ne ? 'नयाँ खेल' : 'Restart'}</span>
              </button>
            </div>
          </div>
        )}

        {/* Game Over Overlay */}
        {gameState === 'GAME_OVER' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/75 px-6 text-center backdrop-blur-sm">
            <div className="text-xs font-medium text-amber-400">
              {scoreDisplay >= bestScore && scoreDisplay > 0
                ? ne
                  ? 'नयाँ उच्च स्कोर'
                  : 'New Best Score'
                : ne
                  ? 'खेल समाप्त'
                  : 'Game Over'}
            </div>
            <div className="mt-1 font-mono text-4xl font-bold tabular-nums text-white">
              {formatNum(scoreDisplay, language)}
            </div>
            <div className="mt-2 flex items-center gap-2 text-xs text-slate-300 tabular-nums">
              <span>{ne ? `सिक्का ${formatNum(coinsDisplay, 'ne')}` : `${coinsDisplay} coins`}</span>
              <span aria-hidden="true">·</span>
              <span>
                {ne
                  ? `उच्च स्कोर ${formatNum(Math.max(bestScore, scoreDisplay), 'ne')}`
                  : `Best ${Math.max(bestScore, scoreDisplay)}`}
              </span>
            </div>
            <button
              type="button"
              onClick={startGame}
              className="mt-6 inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-7 text-sm font-semibold text-slate-950 transition-transform active:scale-[0.98] hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{ne ? 'पुनः खेल्नुहोस्' : 'Play Again'}</span>
            </button>
          </div>
        )}
      </div>

      {/* Thumb-Zone Jump Button (Helpful on Mobile) */}
      {gameState === 'PLAYING' && (
        <div className="flex items-center justify-between gap-4">
          <p className="text-xs text-slate-400">
            {ne
              ? 'स्क्रिनमा जहाँ ट्याप गरे पनि उफ्रिन्छ।'
              : 'Tap anywhere on the trail or use the button.'}
          </p>
          <button
            type="button"
            onPointerDown={(ev) => {
              ev.preventDefault();
              handleJump();
            }}
            className="min-h-[48px] rounded-xl bg-amber-500/15 px-7 text-sm font-semibold text-amber-300 ring-1 ring-amber-400/40 active:scale-[0.97]"
          >
            {ne ? 'उफ्रिनुहोस्' : 'Jump'}
          </button>
        </div>
      )}
    </div>
  );
};
