import type { GameId, PlayerStats } from '../types/game';

const STORAGE_KEY = 'kheladi_player_stats_v2';

export const DEFAULT_STATS: PlayerStats = {
  playerName: 'Himalayan Player',
  soundEnabled: true,
  musicEnabled: true,
  musicTrack: 'auto',
  language: 'en',
  xp: 0,
  chips: 1000,
  totalGamesPlayed: 0,
  bestScores: {
    'swastika-piano': 0,
    'kathmandu-ride': 0,
    'himal-royale': 0,
    'mithai-match': 0,
    'bagh-chal': 0,
    'dandi-biyo': 0,
    ludo: 0,
    'everest-climb': 5364,
    'car-racing': 0,
    'iq-test': 0,
    'call-break': 0,
    'teen-patti': 1000,
    marriage: 0,
    satra: 0,
    jutpatti: 0,
  },
  playCounts: {
    'swastika-piano': 0,
    'kathmandu-ride': 0,
    'himal-royale': 0,
    'mithai-match': 0,
    'bagh-chal': 0,
    'dandi-biyo': 0,
    ludo: 0,
    'everest-climb': 0,
    'car-racing': 0,
    'iq-test': 0,
    'call-break': 0,
    'teen-patti': 0,
    marriage: 0,
    satra: 0,
    jutpatti: 0,
  },
  baghChalWins: 0,
  recentScores: [],
  lastPlayedDate: null,
  streakDays: 0,
};

export function loadPlayerStats(): PlayerStats {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STATS;
    const parsed = JSON.parse(raw) as Partial<PlayerStats>;
    return {
      ...DEFAULT_STATS,
      ...parsed,
      bestScores: {
        ...DEFAULT_STATS.bestScores,
        ...(parsed.bestScores ?? {}),
      },
      playCounts: {
        ...DEFAULT_STATS.playCounts,
        ...(parsed.playCounts ?? {}),
      },
      recentScores: Array.isArray(parsed.recentScores) ? parsed.recentScores : [],
    };
  } catch {
    return DEFAULT_STATS;
  }
}

export function savePlayerStats(stats: PlayerStats): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stats));
  } catch {
    // Ignore storage quota issues
  }
}

function getTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate(),
  ).padStart(2, '0')}`;
}

function isYesterday(previousKey: string | null, todayKey: string): boolean {
  if (!previousKey) return false;
  const prev = new Date(`${previousKey}T00:00:00`);
  const curr = new Date(`${todayKey}T00:00:00`);
  return Math.round((curr.getTime() - prev.getTime()) / (1000 * 60 * 60 * 24)) === 1;
}

const WIN_COUNT_GAMES: GameId[] = ['bagh-chal', 'ludo', 'marriage', 'satra', 'jutpatti'];

export function recordGameOutcome(
  current: PlayerStats,
  gameId: GameId,
  score: number,
  xpEarned: number,
  labelNe: string,
  labelEn: string,
  didWin = false,
  chipDelta = 0,
): PlayerStats {
  const today = getTodayKey();
  const nextStreak =
    current.lastPlayedDate === today
      ? Math.max(1, current.streakDays)
      : isYesterday(current.lastPlayedDate, today)
        ? current.streakDays + 1
        : 1;

  const isBaghChal = gameId === 'bagh-chal';
  const nextBaghChalWins = isBaghChal && didWin ? current.baghChalWins + 1 : current.baghChalWins;
  const nextChips = Math.max(0, current.chips + chipDelta);

  let nextBest = current.bestScores[gameId];
  if (WIN_COUNT_GAMES.includes(gameId)) {
    nextBest = didWin ? nextBest + 1 : nextBest;
  } else if (gameId === 'teen-patti') {
    nextBest = Math.max(nextBest, nextChips);
  } else {
    nextBest = Math.max(nextBest, score);
  }

  const newEntry = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    gameId,
    score,
    labelNe,
    labelEn,
    date: new Date().toISOString(),
  };

  return {
    ...current,
    chips: nextChips,
    xp: current.xp + Math.max(5, Math.round(xpEarned)),
    totalGamesPlayed: current.totalGamesPlayed + 1,
    baghChalWins: nextBaghChalWins,
    bestScores: {
      ...current.bestScores,
      [gameId]: nextBest,
    },
    playCounts: {
      ...current.playCounts,
      [gameId]: current.playCounts[gameId] + 1,
    },
    recentScores: [newEntry, ...current.recentScores].slice(0, 24),
    lastPlayedDate: today,
    streakDays: nextStreak,
  };
}

export function getPlayerLevel(xp: number): {
  level: number;
  progress: number;
  currentLevelXp: number;
  neededXp: number;
} {
  const level = Math.floor(xp / 200) + 1;
  const currentLevelXp = xp % 200;
  const neededXp = 200;
  return {
    level,
    progress: Math.min(100, (currentLevelXp / neededXp) * 100),
    currentLevelXp,
    neededXp,
  };
}
