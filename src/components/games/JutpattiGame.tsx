import React, { useCallback, useMemo, useRef, useState } from 'react';
import { ArrowLeft, CheckCircle2, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Language } from '../../types/game';
import { type Card, createDeck, shuffleDeck } from '../../utils/cards';
import { PlayingCard } from '../PlayingCard';
import { soundFx } from '../../utils/sound';

interface JutpattiGameProps {
  totalWins: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (didWin: boolean, labelNe: string, labelEn: string) => void;
}

function countPairs(hand: Card[]): number {
  const counts = new Map<number, number>();
  for (const c of hand) counts.set(c.rank, (counts.get(c.rank) ?? 0) + 1);
  let pairs = 0;
  for (const v of counts.values()) pairs += Math.floor(v / 2);
  return pairs;
}

function isRankPaired(hand: Card[], rank: number): boolean {
  return hand.filter((c) => c.rank === rank).length >= 2;
}

export const JutpattiGame: React.FC<JutpattiGameProps> = ({
  totalWins,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const setup = () => {
    const deck = shuffleDeck(createDeck(1));
    const player = deck.splice(0, 5);
    const ai = deck.splice(0, 5);
    const discard = [deck.pop()!];
    return { deck, player, ai, discard };
  };

  const [state, setState] = useState(() => setup());
  const [phase, setPhase] = useState<'draw' | 'discard' | 'won' | 'lost'>('draw');
  const [msg, setMsg] = useState('Match all 6 cards into 3 pairs (Jut) to win!');
  const reportedRef = useRef(false);

  const playerPairs = useMemo(() => countPairs(state.player), [state.player]);
  const canDeclareJut =
    (state.player.length === 6 && playerPairs === 3) ||
    (state.player.length === 5 && playerPairs === 2);

  const resetGame = useCallback(() => {
    setState(setup());
    setPhase('draw');
    setMsg('Draw from Deck or Discard pile to form matching rank pairs.');
    reportedRef.current = false;
    soundFx.tap();
  }, []);

  const drawCard = (source: 'deck' | 'discard') => {
    if (phase !== 'draw') return;
    let deck = [...state.deck];
    let discard = [...state.discard];

    let drawn: Card;
    if (source === 'discard' && discard.length > 0) {
      drawn = discard.pop()!;
    } else {
      if (deck.length === 0) {
        const top = discard.pop()!;
        deck = shuffleDeck(discard);
        discard = [top];
      }
      drawn = deck.pop()!;
    }

    const nextPlayer = [...state.player, drawn].sort((a, b) => a.rank - b.rank);
    setState((prev) => ({ ...prev, deck, discard, player: nextPlayer }));
    setPhase('discard');
    soundFx.move();

    if (countPairs(nextPlayer) === 3) {
      setMsg('All 3 pairs complete! Tap Declare Jut to win!');
      soundFx.coin();
    } else {
      setMsg(`Drew ${drawn.label}. Discard 1 unpaired card.`);
    }
  };

  const discardAndAiTurn = (card: Card) => {
    if (phase !== 'discard') return;
    const nextPlayer = state.player.filter((c) => c.id !== card.id);
    let deck = [...state.deck];
    let discard = [...state.discard, card];
    let nextAi = [...state.ai];

    // Simple AI turn: take top discard if it pairs, else draw from deck
    const top = discard[discard.length - 1];
    const matchesAi = nextAi.some((c) => c.rank === top.rank);
    if (matchesAi) {
      nextAi.push(discard.pop()!);
    } else if (deck.length > 0) {
      nextAi.push(deck.pop()!);
    }

    if (countPairs(nextAi) === 3) {
      setState({ deck, discard, player: nextPlayer, ai: nextAi });
      setPhase('lost');
      setMsg('AI completed 3 pairs and declared Jut!');
      soundFx.gameOver();
      if (!reportedRef.current) {
        reportedRef.current = true;
        onFinish(false, 'AI ले जुट बनायो', 'AI declared Jut');
      }
      return;
    }

    // AI discards an unpaired card
    const unpairedIdx = nextAi.findIndex(
      (c) => nextAi.filter((x) => x.rank === c.rank).length === 1,
    );
    const aiDrop = nextAi.splice(unpairedIdx >= 0 ? unpairedIdx : 0, 1)[0];
    discard.push(aiDrop);

    setState({ deck, discard, player: nextPlayer, ai: nextAi });
    setPhase('draw');
    setMsg(`AI discarded ${aiDrop.label}. Your turn to draw!`);
    soundFx.tap();
  };

  const handleDeclareJut = () => {
    if (phase !== 'draw' && phase !== 'discard') return;
    const pairs = countPairs(state.player);
    const needed = state.player.length === 6 ? 3 : 2;
    if (pairs < needed) return;

    setPhase('won');
    setMsg(
      pairs === 3
        ? 'Perfect Jut! 3 pairs matched — You Win!'
        : `Declared Jut with ${pairs} matching pairs — You Win!`,
    );
    soundFx.win();
    if (!reportedRef.current) {
      reportedRef.current = true;
      onFinish(true, 'जुटपत्ति विजयी', 'Declared Jut & Won!');
    }
  };

  const topDiscard = state.discard[state.discard.length - 1];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 px-4 pb-10 pt-4">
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
          <div className="font-display text-base font-bold text-white">Jutpatti</div>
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
      <div className="flex flex-col items-center gap-5 rounded-3xl bg-[radial-gradient(circle_at_center,#126B46_0%,#0A3D29_100%)] p-5 shadow-inner ring-2 ring-amber-800/60">
        {/* AI Hand */}
        <div className="flex flex-col items-center gap-1.5">
          <div className="text-xs text-emerald-100/80">AI Opponent</div>
          <div className="flex gap-1.5">
            {state.ai.map((c) => (
              <PlayingCard
                key={c.id}
                card={c}
                size="sm"
                faceDown={phase !== 'won' && phase !== 'lost'}
              />
            ))}
          </div>
        </div>

        {/* Status */}
        <div className="text-center text-xs font-medium text-amber-200">{msg}</div>

        {/* Deck & Discard */}
        <div className="flex items-center justify-center gap-6">
          <div className="flex flex-col items-center gap-1.5">
            <PlayingCard
              faceDown
              size="lg"
              highlighted={phase === 'draw'}
              onClick={phase === 'draw' ? () => drawCard('deck') : undefined}
            />
            <span className="text-xs text-emerald-100 tabular-nums">Deck ({state.deck.length})</span>
          </div>
          <div className="flex flex-col items-center gap-1.5">
            <PlayingCard
              card={topDiscard}
              size="lg"
              highlighted={phase === 'draw' && Boolean(topDiscard)}
              onClick={phase === 'draw' ? () => drawCard('discard') : undefined}
            />
            <span className="text-xs text-emerald-100">Discard</span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex flex-wrap items-center justify-center gap-3">
          {phase === 'won' || phase === 'lost' ? (
            <button
              type="button"
              onClick={resetGame}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-amber-500 px-6 text-sm font-bold text-slate-950 hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Play Again</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleDeclareJut}
              disabled={!canDeclareJut}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-amber-500 px-6 text-sm font-bold text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Declare Jut ({playerPairs} pairs)</span>
            </button>
          )}
        </div>
      </div>

      {/* Player Hand */}
      <div>
        <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
          <span>Your Hand · Pairs glow in gold</span>
          <span>Matched pairs: {playerPairs}</span>
        </div>
        <div className="flex flex-wrap justify-center gap-2 pb-2 pt-2">
          {state.player.map((card) => (
            <PlayingCard
              key={card.id}
              card={card}
              size="md"
              isWild={isRankPaired(state.player, card.rank)}
              highlighted={phase === 'discard'}
              onClick={phase === 'discard' ? () => discardAndAiTurn(card) : undefined}
            />
          ))}
        </div>
      </div>
    </div>
  );
};
