import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Crosshair,
  Heart,
  Play,
  RotateCcw,
  Shield,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Language } from '../../types/game';
import { formatNum } from '../../data/games';
import { soundFx, triggerHaptic } from '../../utils/sound';

interface HimalRoyaleGameProps {
  bestKills: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (
    kills: number,
    xp: number,
    labelNe: string,
    labelEn: string,
    didWin: boolean,
  ) => void;
}

type WeaponId = 'rifle' | 'smg' | 'shotgun';
type GamePhase = 'lobby' | 'playing' | 'victory' | 'defeat';

interface WeaponSpec {
  id: WeaponId;
  nameEn: string;
  nameNe: string;
  damage: number;
  pellets: number;
  spread: number;
  fireRate: number; // shots per second
  magSize: number;
  reloadTime: number; // seconds
  bulletSpeed: number;
  range: number;
  color: string;
}

const WEAPONS: Record<WeaponId, WeaponSpec> = {
  rifle: {
    id: 'rifle',
    nameEn: 'Himal Rifle',
    nameNe: 'हिमाल राइफल',
    damage: 24,
    pellets: 1,
    spread: 0.055,
    fireRate: 5.5,
    magSize: 28,
    reloadTime: 1.35,
    bulletSpeed: 760,
    range: 460,
    color: '#F59E0B',
  },
  smg: {
    id: 'smg',
    nameEn: 'Vajra SMG',
    nameNe: 'वज्र एसएमजी',
    damage: 14,
    pellets: 1,
    spread: 0.11,
    fireRate: 10.5,
    magSize: 40,
    reloadTime: 1.2,
    bulletSpeed: 690,
    range: 370,
    color: '#2DD4BF',
  },
  shotgun: {
    id: 'shotgun',
    nameEn: 'Gorkha SG',
    nameNe: 'गोर्खा शटगन',
    damage: 14,
    pellets: 5,
    spread: 0.34,
    fireRate: 1.55,
    magSize: 8,
    reloadTime: 1.55,
    bulletSpeed: 640,
    range: 245,
    color: '#FB7185',
  },
};

const WORLD_SIZE = 1600;
const PLAYER_RADIUS = 16;
const TOTAL_FIGHTERS = 12;

interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'hut' | 'rock' | 'crate';
  roofColor: string;
}

interface Tree {
  x: number;
  y: number;
  r: number;
}

interface Pickup {
  id: number;
  x: number;
  y: number;
  kind: 'medkit' | 'shield' | 'ammo' | 'smg' | 'shotgun' | 'supply';
  bobPhase: number;
}

interface Bullet {
  x: number;
  y: number;
  vx: number;
  vy: number;
  damage: number;
  ownerId: number;
  life: number;
  color: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  r: number;
  color: string;
}

interface Fighter {
  id: number;
  name: string;
  isPlayer: boolean;
  x: number;
  y: number;
  angle: number;
  hp: number;
  maxHp: number;
  shield: number;
  maxShield: number;
  alive: boolean;
  weapon: WeaponId;
  mag: number;
  reserveAmmo: number;
  reloading: number; // remaining seconds
  fireCooldown: number;
  muzzleFlash: number;
  recoil: number;
  hitFlash: number;
  medkits: number;
  kills: number;
  dauraColor: string;
  vestColor: string;
  topiColor: string;
  // AI fields
  aiTargetX: number;
  aiTargetY: number;
  aiThinkTimer: number;
  aiStrafeDir: number;
  stepPhase: number;
}

interface ZoneState {
  cx: number;
  cy: number;
  radius: number;
  targetCx: number;
  targetCy: number;
  targetRadius: number;
  stage: number;
  timer: number;
  shrinking: boolean;
}

interface HudSnapshot {
  alive: number;
  kills: number;
  hp: number;
  shield: number;
  weapon: WeaponId;
  mag: number;
  magSize: number;
  reserveAmmo: number;
  reloading: boolean;
  medkits: number;
  inZone: boolean;
  zoneStage: number;
  zoneTimer: number;
  zoneShrinking: boolean;
  damageDealt: number;
  survivalSec: number;
  rank: number;
  killFeed: string;
  unlockedWeapons: WeaponId[];
  healingActive: boolean;
}

const BOT_NAMES = [
  'Bikash',
  'Suman',
  'Kiran',
  'Prabin',
  'Roshan',
  'Dipak',
  'Anish',
  'Niraj',
  'Sagar',
  'Arjun',
  'Manish',
];

const BOT_OUTFITS = [
  { daura: '#E5E7EB', vest: '#3F6212', topi: '#991B1B' },
  { daura: '#F1F5F9', vest: '#1E3A5F', topi: '#B45309' },
  { daura: '#E7E5E4', vest: '#4C1D95', topi: '#0F766E' },
  { daura: '#F5F5F4', vest: '#7C2D12', topi: '#1F2937' },
  { daura: '#E2E8F0', vest: '#065F46', topi: '#9F1239' },
];

function createMap(): { obstacles: Obstacle[]; trees: Tree[] } {
  const obstacles: Obstacle[] = [
    // Central courtyard low stone walls / crates (iconic fight plaza)
    { x: 675, y: 675, w: 64, h: 36, kind: 'crate', roofColor: '#92400E' },
    { x: 865, y: 675, w: 64, h: 36, kind: 'crate', roofColor: '#78350F' },
    { x: 675, y: 885, w: 64, h: 36, kind: 'crate', roofColor: '#92400E' },
    { x: 865, y: 885, w: 64, h: 36, kind: 'crate', roofColor: '#78350F' },
    // Village huts around the arena
    { x: 240, y: 260, w: 120, h: 86, kind: 'hut', roofColor: '#7C2D12' },
    { x: 430, y: 200, w: 92, h: 74, kind: 'hut', roofColor: '#334155' },
    { x: 1120, y: 220, w: 128, h: 88, kind: 'hut', roofColor: '#7C2D12' },
    { x: 1320, y: 390, w: 92, h: 80, kind: 'hut', roofColor: '#475569' },
    { x: 210, y: 690, w: 96, h: 116, kind: 'hut', roofColor: '#334155' },
    { x: 1290, y: 740, w: 108, h: 98, kind: 'hut', roofColor: '#7C2D12' },
    { x: 260, y: 1160, w: 126, h: 90, kind: 'hut', roofColor: '#475569' },
    { x: 520, y: 1280, w: 98, h: 76, kind: 'hut', roofColor: '#7C2D12' },
    { x: 1090, y: 1190, w: 132, h: 92, kind: 'hut', roofColor: '#334155' },
    { x: 800, y: 340, w: 100, h: 72, kind: 'hut', roofColor: '#475569' },
    { x: 740, y: 1140, w: 112, h: 74, kind: 'hut', roofColor: '#7C2D12' },
    // Mountain boulders / rocks for natural cover
    { x: 500, y: 500, w: 54, h: 48, kind: 'rock', roofColor: '#64748B' },
    { x: 1040, y: 520, w: 62, h: 50, kind: 'rock', roofColor: '#64748B' },
    { x: 500, y: 1040, w: 58, h: 48, kind: 'rock', roofColor: '#64748B' },
    { x: 1060, y: 980, w: 54, h: 52, kind: 'rock', roofColor: '#64748B' },
    { x: 140, y: 470, w: 52, h: 44, kind: 'rock', roofColor: '#64748B' },
    { x: 1400, y: 1080, w: 58, h: 52, kind: 'rock', roofColor: '#64748B' },
    { x: 640, y: 200, w: 48, h: 42, kind: 'crate', roofColor: '#92400E' },
    { x: 960, y: 1340, w: 52, h: 44, kind: 'crate', roofColor: '#92400E' },
  ];

  const trees: Tree[] = [];
  const candidates: Array<[number, number, number]> = [
    [130, 140, 34],
    [180, 360, 28],
    [350, 420, 30],
    [600, 360, 26],
    [990, 250, 32],
    [1440, 180, 34],
    [1470, 580, 29],
    [1180, 650, 28],
    [400, 630, 30],
    [140, 960, 32],
    [430, 900, 27],
    [1160, 900, 30],
    [1450, 930, 32],
    [160, 1420, 34],
    [420, 1440, 28],
    [760, 1440, 30],
    [1260, 1430, 34],
    [1440, 1340, 28],
    [940, 440, 24],
    [620, 1020, 24],
    [960, 1080, 25],
    [620, 580, 22],
  ];
  for (const [x, y, r] of candidates) {
    trees.push({ x, y, r });
  }
  return { obstacles, trees };
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function circleRectResolve(
  cx: number,
  cy: number,
  r: number,
  rect: Obstacle,
): { x: number; y: number; hit: boolean } {
  const closestX = clamp(cx, rect.x, rect.x + rect.w);
  const closestY = clamp(cy, rect.y, rect.y + rect.h);
  const dx = cx - closestX;
  const dy = cy - closestY;
  const distSq = dx * dx + dy * dy;
  if (distSq >= r * r) {
    return { x: cx, y: cy, hit: false };
  }
  const dist = Math.sqrt(distSq);
  if (dist > 0.0001) {
    const push = r - dist;
    return { x: cx + (dx / dist) * push, y: cy + (dy / dist) * push, hit: true };
  }
  // Inside rect fallback
  const left = Math.abs(cx - rect.x);
  const right = Math.abs(rect.x + rect.w - cx);
  const top = Math.abs(cy - rect.y);
  const bottom = Math.abs(rect.y + rect.h - cy);
  const m = Math.min(left, right, top, bottom);
  if (m === left) return { x: rect.x - r, y: cy, hit: true };
  if (m === right) return { x: rect.x + rect.w + r, y: cy, hit: true };
  if (m === top) return { x: cx, y: rect.y - r, hit: true };
  return { x: cx, y: rect.y + rect.h + r, hit: true };
}

function pointInRect(px: number, py: number, rect: Obstacle): boolean {
  return px >= rect.x && px <= rect.x + rect.w && py >= rect.y && py <= rect.y + rect.h;
}

function drawFighter(ctx: CanvasRenderingContext2D, f: Fighter, time: number): void {
  ctx.save();
  ctx.translate(f.x, f.y);

  // Subtle player indicator ring so your Daura Suruwal hero always pops clearly
  if (f.isPlayer) {
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER_RADIUS + 7 + Math.sin(time * 4) * 1.4, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(245, 158, 11, 0.72)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Contact shadow
  ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
  ctx.beginPath();
  ctx.ellipse(2, 4, PLAYER_RADIUS + 1, PLAYER_RADIUS - 1, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.rotate(f.angle);

  // Subtle walking leg sway (Daura Suruwal tapered white trousers)
  const stride = Math.sin(f.stepPhase) * 3.5;
  ctx.fillStyle = f.dauraColor;
  ctx.beginPath();
  ctx.ellipse(-6 + stride, -7, 5, 4, 0, 0, Math.PI * 2);
  ctx.ellipse(-6 - stride, 7, 5, 4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Daura Suruwal shoulders & flared tunic arms
  ctx.fillStyle = f.hitFlash > 0 ? '#FCA5A5' : f.dauraColor;
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.55)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(0, 0, 12.5, 16, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Traditional Istakot (waistcoat over Daura)
  ctx.fillStyle = f.hitFlash > 0 ? '#EF4444' : f.vestColor;
  ctx.beginPath();
  ctx.roundRect(-8, -11, 13, 22, 5);
  ctx.fill();

  // Red Patuka waist sash peek on player for unmistakable Nepali look
  if (f.isPlayer) {
    ctx.fillStyle = '#B91C1C';
    ctx.fillRect(-9.5, -10.5, 3.2, 21);
    // Tiny brass buttons along Istakot front
    ctx.fillStyle = '#FCD34D';
    ctx.beginPath();
    ctx.arc(2.5, -4, 1.2, 0, Math.PI * 2);
    ctx.arc(2.5, 0, 1.2, 0, Math.PI * 2);
    ctx.arc(2.5, 4, 1.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Right & Left arms holding weapon
  const kick = f.recoil * 4;
  ctx.fillStyle = f.dauraColor;
  ctx.beginPath();
  ctx.ellipse(8 - kick * 0.5, 10, 6.5, 4.2, -0.35, 0, Math.PI * 2);
  ctx.ellipse(11 - kick * 0.5, -3, 6.5, 4.2, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.35)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Hands (skin tone)
  ctx.fillStyle = '#D9A077';
  ctx.beginPath();
  ctx.arc(13 - kick, 6, 3.2, 0, Math.PI * 2);
  ctx.arc(17 - kick, 1, 3.1, 0, Math.PI * 2);
  ctx.fill();

  // Weapon silhouette
  const wSpec = WEAPONS[f.weapon];
  ctx.save();
  ctx.translate(10 - kick, 4);
  if (f.weapon === 'shotgun') {
    ctx.fillStyle = '#475569';
    ctx.fillRect(0, -2.5, 19, 5);
    ctx.fillStyle = '#92400E';
    ctx.fillRect(-3, -2, 8, 4);
  } else if (f.weapon === 'smg') {
    ctx.fillStyle = '#0F172A';
    ctx.fillRect(0, -2.2, 16, 4.4);
    ctx.fillStyle = wSpec.color;
    ctx.fillRect(4, -2.4, 5, 1.5);
  } else {
    ctx.fillStyle = '#1E293B';
    ctx.fillRect(0, -2.2, 23, 4.2);
    ctx.fillStyle = '#78350F';
    ctx.fillRect(-4, -2, 9, 4);
    ctx.fillStyle = wSpec.color;
    ctx.fillRect(10, -2.5, 5, 1.5);
  }

  // Muzzle flash
  if (f.muzzleFlash > 0) {
    const r = 6 + Math.random() * 4;
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(f.weapon === 'shotgun' ? 23 : f.weapon === 'smg' ? 20 : 27, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F97316';
    ctx.beginPath();
    ctx.arc(f.weapon === 'shotgun' ? 22 : f.weapon === 'smg' ? 19 : 26, 0, r * 0.55, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Head + Iconic Dhaka Topi!
  ctx.fillStyle = '#D9A077';
  ctx.beginPath();
  ctx.arc(0, 0, 8.2, 0, Math.PI * 2);
  ctx.fill();

  // Slanted Dhaka Topi cap shape
  ctx.save();
  ctx.fillStyle = f.topiColor;
  ctx.beginPath();
  ctx.roundRect(-7.5, -6.5, 13.5, 13, 4);
  ctx.fill();
  // Dhaka geometric weave stripes (crimson / amber / white / teal)
  ctx.strokeStyle = '#FCD34D';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-4, -5.5);
  ctx.lineTo(-1, 0);
  ctx.lineTo(-4, 5.5);
  ctx.moveTo(1.5, -5.5);
  ctx.lineTo(4.5, 0);
  ctx.lineTo(1.5, 5.5);
  ctx.stroke();

  ctx.strokeStyle = '#FAF8F4';
  ctx.lineWidth = 0.9;
  ctx.beginPath();
  ctx.moveTo(-6, -3);
  ctx.lineTo(5, -3);
  ctx.moveTo(-6, 3);
  ctx.lineTo(5, 3);
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  // Enemy name & HP bar when damaged or nearby
  if (!f.isPlayer && f.hp < f.maxHp) {
    const bw = 34;
    ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
    ctx.fillRect(f.x - bw / 2, f.y - 30, bw, 5);
    ctx.fillStyle = f.hp > 45 ? '#10B981' : f.hp > 25 ? '#F59E0B' : '#EF4444';
    ctx.fillRect(f.x - bw / 2 + 1, f.y - 29, ((bw - 2) * f.hp) / f.maxHp, 3);
  }
}

export const HimalRoyaleGame: React.FC<HimalRoyaleGameProps> = ({
  bestKills,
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

  const [phase, setPhase] = useState<GamePhase>('lobby');
  const [hud, setHud] = useState<HudSnapshot>({
    alive: TOTAL_FIGHTERS,
    kills: 0,
    hp: 100,
    shield: 25,
    weapon: 'rifle',
    mag: WEAPONS.rifle.magSize,
    magSize: WEAPONS.rifle.magSize,
    reserveAmmo: 120,
    reloading: false,
    medkits: 2,
    inZone: true,
    zoneStage: 1,
    zoneTimer: 20,
    zoneShrinking: false,
    damageDealt: 0,
    survivalSec: 0,
    rank: TOTAL_FIGHTERS,
    killFeed: '',
    unlockedWeapons: ['rifle'],
    healingActive: false,
  });

  // Simulation refs
  const phaseRef = useRef<GamePhase>('lobby');
  const mapRef = useRef<{ obstacles: Obstacle[]; trees: Tree[] }>(createMap());
  const fightersRef = useRef<Fighter[]>([]);
  const bulletsRef = useRef<Bullet[]>([]);
  const pickupsRef = useRef<Pickup[]>([]);
  const particlesRef = useRef<Particle[]>([]);
  const zoneRef = useRef<ZoneState>({
    cx: WORLD_SIZE / 2,
    cy: WORLD_SIZE / 2,
    radius: 900,
    targetCx: WORLD_SIZE / 2,
    targetCy: WORLD_SIZE / 2,
    targetRadius: 560,
    stage: 1,
    timer: 18,
    shrinking: false,
  });
  const nextPickupIdRef = useRef(1);
  const keysRef = useRef<Set<string>>(new Set());
  const joyVecRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const joyPointerIdRef = useRef<number | null>(null);
  const joyOriginRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const [joyKnob, setJoyKnob] = useState<{ x: number; y: number; active: boolean }>({
    x: 0,
    y: 0,
    active: false,
  });
  const firingTouchRef = useRef(false);
  const firingMouseRef = useRef(false);
  const mouseWorldRef = useRef<{ x: number; y: number; active: boolean }>({
    x: WORLD_SIZE / 2,
    y: WORLD_SIZE / 2,
    active: false,
  });
  const unlockedWeaponsRef = useRef<WeaponId[]>(['rifle']);
  const killFeedRef = useRef<{ text: string; timer: number }>({ text: '', timer: 0 });
  const damageDealtRef = useRef(0);
  const matchTimeRef = useRef(0);
  const healingTimerRef = useRef(0);
  const screenShakeRef = useRef(0);
  const finishedRef = useRef(false);
  const hudSyncRef = useRef(0);
  const viewportRef = useRef<{ w: number; h: number }>({ w: 800, h: 600 });
  const onFinishRef = useRef(onFinish);
  const neRef = useRef(ne);

  useEffect(() => {
    onFinishRef.current = onFinish;
    neRef.current = ne;
  }, [onFinish, ne]);

  const setKillFeed = (msg: string) => {
    killFeedRef.current = { text: msg, timer: 3.2 };
  };

  const spawnPickups = useCallback(() => {
    const list: Pickup[] = [];
    const { obstacles } = mapRef.current;
    const addSafe = (kind: Pickup['kind'], count: number) => {
      for (let i = 0; i < count; i++) {
        for (let tries = 0; tries < 25; tries++) {
          const x = 140 + Math.random() * (WORLD_SIZE - 280);
          const y = 140 + Math.random() * (WORLD_SIZE - 280);
          if (!obstacles.some((o) => pointInRect(x, y, { ...o, x: o.x - 18, y: o.y - 18, w: o.w + 36, h: o.h + 36 }))) {
            list.push({ id: nextPickupIdRef.current++, x, y, kind, bobPhase: Math.random() * Math.PI * 2 });
            break;
          }
        }
      }
    };
    addSafe('medkit', 9);
    addSafe('shield', 7);
    addSafe('ammo', 10);
    addSafe('smg', 4);
    addSafe('shotgun', 4);
    // Iconic central supply drop crate
    list.push({ id: nextPickupIdRef.current++, x: 800, y: 800, kind: 'supply', bobPhase: 0 });
    list.push({ id: nextPickupIdRef.current++, x: 580, y: 420, kind: 'supply', bobPhase: 1.5 });
    list.push({ id: nextPickupIdRef.current++, x: 1080, y: 1090, kind: 'supply', bobPhase: 3.1 });
    pickupsRef.current = list;
  }, []);

  const initMatch = useCallback(() => {
    mapRef.current = createMap();
    bulletsRef.current = [];
    particlesRef.current = [];
    spawnPickups();

    const fighters: Fighter[] = [];
    // Player spawns on south-west edge of central plaza wearing classic Daura Suruwal + Dhaka Topi
    fighters.push({
      id: 0,
      name: neRef.current ? 'तपाईं' : 'You',
      isPlayer: true,
      x: 740,
      y: 960,
      angle: -Math.PI / 2,
      hp: 100,
      maxHp: 100,
      shield: 25,
      maxShield: 100,
      alive: true,
      weapon: 'rifle',
      mag: WEAPONS.rifle.magSize,
      reserveAmmo: 140,
      reloading: 0,
      fireCooldown: 0,
      muzzleFlash: 0,
      recoil: 0,
      hitFlash: 0,
      medkits: 2,
      kills: 0,
      dauraColor: '#FAF8F4',
      vestColor: '#1E293B',
      topiColor: '#B91C1C',
      aiTargetX: 800,
      aiTargetY: 800,
      aiThinkTimer: 0,
      aiStrafeDir: 1,
      stepPhase: 0,
    });

    // Spawn 11 AI survivors evenly around a ring so player has instant breathing room
    const { obstacles } = mapRef.current;
    for (let i = 0; i < TOTAL_FIGHTERS - 1; i++) {
      const baseAngle = (i / (TOTAL_FIGHTERS - 1)) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
      const dist = 460 + Math.random() * 250;
      let sx = clamp(800 + Math.cos(baseAngle) * dist, 120, WORLD_SIZE - 120);
      let sy = clamp(800 + Math.sin(baseAngle) * dist, 120, WORLD_SIZE - 120);
      for (const o of obstacles) {
        const res = circleRectResolve(sx, sy, PLAYER_RADIUS + 8, o);
        sx = res.x;
        sy = res.y;
      }
      const outfit = BOT_OUTFITS[i % BOT_OUTFITS.length];
      const botWeapon: WeaponId = i % 5 === 0 ? 'smg' : i % 7 === 0 ? 'shotgun' : 'rifle';
      fighters.push({
        id: i + 1,
        name: BOT_NAMES[i % BOT_NAMES.length],
        isPlayer: false,
        x: sx,
        y: sy,
        angle: Math.atan2(800 - sy, 800 - sx),
        hp: 82 + Math.floor(Math.random() * 20),
        maxHp: 100,
        shield: Math.random() > 0.6 ? 25 : 0,
        maxShield: 100,
        alive: true,
        weapon: botWeapon,
        mag: WEAPONS[botWeapon].magSize,
        reserveAmmo: 999,
        reloading: 0,
        fireCooldown: 0.4 + Math.random() * 0.7,
        muzzleFlash: 0,
        recoil: 0,
        hitFlash: 0,
        medkits: 1,
        kills: 0,
        dauraColor: outfit.daura,
        vestColor: outfit.vest,
        topiColor: outfit.topi,
        aiTargetX: 700 + Math.random() * 200,
        aiTargetY: 700 + Math.random() * 200,
        aiThinkTimer: 0.2 + Math.random() * 0.8,
        aiStrafeDir: Math.random() > 0.5 ? 1 : -1,
        stepPhase: Math.random() * Math.PI * 2,
      });
    }

    fightersRef.current = fighters;
    const targetOffsetX = (Math.random() - 0.5) * 240;
    const targetOffsetY = (Math.random() - 0.5) * 240;
    zoneRef.current = {
      cx: WORLD_SIZE / 2,
      cy: WORLD_SIZE / 2,
      radius: 900,
      targetCx: clamp(WORLD_SIZE / 2 + targetOffsetX, 500, 1100),
      targetCy: clamp(WORLD_SIZE / 2 + targetOffsetY, 500, 1100),
      targetRadius: 560,
      stage: 1,
      timer: 18,
      shrinking: false,
    };

    unlockedWeaponsRef.current = ['rifle'];
    damageDealtRef.current = 0;
    matchTimeRef.current = 0;
    healingTimerRef.current = 0;
    screenShakeRef.current = 0;
    finishedRef.current = false;
    firingMouseRef.current = false;
    firingTouchRef.current = false;
    joyVecRef.current = { x: 0, y: 0 };
    killFeedRef.current = { text: '', timer: 0 };

    setHud({
      alive: TOTAL_FIGHTERS,
      kills: 0,
      hp: 100,
      shield: 25,
      weapon: 'rifle',
      mag: WEAPONS.rifle.magSize,
      magSize: WEAPONS.rifle.magSize,
      reserveAmmo: 140,
      reloading: false,
      medkits: 2,
      inZone: true,
      zoneStage: 1,
      zoneTimer: 18,
      zoneShrinking: false,
      damageDealt: 0,
      survivalSec: 0,
      rank: TOTAL_FIGHTERS,
      killFeed: '',
      unlockedWeapons: ['rifle'],
      healingActive: false,
    });
  }, [spawnPickups]);

  const startMatch = () => {
    soundFx.tap();
    initMatch();
    phaseRef.current = 'playing';
    setPhase('playing');
  };

  const triggerReload = useCallback(() => {
    const player = fightersRef.current[0];
    if (!player || !player.alive || phaseRef.current !== 'playing') return;
    const spec = WEAPONS[player.weapon];
    if (player.reloading > 0 || player.mag >= spec.magSize || player.reserveAmmo <= 0) return;
    player.reloading = spec.reloadTime;
    soundFx.reload();
  }, []);

  const triggerHeal = useCallback(() => {
    const player = fightersRef.current[0];
    if (!player || !player.alive || phaseRef.current !== 'playing') return;
    if (player.medkits <= 0 || player.hp >= player.maxHp || healingTimerRef.current > 0) return;
    healingTimerRef.current = 1.6;
    soundFx.tap();
  }, []);

  const switchWeapon = useCallback(
    (target?: WeaponId) => {
      const player = fightersRef.current[0];
      if (!player || !player.alive || phaseRef.current !== 'playing') return;
      const unlocked = unlockedWeaponsRef.current;
      if (unlocked.length <= 1) return;
      let next: WeaponId;
      if (target && unlocked.includes(target)) {
        next = target;
      } else {
        const idx = unlocked.indexOf(player.weapon);
        next = unlocked[(idx + 1) % unlocked.length];
      }
      if (next !== player.weapon) {
        player.weapon = next;
        player.mag = Math.min(player.mag, WEAPONS[next].magSize);
        if (player.mag === 0 && player.reserveAmmo > 0) {
          const load = Math.min(WEAPONS[next].magSize, player.reserveAmmo);
          player.mag = load;
          player.reserveAmmo -= load;
        }
        player.reloading = 0;
        soundFx.tap();
      }
    },
    [],
  );

  // Initialize lobby preview scene once
  useEffect(() => {
    initMatch();
  }, [initMatch]);

  // Keyboard listeners
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      keysRef.current.add(key);
      if (phaseRef.current !== 'playing') return;
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(key)) {
        e.preventDefault();
      }
      if (key === 'r') triggerReload();
      if (key === 'h') triggerHeal();
      if (key === 'q') switchWeapon();
      if (key === '1') switchWeapon('rifle');
      if (key === '2') switchWeapon('smg');
      if (key === '3') switchWeapon('shotgun');
    };
    const onKeyUp = (e: KeyboardEvent) => {
      keysRef.current.delete(e.key.toLowerCase());
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [triggerReload, triggerHeal, switchWeapon]);

  // Main game loop
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      viewportRef.current = { w: rect.width, h: rect.height };
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    const fireWeapon = (shooter: Fighter) => {
      const spec = WEAPONS[shooter.weapon];
      if (shooter.fireCooldown > 0 || shooter.reloading > 0) return;
      if (shooter.mag <= 0) {
        if (shooter.reserveAmmo > 0) {
          shooter.reloading = spec.reloadTime;
          if (shooter.isPlayer) soundFx.reload();
        }
        return;
      }

      shooter.mag -= 1;
      shooter.fireCooldown = 1 / spec.fireRate;
      shooter.muzzleFlash = 0.06;
      shooter.recoil = 1;

      const muzzleX = shooter.x + Math.cos(shooter.angle) * 28;
      const muzzleY = shooter.y + Math.sin(shooter.angle) * 28;
      const life = spec.range / spec.bulletSpeed;

      for (let p = 0; p < spec.pellets; p++) {
        const spreadOffset = (Math.random() - 0.5) * spec.spread;
        const a = shooter.angle + spreadOffset;
        bulletsRef.current.push({
          x: muzzleX,
          y: muzzleY,
          vx: Math.cos(a) * spec.bulletSpeed,
          vy: Math.sin(a) * spec.bulletSpeed,
          damage: spec.damage,
          ownerId: shooter.id,
          life,
          color: spec.color,
        });
      }

      if (shooter.isPlayer) {
        soundFx.shoot();
        triggerHaptic(8);
        screenShakeRef.current = Math.min(4.5, screenShakeRef.current + (shooter.weapon === 'shotgun' ? 3.5 : 1.1));
      } else {
        const pl = fightersRef.current[0];
        if (pl && Math.hypot(shooter.x - pl.x, shooter.y - pl.y) < 420) {
          soundFx.shoot();
        }
      }

      if (shooter.mag === 0 && shooter.reserveAmmo > 0) {
        shooter.reloading = spec.reloadTime;
        if (shooter.isPlayer) soundFx.reload();
      }
    };

    const spawnBurst = (x: number, y: number, color: string, count: number, speed = 130) => {
      for (let i = 0; i < count; i++) {
        const a = Math.random() * Math.PI * 2;
        const s = 30 + Math.random() * speed;
        particlesRef.current.push({
          x,
          y,
          vx: Math.cos(a) * s,
          vy: Math.sin(a) * s,
          life: 0.25 + Math.random() * 0.28,
          maxLife: 0.53,
          r: 2 + Math.random() * 3.5,
          color,
        });
      }
    };

    const endGame = (victory: boolean, rank: number) => {
      if (finishedRef.current) return;
      finishedRef.current = true;
      const pl = fightersRef.current[0];
      const kills = pl ? pl.kills : 0;
      const xp = victory ? 110 + kills * 18 : 24 + kills * 10;
      phaseRef.current = victory ? 'victory' : 'defeat';
      setPhase(victory ? 'victory' : 'defeat');
      if (victory) {
        soundFx.hurray();
        triggerHaptic([30, 60, 45]);
      } else {
        soundFx.sadCry();
        triggerHaptic([60, 50, 80]);
      }
      setHud((prev) => ({
        ...prev,
        kills,
        rank,
        survivalSec: Math.round(matchTimeRef.current),
        damageDealt: Math.round(damageDealtRef.current),
      }));
      onFinishRef.current(
        kills,
        xp,
        victory
          ? `हिमाल रोयल #१ बोया! (${kills} किल)`
          : `हिमाल रोयल #${rank} (${kills} किल)`,
        victory
          ? `Himal Royale #1 BOOYAH! (${kills} kills)`
          : `Himal Royale #${rank} (${kills} kills)`,
        victory,
      );
    };

    const applyDamage = (target: Fighter, rawDmg: number, attackerId: number) => {
      if (!target.alive || finishedRef.current) return;
      let dmg = rawDmg;
      if (target.shield > 0) {
        const absorbed = Math.min(target.shield, dmg * 0.65);
        target.shield -= absorbed;
        dmg -= absorbed;
      }
      target.hp -= dmg;
      target.hitFlash = 0.12;
      if (attackerId === 0) {
        damageDealtRef.current += rawDmg;
      }
      if (target.isPlayer) {
        screenShakeRef.current = Math.min(6, screenShakeRef.current + 2.4);
      }

      if (target.hp <= 0) {
        target.hp = 0;
        target.alive = false;
        spawnBurst(target.x, target.y, '#F59E0B', 14, 150);
        spawnBurst(target.x, target.y, '#F8FAFC', 8, 90);
        // Drop loot crate where defeated fighter fell
        pickupsRef.current.push({
          id: nextPickupIdRef.current++,
          x: target.x + 8,
          y: target.y,
          kind: Math.random() > 0.45 ? 'medkit' : 'shield',
          bobPhase: 0,
        });
        pickupsRef.current.push({
          id: nextPickupIdRef.current++,
          x: target.x - 10,
          y: target.y + 8,
          kind: 'ammo',
          bobPhase: 1,
        });

        const attacker = fightersRef.current.find((f) => f.id === attackerId);
        if (attacker && attacker.id !== target.id) {
          attacker.kills += 1;
          if (attacker.isPlayer) {
            soundFx.capture();
            setKillFeed(
              neRef.current
                ? `तपाईंले ${target.name} लाई हराउनुभयो!`
                : `You eliminated ${target.name}!`,
            );
          } else {
            setKillFeed(`${attacker.name} → ${target.name}`);
          }
        } else if (target.isPlayer) {
          setKillFeed(neRef.current ? 'तपाईं जोनबाट बाहिर पर्नुभयो!' : 'Eliminated by the zone!');
        }

        const aliveCount = fightersRef.current.filter((f) => f.alive).length;
        if (target.isPlayer) {
          endGame(false, aliveCount + 1);
        } else if (aliveCount === 1 && fightersRef.current[0].alive) {
          endGame(true, 1);
        }
      }
    };

    let lastTime = performance.now();
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const t = now / 1000;

      const playing = phaseRef.current === 'playing';
      const fighters = fightersRef.current;
      const player = fighters[0];
      const { obstacles, trees } = mapRef.current;
      const zone = zoneRef.current;

      if (playing && player) {
        matchTimeRef.current += dt;
        if (killFeedRef.current.timer > 0) {
          killFeedRef.current.timer = Math.max(0, killFeedRef.current.timer - dt);
        }
        screenShakeRef.current = Math.max(0, screenShakeRef.current - dt * 16);

        // Update shrinking safe zone
        zone.timer -= dt;
        if (zone.timer <= 0) {
          if (!zone.shrinking) {
            zone.shrinking = true;
            zone.timer = 14;
          } else {
            zone.shrinking = false;
            zone.stage += 1;
            const nextR = Math.max(95, zone.targetRadius * 0.56);
            zone.cx = zone.targetCx;
            zone.cy = zone.targetCy;
            zone.radius = zone.targetRadius;
            zone.targetRadius = nextR;
            zone.targetCx = clamp(zone.cx + (Math.random() - 0.5) * nextR * 0.5, 220, WORLD_SIZE - 220);
            zone.targetCy = clamp(zone.cy + (Math.random() - 0.5) * nextR * 0.5, 220, WORLD_SIZE - 220);
            zone.timer = Math.max(9, 16 - zone.stage * 2);
          }
        } else if (zone.shrinking) {
          const shrinkRate = dt / Math.max(0.25, zone.timer + dt);
          zone.cx += (zone.targetCx - zone.cx) * shrinkRate;
          zone.cy += (zone.targetCy - zone.cy) * shrinkRate;
          zone.radius += (zone.targetRadius - zone.radius) * shrinkRate;
        }

        // Healing channel
        if (healingTimerRef.current > 0) {
          healingTimerRef.current -= dt;
          if (healingTimerRef.current <= 0 && player.alive && player.medkits > 0) {
            player.medkits -= 1;
            player.hp = Math.min(player.maxHp, player.hp + 55);
            soundFx.coin();
            spawnBurst(player.x, player.y, '#10B981', 10, 80);
          }
        }

        // Update each fighter
        for (const f of fighters) {
          if (!f.alive) continue;
          f.fireCooldown = Math.max(0, f.fireCooldown - dt);
          f.muzzleFlash = Math.max(0, f.muzzleFlash - dt);
          f.recoil = Math.max(0, f.recoil - dt * 9);
          f.hitFlash = Math.max(0, f.hitFlash - dt);

          if (f.reloading > 0) {
            f.reloading -= dt;
            if (f.reloading <= 0) {
              const spec = WEAPONS[f.weapon];
              const need = spec.magSize - f.mag;
              const take = Math.min(need, f.reserveAmmo);
              f.mag += take;
              f.reserveAmmo -= take;
              f.reloading = 0;
            }
          }

          let moveX = 0;
          let moveY = 0;
          const baseSpeed = f.isPlayer ? (healingTimerRef.current > 0 ? 115 : 210) : 148;

          if (f.isPlayer) {
            const keys = keysRef.current;
            if (keys.has('w') || keys.has('arrowup')) moveY -= 1;
            if (keys.has('s') || keys.has('arrowdown')) moveY += 1;
            if (keys.has('a') || keys.has('arrowleft')) moveX -= 1;
            if (keys.has('d') || keys.has('arrowright')) moveX += 1;

            // Combine with touch joystick
            moveX += joyVecRef.current.x;
            moveY += joyVecRef.current.y;

            const mag = Math.hypot(moveX, moveY);
            if (mag > 1) {
              moveX /= mag;
              moveY /= mag;
            }

            // Aim: mouse cursor on desktop OR smart auto-aim when using touch Fire / moving
            let aimed = false;
            if (firingTouchRef.current) {
              let bestDist = 470;
              let bestEnemy: Fighter | null = null;
              for (const other of fighters) {
                if (!other.alive || other.isPlayer) continue;
                const d = Math.hypot(other.x - f.x, other.y - f.y);
                if (d < bestDist) {
                  bestDist = d;
                  bestEnemy = other;
                }
              }
              if (bestEnemy) {
                f.angle = Math.atan2(bestEnemy.y - f.y, bestEnemy.x - f.x);
                aimed = true;
              }
            }
            if (!aimed && mouseWorldRef.current.active && !firingTouchRef.current) {
              f.angle = Math.atan2(mouseWorldRef.current.y - f.y, mouseWorldRef.current.x - f.x);
              aimed = true;
            }
            if (!aimed && mag > 0.15) {
              f.angle = Math.atan2(moveY, moveX);
            }

            if (firingTouchRef.current || firingMouseRef.current || keys.has(' ')) {
              fireWeapon(f);
            }
          } else {
            // AI bot logic: seek safe zone, fight nearest rival
            f.aiThinkTimer -= dt;
            const distFromZone = Math.hypot(f.x - zone.targetCx, f.y - zone.targetCy);
            let nearest: Fighter | null = null;
            let nearestDist = 370;
            for (const other of fighters) {
              if (!other.alive || other.id === f.id) continue;
              const d = Math.hypot(other.x - f.x, other.y - f.y);
              if (d < nearestDist) {
                nearestDist = d;
                nearest = other;
              }
            }

            if (f.aiThinkTimer <= 0) {
              f.aiThinkTimer = 0.65 + Math.random() * 0.9;
              f.aiStrafeDir = Math.random() > 0.5 ? 1 : -1;
              if (distFromZone > zone.targetRadius * 0.85) {
                f.aiTargetX = zone.targetCx + (Math.random() - 0.5) * zone.targetRadius * 0.5;
                f.aiTargetY = zone.targetCy + (Math.random() - 0.5) * zone.targetRadius * 0.5;
              } else {
                f.aiTargetX = clamp(f.x + (Math.random() - 0.5) * 340, 120, WORLD_SIZE - 120);
                f.aiTargetY = clamp(f.y + (Math.random() - 0.5) * 340, 120, WORLD_SIZE - 120);
              }
            }

            if (nearest && nearestDist < 340 && distFromZone < zone.radius * 0.98) {
              const targetAngle = Math.atan2(nearest.y - f.y, nearest.x - f.x);
              f.angle = targetAngle + (Math.random() - 0.5) * 0.08;
              // Strafe around target to feel alive
              const strafeAngle = targetAngle + (Math.PI / 2) * f.aiStrafeDir;
              const approach = nearestDist > 180 ? 0.55 : -0.35;
              moveX = Math.cos(targetAngle) * approach + Math.cos(strafeAngle) * 0.72;
              moveY = Math.sin(targetAngle) * approach + Math.sin(strafeAngle) * 0.72;
              const botRate = Math.random();
              if (botRate < 0.085 || (nearest.isPlayer && nearestDist < 260 && botRate < 0.14)) {
                fireWeapon(f);
              }
            } else {
              const toX = f.aiTargetX - f.x;
              const toY = f.aiTargetY - f.y;
              const td = Math.hypot(toX, toY);
              if (td > 24) {
                moveX = toX / td;
                moveY = toY / td;
                f.angle = Math.atan2(moveY, moveX);
              }
            }
          }

          f.x = clamp(f.x + moveX * baseSpeed * dt, PLAYER_RADIUS + 18, WORLD_SIZE - PLAYER_RADIUS - 18);
          f.y = clamp(f.y + moveY * baseSpeed * dt, PLAYER_RADIUS + 18, WORLD_SIZE - PLAYER_RADIUS - 18);
          if (Math.hypot(moveX, moveY) > 0.12) {
            f.stepPhase += dt * 11;
          }

          // Resolve obstacles
          for (const o of obstacles) {
            const res = circleRectResolve(f.x, f.y, PLAYER_RADIUS, o);
            f.x = res.x;
            f.y = res.y;
          }

          // Safe zone damage check
          const dZone = Math.hypot(f.x - zone.cx, f.y - zone.cy);
          if (dZone > zone.radius) {
            applyDamage(f, (4.2 + zone.stage * 2.2) * dt, -1);
          }
        }

        // Player loot pickups
        if (player.alive) {
          for (let i = pickupsRef.current.length - 1; i >= 0; i--) {
            const p = pickupsRef.current[i];
            if (Math.hypot(p.x - player.x, p.y - player.y) < PLAYER_RADIUS + 20) {
              if (p.kind === 'medkit') {
                player.medkits += 1;
                setKillFeed(neRef.current ? '+१ मेडकिट' : '+1 Medkit');
              } else if (p.kind === 'shield') {
                player.shield = Math.min(player.maxShield, player.shield + 40);
                setKillFeed(neRef.current ? '+४० शिल्ड' : '+40 Shield');
              } else if (p.kind === 'ammo') {
                player.reserveAmmo += 42;
                setKillFeed(neRef.current ? '+४२ गोली' : '+42 Ammo');
              } else if (p.kind === 'smg') {
                if (!unlockedWeaponsRef.current.includes('smg')) {
                  unlockedWeaponsRef.current = [...unlockedWeaponsRef.current, 'smg'];
                }
                player.weapon = 'smg';
                player.mag = WEAPONS.smg.magSize;
                player.reserveAmmo += 50;
                player.reloading = 0;
                setKillFeed(neRef.current ? 'वज्र एसएमजी प्राप्त!' : 'Picked up Vajra SMG!');
              } else if (p.kind === 'shotgun') {
                if (!unlockedWeaponsRef.current.includes('shotgun')) {
                  unlockedWeaponsRef.current = [...unlockedWeaponsRef.current, 'shotgun'];
                }
                player.weapon = 'shotgun';
                player.mag = WEAPONS.shotgun.magSize;
                player.reserveAmmo += 24;
                player.reloading = 0;
                setKillFeed(neRef.current ? 'गोर्खा शटगन प्राप्त!' : 'Picked up Gorkha Shotgun!');
              } else if (p.kind === 'supply') {
                player.shield = player.maxShield;
                player.medkits += 2;
                player.reserveAmmo += 60;
                unlockedWeaponsRef.current = ['rifle', 'smg', 'shotgun'];
                setKillFeed(neRef.current ? 'एयरड्रप! पूरा शिल्ड र हतियार!' : 'Supply Drop! Full Shield & Weapons!');
              }
              soundFx.coin();
              spawnBurst(p.x, p.y, '#FCD34D', 8, 90);
              pickupsRef.current.splice(i, 1);
            }
          }
        }

        // Update bullets
        for (let i = bulletsRef.current.length - 1; i >= 0; i--) {
          const b = bulletsRef.current[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          b.life -= dt;
          let remove = b.life <= 0 || b.x < 0 || b.y < 0 || b.x > WORLD_SIZE || b.y > WORLD_SIZE;

          if (!remove) {
            for (const o of obstacles) {
              if (pointInRect(b.x, b.y, o)) {
                spawnBurst(b.x, b.y, '#E2E8F0', 3, 70);
                remove = true;
                break;
              }
            }
          }

          if (!remove) {
            for (const f of fighters) {
              if (!f.alive || f.id === b.ownerId) continue;
              if (Math.hypot(b.x - f.x, b.y - f.y) < PLAYER_RADIUS + 2) {
                spawnBurst(b.x, b.y, '#EF4444', 5, 95);
                applyDamage(f, b.damage, b.ownerId);
                remove = true;
                break;
              }
            }
          }

          if (remove) {
            bulletsRef.current.splice(i, 1);
          }
        }

        // Update particles
        for (let i = particlesRef.current.length - 1; i >= 0; i--) {
          const pt = particlesRef.current[i];
          pt.x += pt.vx * dt;
          pt.y += pt.vy * dt;
          pt.vx *= 0.92;
          pt.vy *= 0.92;
          pt.life -= dt;
          if (pt.life <= 0) particlesRef.current.splice(i, 1);
        }

        // Throttled HUD sync
        hudSyncRef.current += dt;
        if (hudSyncRef.current >= 0.1) {
          hudSyncRef.current = 0;
          const aliveCount = fighters.filter((f) => f.alive).length;
          const inZone = Math.hypot(player.x - zone.cx, player.y - zone.cy) <= zone.radius;
          setHud({
            alive: aliveCount,
            kills: player.kills,
            hp: Math.round(player.hp),
            shield: Math.round(player.shield),
            weapon: player.weapon,
            mag: player.mag,
            magSize: WEAPONS[player.weapon].magSize,
            reserveAmmo: player.reserveAmmo,
            reloading: player.reloading > 0,
            medkits: player.medkits,
            inZone,
            zoneStage: zone.stage,
            zoneTimer: Math.max(0, Math.ceil(zone.timer)),
            zoneShrinking: zone.shrinking,
            damageDealt: Math.round(damageDealtRef.current),
            survivalSec: Math.round(matchTimeRef.current),
            rank: aliveCount,
            killFeed: killFeedRef.current.timer > 0 ? killFeedRef.current.text : '',
            unlockedWeapons: [...unlockedWeaponsRef.current],
            healingActive: healingTimerRef.current > 0,
          });
        }
      }

      // === RENDER WORLD ===
      const vw = viewportRef.current.w;
      const vh = viewportRef.current.h;
      ctx.clearRect(0, 0, vw, vh);

      // Camera centers on player (gentle orbit in lobby)
      const camBaseX = player ? player.x : WORLD_SIZE / 2;
      const camBaseY = player ? player.y : WORLD_SIZE / 2;
      const shakeX = (Math.random() - 0.5) * screenShakeRef.current * 2;
      const shakeY = (Math.random() - 0.5) * screenShakeRef.current * 2;
      const camX = camBaseX - vw / 2 + shakeX;
      const camY = camBaseY - vh / 2 + shakeY;

      ctx.save();
      ctx.translate(-camX, -camY);

      // Himalayan alpine ground outside map boundary
      ctx.fillStyle = '#0B1A26';
      ctx.fillRect(camX - 10, camY - 10, vw + 20, vh + 20);

      // Playable meadow terrain
      ctx.fillStyle = '#2A4D3E';
      ctx.fillRect(0, 0, WORLD_SIZE, WORLD_SIZE);

      // Subtle grass grid texture
      const tile = 80;
      const startCol = Math.max(0, Math.floor(camX / tile));
      const endCol = Math.min(WORLD_SIZE / tile, Math.ceil((camX + vw) / tile));
      const startRow = Math.max(0, Math.floor(camY / tile));
      const endRow = Math.min(WORLD_SIZE / tile, Math.ceil((camY + vh) / tile));
      for (let r = startRow; r < endRow; r++) {
        for (let c = startCol; c < endCol; c++) {
          if ((r + c) % 2 === 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.025)';
            ctx.fillRect(c * tile, r * tile, tile, tile);
          }
        }
      }

      // Cross paths meeting at central courtyard
      ctx.fillStyle = '#57534E';
      ctx.fillRect(755, 60, 90, WORLD_SIZE - 120);
      ctx.fillRect(60, 755, WORLD_SIZE - 120, 90);
      // Central stone courtyard plaza
      ctx.fillStyle = '#6B665E';
      ctx.beginPath();
      ctx.roundRect(650, 650, 300, 300, 26);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.14)';
      ctx.lineWidth = 3;
      ctx.stroke();

      // Colorful Nepali prayer-flag rope accent across central plaza
      const flagColors = ['#2563EB', '#F8FAFC', '#DC2626', '#16A34A', '#EAB308'];
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(660, 660);
      ctx.lineTo(940, 660);
      ctx.stroke();
      for (let i = 0; i < 12; i++) {
        ctx.fillStyle = flagColors[i % flagColors.length];
        ctx.fillRect(674 + i * 21, 660, 12, 9);
      }

      // Pickups
      for (const p of pickupsRef.current) {
        const bob = Math.sin(t * 3.8 + p.bobPhase) * 2.5;
        ctx.save();
        ctx.translate(p.x, p.y + bob);
        if (p.kind === 'supply') {
          ctx.fillStyle = 'rgba(245, 158, 11, 0.25)';
          ctx.beginPath();
          ctx.arc(0, 0, 26 + Math.sin(t * 4) * 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#B45309';
          ctx.fillRect(-15, -15, 30, 30);
          ctx.strokeStyle = '#FCD34D';
          ctx.lineWidth = 2.5;
          ctx.strokeRect(-15, -15, 30, 30);
          ctx.fillStyle = '#FEF3C7';
          ctx.font = 'bold 12px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('★', 0, 1);
        } else {
          ctx.fillStyle =
            p.kind === 'medkit'
              ? 'rgba(16, 185, 129, 0.25)'
              : p.kind === 'shield'
                ? 'rgba(56, 189, 248, 0.25)'
                : p.kind === 'ammo'
                  ? 'rgba(251, 191, 36, 0.25)'
                  : 'rgba(244, 63, 94, 0.28)';
          ctx.beginPath();
          ctx.arc(0, 0, 16, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#0F172A';
          ctx.beginPath();
          ctx.roundRect(-10, -10, 20, 20, 5);
          ctx.fill();
          ctx.strokeStyle =
            p.kind === 'medkit'
              ? '#10B981'
              : p.kind === 'shield'
                ? '#38BDF8'
                : p.kind === 'ammo'
                  ? '#FBBF24'
                  : p.kind === 'smg'
                    ? '#2DD4BF'
                    : '#FB7185';
          ctx.lineWidth = 1.8;
          ctx.stroke();

          ctx.fillStyle = '#F8FAFC';
          ctx.font = 'bold 11px monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(
            p.kind === 'medkit'
              ? '+'
              : p.kind === 'shield'
                ? 'S'
                : p.kind === 'ammo'
                  ? 'A'
                  : p.kind === 'smg'
                    ? 'SM'
                    : 'SG',
            0,
            0.5,
          );
        }
        ctx.restore();
      }

      // Obstacles (Nepali village huts, rocks, wooden crates)
      for (const o of obstacles) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.35)';
        ctx.fillRect(o.x + 6, o.y + 8, o.w, o.h);

        if (o.kind === 'hut') {
          ctx.fillStyle = '#D6D3D1';
          ctx.fillRect(o.x, o.y, o.w, o.h);
          ctx.fillStyle = o.roofColor;
          ctx.fillRect(o.x + 4, o.y + 4, o.w - 8, o.h - 8);
          // Roof ridge line
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.22)';
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          if (o.w >= o.h) {
            ctx.moveTo(o.x + 8, o.y + o.h / 2);
            ctx.lineTo(o.x + o.w - 8, o.y + o.h / 2);
          } else {
            ctx.moveTo(o.x + o.w / 2, o.y + 8);
            ctx.lineTo(o.x + o.w / 2, o.y + o.h - 8);
          }
          ctx.stroke();
        } else if (o.kind === 'rock') {
          ctx.fillStyle = '#475569';
          ctx.beginPath();
          ctx.roundRect(o.x, o.y, o.w, o.h, 14);
          ctx.fill();
          ctx.fillStyle = '#64748B';
          ctx.beginPath();
          ctx.roundRect(o.x + 5, o.y + 4, o.w - 14, o.h - 14, 10);
          ctx.fill();
        } else {
          ctx.fillStyle = o.roofColor;
          ctx.fillRect(o.x, o.y, o.w, o.h);
          ctx.strokeStyle = '#451A03';
          ctx.lineWidth = 2;
          ctx.strokeRect(o.x, o.y, o.w, o.h);
          ctx.beginPath();
          ctx.moveTo(o.x, o.y);
          ctx.lineTo(o.x + o.w, o.y + o.h);
          ctx.moveTo(o.x + o.w, o.y);
          ctx.lineTo(o.x, o.y + o.h);
          ctx.stroke();
        }
      }

      // Fighters
      for (const f of fighters) {
        if (!f.alive) continue;
        drawFighter(ctx, f, t);
      }

      // Bullets
      for (const b of bulletsRef.current) {
        const a = Math.atan2(b.vy, b.vx);
        ctx.save();
        ctx.translate(b.x, b.y);
        ctx.rotate(a);
        ctx.fillStyle = b.color;
        ctx.fillRect(-9, -1.6, 13, 3.2);
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(1, -1, 4, 2);
        ctx.restore();
      }

      // Particles
      for (const pt of particlesRef.current) {
        ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
        ctx.fillStyle = pt.color;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Alpine pine trees (drawn softly above ground for depth)
      for (const tr of trees) {
        ctx.fillStyle = 'rgba(2, 6, 23, 0.28)';
        ctx.beginPath();
        ctx.arc(tr.x + 6, tr.y + 8, tr.r, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = '#14532D';
        ctx.beginPath();
        ctx.arc(tr.x, tr.y, tr.r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#166534';
        ctx.beginPath();
        ctx.arc(tr.x - 4, tr.y - 4, tr.r * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#15803D';
        ctx.beginPath();
        ctx.arc(tr.x - 7, tr.y - 7, tr.r * 0.4, 0, Math.PI * 2);
        ctx.fill();
      }

      // World border
      ctx.strokeStyle = '#94A3B8';
      ctx.lineWidth = 6;
      ctx.strokeRect(0, 0, WORLD_SIZE, WORLD_SIZE);

      // Blue Storm Zone outside current circle
      ctx.save();
      ctx.beginPath();
      ctx.rect(-1200, -1200, WORLD_SIZE + 2400, WORLD_SIZE + 2400);
      ctx.arc(zone.cx, zone.cy, Math.max(10, zone.radius), 0, Math.PI * 2, true);
      ctx.fillStyle = 'rgba(37, 99, 235, 0.28)';
      ctx.fill();
      ctx.restore();

      // Current storm edge
      ctx.beginPath();
      ctx.arc(zone.cx, zone.cy, Math.max(10, zone.radius), 0, Math.PI * 2);
      ctx.strokeStyle = '#38BDF8';
      ctx.lineWidth = 4;
      ctx.stroke();

      // Next safe zone dashed guide
      ctx.save();
      ctx.setLineDash([10, 8]);
      ctx.beginPath();
      ctx.arc(zone.targetCx, zone.targetCy, Math.max(10, zone.targetRadius), 0, Math.PI * 2);
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      // Red/Blue storm vignette if player is outside safe zone
      if (playing && player && player.alive && Math.hypot(player.x - zone.cx, player.y - zone.cy) > zone.radius) {
        const g = ctx.createRadialGradient(vw / 2, vh / 2, vw * 0.25, vw / 2, vh / 2, vw * 0.65);
        g.addColorStop(0, 'rgba(37, 99, 235, 0)');
        g.addColorStop(1, 'rgba(37, 99, 235, 0.42)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, vw, vh);
      }

      // === COMPACT MINIMAP RADAR (Top-Right inside Canvas) ===
      if (playing && player) {
        const mapSize = vw < 520 ? 86 : 112;
        const pad = 12;
        const mx = vw - mapSize - pad;
        const my = 60;
        const scale = mapSize / WORLD_SIZE;

        ctx.save();
        ctx.beginPath();
        ctx.roundRect(mx, my, mapSize, mapSize, 12);
        ctx.fillStyle = 'rgba(11, 18, 32, 0.82)';
        ctx.fill();
        ctx.clip();

        // Huts on minimap
        ctx.fillStyle = '#475569';
        for (const o of obstacles) {
          if (o.kind === 'hut') {
            ctx.fillRect(mx + o.x * scale, my + o.y * scale, Math.max(2, o.w * scale), Math.max(2, o.h * scale));
          }
        }
        // Supply crates
        ctx.fillStyle = '#F59E0B';
        for (const p of pickupsRef.current) {
          if (p.kind === 'supply') {
            ctx.beginPath();
            ctx.arc(mx + p.x * scale, my + p.y * scale, 3, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        // Current & next zone rings
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(mx + zone.cx * scale, my + zone.cy * scale, zone.radius * scale, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(255,255,255,0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(mx + zone.targetCx * scale, my + zone.targetCy * scale, zone.targetRadius * scale, 0, Math.PI * 2);
        ctx.stroke();

        // Enemy blips
        ctx.fillStyle = '#EF4444';
        for (const f of fighters) {
          if (!f.alive || f.isPlayer) continue;
          ctx.beginPath();
          ctx.arc(mx + f.x * scale, my + f.y * scale, 2.2, 0, Math.PI * 2);
          ctx.fill();
        }
        // Player dot
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.arc(mx + player.x * scale, my + player.y * scale, 3.4, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
        ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(mx, my, mapSize, mapSize, 12);
        ctx.stroke();
      }

      rafRef.current = requestAnimationFrame(loop);
    };

    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      ro.disconnect();
    };
  }, []);

  // Mouse aiming on canvas
  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType !== 'mouse' || phaseRef.current !== 'playing') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const player = fightersRef.current[0];
    if (!player) return;
    mouseWorldRef.current = {
      x: player.x - rect.width / 2 + sx,
      y: player.y - rect.height / 2 + sy,
      active: true,
    };
  };

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse' && phaseRef.current === 'playing') {
      firingMouseRef.current = true;
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.pointerType === 'mouse') {
      firingMouseRef.current = false;
    }
  };

  // Virtual touch joystick handlers
  const handleJoyDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    joyPointerIdRef.current = e.pointerId;
    const rect = e.currentTarget.getBoundingClientRect();
    joyOriginRef.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateJoy(e.clientX, e.clientY);
  };

  const updateJoy = (clientX: number, clientY: number) => {
    const maxR = 38;
    const dx = clientX - joyOriginRef.current.x;
    const dy = clientY - joyOriginRef.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(dist, maxR);
    const ang = Math.atan2(dy, dx);
    const kx = dist > 0 ? Math.cos(ang) * clamped : 0;
    const ky = dist > 0 ? Math.sin(ang) * clamped : 0;
    joyVecRef.current = { x: kx / maxR, y: ky / maxR };
    setJoyKnob({ x: kx, y: ky, active: true });
  };

  const handleJoyMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    updateJoy(e.clientX, e.clientY);
  };

  const handleJoyUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (joyPointerIdRef.current !== e.pointerId) return;
    joyPointerIdRef.current = null;
    joyVecRef.current = { x: 0, y: 0 };
    setJoyKnob({ x: 0, y: 0, active: false });
  };

  const wSpec = WEAPONS[hud.weapon];

  return (
    <div
      ref={containerRef}
      className="relative h-[100dvh] w-full overflow-hidden bg-[#0B1220] select-none touch-none"
    >
      <canvas
        ref={canvasRef}
        onPointerMove={handleCanvasPointerMove}
        onPointerDown={handleCanvasPointerDown}
        onPointerUp={handleCanvasPointerUp}
        onPointerLeave={() => {
          firingMouseRef.current = false;
        }}
        className="block h-full w-full cursor-crosshair"
      />

      {/* Top HUD Bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex items-center justify-between gap-2 p-2.5 pt-safe sm:p-3">
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onBack}
            aria-label={ne ? 'फर्कनुहोस्' : 'Back'}
            className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl bg-slate-950/80 text-slate-100 ring-1 ring-slate-700/70 backdrop-blur-sm hover:bg-slate-800"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="rounded-xl bg-slate-950/80 px-3 py-1.5 ring-1 ring-slate-700/70 backdrop-blur-sm">
            <div className="text-[10px] font-medium uppercase tracking-wide text-slate-400">
              {ne ? 'बाँकी' : 'Alive'}
            </div>
            <div className="font-mono text-sm font-bold tabular-nums text-white leading-tight">
              {formatNum(hud.alive, language)}/{formatNum(TOTAL_FIGHTERS, language)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-950/80 px-3 py-1.5 ring-1 ring-slate-700/70 backdrop-blur-sm">
            <div className="text-[10px] font-medium uppercase tracking-wide text-amber-400">
              {ne ? 'किल' : 'Kills'}
            </div>
            <div className="font-mono text-sm font-bold tabular-nums text-amber-300 leading-tight">
              {formatNum(hud.kills, language)}
            </div>
          </div>
        </div>

        <div className="pointer-events-auto flex items-center gap-2">
          {phase === 'playing' && (
            <div
              className={`rounded-xl px-2.5 py-1.5 text-center ring-1 backdrop-blur-sm ${
                hud.inZone
                  ? 'bg-slate-950/80 ring-slate-700/70 text-sky-300'
                  : 'bg-rose-950/90 ring-rose-500/70 text-rose-200 animate-pulse'
              }`}
            >
              <div className="text-[10px] font-medium leading-none">
                {!hud.inZone
                  ? ne
                    ? 'जोन बाहिर!'
                    : 'OUT OF ZONE'
                  : hud.zoneShrinking
                    ? ne
                      ? 'जोन खुम्चिँदै'
                      : 'SHRINKING'
                    : ne
                      ? `जोन ${formatNum(hud.zoneStage, 'ne')}`
                      : `ZONE ${hud.zoneStage}`}
              </div>
              <div className="mt-0.5 font-mono text-xs font-bold tabular-nums">
                {formatNum(hud.zoneTimer, language)}s
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={onToggleSound}
            aria-label="Toggle Sound"
            className="flex min-h-[42px] min-w-[42px] items-center justify-center rounded-xl bg-slate-950/80 text-slate-100 ring-1 ring-slate-700/70 backdrop-blur-sm hover:bg-slate-800"
          >
            {soundEnabled ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5 text-slate-500" />}
          </button>
        </div>
      </div>

      {/* Kill Feed Toast */}
      {phase === 'playing' && hud.killFeed && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-20 -translate-x-1/2 rounded-xl bg-slate-950/85 px-4 py-1.5 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/40 backdrop-blur-sm whitespace-nowrap">
          {hud.killFeed}
        </div>
      )}

      {/* Bottom Playing HUD & Touch Controls */}
      {phase === 'playing' && (
        <>
          {/* Center Bottom Health / Shield / Weapon Strip */}
          <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 flex flex-col items-center gap-2 pb-safe pb-3 px-3">
            {/* Healing indicator */}
            {hud.healingActive && (
              <div className="rounded-lg bg-emerald-950/90 px-3 py-1 text-xs font-semibold text-emerald-300 ring-1 ring-emerald-500/50">
                {ne ? 'मेडकिट लगाउँदै...' : 'Using Medkit...'}
              </div>
            )}

            <div className="pointer-events-auto flex w-full max-w-[330px] flex-col gap-1.5 rounded-2xl bg-slate-950/85 p-2.5 ring-1 ring-slate-700/70 backdrop-blur-md">
              {/* Shield + HP bars */}
              <div className="flex items-center gap-2">
                <Shield className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className="h-full rounded-full bg-sky-400 transition-all duration-150"
                    style={{ width: `${Math.max(0, Math.min(100, hud.shield))}%` }}
                  />
                </div>
                <span className="w-7 text-right font-mono text-[11px] font-bold tabular-nums text-sky-300">
                  {hud.shield}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <Heart className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full rounded-full transition-all duration-150 ${
                      hud.hp > 50 ? 'bg-emerald-500' : hud.hp > 25 ? 'bg-amber-500' : 'bg-rose-500'
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, hud.hp))}%` }}
                  />
                </div>
                <span className="w-7 text-right font-mono text-[11px] font-bold tabular-nums text-white">
                  {hud.hp}
                </span>
              </div>

              {/* Weapon selector + Ammo */}
              <div className="flex items-center justify-between gap-2 pt-0.5">
                <button
                  type="button"
                  onClick={() => switchWeapon()}
                  className="flex min-h-[30px] items-center gap-1.5 rounded-lg bg-slate-800 px-2.5 text-[11px] font-semibold text-white hover:bg-slate-700"
                >
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: wSpec.color }}
                  />
                  <span>{ne ? wSpec.nameNe : wSpec.nameEn}</span>
                </button>
                <div className="font-mono text-xs font-bold tabular-nums text-amber-300">
                  {hud.reloading
                    ? ne
                      ? 'रिलोड...'
                      : 'RELOAD...'
                    : `${hud.mag} / ${hud.reserveAmmo}`}
                </div>
              </div>
            </div>
          </div>

          {/* Left Virtual Thumb Joystick */}
          <div
            onPointerDown={handleJoyDown}
            onPointerMove={handleJoyMove}
            onPointerUp={handleJoyUp}
            onPointerCancel={handleJoyUp}
            className="absolute bottom-24 left-4 z-30 flex h-28 w-28 items-center justify-center rounded-full bg-slate-950/45 ring-2 ring-white/20 backdrop-blur-[2px] touch-none sm:bottom-8 sm:left-8"
          >
            <div
              className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-500/85 shadow-lg ring-2 ring-white/60 transition-transform duration-75"
              style={{
                transform: `translate(${joyKnob.x}px, ${joyKnob.y}px)`,
                opacity: joyKnob.active ? 1 : 0.78,
              }}
            />
          </div>

          {/* Right Action Cluster (Heal, Reload, Big FIRE button) */}
          <div className="absolute bottom-24 right-4 z-30 flex flex-col items-end gap-3 sm:bottom-8 sm:right-8">
            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  triggerHeal();
                }}
                disabled={hud.medkits <= 0 || hud.hp >= 100}
                className="flex h-12 w-12 flex-col items-center justify-center rounded-full bg-emerald-600/90 text-white shadow-lg ring-1 ring-emerald-300/60 active:scale-95 disabled:opacity-40"
              >
                <Heart className="h-4 w-4 fill-current" />
                <span className="font-mono text-[10px] font-bold leading-none mt-0.5">
                  {hud.medkits}
                </span>
              </button>
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  triggerReload();
                }}
                className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-900/90 text-amber-300 shadow-lg ring-1 ring-slate-600 active:scale-95"
                aria-label="Reload"
              >
                <RotateCcw className="h-5 w-5" />
              </button>
            </div>
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                e.currentTarget.setPointerCapture(e.pointerId);
                firingTouchRef.current = true;
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                firingTouchRef.current = false;
              }}
              onPointerCancel={() => {
                firingTouchRef.current = false;
              }}
              className="flex h-20 w-20 items-center justify-center rounded-full bg-gradient-to-br from-amber-400 to-orange-600 text-slate-950 shadow-2xl ring-4 ring-amber-200/50 active:scale-95 touch-none"
              aria-label="Fire"
            >
              <Crosshair className="h-9 w-9 stroke-[2.5]" />
            </button>
          </div>
        </>
      )}

      {/* Lobby Overlay */}
      {phase === 'lobby' && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#070E1A]/75 p-4 backdrop-blur-[3px]">
          <div className="w-full max-w-md rounded-3xl bg-slate-900/95 p-6 text-center shadow-2xl ring-1 ring-slate-700/80 sm:p-7">
            <div className="text-xs font-semibold uppercase tracking-wider text-amber-400">
              {ne ? 'दौरा सुरुवाल ब्याटल रोयल' : 'Daura Suruwal Battle Royale'}
            </div>
            <h1 className="mt-1.5 font-display text-3xl font-bold text-white">
              {ne ? 'हिमाल रोयल' : 'Himal Royale'}
            </h1>
            <p className="mt-2.5 text-sm leading-relaxed text-slate-300">
              {ne
                ? 'ढाका टोपी र दौरा सुरुवाल लगाएर ११ जना शत्रुहरूसँग भिड्नुहोस्। जोनभित्र बस्नुहोस्, एयरड्रप लुट्नुहोस् र #१ बोया जित्नुहोस्!'
                : 'Drop into the Himalayan valley wearing traditional Daura Suruwal & Dhaka Topi. Outlast 11 rivals, loot supply drops, stay in the safe zone & claim #1 BOOYAH!'}
            </p>

            <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-slate-950/70 p-3 text-xs ring-1 ring-slate-800">
              <div>
                <div className="text-slate-400">{ne ? 'लडाकु' : 'Fighters'}</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-white">12</div>
              </div>
              <div>
                <div className="text-slate-400">{ne ? 'हतियार' : 'Weapons'}</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-teal-400">3</div>
              </div>
              <div>
                <div className="text-slate-400">{ne ? 'उत्कृष्ट किल' : 'Best Kills'}</div>
                <div className="mt-0.5 font-mono text-sm font-bold text-amber-400">
                  {formatNum(bestKills, language)}
                </div>
              </div>
            </div>

            <div className="mt-4 text-xs text-slate-400 leading-relaxed">
              {ne
                ? 'मोबाइल: जोयस्टिकले हिँड्नुहोस्, रातो बटनले गोली हान्नुहोस् (अटो-एम) । डेस्कटप: WASD + माउस क्लिक, R रिलोड, H मेडकिट ।'
                : 'Mobile: Thumb joystick + Auto-aim FIRE button. Desktop: WASD + Mouse Click, R reload, H heal, Q switch weapon.'}
            </div>

            <button
              type="button"
              onClick={startMatch}
              className="mt-6 inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 px-6 text-base font-bold text-slate-950 transition-transform active:scale-[0.98] hover:bg-amber-400"
            >
              <Play className="h-5 w-5 fill-current" />
              <span>{ne ? 'मैदानमा झर्नुहोस्' : 'DROP IN & PLAY'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Victory / Defeat Overlay */}
      {(phase === 'victory' || phase === 'defeat') && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#070E1A]/80 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-3xl bg-slate-900/95 p-6 text-center shadow-2xl ring-1 ring-slate-700">
            <div
              className={`text-xs font-bold uppercase tracking-widest ${
                phase === 'victory' ? 'text-amber-400' : 'text-rose-400'
              }`}
            >
              {phase === 'victory'
                ? ne
                  ? 'बधाई छ! हुर्रे!'
                  : 'HURRAY! VICTORY ROYALE!'
                : ne
                  ? 'ओहो! हार्नुभयो'
                  : 'ELIMINATED'}
            </div>
            <h2 className="mt-1.5 font-display text-3xl font-bold text-white">
              {phase === 'victory'
                ? '#1 BOOYAH!'
                : `#${hud.rank} / ${TOTAL_FIGHTERS}`}
            </h2>
            <p className="mt-1.5 text-sm text-slate-300">
              {phase === 'victory'
                ? ne
                  ? 'दौरा सुरुवालमा हिमालको राजा बन्नुभयो!'
                  : 'You conquered the valley in Daura Suruwal!'
                : ne
                  ? 'फेरि प्रयास गर्नुहोस्, अर्को खेल पक्का जित्नुहुन्छ!'
                  : 'Good fight! Drop back in for #1 next round.'}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-2 rounded-2xl bg-slate-950/75 p-3.5 ring-1 ring-slate-800">
              <div>
                <div className="text-[11px] text-slate-400">{ne ? 'किल' : 'Kills'}</div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-amber-400">
                  {formatNum(hud.kills, language)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">{ne ? 'ड्यामेज' : 'Damage'}</div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-white">
                  {formatNum(hud.damageDealt, language)}
                </div>
              </div>
              <div>
                <div className="text-[11px] text-slate-400">{ne ? 'समय' : 'Survived'}</div>
                <div className="mt-0.5 font-mono text-lg font-bold tabular-nums text-teal-400">
                  {formatNum(hud.survivalSec, language)}s
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={onBack}
                className="flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-slate-800 px-4 text-sm font-semibold text-slate-100 hover:bg-slate-700"
              >
                {ne ? 'मेनु' : 'Hub'}
              </button>
              <button
                type="button"
                onClick={startMatch}
                className="flex min-h-[48px] flex-[1.5] items-center justify-center gap-2 rounded-xl bg-amber-500 px-4 text-sm font-bold text-slate-950 hover:bg-amber-400"
              >
                <RotateCcw className="h-4 w-4" />
                <span>{ne ? 'फेरि खेल्नुहोस्' : 'Play Again'}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
