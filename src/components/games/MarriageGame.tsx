import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Language } from '../../types/game';
import { type Card, createDeck, shuffleDeck, sortCards } from '../../utils/cards';
import { PlayingCard } from '../PlayingCard';
import { soundFx } from '../../utils/sound';

interface MarriageGameProps {
  totalWins: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (didWin: boolean, labelNe: string, labelEn: string) => void;
}

function isWildCard(card: Card, maalRank: number): boolean {
  return card.rank === maalRank;
}

function isValidMeld(cards: Card[], maalRank: number): boolean {
  if (cards.length !== 3) return false;
  const wilds = cards.filter((c) => isWildCard(c, maalRank)).length;
  const normals = cards.filter((c) => !isWildCard(c, maalRank));
  if (normals.length <= 1) return true;

  // Trial / Set (same rank)
  if (normals.every((c) => c.rank === normals[0].rank)) return true;

  // Sequence (same suit, ranks span <= 2)
  const sameSuit = normals.every((c) => c.suit === normals[0].suit);
  if (sameSuit) {
    const ranks = normals.map((c) => c.rank).sort((a, b) => a - b);
    const hasDup = ranks.some((r, idx) => idx > 0 && r === ranks[idx - 1]);
    if (!hasDup) {
      if (ranks[ranks.length - 1] - ranks[0] <= 2) return true;
      // Handle A-2-3 wrap
      const lowRanks = ranks.map((r) => (r === 14 ? 1 : r)).sort((a, b) => a - b);
      if (lowRanks[lowRanks.length - 1] - lowRanks[0] <= 2) return true;
    }
  }
  return wilds >= 2;
}

// Check if 9 cards can be partitioned into 3 valid 3-card melds
function checkMarriageWin(hand: Card[], maalRank: number): boolean {
  if (hand.length !== 9) return false;
  const backtrack = (rem: Card[]): boolean => {
    if (rem.length === 0) return true;
    const first = rem[0];
    for (let i = 1; i < rem.length; i++) {
      for (let j = i + 1; j < rem.length; j++) {
        const triad = [first, rem[i], rem[j]];
        if (isValidMeld(triad, maalRank)) {
          const rest = rem.filter((_, idx) => idx !== 0 && idx !== i && idx !== j);
          if (backtrack(rest)) return true;
        }
      }
    }
    return false;
  };
  return backtrack(hand);
}

export const MarriageGame: React.FC<MarriageGameProps> = ({
  totalWins,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const initRound = () => {
    const deck = shuffleDeck(createDeck(2));
    const maal = deck.pop()!;
    const hand = sortCards(deck.splice(0, 9));
    const discard = [deck.pop()!];
    return { deck, maal, hand, discard };
  };

  const [state, setState] = useState(() => initRound());
  const [phase, setPhase] = useState<'draw' | 'discard' | 'won'>('draw');
  const [msg, setMsg] = useState('Draw from Deck or Discard pile to form 3 sets/runs');
  const reportedRef = useRef(false);

  const canShow = useMemo(
    () => state.hand.length === 9 && checkMarriageWin(state.hand, state.maal.rank),
    [state.hand, state.maal.rank],
  );

  const resetGame = useCallback(() => {
    setState(initRound());
    setPhase('draw');
    setMsg('Draw from Deck or Discard pile to form 3 sets/runs');
    reportedRef.current = false;
    soundFx.tap();
  }, []);

  const drawFromDeck = () => {
    if (phase !== 'draw') return;
    let deck = [...state.deck];
    if (deck.length === 0) {
      const top = state.discard[state.discard.length - 1];
      deck = shuffleDeck(state.discard.slice(0, -1));
      setState((prev) => ({ ...prev, deck, discard: [top] }));
    }
    const drawn = deck.pop()!;
    setState((prev) => ({
      ...prev,
      deck,
      hand: sortCards([...prev.hand, drawn]),
    }));
    setPhase('discard');
    setMsg(`Drew ${drawn.label}. Tap any card to discard.`);
    soundFx.move();
  };

  const drawFromDiscard = () => {
    if (phase !== 'draw' || state.discard.length === 0) return;
    const discard = [...state.discard];
    const drawn = discard.pop()!;
    setState((prev) => ({
      ...prev,
      discard,
      hand: sortCards([...prev.hand, drawn]),
    }));
    setPhase('discard');
    setMsg(`Picked ${drawn.label}. Tap any card to discard.`);
    soundFx.move();
  };

  const discardCard = (card: Card) => {
    if (phase !== 'discard') return;
    const nextHand = state.hand.filter((c) => c.id !== card.id);
    setState((prev) => ({
      ...prev,
      hand: sortCards(nextHand),
      discard: [...prev.discard, card],
    }));
    if (checkMarriageWin(nextHand, state.maal.rank)) {
      setMsg('3 valid sets/runs ready! Tap Show Marriage to win.');
      soundFx.coin();
    } else {
      setMsg('Discarded. Draw your next card.');
      soundFx.tap();
    }
    setPhase('draw');
  };

  const handleDeclareShow = () => {
    if (!canShow || phase === 'won') return;
    setPhase('won');
    setMsg('Marriage Declared! You completed 3 valid sets/sequences.');
    soundFx.win();
    if (!reportedRef.current) {
      reportedRef.current = true;
      onFinish(true, 'म्यारिज विजयी', 'Won Marriage!');
    }
  };

  const topDiscard = state.discard[state.discard.length - 1];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-4 px-4 pb-10 pt-4">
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
          <div className="font-display text-base font-bold text-white">Marriage (Maal Rummy)</div>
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
      <div className="flex flex-col items-center gap-5 rounded-3xl bg-[radial-gradient(circle_at_center,#145661_0%,#0B2D36_100%)] p-6 shadow-inner ring-2 ring-amber-700/50">
        <div className="text-center text-xs font-medium text-amber-200">{msg}</div>

        <div className="flex items-center justify-center gap-6">
          {/* Deck */}
          <div className="flex flex-col items-center gap-1.5">
            <PlayingCard
              faceDown
              size="lg"
              highlighted={phase === 'draw'}
              onClick={phase === 'draw' ? drawFromDeck : undefined}
            />
            <span className="text-xs text-slate-200 tabular-nums">Deck ({state.deck.length})</span>
          </div>

          {/* Maal Wildcard */}
          <div className="flex flex-col items-center gap-1.5">
            <PlayingCard card={state.maal} size="lg" isWild />
            <span className="text-xs font-semibold text-amber-300">
              Maal ({state.maal.label} = Wild)
            </span>
          </div>

          {/* Discard */}
          <div className="flex flex-col items-center gap-1.5">
            <PlayingCard
              card={topDiscard}
              size="lg"
              highlighted={phase === 'draw' && Boolean(topDiscard)}
              onClick={phase === 'draw' ? drawFromDiscard : undefined}
            />
            <span className="text-xs text-slate-200">Discard</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={handleDeclareShow}
            disabled={!canShow || phase === 'won'}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-amber-500 px-6 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <CheckCircle2 className="h-4 w-4" />
            <span>{phase === 'won' ? 'Winner!' : 'Show Marriage'}</span>
          </button>
          <button
            type="button"
            onClick={resetGame}
            className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-slate-800 px-5 text-sm font-medium text-slate-100 hover:bg-slate-700"
          >
            <RotateCcw className="h-4 w-4" />
            <span>New Deal</span>
          </button>
        </div>
      </div>

      {/* Player Hand */}
      <div>
        <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
          <span>Your Hand ({state.hand.length} cards) · Form 3 sequences or sets</span>
          <span>Gold border = Maal wildcard</span>
        </div>
        <div className="flex flex-wrap justify-center gap-2 pb-2 pt-2">
          {state.hand.map((card) => (
            <PlayingCard
              key={card.id}
              card={card}
              size="md"
              isWild={isWildCard(card, state.maal.rank)}
              highlighted={phase === 'discard'}
              onClick={phase === 'discard' ? () => discardCard(card) : undefined}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
