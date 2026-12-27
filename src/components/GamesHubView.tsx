import React, { useMemo, useState } from 'react';
import { Gamepad2, Play } from 'lucide-react';
import type { GameCategory, GameId, GameMeta, Language, PlayerStats } from '../types/game';
import { formatNum, GAMES, HERO_BANNER_IMAGE } from '../data/games';
import { getPlayerLevel } from '../utils/storage';
import { AdsterraInlineBanner } from './AdsterraAds';

interface GamesHubViewProps {
  stats: PlayerStats;
  language: Language;
  onSelectGame: (gameId: GameId) => void;
}

const SatraArtwork: React.FC = () => (
  <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_center,#174C59_0%,#0B1F2B_100%)] p-6">
    <div className="relative flex items-center justify-center">
      <div className="flex h-28 w-20 -rotate-12 flex-col justify-between rounded-xl bg-[#FAF8F4] p-2.5 text-slate-900 shadow-2xl ring-1 ring-slate-300">
        <div className="font-mono text-base font-bold leading-none">
          10
          <div className="text-sm">♠</div>
        </div>
        <div className="self-center text-3xl">♠</div>
        <div className="self-end font-mono text-xs font-bold">10</div>
      </div>
      <div className="z-10 -ml-6 flex h-32 w-[90px] rotate-6 flex-col justify-between rounded-xl bg-[#FAF8F4] p-2.5 text-rose-600 shadow-2xl ring-2 ring-amber-400">
        <div className="font-mono text-base font-bold leading-none">
          7
          <div className="text-sm">♥</div>
        </div>
        <div className="self-center font-mono text-3xl font-bold text-slate-900">17</div>
        <div className="self-end font-mono text-xs font-bold">7 ♥</div>
      </div>
    </div>
  </div>
);

const JutpattiArtwork: React.FC = () => (
  <div className="flex h-full w-full items-center justify-center bg-[radial-gradient(circle_at_center,#135C41_0%,#0A291F_100%)] p-6">
    <div className="relative flex items-center justify-center gap-2">
      <div className="flex -rotate-6 items-center">
        <div className="flex h-28 w-20 flex-col justify-between rounded-xl bg-[#FAF8F4] p-2 text-rose-600 shadow-xl ring-1 ring-amber-400">
          <div className="font-mono text-sm font-bold leading-none">Q♥</div>
          <div className="self-center text-3xl">♥</div>
          <div className="self-end text-xs font-bold">Q</div>
        </div>
        <div className="-ml-10 flex h-28 w-20 rotate-6 flex-col justify-between rounded-xl bg-[#FAF8F4] p-2 text-slate-900 shadow-xl ring-2 ring-amber-400">
          <div className="font-mono text-sm font-bold leading-none">Q♠</div>
          <div className="self-center text-3xl">♠</div>
          <div className="self-end text-xs font-bold">Q</div>
        </div>
      </div>
      <div className="flex rotate-6 items-center">
        <div className="flex h-24 w-[68px] flex-col justify-between rounded-xl bg-[#FAF8F4] p-2 text-rose-600 shadow-xl ring-1 ring-teal-300">
          <div className="font-mono text-xs font-bold leading-none">A♦</div>
          <div className="self-center text-2xl">♦</div>
          <div className="self-end text-[10px] font-bold">A</div>
        </div>
        <div className="-ml-9 flex h-24 w-[68px] rotate-6 flex-col justify-between rounded-xl bg-[#FAF8F4] p-2 text-slate-900 shadow-xl ring-2 ring-teal-300">
          <div className="font-mono text-xs font-bold leading-none">A♣</div>
          <div className="self-center text-2xl">♣</div>
          <div className="self-end text-[10px] font-bold">A</div>
        </div>
      </div>
    </div>
  </div>
);

const GameArt: React.FC<{ game: GameMeta; ne: boolean }> = ({ game, ne }) => {
  const [failed, setFailed] = useState(false);

  if (game.id === 'satra') return <SatraArtwork />;
  if (game.id === 'jutpatti') return <JutpattiArtwork />;

  if (!game.image || failed) {
    return (
      <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 p-4 text-center">
        <Gamepad2 className="h-9 w-9 text-amber-400/80" />
        <span className="mt-2 text-sm font-medium text-slate-300">
          {ne ? game.titleNe : game.titleEn}
        </span>
      </div>
    );
  }

  return (
    <img
      src={game.image}
      alt={ne ? game.titleNe : game.titleEn}
      referrerPolicy="no-referrer"
      onError={() => setFailed(true)}
      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
    />
  );
};

export const GamesHubView: React.FC<GamesHubViewProps> = ({
  stats,
  language,
  onSelectGame,
}) => {
  const ne = language === 'ne';
  const [heroFailed, setHeroFailed] = useState(false);
  const [category, setCategory] = useState<GameCategory>('all');
  const { level, progress } = getPlayerLevel(stats.xp);

  const filteredGames = useMemo(
    () => (category === 'all' ? GAMES : GAMES.filter((g) => g.category === category)),
    [category],
  );

  const tabs: Array<{ id: GameCategory; labelEn: string; labelNe: string }> = [
    { id: 'all', labelEn: 'All Games', labelNe: 'सबै खेल' },
    { id: 'traditional', labelEn: 'Traditional & Board', labelNe: 'परम्परागत बोर्ड' },
    { id: 'cards', labelEn: 'Card Games', labelNe: 'तासका खेल' },
    { id: 'adventure', labelEn: 'Arcade & Racing', labelNe: 'आर्केड र रेसिङ' },
    { id: 'brain', labelEn: 'Brain & IQ', labelNe: 'बुद्धि र IQ' },
  ];

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-7 px-4 pb-24 pt-5 md:px-6 md:pb-12 md:pt-8">
      {/* Hero Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-slate-900 ring-1 ring-slate-800">
        <div className="relative min-h-[250px] sm:min-h-[290px] md:min-h-[320px]">
          {!heroFailed ? (
            <img
              src={HERO_BANNER_IMAGE}
              alt="Mero Sathi Nepali Games, AI Language Tutor & Calendar"
              referrerPolicy="no-referrer"
              onError={() => setHeroFailed(true)}
              className="absolute inset-0 h-full w-full object-cover object-center"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#0F2442] via-[#1B2E4E] to-[#3B2A26]" />
          )}

          <div className="absolute inset-0 bg-gradient-to-r from-[#070E1A]/95 via-[#070E1A]/75 to-[#070E1A]/20" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#070E1A]/85 via-transparent to-transparent" />

          <div className="relative z-10 flex min-h-[250px] max-w-xl flex-col justify-end p-6 sm:min-h-[290px] sm:p-8 md:min-h-[320px] md:p-10">
            <div className="text-xs font-medium text-amber-400">
              {ne ? 'नेपाली तथा क्लासिक गेमिङ हब' : 'Nepali & Classic Mobile Arcade'}
            </div>
            <h1 className="mt-2 font-display text-3xl font-bold leading-tight tracking-tight text-white [text-wrap:balance] sm:text-4xl md:text-[2.6rem]">
              {ne
                ? 'स्वास्तिका पियानो, काठमाडौं राइडदेखि बाघ-चाल र ताससम्म'
                : 'Swastika Piano, Kathmandu Ride, Bagh-Chal & Cards'}
            </h1>
            <p className="mt-3 max-w-md text-sm leading-relaxed text-slate-200 sm:text-[15px]">
              {ne
                ? `सबै ${formatNum(GAMES.length, 'ne')} खेल एउटै ठाउँमा: स्वास्तिका पियानो, काठमाडौं मोटरसाइकल राइड, हिमाल रोयाल, मिठाई म्याच, बाघ-चाल, डण्डी बियो, लुडो, कार रेसिङ, आइक्यु टेस्ट र ५ तासका खेलहरू।`
                : `All ${GAMES.length} games in one tab: Swastika Piano, Kathmandu Bike Rush, Himal Royale, Mithai Match, Bagh-Chal, Dandi Biyo, Ludo, Everest Climb, Car Racing, IQ Test & 5 card games.`}
            </p>
            <div className="mt-6 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onSelectGame('swastika-piano')}
                className="inline-flex min-h-[48px] items-center gap-2 rounded-xl bg-amber-500 px-6 text-sm font-semibold text-slate-950 transition-transform active:scale-[0.98] hover:bg-amber-400 whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 fill-current" />
                <span>{ne ? 'स्वास्तिका पियानो बजाउनुहोस्' : 'Open Swastika Piano'}</span>
              </button>
              <button
                type="button"
                onClick={() => onSelectGame('kathmandu-ride')}
                className="inline-flex min-h-[48px] items-center px-2 text-sm font-medium text-amber-300 underline-offset-4 hover:text-amber-200 hover:underline whitespace-nowrap shrink-0"
              >
                {ne ? 'काठमाडौं राइड खेल्नुहोस्' : 'Play Kathmandu Ride'}
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* Player Summary Strip */}
      <section className="grid grid-cols-3 gap-4 border-y border-slate-800/90 py-4 md:gap-8">
        <div>
          <div className="text-xs text-slate-400">{ne ? 'तपाईंको स्तर' : 'Player Level'}</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-white sm:text-2xl">
            {ne ? `स्तर ${formatNum(level, 'ne')}` : `Lvl ${level}`}
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-amber-500 transition-all duration-300"
              style={{ width: `${Math.max(6, progress)}%` }}
            />
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-400">{ne ? 'खेलेका खेल' : 'Matches Played'}</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-white sm:text-2xl">
            {formatNum(stats.totalGamesPlayed, language)}
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            {formatNum(stats.xp, language)} XP
          </div>
        </div>
        <div>
          <div className="text-xs text-slate-400">{ne ? 'कार्ड चिप्स' : 'Card Chips'}</div>
          <div className="mt-1 font-mono text-xl font-bold tabular-nums text-teal-400 sm:text-2xl">
            {formatNum(stats.chips, language)}
          </div>
          <div className="mt-1 text-xs text-slate-400 tabular-nums">
            {ne ? `${formatNum(stats.streakDays, 'ne')} दिन लगातार` : `${stats.streakDays}d streak`}
          </div>
        </div>
      </section>

      <AdsterraInlineBanner language={language} />

      {/* Interactive Filter Tabs + Grid */}
      <section className="flex flex-col gap-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {ne ? 'खेलहरू छान्नुहोस्' : 'Game Library'}
          </h2>
          <div className="flex items-center gap-1 overflow-x-auto rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setCategory(tab.id)}
                className={`min-h-[38px] rounded-lg px-3.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  category === tab.id
                    ? 'bg-amber-500 text-slate-950 font-semibold'
                    : 'text-slate-300 hover:bg-slate-800 hover:text-white'
                }`}
              >
                {ne ? tab.labelNe : tab.labelEn}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {filteredGames.map((game, idx) => {
            const best =
              game.id === 'bagh-chal'
                ? stats.baghChalWins
                : game.id === 'teen-patti'
                  ? stats.chips
                  : stats.bestScores[game.id];
            return (
              <React.Fragment key={game.id}>
                <article
                  onClick={() => onSelectGame(game.id)}
                  className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl bg-slate-900 ring-1 ring-slate-800 transition-colors hover:bg-slate-800/80 hover:ring-slate-700"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-950">
                    <GameArt game={game} ne={ne} />
                  </div>

                  <div className="flex flex-1 flex-col gap-2 p-4">
                    <div className="flex items-center gap-2 text-xs text-slate-400">
                      <span>{ne ? game.genreNe : game.genreEn}</span>
                      <span aria-hidden="true">·</span>
                      <span>{ne ? game.playersNe : game.playersEn}</span>
                    </div>

                    <div className="flex items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-white leading-snug">
                        {ne ? game.titleNe : game.titleEn}
                      </h3>
                      <span className="font-mono text-xs font-medium tabular-nums text-amber-400 shrink-0">
                        {game.id === 'call-break'
                          ? (best / 10).toFixed(1)
                          : formatNum(best, language)}{' '}
                        {ne ? game.unitNe : game.unitEn}
                      </span>
                    </div>

                    <p className="text-xs leading-relaxed text-slate-300">
                      {ne ? game.shortDescNe : game.shortDescEn}
                    </p>

                    <div className="mt-auto flex items-center justify-end pt-2">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectGame(game.id);
                        }}
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-500 px-4 text-xs font-semibold text-slate-950 transition-transform active:scale-[0.97] hover:bg-amber-400 whitespace-nowrap shrink-0"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        <span>{ne ? 'खेल्नुहोस्' : 'Play'}</span>
                      </button>
                    </div>
                  </div>
                </article>
                {(idx === 5 || idx === 11) && idx < filteredGames.length - 1 && (
                  <div className="col-span-full py-1">
                    <AdsterraInlineBanner language={language} />
                  </div>
                )}
              </React.Fragment>
            );
          })}
        </div>
      </section>
    </div>
  );
};
