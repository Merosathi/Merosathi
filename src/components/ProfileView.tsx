import React, { useState } from 'react';
import {
  Check,
  Copy,
  Languages,
  Music,
  Play,
  RotateCcw,
  Smartphone,
  Square,
  Volume2,
  VolumeX,
} from 'lucide-react';
import type { Language, MusicTrackChoice, MusicTrackId, PlayerStats } from '../types/game';
import { formatNum } from '../data/games';
import { getPlayerLevel } from '../utils/storage';
import { soundFx } from '../utils/sound';
import { MUSIC_TRACKS } from '../utils/bgMusic';
import { PWAInstallButton } from './PWAInstallButton';

interface ProfileViewProps {
  stats: PlayerStats;
  language: Language;
  previewTrack: MusicTrackId | null;
  onUpdateName: (name: string) => void;
  onToggleSound: () => void;
  onToggleMusic: () => void;
  onSelectMusicTrack: (track: MusicTrackChoice) => void;
  onPreviewTrack: (track: MusicTrackId | null) => void;
  onChangeLanguage: (lang: Language) => void;
  onResetAll: () => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  stats,
  language,
  previewTrack,
  onUpdateName,
  onToggleSound,
  onToggleMusic,
  onSelectMusicTrack,
  onPreviewTrack,
  onChangeLanguage,
  onResetAll,
}) => {
  const ne = language === 'ne';
  const [nameInput, setNameInput] = useState(stats.playerName);
  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const { level, currentLevelXp, neededXp, progress } = getPlayerLevel(stats.xp);

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(window.location.origin);
      soundFx.tap();
      setCopiedLink(true);
      window.setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveName = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = nameInput.trim();
    if (!cleaned) return;
    onUpdateName(cleaned);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-6 px-4 pb-24 pt-5 md:px-6 md:pb-12 md:pt-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {ne ? 'खेलाडी प्रोफाइल र सेटिङ' : 'Profile & Settings'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-400">
          {ne
            ? 'नाम, भाषा र ध्वनि सेटिङ आफ्नो अनुसार मिलाउनुहोस्।'
            : 'Customize your display name, language, and audio preferences.'}
        </p>
      </div>

      {/* Level Card */}
      <section className="rounded-2xl bg-slate-900 p-5 ring-1 ring-slate-800">
        <div className="flex items-center justify-between gap-4">
          <div>
            <div className="font-display text-xl font-bold text-white">{stats.playerName}</div>
            <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
              {ne
                ? `स्तर ${formatNum(level, 'ne')} · ${formatNum(stats.xp, 'ne')} XP`
                : `Level ${level} · ${stats.xp} XP`}
            </div>
          </div>
          <div className="font-mono text-2xl font-bold tabular-nums text-amber-400">
            {formatNum(level, language)}
          </div>
        </div>
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-amber-500 transition-all duration-300"
            style={{ width: `${Math.max(4, progress)}%` }}
          />
        </div>
        <div className="mt-2 text-right text-xs text-slate-400 tabular-nums">
          {ne
            ? `अर्को स्तरको लागि ${formatNum(currentLevelXp, 'ne')}/${formatNum(neededXp, 'ne')} XP`
            : `${currentLevelXp}/${neededXp} XP to next level`}
        </div>
      </section>

      {/* Install on Desktop & Mobile Card */}
      <section className="rounded-2xl bg-slate-900 p-5 ring-1 ring-amber-500/30">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3.5">
            <img
              src="/pwa-192x192.png"
              alt="Mero Sathi"
              className="h-12 w-12 rounded-xl ring-1 ring-amber-400/35 shrink-0"
            />
            <div>
              <div className="flex items-center gap-1.5 text-sm font-semibold text-white">
                <Smartphone className="h-4 w-4 text-amber-400" />
                <span>{ne ? 'डेस्कटप र मोबाइलमा इन्स्टल' : 'Install on Desktop & Mobile'}</span>
              </div>
              <div className="mt-0.5 text-xs text-slate-400">
                {ne
                  ? 'ब्राउजरमा खोल्नुहोस् → Install थिच्नुहोस् (अफलाइनमा पनि चल्छ)'
                  : 'Runs full-screen on Android, iPhone, Windows & Mac'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <PWAInstallButton language={language} />
            <button
              type="button"
              onClick={() => void handleCopyLink()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-800 px-3.5 text-xs font-medium text-slate-200 hover:bg-slate-700 whitespace-nowrap"
            >
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-400" />
                  <span className="text-emerald-300">{ne ? 'कपी भयो' : 'Copied'}</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>{ne ? 'लिङ्क कपी' : 'Copy Link'}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* Edit Name */}
      <form
        onSubmit={handleSaveName}
        className="flex flex-col gap-3 rounded-2xl bg-slate-900 p-5 ring-1 ring-slate-800"
      >
        <label htmlFor="player-name" className="text-sm font-medium text-white">
          {ne ? 'खेलाडीको नाम' : 'Display Name'}
        </label>
        <div className="flex gap-2.5">
          <input
            id="player-name"
            type="text"
            maxLength={28}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            className="min-h-[44px] flex-1 rounded-xl bg-slate-950 px-3.5 text-sm text-white ring-1 ring-slate-700 focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <button
            type="submit"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-amber-500 px-5 text-sm font-semibold text-slate-950 hover:bg-amber-400 whitespace-nowrap shrink-0"
          >
            {savedNotice ? <Check className="h-4 w-4" /> : null}
            <span>{savedNotice ? (ne ? 'सुरक्षित' : 'Saved') : ne ? 'सेभ' : 'Save'}</span>
          </button>
        </div>
      </form>

      {/* Preferences */}
      <section className="divide-y divide-slate-800/80 overflow-hidden rounded-2xl bg-slate-900 ring-1 ring-slate-800">
        {/* Sound */}
        <div className="flex items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            {stats.soundEnabled ? (
              <Volume2 className="h-5 w-5 text-teal-400" />
            ) : (
              <VolumeX className="h-5 w-5 text-slate-500" />
            )}
            <div>
              <div className="text-sm font-medium text-white">
                {ne ? 'खेलको ध्वनि प्रभाव' : 'Sound Effects'}
              </div>
              <div className="text-xs text-slate-400">
                {ne ? 'उफ्रिने, सिक्का र जितको आवाज' : 'Audio chimes for actions & wins'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onToggleSound}
            className={`min-h-[40px] rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
              stats.soundEnabled
                ? 'bg-teal-500/20 text-teal-300 ring-1 ring-teal-500/40'
                : 'bg-slate-800 text-slate-300'
            }`}
          >
            {stats.soundEnabled ? (ne ? 'चालू' : 'On') : ne ? 'बन्द' : 'Off'}
          </button>
        </div>

        {/* Background Music */}
        <div className="flex flex-col gap-3 px-5 py-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <Music
                className={`h-5 w-5 ${
                  stats.musicEnabled && stats.soundEnabled ? 'text-amber-400' : 'text-slate-500'
                }`}
              />
              <div>
                <div className="text-sm font-medium text-white">
                  {ne ? 'गेमको ब्याकग्राउन्ड म्युजिक' : 'Game Background Music'}
                </div>
                <div className="text-xs text-slate-400">
                  {ne
                    ? 'मादल, बाँसुरी र हिमालय बिट सहित ५ वटा धुन'
                    : '5 offline tracks featuring Madal, Bansuri & beats'}
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={onToggleMusic}
              className={`min-h-[40px] rounded-xl px-4 text-xs font-semibold transition-colors whitespace-nowrap ${
                stats.musicEnabled && stats.soundEnabled
                  ? 'bg-amber-500/20 text-amber-300 ring-1 ring-amber-500/40'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {stats.musicEnabled && stats.soundEnabled
                ? ne
                  ? 'चालू'
                  : 'On'
                : ne
                  ? 'बन्द'
                  : 'Off'}
            </button>
          </div>

          {/* Track Picker & Preview */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                onSelectMusicTrack('auto');
                onPreviewTrack(null);
              }}
              className={`min-h-[34px] rounded-xl px-3 text-xs font-medium transition-colors whitespace-nowrap ${
                stats.musicTrack === 'auto'
                  ? 'bg-amber-500 text-slate-950 font-semibold'
                  : 'bg-slate-950 text-slate-300 ring-1 ring-slate-800 hover:bg-slate-800'
              }`}
            >
              {ne ? 'अटो (खेल अनुसार)' : 'Auto (Per Game)'}
            </button>

            {MUSIC_TRACKS.map((track) => {
              const isSelected = stats.musicTrack === track.id;
              const isPreviewing = previewTrack === track.id;
              return (
                <div
                  key={track.id}
                  className={`inline-flex items-center overflow-hidden rounded-xl ring-1 transition-colors ${
                    isSelected
                      ? 'bg-amber-500/20 ring-amber-500/50'
                      : 'bg-slate-950 ring-slate-800'
                  }`}
                >
                  <button
                    type="button"
                    onClick={() => onSelectMusicTrack(track.id)}
                    className={`min-h-[34px] px-2.5 text-xs font-medium whitespace-nowrap ${
                      isSelected ? 'text-amber-200 font-semibold' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {ne ? track.titleNe : track.titleEn}
                  </button>
                  <button
                    type="button"
                    onClick={() => onPreviewTrack(isPreviewing ? null : track.id)}
                    aria-label={isPreviewing ? 'Stop preview' : `Preview ${track.titleEn}`}
                    className={`flex min-h-[34px] w-8 items-center justify-center border-l border-slate-800/80 transition-colors ${
                      isPreviewing
                        ? 'bg-teal-500/25 text-teal-300'
                        : 'text-slate-400 hover:bg-slate-800 hover:text-white'
                    }`}
                  >
                    {isPreviewing ? (
                      <Square className="h-3 w-3 fill-current" />
                    ) : (
                      <Play className="h-3 w-3 fill-current" />
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        {/* Language */}
        <div className="flex items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <Languages className="h-5 w-5 text-amber-400" />
            <div>
              <div className="text-sm font-medium text-white">
                {ne ? 'भाषा छनौट' : 'App Language'}
              </div>
              <div className="text-xs text-slate-400">
                {ne ? 'नेपाली वा English' : 'Switch between Nepali and English'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1 rounded-xl bg-slate-950 p-1 ring-1 ring-slate-800">
            <button
              type="button"
              onClick={() => onChangeLanguage('ne')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-medium whitespace-nowrap ${
                language === 'ne' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
              }`}
            >
              नेपाली
            </button>
            <button
              type="button"
              onClick={() => onChangeLanguage('en')}
              className={`min-h-[36px] rounded-lg px-3 text-xs font-medium whitespace-nowrap ${
                language === 'en' ? 'bg-amber-500 text-slate-950 font-semibold' : 'text-slate-300'
              }`}
            >
              English
            </button>
          </div>
        </div>

        {/* Win & Loss Music Preview */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
          <div className="flex items-center gap-3">
            <Music className="h-5 w-5 text-amber-400" />
            <div>
              <div className="text-sm font-medium text-white">
                {ne ? 'जित र हारको म्युजिक सुन्नुहोस्' : 'Test Win & Loss Music'}
              </div>
              <div className="text-xs text-slate-400">
                {ne ? 'हुर्रे जित म्युजिक / रोएको स्याड म्युजिक' : 'Hurray victory fanfare & sad crying sound'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => soundFx.hurray()}
              className="min-h-[38px] rounded-xl bg-teal-500/20 px-3.5 text-xs font-semibold text-teal-300 ring-1 ring-teal-500/40 hover:bg-teal-500/30 whitespace-nowrap"
            >
              {ne ? 'हुर्रे जित' : 'Hurray Win'}
            </button>
            <button
              type="button"
              onClick={() => soundFx.sadCry()}
              className="min-h-[38px] rounded-xl bg-rose-500/20 px-3.5 text-xs font-semibold text-rose-300 ring-1 ring-rose-500/40 hover:bg-rose-500/30 whitespace-nowrap"
            >
              {ne ? 'स्याड हार' : 'Sad Loss'}
            </button>
          </div>
        </div>
      </section>

      {/* Reset Data */}
      <section className="rounded-2xl bg-slate-900 p-5 ring-1 ring-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="text-sm font-medium text-white">
              {ne ? 'स्कोर रिसेट गर्नुहोस्' : 'Reset Local Data'}
            </div>
            <div className="text-xs text-slate-400">
              {ne ? 'सबै उच्च स्कोर र इतिहास मेटाइनेछ।' : 'Clears all saved scores and match history.'}
            </div>
          </div>
          {!confirmReset ? (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-slate-800 px-4 text-xs font-medium text-rose-300 hover:bg-rose-500/20 whitespace-nowrap"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>{ne ? 'रिसेट' : 'Reset'}</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetAll();
                  setConfirmReset(false);
                  setNameInput('Himalayan Player');
                }}
                className="min-h-[40px] rounded-xl bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-500"
              >
                {ne ? 'हो, मेटाउनुहोस्' : 'Confirm Reset'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[40px] rounded-xl bg-slate-800 px-3 text-xs text-slate-200 hover:bg-slate-700"
              >
                {ne ? 'रद्द' : 'Cancel'}
              </button>
            </div>
          )}
        </div>
      </section>
    </div>
  );
};
