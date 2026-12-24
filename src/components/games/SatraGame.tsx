import React, { useCallback, useRef, useState } from 'react';
import { ArrowLeft, Hand, Plus, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Language } from '../../types/game';
import { type Card, cardPointsSatra, createDeck, shuffleDeck } from '../../utils/cards';
import { PlayingCard } from '../PlayingCard';
import { soundFx } from '../../utils/sound';

interface SatraGameProps {
  totalWins: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (didWin: boolean, labelNe: string, labelEn: string) => void;
}

const TARGET = 17;

function bestSatraTotal(hand: Card[]): number {
  let sum = 0;
  let aces = 0;
  for (const c of hand) {
    if (c.rank === 14) {
      aces += 1;
      sum += 11;
    } else {
      sum += cardPointsSatra(c);
    }
  }
  while (sum > TARGET && aces > 0) {
    sum -= 10;
    aces -= 1;
  }
  return sum;
}

export const SatraGame: React.FC<SatraGameProps> = ({
  totalWins,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const [deck, setDeck] = useState<Card[]>([]);
  const [playerHand, setPlayerHand] = useState<Card[]>([]);
  const [aiHand, setAiHand] = useState<Card[]>([]);
  const [stage, setStage] = useState<'ready' | 'playing' | 'ended'>('ready');
  const [msg, setMsg] = useState('Reach as close to 17 as possible without busting over!');
  const [roundResult, setRoundResult] = useState<'win' | 'loss' | 'draw' | null>(null);
  const reportedRef = useRef(false);

  const playerTotal = bestSatraTotal(playerHand);
  const aiTotal = bestSatraTotal(aiHand);

  const startRound = useCallback(() => {
    const d = shuffleDeck(createDeck(1));
    const pHand = [d.pop()!, d.pop()!];
    const aHand = [d.pop()!, d.pop()!];
    setDeck(d);
    setPlayerHand(pHand);
    setAiHand(aHand);
    setRoundResult(null);
    reportedRef.current = false;
    soundFx.tap();

    if (bestSatraTotal(pHand) === TARGET) {
      setStage('ended');
      setRoundResult('win');
      setMsg('Exact Satra (17)! Instant win!');
      soundFx.win();
      reportedRef.current = true;
      onFinish(true, 'ठ्याक्कै १७ जित', 'Exact 17 win!');
    } else {
      setStage('playing');
      setMsg('Draw another card or Hold to compare with AI.');
    }
  }, [onFinish]);

  const finishRound = useCallback(
    (pHand: Card[], aHand: Card[], remainingDeck: Card[]) => {
      const pScore = bestSatraTotal(pHand);
      let nextAi = [...aHand];
      let nextDeck = [...remainingDeck];

      // AI draws until >= 14 (stops if busted or >= player when player busted)
      while (pScore <= TARGET && bestSatraTotal(nextAi) < 14 && nextDeck.length > 0) {
        nextAi.push(nextDeck.pop()!);
      }

      const aScore = bestSatraTotal(nextAi);
      setAiHand(nextAi);
      setDeck(nextDeck);
      setStage('ended');

      let res: 'win' | 'loss' | 'draw' = 'draw';
      if (pScore > TARGET) res = 'loss';
      else if (aScore > TARGET) res = 'win';
      else if (pScore > aScore) res = 'win';
      else if (pScore < aScore) res = 'loss';

      setRoundResult(res);
      if (res === 'win') {
        setMsg(
          pScore === TARGET
            ? `Exact 17! You beat AI (${aScore}).`
            : `You win! ${pScore} vs AI ${aScore > TARGET ? `${aScore} (Bust)` : aScore}.`,
        );
        soundFx.win();
      } else if (res === 'loss') {
        setMsg(
          pScore > TARGET
            ? `Busted at ${pScore}! Over 17.`
            : `AI wins (${aScore} vs ${pScore}).`,
        );
        soundFx.gameOver();
      } else {
        setMsg(`Draw! Both scored ${pScore}.`);
        soundFx.tap();
      }

      if (!reportedRef.current) {
        reportedRef.current = true;
        onFinish(
          res === 'win',
          `तपाईं ${pScore} vs AI ${aScore}`,
          `You ${pScore} vs AI ${aScore}`,
        );
      }
    },
    [onFinish],
  );

  const handleDraw = () => {
    if (stage !== 'playing' || deck.length === 0) return;
    const nextDeck = [...deck];
    const drawn = nextDeck.pop()!;
    const nextPlayer = [...playerHand, drawn];
    setDeck(nextDeck);
    setPlayerHand(nextPlayer);
    soundFx.move();

    const nextTotal = bestSatraTotal(nextPlayer);
    if (nextTotal > TARGET || nextTotal === TARGET) {
      finishRound(nextPlayer, aiHand, nextDeck);
    }
  };

  const handleHold = () => {
    if (stage !== 'playing') return;
    finishRound(playerHand, aiHand, deck);
  };

  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 px-4 pb-10 pt-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-slate-800/90 px-3.5 text-sm font-medium text-slate-100 hover:bg-slate-700 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>Back</span>
        </button>

        <div className="text-center">
          <div className="font-display text-base font-bold text-white">Satra (17)</div>
          <div className="text-[11px] text-slate-400 tabular-nums">Wins: {totalWins}</div>
        </div>

        <button
          type="button"
          onClick={onToggleSound}
          aria-label="Sound"
          className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-slate-800/90 text-slate-100 hover:bg-slate-700"
        >
          {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-400" />}
        </button>
      </div>

      {/* Table */}
      <div className="flex flex-col items-center gap-6 rounded-3xl bg-[radial-gradient(circle_at_center,#145661_0%,#0B2D36_100%)] p-6 shadow-inner ring-2 ring-amber-700/50">
        {/* AI Hand */}
        {aiHand.length > 0 && (
          <div className="flex flex-col items-center gap-2">
            <div className="text-xs font-medium text-slate-200 tabular-nums">
              AI Hand {stage === 'ended' ? `(${aiTotal})` : ''}
            </div>
            <div className="flex gap-2">
              {aiHand.map((c, idx) => (
                <PlayingCard key={c.id} card={c} size="md" faceDown={stage === 'playing' && idx === 0} />
              ))}
            </div>
          </div>
        )}

        {/* Message & Target */}
        <div className="text-center">
          <div
            className={`text-sm font-semibold ${
              roundResult === 'win'
                ? 'text-amber-300'
                : roundResult === 'loss'
                  ? 'text-rose-300'
                  : 'text-emerald-100'
            }`}
          >
            {msg}
          </div>
          <div className="mt-1 text-[11px] text-slate-300">
            Target: 17 · Face cards (J, Q, K) = 10 · Ace = 1 or 11
          </div>
        </div>

        {/* Player Hand */}
        {playerHand.length > 0 ? (
          <div className="flex flex-col items-center gap-2">
            <div className="flex gap-2">
              {playerHand.map((c) => (
                <PlayingCard key={c.id} card={c} size="lg" />
              ))}
            </div>
            <div className="font-mono text-lg font-bold tabular-nums text-amber-400">
              Your Total: {playerTotal}
            </div>
          </div>
        ) : (
          <button
            type="button"
            onClick={startRound}
            className="min-h-[50px] rounded-xl bg-amber-500 px-8 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            Deal Satra (17)
          </button>
        )}
      </div>

      {/* Controls */}
      {stage === 'playing' ? (
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={handleDraw}
            className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-amber-500 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <Plus className="h-4 w-4" />
            <span>Draw Card</span>
          </button>
          <button
            type="button"
            onClick={handleHold}
            className="inline-flex min-h-[50px] items-center justify-center gap-2 rounded-xl bg-teal-500 text-sm font-bold text-slate-950 hover:bg-teal-400"
          >
            <Hand className="h-4 w-4" />
            <span>Hold ({playerTotal})</span>
          </button>
        </div>
      ) : stage === 'ended' ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={startRound}
            className="inline-flex min-h-[50px] items-center gap-2 rounded-xl bg-amber-500 px-8 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Play Again</span>
          </button>
        </div>
      ) : null}
    </div>
  );
};
