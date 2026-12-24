import React from 'react';
import { ChevronLeft, ChevronRight, Music, VolumeX } from 'lucide-react';
import type { Language, MusicTrackChoice, MusicTrackId } from '../types/game';
import { MUSIC_TRACKS, TRACK_META_MAP } from '../utils/bgMusic';

interface GameMusicBarProps {
  language: Language;
  activeTrackId: MusicTrackId;
  musicChoice: MusicTrackChoice;
  isMusicPlaying: boolean;
  soundEnabled: boolean;
  onToggleMusic: () => void;
  onSelectTrack: (track: MusicTrackChoice) => void;
}

export const GameMusicBar: React.FC<GameMusicBarProps> = ({
  language,
  activeTrackId,
  musicChoice,
  isMusicPlaying,
  soundEnabled,
  onToggleMusic,
  onSelectTrack,
}) => {
  const ne = language === 'ne';
  const meta = TRACK_META_MAP[activeTrackId];

  const cycleTrack = (dir: -1 | 1) => {
    const idx = MUSIC_TRACKS.findIndex((t) => t.id === activeTrackId);
    const nextIdx = (idx + dir + MUSIC_TRACKS.length) % MUSIC_TRACKS.length;
    onSelectTrack(MUSIC_TRACKS[nextIdx].id);
  };

  return (
    <div className="sticky top-0 z-40 flex h-9 w-full shrink-0 items-center justify-between gap-2 border-b border-amber-500/20 bg-[#080E1A]/95 px-3 pt-safe backdrop-blur-md">
      {/* Left: Animated Equalizer + Current Track */}
      <button
        type="button"
        onClick={onToggleMusic}
        className="flex min-w-0 items-center gap-2 text-left"
        title={ne ? 'म्युजिक चालू/बन्द गर्नुहोस्' : 'Toggle background music'}
      >
        <span
          aria-hidden="true"
          className="flex h-3.5 w-4 shrink-0 items-end justify-between gap-[2px]"
        >
          <span
            className={`w-[3px] rounded-full bg-amber-400 transition-all ${
              isMusicPlaying ? 'h-3 animate-pulse' : 'h-1 opacity-35'
            }`}
          />
          <span
            className={`w-[3px] rounded-full bg-teal-400 transition-all ${
              isMusicPlaying ? 'h-2 animate-pulse [animation-delay:160ms]' : 'h-1 opacity-35'
            }`}
          />
          <span
            className={`w-[3px] rounded-full bg-amber-300 transition-all ${
              isMusicPlaying ? 'h-3.5 animate-pulse [animation-delay:320ms]' : 'h-1 opacity-35'
            }`}
          />
        </span>

        <span className="truncate text-[11px] font-medium text-slate-200">
          {!soundEnabled
            ? ne
              ? 'साउन्ड बन्द'
              : 'Sound muted'
            : !isMusicPlaying
              ? ne
                ? 'म्युजिक बन्द'
                : 'Music paused'
              : ne
                ? meta.titleNe
                : meta.titleEn}
        </span>

        {musicChoice === 'auto' && isMusicPlaying && (
          <span className="hidden text-[10px] font-medium text-amber-400/80 sm:inline">
            {ne ? '· अटो' : '· Auto'}
          </span>
        )}
      </button>

      {/* Right: Prev / Next Track + On/Off */}
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          onClick={() => cycleTrack(-1)}
          aria-label={ne ? 'अघिल्लो धुन' : 'Previous track'}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <ChevronLeft className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => cycleTrack(1)}
          aria-label={ne ? 'अर्को धुन' : 'Next track'}
          className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-300 transition-colors hover:bg-slate-800 hover:text-white"
        >
          <ChevronRight className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onToggleMusic}
          aria-label={ne ? 'ब्याकग्राउन्ड म्युजिक' : 'Background music'}
          className={`flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] font-semibold transition-colors whitespace-nowrap ${
            isMusicPlaying
              ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40 hover:bg-amber-500/30'
              : 'bg-slate-800/80 text-slate-400 hover:bg-slate-700 hover:text-slate-200'
          }`}
        >
          {isMusicPlaying ? (
            <>
              <Music className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{ne ? 'चालू' : 'On'}</span>
            </>
          ) : (
            <>
              <VolumeX className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{ne ? 'बन्द' : 'Off'}</span>
            </>
          )}
        </button>
      </div>
    </div>
  );
};
