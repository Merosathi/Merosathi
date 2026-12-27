export type GameId =
  | 'swastika-piano'
  | 'kathmandu-ride'
  | 'himal-royale'
  | 'mithai-match'
  | 'bagh-chal'
  | 'dandi-biyo'
  | 'ludo'
  | 'everest-climb'
  | 'car-racing'
  | 'iq-test'
  | 'call-break'
  | 'teen-patti'
  | 'marriage'
  | 'satra'
  | 'jutpatti';

export type GameCategory = 'all' | 'traditional' | 'cards' | 'adventure' | 'brain';

export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type AppTab = 'games' | 'video' | 'tutor' | 'calculator' | 'calendar' | 'scores' | 'profile';

export type Language = 'en' | 'ne';

export interface GameMeta {
  id: GameId;
  category: Exclude<GameCategory, 'all'>;
  titleNe: string;
  titleEn: string;
  genreNe: string;
  genreEn: string;
  playersNe: string;
  playersEn: string;
  shortDescNe: string;
  shortDescEn: string;
  controlsNe: string;
  controlsEn: string;
  image?: string;
  accentClass: string;
  unitNe: string;
  unitEn: string;
  higherIsBetter: boolean;
}

export interface ScoreRecord {
  id: string;
  gameId: GameId;
  score: number;
  labelNe: string;
  labelEn: string;
  date: string;
}

export type MusicTrackId =
  | 'himal_pulse'
  | 'tihar_fest'
  | 'pahadi_folk'
  | 'card_lounge'
  | 'zen_focus';

export type MusicTrackChoice = 'auto' | MusicTrackId;

export interface PlayerStats {
  playerName: string;
  soundEnabled: boolean;
  musicEnabled: boolean;
  musicTrack: MusicTrackChoice;
  language: Language;
  xp: number;
  chips: number;
  totalGamesPlayed: number;
  bestScores: Record<GameId, number>;
  playCounts: Record<GameId, number>;
  baghChalWins: number;
  recentScores: ScoreRecord[];
  lastPlayedDate: string | null;
  streakDays: number;
}

export interface Achievement {
  id: string;
  titleNe: string;
  titleEn: string;
  descNe: string;
  descEn: string;
  unlocked: (stats: PlayerStats) => boolean;
}
