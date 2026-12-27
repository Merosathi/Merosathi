import { useCallback, useEffect, useState } from 'react';
import { Calculator, Calendar, Gamepad2, Languages, PlaySquare, Trophy, User, Volume2, VolumeX } from 'lucide-react';
import type { AppTab, GameId, Language, MusicTrackChoice, MusicTrackId, PlayerStats } from './types/game';
import {
  DEFAULT_STATS,
  loadPlayerStats,
  recordGameOutcome,
  savePlayerStats,
} from './utils/storage';
import { setSoundEnabled, soundFx } from './utils/sound';
import { bgMusic, getDefaultTrackForGame } from './utils/bgMusic';
import { GameMusicBar } from './components/GameMusicBar';
import { GamesHubView } from './components/GamesHubView';
import { LanguageTutorView } from './components/LanguageTutorView';
import { VideoFeedView } from './components/VideoFeedView';
import { TekmanCalculatorView } from './components/TekmanCalculatorView';
import { CalendarView } from './components/CalendarView';
import { ScoresView } from './components/ScoresView';
import { ProfileView } from './components/ProfileView';
import { PWAInstallButton } from './components/PWAInstallButton';
import { OfflineIndicator } from './components/OfflineIndicator';
import { AdsterraNativeBanner, AdsterraTopBanner } from './components/AdsterraAds';
import { FloatingMiniVideo, type MiniVideoItem } from './components/FloatingMiniVideo';
import { SwastikaPianoGame } from './components/games/SwastikaPianoGame';
import { KathmanduRideGame } from './components/games/KathmanduRideGame';
import { HimalRoyaleGame } from './components/games/HimalRoyaleGame';
import { MithaiMatchGame } from './components/games/MithaiMatchGame';
import { BaghChalGame } from './components/games/BaghChalGame';
import { DandiBiyoGame } from './components/games/DandiBiyoGame';
import { LudoGame } from './components/games/LudoGame';
import { EverestClimbGame } from './components/games/EverestClimbGame';
import { CarRacingGame } from './components/games/CarRacingGame';
import { IqTestGame } from './components/games/IqTestGame';
import { CallBreakGame } from './components/games/CallBreakGame';
import { TeenPattiGame } from './components/games/TeenPattiGame';
import { MarriageGame } from './components/games/MarriageGame';
import { SatraGame } from './components/games/SatraGame';
import { JutpattiGame } from './components/games/JutpattiGame';

export default function App() {
  const [stats, setStats] = useState<PlayerStats>(() => loadPlayerStats());
  const [activeTab, setActiveTab] = useState<AppTab>('games');
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [previewTrack, setPreviewTrack] = useState<MusicTrackId | null>(null);
  const [miniVideo, setMiniVideo] = useState<MiniVideoItem | null>(null);

  const language: Language = stats.language;
  const ne = language === 'ne';

  const activeGameTrack: MusicTrackId | null =
    activeGame && activeGame !== 'swastika-piano'
      ? stats.musicTrack === 'auto'
        ? getDefaultTrackForGame(activeGame)
        : stats.musicTrack
      : null;

  const isGameMusicPlaying = Boolean(
    activeGame && activeGame !== 'swastika-piano' && stats.soundEnabled && stats.musicEnabled && activeGameTrack,
  );

  useEffect(() => {
    setSoundEnabled(stats.soundEnabled);
    savePlayerStats(stats);
  }, [stats]);

  // Keep background music synced with active game, preview, and audio toggles
  useEffect(() => {
    if (!stats.soundEnabled) {
      bgMusic.setTrack(null);
      return;
    }
    if (activeGame) {
      bgMusic.setTrack(stats.musicEnabled ? activeGameTrack : null);
      return;
    }
    bgMusic.setTrack(previewTrack);
  }, [activeGame, activeGameTrack, previewTrack, stats.musicEnabled, stats.soundEnabled]);

  // Stop preview when leaving Profile tab or entering a game
  useEffect(() => {
    if (activeTab !== 'profile' || activeGame) {
      setPreviewTrack(null);
    }
  }, [activeTab, activeGame]);

  // Unlock audio smoothly on first user gesture and pause when tab is backgrounded
  useEffect(() => {
    const unlock = () => bgMusic.unlock();
    const onVisibility = () => bgMusic.setVisibilityHidden(document.hidden);

    window.addEventListener('pointerdown', unlock, { passive: true });
    window.addEventListener('keydown', unlock, { passive: true });
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('keydown', unlock);
      document.removeEventListener('visibilitychange', onVisibility);
      bgMusic.stop();
    };
  }, []);

  const handleSelectGame = useCallback((gameId: GameId) => {
    soundFx.tap();
    setPreviewTrack(null);
    setActiveGame(gameId);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleBackToHub = useCallback(() => {
    soundFx.tap();
    setActiveGame(null);
  }, []);

  const handleToggleSound = useCallback(() => {
    setStats((prev) => {
      const next = !prev.soundEnabled;
      setSoundEnabled(next);
      if (next) soundFx.tap();
      return { ...prev, soundEnabled: next };
    });
  }, []);

  const handleToggleMusic = useCallback(() => {
    setStats((prev) => {
      const next = !prev.musicEnabled;
      if (next && !prev.soundEnabled) {
        setSoundEnabled(true);
        return { ...prev, soundEnabled: true, musicEnabled: true };
      }
      if (next) soundFx.tap();
      return { ...prev, musicEnabled: next };
    });
  }, []);

  const handleSelectMusicTrack = useCallback((track: MusicTrackChoice) => {
    soundFx.tap();
    setStats((prev) => ({
      ...prev,
      musicTrack: track,
      musicEnabled: true,
    }));
  }, []);

  const handlePreviewTrack = useCallback((track: MusicTrackId | null) => {
    if (track) {
      setStats((prev) => {
        if (!prev.soundEnabled) {
          setSoundEnabled(true);
          return { ...prev, soundEnabled: true };
        }
        return prev;
      });
    }
    setPreviewTrack(track);
  }, []);

  const handleChangeLanguage = useCallback((lang: Language) => {
    soundFx.tap();
    setStats((prev) => ({ ...prev, language: lang }));
  }, []);

  const handleUpdateName = useCallback((name: string) => {
    soundFx.tap();
    setStats((prev) => ({ ...prev, playerName: name }));
  }, []);

  const handleResetAll = useCallback(() => {
    soundFx.tap();
    setStats(DEFAULT_STATS);
  }, []);

  const handleFinishGame = useCallback(
    (
      gameId: GameId,
      score: number,
      xpEarned: number,
      labelNe: string,
      labelEn: string,
      didWin = false,
      chipDelta = 0,
    ) => {
      setStats((prev) =>
        recordGameOutcome(prev, gameId, score, xpEarned, labelNe, labelEn, didWin, chipDelta),
      );
    },
    [],
  );

  const navItems: Array<{
    id: AppTab;
    labelNe: string;
    labelEn: string;
    mobileNe?: string;
    mobileEn?: string;
    Icon: typeof Gamepad2;
  }> = [
    { id: 'games', labelNe: 'सबै खेल', labelEn: 'All Games', mobileNe: 'खेल', mobileEn: 'Games', Icon: Gamepad2 },
    { id: 'video', labelNe: 'भिडिओ', labelEn: 'Videos', mobileNe: 'भिडिओ', mobileEn: 'Video', Icon: PlaySquare },
    { id: 'tutor', labelNe: 'भाषा AI', labelEn: 'AI Tutor', mobileNe: 'भाषा', mobileEn: 'Tutor', Icon: Languages },
    {
      id: 'calculator',
      labelNe: 'TEKMAN',
      labelEn: 'TEKMAN',
      mobileNe: 'TEKMAN',
      mobileEn: 'Calc',
      Icon: Calculator,
    },
    { id: 'calendar', labelNe: 'क्यालेन्डर', labelEn: 'Calendar', mobileNe: 'पात्रो', mobileEn: 'Date', Icon: Calendar },
    { id: 'scores', labelNe: 'अंक', labelEn: 'Scores', mobileNe: 'अंक', mobileEn: 'Score', Icon: Trophy },
    { id: 'profile', labelNe: 'प्रोफाइल', labelEn: 'Profile', mobileNe: 'प्रोफाइल', mobileEn: 'Me', Icon: User },
  ];

  const isFullHeightGame =
    activeGame === 'himal-royale' ||
    activeGame === 'kathmandu-ride' ||
    activeGame === 'swastika-piano';

  return (
    <div
      className={
        isFullHeightGame
          ? 'flex h-[100dvh] flex-col overflow-hidden bg-[#0B1220] text-slate-100'
          : 'min-h-[100dvh] bg-[#0B1220] text-slate-100'
      }
    >
      {/* Slim In-Game Background Music Bar */}
      {activeGame && activeGameTrack && (
        <GameMusicBar
          language={language}
          activeTrackId={activeGameTrack}
          musicChoice={stats.musicTrack}
          isMusicPlaying={isGameMusicPlaying}
          soundEnabled={stats.soundEnabled}
          onToggleMusic={handleToggleMusic}
          onSelectTrack={handleSelectMusicTrack}
        />
      )}

      {/* Compact Sticky Top Bar */}
      {!activeGame && (
        <header className="sticky top-0 z-30 border-b border-slate-800/80 bg-[#0B1220]/90 pt-safe backdrop-blur-md">
          <div className="mx-auto flex h-[52px] w-full max-w-6xl items-center justify-between gap-4 px-4 md:h-16 md:px-6 lg:gap-8">
            <button
              type="button"
              onClick={() => setActiveTab('games')}
              className="font-display text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 md:text-xl"
            >
              {ne ? 'मेरो साथी' : 'Mero Sathi'}
            </button>

            <nav className="hidden items-center gap-3 text-xs font-medium md:flex lg:gap-5 lg:text-sm">
              {navItems.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      soundFx.tap();
                      setActiveTab(item.id);
                    }}
                    className={`border-b-2 py-1 transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'border-amber-500 text-white'
                        : 'border-transparent text-slate-400 hover:text-slate-100'
                    }`}
                  >
                    {ne ? item.labelNe : item.labelEn}
                  </button>
                );
              })}
            </nav>

            <div className="flex items-center gap-2 shrink-0">
              <PWAInstallButton language={language} compact />
              <button
                type="button"
                onClick={handleToggleSound}
                aria-label="Sound"
                className="flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl text-slate-200 hover:bg-slate-800 md:hidden"
              >
                {stats.soundEnabled ? (
                  <Volume2 className="h-5 w-5" />
                ) : (
                  <VolumeX className="h-5 w-5 text-slate-500" />
                )}
              </button>
              <button
                type="button"
                onClick={() => handleSelectGame('himal-royale')}
                className="hidden min-h-[40px] items-center rounded-xl bg-amber-500 px-4 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0 md:inline-flex"
              >
                {ne ? 'द्रुत खेल' : 'Quick Play'}
              </button>
            </div>
          </div>
        </header>
      )}

      {/* Clean Adsterra 320x50 Banner (hub tabs only — never inside games or Swastika Piano) */}
      {!activeGame && <AdsterraTopBanner language={language} />}

      {/* Active Game or Main View */}
      <main className={isFullHeightGame ? 'min-h-0 flex-1' : undefined}>
        {activeGame === 'swastika-piano' ? (
          <SwastikaPianoGame
            bestScore={stats.bestScores['swastika-piano']}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(score, xp, labelNe, labelEn, didWin) =>
              handleFinishGame('swastika-piano', score, xp, labelNe, labelEn, didWin)
            }
          />
        ) : activeGame === 'kathmandu-ride' ? (
          <KathmanduRideGame
            bestScore={stats.bestScores['kathmandu-ride']}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(score, xp, labelNe, labelEn, didWin) =>
              handleFinishGame('kathmandu-ride', score, xp, labelNe, labelEn, didWin)
            }
          />
        ) : activeGame === 'himal-royale' ? (
          <HimalRoyaleGame
            bestKills={stats.bestScores['himal-royale']}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(kills, xp, labelNe, labelEn, didWin) =>
              handleFinishGame('himal-royale', kills, xp, labelNe, labelEn, didWin)
            }
          />
        ) : activeGame === 'mithai-match' ? (
          <MithaiMatchGame
            bestScore={stats.bestScores['mithai-match']}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(score, xp, labelNe, labelEn, didWin) =>
              handleFinishGame('mithai-match', score, xp, labelNe, labelEn, didWin)
            }
          />
        ) : activeGame === 'bagh-chal' ? (
          <BaghChalGame
            totalWins={stats.baghChalWins}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(didWin, labelNe, labelEn) =>
              handleFinishGame('bagh-chal', didWin ? 1 : 0, didWin ? 55 : 20, labelNe, labelEn, didWin)
            }
          />
        ) : activeGame === 'dandi-biyo' ? (
          <DandiBiyoGame
            bestScore={stats.bestScores['dandi-biyo']}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(meters, xp, labelNe, labelEn) =>
              handleFinishGame('dandi-biyo', meters, xp, labelNe, labelEn)
            }
          />
        ) : activeGame === 'ludo' ? (
          <LudoGame
            totalWins={stats.bestScores.ludo}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(didWin, labelNe, labelEn) =>
              handleFinishGame('ludo', didWin ? 1 : 0, didWin ? 85 : 25, labelNe, labelEn, didWin)
            }
          />
        ) : activeGame === 'everest-climb' ? (
          <EverestClimbGame
            bestAltitude={stats.bestScores['everest-climb']}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(alt, xp, labelNe, labelEn) =>
              handleFinishGame('everest-climb', alt, xp, labelNe, labelEn)
            }
          />
        ) : activeGame === 'car-racing' ? (
          <CarRacingGame
            bestScore={stats.bestScores['car-racing']}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(score, xp, labelNe, labelEn) =>
              handleFinishGame('car-racing', score, xp, labelNe, labelEn)
            }
          />
        ) : activeGame === 'iq-test' ? (
          <IqTestGame
            bestIq={stats.bestScores['iq-test']}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(iq, xp, labelNe, labelEn) =>
              handleFinishGame('iq-test', iq, xp, labelNe, labelEn)
            }
          />
        ) : activeGame === 'call-break' ? (
          <CallBreakGame
            bestScore={stats.bestScores['call-break']}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(score, xp, labelNe, labelEn) =>
              handleFinishGame('call-break', score, xp, labelNe, labelEn)
            }
          />
        ) : activeGame === 'teen-patti' ? (
          <TeenPattiGame
            chips={stats.chips}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(score, xp, labelNe, labelEn, didWin, chipDelta) =>
              handleFinishGame('teen-patti', score, xp, labelNe, labelEn, didWin, chipDelta)
            }
          />
        ) : activeGame === 'marriage' ? (
          <MarriageGame
            totalWins={stats.bestScores.marriage}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(didWin, labelNe, labelEn) =>
              handleFinishGame('marriage', didWin ? 1 : 0, didWin ? 70 : 20, labelNe, labelEn, didWin)
            }
          />
        ) : activeGame === 'satra' ? (
          <SatraGame
            totalWins={stats.bestScores.satra}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(didWin, labelNe, labelEn) =>
              handleFinishGame('satra', didWin ? 1 : 0, didWin ? 40 : 12, labelNe, labelEn, didWin)
            }
          />
        ) : activeGame === 'jutpatti' ? (
          <JutpattiGame
            totalWins={stats.bestScores.jutpatti}
            language={language}
            soundEnabled={stats.soundEnabled}
            onToggleSound={handleToggleSound}
            onBack={handleBackToHub}
            onFinish={(didWin, labelNe, labelEn) =>
              handleFinishGame('jutpatti', didWin ? 1 : 0, didWin ? 50 : 18, labelNe, labelEn, didWin)
            }
          />
        ) : activeTab === 'games' ? (
          <GamesHubView stats={stats} language={language} onSelectGame={handleSelectGame} />
        ) : activeTab === 'video' ? (
          <VideoFeedView
            language={language}
            onPopOutMini={(video) => {
              soundFx.tap();
              setMiniVideo(video);
            }}
          />
        ) : activeTab === 'tutor' ? (
          <LanguageTutorView language={language} />
        ) : activeTab === 'calculator' ? (
          <TekmanCalculatorView language={language} />
        ) : activeTab === 'calendar' ? (
          <CalendarView stats={stats} language={language} />
        ) : activeTab === 'scores' ? (
          <ScoresView stats={stats} language={language} onSelectGame={handleSelectGame} />
        ) : (
          <ProfileView
            stats={stats}
            language={language}
            previewTrack={previewTrack}
            onUpdateName={handleUpdateName}
            onToggleSound={handleToggleSound}
            onToggleMusic={handleToggleMusic}
            onSelectMusicTrack={handleSelectMusicTrack}
            onPreviewTrack={handlePreviewTrack}
            onChangeLanguage={handleChangeLanguage}
            onResetAll={handleResetAll}
          />
        )}
      </main>

      {/* Clean Adsterra Native Banner below hub tabs (never inside games or Swastika Piano) */}
      {!activeGame && <AdsterraNativeBanner language={language} />}

      {/* Mobile Bottom Navigation */}
      {!activeGame && (
        <nav
          aria-label="Mobile navigation"
          className="fixed bottom-0 left-0 right-0 z-40 border-t border-slate-800/90 bg-[#0B1220]/95 pb-safe backdrop-blur-md md:hidden"
        >
          <div className="grid h-[60px] grid-cols-7 items-center">
            {navItems.map(({ id, labelNe, labelEn, mobileNe, mobileEn, Icon }) => {
              const isActive = activeTab === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    soundFx.tap();
                    setActiveTab(id);
                  }}
                  className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 transition-colors ${
                    isActive ? 'text-amber-400' : 'text-slate-400'
                  }`}
                >
                  <Icon className="h-[18px] w-[18px]" />
                  <span className="text-[9.5px] font-medium leading-none whitespace-nowrap">
                    {ne ? (mobileNe ?? labelNe) : (mobileEn ?? labelEn)}
                  </span>
                </button>
              );
            })}
          </div>
        </nav>
      )}
      {miniVideo && (
        <FloatingMiniVideo
          video={miniVideo}
          language={language}
          onClose={() => setMiniVideo(null)}
          onExpandToTab={() => {
            setMiniVideo(null);
            setActiveGame(null);
            setActiveTab('video');
          }}
        />
      )}
      <OfflineIndicator language={language} />
    </div>
  );
}
