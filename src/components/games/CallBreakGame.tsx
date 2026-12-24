import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import type { Language } from '../../types/game';
import { type Card, createDeck, shuffleDeck, sortCards } from '../../utils/cards';
import { PlayingCard } from '../PlayingCard';
import { soundFx } from '../../utils/sound';

interface CallBreakGameProps {
  bestScore: number;
  language: Language;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onBack: () => void;
  onFinish: (score: number, xp: number, labelNe: string, labelEn: string) => void;
}

type Stage = 'bid' | 'play' | 'trick_end' | 'round_end' | 'match_end';

const PLAYER_NAMES = ['You', 'Bikash (AI)', 'Sita (AI)', 'Rajan (AI)'];
const TOTAL_ROUNDS = 3;

function cardBeats(challenger: Card, currentWin: Card, leadSuit: string): boolean {
  const cTrump = challenger.suit === 'S';
  const wTrump = currentWin.suit === 'S';
  if (cTrump && !wTrump) return true;
  if (!cTrump && wTrump) return false;
  if (challenger.suit === currentWin.suit) return challenger.rank > currentWin.rank;
  if (challenger.suit === leadSuit && currentWin.suit !== leadSuit && !wTrump) return true;
  return false;
}

function getWinningSeat(trick: Array<{ seat: number; card: Card }>): number {
  const leadSuit = trick[0].card.suit;
  let win = trick[0];
  for (let i = 1; i < trick.length; i++) {
    if (cardBeats(trick[i].card, win.card, leadSuit)) win = trick[i];
  }
  return win.seat;
}

function getPlayableCards(hand: Card[], trick: Array<{ seat: number; card: Card }>): Set<string> {
  if (trick.length === 0) return new Set(hand.map((c) => c.id));
  const leadSuit = trick[0].card.suit;
  const currentWin = trick.reduce((w, cur) =>
    cardBeats(cur.card, w.card, leadSuit) ? cur : w,
  ).card;

  const sameSuit = hand.filter((c) => c.suit === leadSuit);
  if (sameSuit.length > 0) {
    const higher = sameSuit.filter((c) => cardBeats(c, currentWin, leadSuit));
    return new Set((higher.length > 0 ? higher : sameSuit).map((c) => c.id));
  }

  const spades = hand.filter((c) => c.suit === 'S');
  if (spades.length > 0) {
    const higherSpades = spades.filter((c) => cardBeats(c, currentWin, leadSuit));
    return new Set((higherSpades.length > 0 ? higherSpades : spades).map((c) => c.id));
  }

  return new Set(hand.map((c) => c.id));
}

function estimateBid(hand: Card[]): number {
  let est = 0;
  for (const c of hand) {
    if (c.suit === 'S' && c.rank >= 11) est += 1;
    else if (c.suit === 'S' && c.rank >= 8) est += 0.45;
    else if (c.rank === 14) est += 0.85;
    else if (c.rank === 13) est += 0.45;
  }
  return Math.max(1, Math.min(7, Math.round(est)));
}

export const CallBreakGame: React.FC<CallBreakGameProps> = ({
  bestScore,
  soundEnabled,
  onToggleSound,
  onBack,
  onFinish,
}) => {
  const [humanCount, setHumanCount] = useState<1 | 2 | 3 | 4>(1);
  const [round, setRound] = useState(1);
  const [stage, setStage] = useState<Stage>('bid');
  const [hands, setHands] = useState<Card[][]>([[], [], [], []]);
  const [bids, setBids] = useState<number[]>([0, 0, 0, 0]);
  const [tricksWon, setTricksWon] = useState<number[]>([0, 0, 0, 0]);
  const [totalScores, setTotalScores] = useState<number[]>([0, 0, 0, 0]);
  const [turn, setTurn] = useState(0);
  const [bidSeat, setBidSeat] = useState(0);
  const [revealReady, setRevealReady] = useState(true);
  const [trick, setTrick] = useState<Array<{ seat: number; card: Card }>>([]);
  const [status, setStatus] = useState('Choose your bid (tricks you expect to win)');
  const reportedRef = useRef(false);

  const seatName = (s: number) => (s < humanCount ? `Player ${s + 1}` : PLAYER_NAMES[s]);

  const dealRound = useCallback((nextRound: number, nextHumans?: 1 | 2 | 3 | 4) => {
    const hCount = nextHumans ?? humanCount;
    const deck = shuffleDeck(createDeck(1));
    const dealt: Card[][] = [
      sortCards(deck.slice(0, 13)),
      sortCards(deck.slice(13, 26)),
      sortCards(deck.slice(26, 39)),
      sortCards(deck.slice(39, 52)),
    ];
    setRound(nextRound);
    setHands(dealt);
    setBids([
      0,
      1 < hCount ? 0 : estimateBid(dealt[1]),
      2 < hCount ? 0 : estimateBid(dealt[2]),
      3 < hCount ? 0 : estimateBid(dealt[3]),
    ]);
    setTricksWon([0, 0, 0, 0]);
    setTrick([]);
    setTurn(0);
    setBidSeat(0);
    setRevealReady(hCount === 1);
    setStage('bid');
    setStatus(`Round ${nextRound}/${TOTAL_ROUNDS} — ${hCount > 1 ? 'P1' : 'Select your'} bid (Spades are trump)`);
  }, [humanCount]);

  useEffect(() => {
    dealRound(1);
  }, [dealRound]);

  const restartMatch = useCallback((nextHumans?: 1 | 2 | 3 | 4) => {
    const hCount = nextHumans ?? humanCount;
    if (nextHumans) setHumanCount(nextHumans);
    setTotalScores([0, 0, 0, 0]);
    reportedRef.current = false;
    dealRound(1, hCount);
    soundFx.tap();
  }, [dealRound, humanCount]);

  const handleSelectBid = (b: number) => {
    setBids((prev) => {
      const next = [...prev];
      next[bidSeat] = b;
      return next;
    });
    soundFx.tap();
    if (bidSeat + 1 < humanCount) {
      setBidSeat(bidSeat + 1);
      setRevealReady(false);
      setStatus(`Pass device to Player ${bidSeat + 2} to bid`);
    } else {
      setStage('play');
      setTurn(0);
      setRevealReady(humanCount === 1);
      setStatus(humanCount > 1 ? 'Pass device to Player 1 to lead' : 'Your lead — play any card to start the trick');
    }
  };

  const activeHumanSeat = stage === 'bid' ? bidSeat : turn;

  const playableIds = useMemo(() => {
    if (stage !== 'play' || turn >= humanCount) return new Set<string>();
    return getPlayableCards(hands[turn], trick);
  }, [stage, turn, hands, trick, humanCount]);

  const playCard = useCallback(
    (seat: number, card: Card) => {
      setHands((prev) =>
        prev.map((h, idx) => (idx === seat ? h.filter((c) => c.id !== card.id) : h)),
      );
      const nextTrick = [...trick, { seat, card }];
      setTrick(nextTrick);
      soundFx.move();

      if (nextTrick.length === 4) {
        const winnerSeat = getWinningSeat(nextTrick);
        setStage('trick_end');
        setStatus(`${PLAYER_NAMES[winnerSeat]} won the trick!`);
        if (winnerSeat === 0) soundFx.coin();

        window.setTimeout(() => {
          setTricksWon((prevWon) => {
            const updatedWon = [...prevWon];
            updatedWon[winnerSeat] += 1;

            // Check if round finished (all 13 tricks played)
            const totalPlayed = updatedWon.reduce((a, b) => a + b, 0);
            if (totalPlayed >= 13) {
              setTotalScores((prevScores) => {
                const nextScores = prevScores.map((s, idx) => {
                  const bid = bids[idx];
                  const won = updatedWon[idx];
                  const delta = won < bid ? -bid : bid + (won - bid) * 0.1;
                  return Math.round((s + delta) * 10) / 10;
                });

                if (round >= TOTAL_ROUNDS) {
                  setStage('match_end');
                  setStatus('Match complete!');
                  if (!reportedRef.current) {
                    reportedRef.current = true;
                    const myScore = Math.max(0, Math.round(nextScores[0] * 10) / 10);
                    const isWinner = nextScores[0] >= Math.max(...nextScores);
                    if (isWinner) soundFx.win();
                    else soundFx.gameOver();
                    onFinish(
                      Math.round(myScore * 10),
                      isWinner ? 95 : 40,
                      `स्कोर ${myScore}`,
                      `Final score ${myScore}`,
                    );
                  }
                } else {
                  setStage('round_end');
                  setStatus(`Round ${round} finished! Ready for next round.`);
                }
                return nextScores;
              });
            } else {
              setTrick([]);
              setTurn(winnerSeat);
              setStage('play');
              if (winnerSeat < humanCount && humanCount > 1) {
                setRevealReady(false);
                setStatus(`Pass device to Player ${winnerSeat + 1} to lead`);
              } else {
                setRevealReady(true);
                setStatus(
                  winnerSeat < humanCount
                    ? `${seatName(winnerSeat)} lead — play any card`
                    : `${seatName(winnerSeat)} playing...`,
                );
              }
            }
            return updatedWon;
          });
        }, 900);
      } else {
        const nextTurn = (seat + 1) % 4;
        setTurn(nextTurn);
        if (nextTurn < humanCount && humanCount > 1) {
          setRevealReady(false);
          setStatus(`Pass device to Player ${nextTurn + 1}`);
        } else {
          setRevealReady(true);
          setStatus(
            nextTurn < humanCount
              ? `${seatName(nextTurn)} turn — play a highlighted card`
              : `${seatName(nextTurn)} playing...`,
          );
        }
      }
    },
    [trick, bids, round, onFinish, humanCount],
  );

  // Automatic bot play (only seats >= humanCount)
  useEffect(() => {
    if (stage !== 'play' || turn < humanCount) return;
    const hand = hands[turn];
    if (hand.length === 0) return;

    const timer = window.setTimeout(() => {
      const validIds = getPlayableCards(hand, trick);
      const valid = hand.filter((c) => validIds.has(c.id));
      valid.sort((a, b) => a.rank - b.rank);
      // Simple smart play: if leading or trying to win, play highest non-wasted card; else lowest valid
      const choice = trick.length === 0 ? valid[valid.length - 1] : valid[0];
      playCard(turn, choice);
    }, 550);
    return () => window.clearTimeout(timer);
  }, [stage, turn, hands, trick, playCard]);

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3.5 px-4 pb-10 pt-4">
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
          <div className="font-display text-base font-bold text-white">Call Break</div>
          <div className="text-[11px] text-slate-400 tabular-nums">
            Round {round}/{TOTAL_ROUNDS} · Best {(bestScore / 10).toFixed(1)}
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
            onClick={() => restartMatch(cnt)}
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

      {/* Compact Scoreboard */}
      <div className="grid grid-cols-4 gap-2 rounded-xl bg-slate-900 p-2.5 text-center text-xs ring-1 ring-slate-800 tabular-nums">
        {PLAYER_NAMES.map((name, i) => (
          <div
            key={name}
            className={`rounded-lg p-1.5 ${
              turn === i && stage === 'play' ? 'bg-teal-500/20 ring-1 ring-teal-400/50' : ''
            }`}
          >
            <div className="truncate font-medium text-slate-200">{seatName(i).replace(' (AI)', '')}</div>
            <div className="mt-0.5 text-[11px] text-amber-400">
              {tricksWon[i]}/{bids[i] || '-'}
            </div>
            <div className="font-mono text-[11px] text-slate-400">{totalScores[i].toFixed(1)}</div>
          </div>
        ))}
      </div>

      {/* Green Felt Table */}
      <div className="relative flex min-h-[220px] flex-col items-center justify-center gap-4 rounded-2xl bg-[radial-gradient(circle_at_center,#126B46_0%,#0A3D29_100%)] p-5 shadow-inner ring-2 ring-amber-800/60">
        <div className="text-center text-xs font-medium text-emerald-100/95">{status}</div>

        {/* Trick Cards on Table */}
        {stage === 'bid' ? (
          <div className="flex flex-col items-center gap-3">
            <div className="text-sm font-semibold text-white">Select your bid (♠ Spade is Trump)</div>
            <div className="flex flex-wrap justify-center gap-2">
              {[1, 2, 3, 4, 5, 6, 7, 8].map((b) => (
                <button
                  key={b}
                  type="button"
                  onClick={() => handleSelectBid(b)}
                  className="flex h-11 w-11 items-center justify-center rounded-xl bg-amber-500 font-mono text-base font-bold text-slate-950 transition-transform active:scale-95 hover:bg-amber-400"
                >
                  {b}
                </button>
              ))}
            </div>
          </div>
        ) : stage === 'round_end' ? (
          <button
            type="button"
            onClick={() => dealRound(round + 1)}
            className="min-h-[46px] rounded-xl bg-amber-500 px-6 text-sm font-semibold text-slate-950 hover:bg-amber-400"
          >
            Start Round {round + 1}
          </button>
        ) : stage === 'match_end' ? (
          <div className="flex flex-col items-center gap-3 text-center">
            <div className="text-lg font-bold text-amber-300">
              {totalScores[0] >= Math.max(...totalScores) ? 'You Won Call Break!' : 'Match Finished'}
            </div>
            <div className="font-mono text-2xl font-bold text-white">
              Your Score: {totalScores[0].toFixed(1)}
            </div>
            <button
              type="button"
              onClick={() => restartMatch()}
              className="inline-flex min-h-[46px] items-center gap-2 rounded-xl bg-amber-500 px-6 text-sm font-semibold text-slate-950 hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Play Again</span>
            </button>
          </div>
        ) : (
          <div className="flex min-h-[96px] items-center justify-center gap-3">
            {trick.map((entry) => (
              <div key={entry.card.id} className="flex flex-col items-center gap-1 animate-tile-pop">
                <PlayingCard card={entry.card} size="md" />
                <span className="text-[10px] font-medium text-emerald-100/90">
                  {seatName(entry.seat).replace(' (AI)', '')}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Player Hand (with pass-and-play privacy curtain for 2-4 Friends) */}
      {humanCount > 1 && !revealReady && activeHumanSeat < humanCount && (stage === 'bid' || stage === 'play') ? (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-slate-900 p-6 text-center ring-1 ring-amber-500/40">
          <div className="text-sm font-semibold text-amber-300">
            Pass phone to Player {activeHumanSeat + 1}
          </div>
          <p className="text-xs text-slate-400">
            Cards are hidden so other players cannot peek.
          </p>
          <button
            type="button"
            onClick={() => {
              setRevealReady(true);
              soundFx.tap();
            }}
            className="min-h-[46px] rounded-xl bg-amber-500 px-6 text-sm font-bold text-slate-950 hover:bg-amber-400"
          >
            Tap to Show Player {activeHumanSeat + 1} Cards
          </button>
        </div>
      ) : (
        <div>
          <div className="mb-2 flex items-center justify-between text-xs text-slate-400">
            <span>
              {activeHumanSeat < humanCount ? seatName(activeHumanSeat) : 'Player 1'} Hand (
              {(hands[activeHumanSeat < humanCount ? activeHumanSeat : 0] ?? []).length} cards)
            </span>
            <span>Tap highlighted card to play</span>
          </div>
          <div className="flex gap-1.5 overflow-x-auto pb-2 pt-3">
            {(hands[activeHumanSeat < humanCount ? activeHumanSeat : 0] ?? []).map((card) => {
              const canPlay = stage === 'play' && turn < humanCount && playableIds.has(card.id);
              return (
                <PlayingCard
                  key={card.id}
                  card={card}
                  size="md"
                  highlighted={canPlay}
                  dimmed={stage === 'play' && turn < humanCount && !canPlay}
                  onClick={canPlay ? () => playCard(turn, card) : undefined}
                />
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
