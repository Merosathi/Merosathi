import React from 'react';
import { Award, CheckCircle2, Lock, Trophy } from 'lucide-react';
import type { GameId, Language, PlayerStats } from '../types/game';
import { ACHIEVEMENTS, formatNum, GAMES } from '../data/games';
import { AdsterraInlineBanner } from './AdsterraAds';

interface ScoresViewProps {
  stats: PlayerStats;
  language: Language;
  onSelectGame: (gameId: GameId) => void;
}

export const ScoresView: React.FC<ScoresViewProps> = ({
  stats,
  language,
  onSelectGame,
}) => {
  const ne = language === 'ne';
  const unlockedCount = ACHIEVEMENTS.filter((a) => a.unlocked(stats)).length;

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-4 pb-24 pt-5 md:px-6 md:pb-12 md:pt-8">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          {ne ? 'अंकतालिका र उपलब्धि' : 'Scores & Achievements'}
        </h1>
        <p className="mt-1.5 text-sm text-slate-400">
          {ne
            ? 'तपाईंको सबै उच्च स्कोर र उपलब्धिहरू यही यन्त्रमा सुरक्षित रहन्छन्।'
            : 'All your personal best scores and milestones are saved on this device.'}
        </p>
      </div>

      {/* Personal Best Scores Table */}
      <section className="overflow-hidden rounded-2xl bg-slate-900 ring-1 ring-slate-800">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-white">
            <Trophy className="h-4 w-4 text-amber-400" />
            <span>{ne ? 'व्यक्तिगत उच्च स्कोर' : 'Personal Bests'}</span>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">
            {ne
              ? `जम्मा ${formatNum(stats.totalGamesPlayed, 'ne')} खेल`
              : `${stats.totalGamesPlayed} total plays`}
          </span>
        </div>

        <div className="divide-y divide-slate-800/80">
          {GAMES.map((game) => {
            const rawBest =
              game.id === 'bagh-chal'
                ? stats.baghChalWins
                : game.id === 'teen-patti'
                  ? stats.chips
                  : stats.bestScores[game.id];
            const bestLabel =
              game.id === 'call-break'
                ? (rawBest / 10).toFixed(1)
                : formatNum(rawBest, language);
            const plays = stats.playCounts[game.id];
            return (
              <div
                key={game.id}
                className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-800/40"
              >
                <div className="min-w-0">
                  <div className="font-medium text-white truncate">
                    {ne ? game.titleNe : game.titleEn}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400 tabular-nums">
                    {ne ? game.genreNe : game.genreEn}
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    {ne ? `${formatNum(plays, 'ne')} पटक खेलिएको` : `${plays} played`}
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right tabular-nums">
                    <div className="font-mono text-lg font-bold text-amber-400">
                      {bestLabel}
                    </div>
                    <div className="text-[11px] text-slate-400">
                      {ne ? game.unitNe : game.unitEn}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelectGame(game.id)}
                    className="min-h-[40px] rounded-lg bg-slate-800 px-3.5 text-xs font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap"
                  >
                    {ne ? 'खेल्नुहोस्' : 'Play'}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      <AdsterraInlineBanner language={language} />

      {/* Achievements */}
      <section className="flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2 text-base font-semibold text-white">
            <Award className="h-4 w-4 text-teal-400" />
            <span>{ne ? 'उपलब्धिहरू' : 'Achievements'}</span>
          </div>
          <span className="text-xs text-slate-400 tabular-nums">
            {ne
              ? `${formatNum(unlockedCount, 'ne')}/${formatNum(ACHIEVEMENTS.length, 'ne')} हासिल`
              : `${unlockedCount}/${ACHIEVEMENTS.length} unlocked`}
          </span>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {ACHIEVEMENTS.map((ach) => {
            const done = ach.unlocked(stats);
            return (
              <div
                key={ach.id}
                className={`flex items-start gap-3.5 rounded-2xl p-4 ring-1 ${
                  done
                    ? 'bg-slate-900 ring-teal-500/40'
                    : 'bg-slate-900/50 ring-slate-800/80 opacity-75'
                }`}
              >
                <div className="mt-0.5 shrink-0">
                  {done ? (
                    <CheckCircle2 className="h-5 w-5 text-teal-400" />
                  ) : (
                    <Lock className="h-5 w-5 text-slate-500" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="font-medium text-white">
                    {ne ? ach.titleNe : ach.titleEn}
                  </div>
                  <div className="mt-0.5 text-xs text-slate-400">
                    {ne ? ach.descNe : ach.descEn}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Recent History */}
      {stats.recentScores.length > 0 && (
        <section className="overflow-hidden rounded-2xl bg-slate-900 ring-1 ring-slate-800">
          <div className="border-b border-slate-800 px-5 py-3.5 text-sm font-semibold text-white">
            {ne ? 'हालैका खेलहरू' : 'Recent Matches'}
          </div>
          <div className="divide-y divide-slate-800/70">
            {stats.recentScores.slice(0, 8).map((rec) => {
              const game = GAMES.find((g) => g.id === rec.gameId);
              return (
                <div key={rec.id} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <div className="min-w-0">
                    <div className="font-medium text-slate-100 truncate">
                      {game ? (ne ? game.titleNe : game.titleEn) : rec.gameId}
                    </div>
                    <div className="text-xs text-slate-400 truncate">
                      {ne ? rec.labelNe : rec.labelEn}
                    </div>
                  </div>
                  <span className="font-mono text-sm font-semibold tabular-nums text-amber-400 shrink-0">
                    {rec.gameId === 'bagh-chal' ||
                    rec.gameId === 'ludo' ||
                    rec.gameId === 'marriage' ||
                    rec.gameId === 'satra' ||
                    rec.gameId === 'jutpatti'
                      ? ne
                        ? rec.labelNe
                        : rec.labelEn
                      : rec.gameId === 'call-break'
                        ? (rec.score / 10).toFixed(1)
                        : formatNum(rec.score, language)}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
};
