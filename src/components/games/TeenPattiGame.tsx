import React, { useCallback, useRef, useState } from 'react';
import { ArrowLeft, Eye, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Language } from '../../types/game';
import { type Card, createDeck, evaluateTeenPattiHand, shuffleDeck } from '../../utils/cards';
import { PlayingCard } from '../PlayingCard';
import { soundFx } from '../../utils/sound';

interface TeenPattiGameProps {
  chips: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (score: number, xp: number, labelNe: string, labelEn: string, didWin: boolean, chipDelta: number) => void;
}

type Stage = 'ready' | 'playing' | 'showdown';

const BOTS = ['Aarav (AI)', 'Prakash (AI)', 'Nisha (AI)'];

export const TeenPattiGame: React.FC<TeenPattiGameProps> = ({
  chips,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const [humanCount, setHumanCount] = useState<1 | 2 | 3 | 4>(1);
  const [activeSeat, setActiveSeat] = useState(0);
  const [stage, setStage] = useState<Stage>('ready');
  const [hands, setHands] = useState<[Card, Card, Card][]>([]);
  const [folded, setFolded] = useState<boolean[]>([false, false, false, false]);
  const [seenSeats, setSeenSeats] = useState<boolean[]>([false, false, false, false]);
  const [peekOpen, setPeekOpen] = useState(false);
  const [pot, setPot] = useState(0);
  const [stake, setStake] = useState(20);
  const [myRoundSpent, setMyRoundSpent] = useState(0);
  const [winnerIdx, setWinnerIdx] = useState<number | null>(null);
  const [message, setMessage] = useState('Choose player count and deal 3 cards to begin');
  const reportedRef = useRef(false);

  const seen = seenSeats[activeSeat] ?? false;
  const seatLabel = (s: number) => (s < humanCount ? `Player ${s + 1}` : BOTS[s - 1] ?? `Bot ${s}`);

  const dealHand = useCallback((nextHumans?: 1 | 2 | 3 | 4) => {
    const hCount = nextHumans ?? humanCount;
    if (nextHumans) setHumanCount(nextHumans);
    const deck = shuffleDeck(createDeck(1));
    const dealt: [Card, Card, Card][] = [
      [deck[0], deck[1], deck[2]],
      [deck[3], deck[4], deck[5]],
      [deck[6], deck[7], deck[8]],
      [deck[9], deck[10], deck[11]],
    ];
    setHands(dealt);
    setFolded([false, false, false, false]);
    setSeenSeats([false, false, false, false]);
    setPeekOpen(false);
    setActiveSeat(0);
    setStake(20);
    setPot(80);
    setMyRoundSpent(20);
    setWinnerIdx(null);
    setStage('playing');
    setMessage(hCount > 1 ? 'Player 1 turn — See cards or play Blind!' : 'Play Blind (20) or See your cards first!');
    reportedRef.current = false;
    soundFx.tap();
  }, [humanCount]);

  const resolveShowdown = useCallback(
    (currentFolded: boolean[], totalPot: number, spent: number) => {
      let bestSeat = -1;
      let bestEval = { tier: -1, name: '', tiebreaker: -1 };
      for (let i = 0; i < 4; i++) {
        if (currentFolded[i]) continue;
        const ev = evaluateTeenPattiHand(hands[i]);
        if (ev.tier > bestEval.tier || (ev.tier === bestEval.tier && ev.tiebreaker > bestEval.tiebreaker)) {
          bestEval = ev;
          bestSeat = i;
        }
      }
      setWinnerIdx(bestSeat);
      setStage('showdown');
      const didWin = bestSeat === 0;
      const chipDelta = didWin ? totalPot - spent : -spent;
      const myEval = evaluateTeenPattiHand(hands[0]);
      setMessage(
        didWin
          ? `You won ${totalPot} chips with ${myEval.name}!`
          : `${BOTS[bestSeat - 1] ?? 'Player'} won with ${bestEval.name}`,
      );
      if (!reportedRef.current) {
        reportedRef.current = true;
        if (didWin) soundFx.win();
        else soundFx.gameOver();
        onFinish(
          Math.max(0, chips + chipDelta),
          didWin ? 55 : 18,
          myEval.name,
          `${didWin ? 'Won' : 'Lost'} · ${myEval.name}`,
          didWin,
          chipDelta,
        );
      }
    },
    [hands, chips, onFinish],
  );

  const advanceHumanSeat = (curFolded: boolean[], nextPot: number) => {
    if (humanCount === 1) return;
    setPeekOpen(false);
    for (let step = 1; step <= 4; step++) {
      const candidate = (activeSeat + step) % humanCount;
      if (!curFolded[candidate]) {
        setActiveSeat(candidate);
        setMessage(`Pass phone to Player ${candidate + 1} · Pot: ${nextPot}`);
        return;
      }
    }
  };

  const handleSeeCards = () => {
    if (stage !== 'playing') return;
    setSeenSeats((prev) => prev.map((v, i) => (i === activeSeat ? true : v)));
    setPeekOpen(true);
    setMessage(`${seatLabel(activeSeat)} hand: ${evaluateTeenPattiHand(hands[activeSeat]).name}`);
    soundFx.tap();
  };

  const handleChaal = () => {
    if (stage !== 'playing') return;
    const bet = seen ? stake * 2 : stake;
    const nextSpent = activeSeat === 0 ? myRoundSpent + bet : myRoundSpent;
    let nextPot = pot + bet;
    const nextFolded = [...folded];

    // Bots respond after last human turn
    if (activeSeat === humanCount - 1 || humanCount === 1) {
      for (let i = humanCount; i < 4; i++) {
        if (nextFolded[i]) continue;
        const ev = evaluateTeenPattiHand(hands[i]);
        if (ev.tier === 1 && ev.tiebreaker < 2500 && Math.random() < 0.4) {
          nextFolded[i] = true;
        } else {
          nextPot += stake;
        }
      }
    }

    setFolded(nextFolded);
    setPot(nextPot);
    setMyRoundSpent(nextSpent);
    setStake((s) => Math.min(80, s + 10));
    soundFx.coin();

    const aliveCount = nextFolded.filter((f) => !f).length;
    if (aliveCount <= 1) {
      resolveShowdown(nextFolded, nextPot, nextSpent);
    } else if (humanCount > 1) {
      advanceHumanSeat(nextFolded, nextPot);
    } else {
      setMessage(`Chaal placed (+${bet}). Pot is now ${nextPot} chips.`);
    }
  };

  const handlePack = () => {
    if (stage !== 'playing') return;
    const nextFolded = [...folded];
    nextFolded[activeSeat] = true;
    setFolded(nextFolded);
    const aliveCount = nextFolded.filter((f) => !f).length;
    if (aliveCount <= 1 || humanCount === 1) {
      resolveShowdown(nextFolded, pot, myRoundSpent);
    } else {
      soundFx.move();
      advanceHumanSeat(nextFolded, pot);
    }
  };

  const handleShow = () => {
    if (stage !== 'playing') return;
    resolveShowdown(folded, pot, myRoundSpent);
  };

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
          <div className="font-display text-base font-bold text-white">Teen Patti</div>
          <div className="font-mono text-[11px] text-amber-400 tabular-nums">
            Chips: {chips.toLocaleString()}
          </div>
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

      {/* Friends Player Count Mode */}
      <div className="grid grid-cols-4 gap-1 rounded-xl bg-slate-900 p-1 ring-1 ring-slate-800">
        {([1, 2, 3, 4] as const).map((cnt) => (
          <button
            key={cnt}
            type="button"
            onClick={() => dealHand(cnt)}
            className={`min-h-[38px] rounded-lg px-2 text-xs font-medium transition-colors whitespace-nowrap ${
              humanCount === cnt
                ? 'bg-amber-500 text-slate-950 font-semibold'
                : 'text-slate-300 hover:bg-slate-800'
            }`}
          >
            {cnt === 1 ? '1P vs AI' : `${cnt}P Friends`}
          </button>
        ))}
      </div>

      {/* Velvet Table */}
      <div className="flex flex-col items-center gap-5 rounded-3xl bg-[radial-gradient(circle_at_center,#145661_0%,#0B2D36_100%)] p-5 shadow-inner ring-2 ring-amber-700/50">
        {/* Other Players Row */}
        {hands.length > 0 && (
          <div className="grid w-full grid-cols-3 gap-2">
            {[0, 1, 2, 3].filter((seat) => seat !== activeSeat).map((seat) => {
              const isFold = folded[seat];
              const isWinner = winnerIdx === seat;
              return (
                <div
                  key={seat}
                  className={`flex flex-col items-center gap-1.5 rounded-xl p-2 ${
                    isWinner ? 'bg-amber-500/20 ring-1 ring-amber-400' : 'bg-slate-950/30'
                  } ${isFold ? 'opacity-45' : ''}`}
                >
                  <div className="text-[11px] font-medium text-slate-100 truncate">
                    {seatLabel(seat).replace(' (AI)', '')}
                  </div>
                  <div className="flex gap-0.5">
                    {hands[seat].map((c) => (
                      <PlayingCard
                        key={c.id}
                        card={c}
                        size="xs"
                        faceDown={stage !== 'showdown' || isFold}
                      />
                    ))}
                  </div>
                  {stage === 'showdown' && !isFold && (
                    <div className="text-[10px] font-medium text-amber-300">
                      {evaluateTeenPattiHand(hands[seat]).name}
                    </div>
                  )}
                  {isFold && <div className="text-[10px] text-rose-300">Packed</div>}
                </div>
              );
            })}
          </div>
        )}

        {/* Center Pot */}
        <div className="text-center">
          <div className="text-xs text-teal-200/80">Table Pot</div>
          <div className="font-mono text-3xl font-bold tabular-nums text-amber-400">
            {pot}
          </div>
          <div className="mt-1 text-xs font-medium text-slate-100">{message}</div>
        </div>

        {/* Active Player Cards */}
        {hands.length > 0 ? (
          <div
            className={`flex flex-col items-center gap-2 rounded-2xl p-3 ${
              winnerIdx === activeSeat ? 'bg-amber-500/20 ring-1 ring-amber-400' : ''
            }`}
          >
            <div className="text-xs font-medium text-teal-200">{seatLabel(activeSeat)} Cards</div>
            <div className="flex gap-2">
              {hands[activeSeat].map((c) => (
                <PlayingCard
                  key={c.id}
                  card={c}
                  size="lg"
                  faceDown={stage === 'playing' && (!seen || (humanCount > 1 && !peekOpen))}
                />
              ))}
            </div>
            {((seen && (humanCount === 1 || peekOpen)) || stage === 'showdown') && (
              <div className="text-xs font-semibold text-amber-300">
                {evaluateTeenPattiHand(hands[activeSeat]).name}
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={() => dealHand()}
            className="min-h-[50px] rounded-xl bg-amber-500 px-8 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            Deal Hand (Ante 20)
          </button>
        )}
      </div>

      {/* Actions */}
      {stage === 'playing' ? (
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <button
            type="button"
            onClick={handleSeeCards}
            className="inline-flex min-h-[48px] items-center justify-center gap-1.5 rounded-xl bg-slate-800 px-3 text-sm font-semibold text-slate-100 hover:bg-slate-700"
          >
            <Eye className="h-4 w-4" />
            <span>{seen && (humanCount === 1 || peekOpen) ? 'Seen' : 'See Cards'}</span>
          </button>
          <button
            type="button"
            onClick={handleChaal}
            className="min-h-[48px] rounded-xl bg-amber-500 px-3 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            {seen ? `Chaal (${stake * 2})` : `Blind (${stake})`}
          </button>
          <button
            type="button"
            onClick={handleShow}
            className="min-h-[48px] rounded-xl bg-teal-500 px-3 text-sm font-bold text-slate-950 hover:bg-teal-400"
          >
            Show
          </button>
          <button
            type="button"
            onClick={handlePack}
            className="min-h-[48px] rounded-xl bg-slate-800 px-3 text-sm font-semibold text-rose-300 hover:bg-rose-500/20"
          >
            Pack
          </button>
        </div>
      ) : stage === 'showdown' ? (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => dealHand()}
            className="inline-flex min-h-[50px] items-center gap-2 rounded-xl bg-amber-500 px-8 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            <RotateCcw className="h-4 w-4" />
            <span>Deal Next Hand</span>
          </button>
        </div>
      ) : null}

      <div className="text-center text-[11px] text-slate-400">
        Rankings: Trail &gt; Pure Sequence &gt; Sequence &gt; Color &gt; Pair &gt; High Card
      </div>
    </div>
  );
};
