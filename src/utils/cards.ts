export type Suit = 'S' | 'H' | 'D' | 'C';

export interface Card {
  id: string;
  suit: Suit;
  rank: number; // 2..14 (11=J, 12=Q, 13=K, 14=A)
  label: string;
  deckIndex?: number;
}

export const SUITS: Suit[] = ['S', 'H', 'D', 'C'];

export const SUIT_SYMBOL: Record<Suit, string> = {
  S: '♠',
  H: '♥',
  D: '♦',
  C: '♣',
};

export const SUIT_COLOR: Record<Suit, 'black' | 'red'> = {
  S: 'black',
  C: 'black',
  H: 'red',
  D: 'red',
};

export function rankLabel(rank: number): string {
  if (rank === 14) return 'A';
  if (rank === 13) return 'K';
  if (rank === 12) return 'Q';
  if (rank === 11) return 'J';
  return String(rank);
}

export function createDeck(numDecks = 1): Card[] {
  const deck: Card[] = [];
  for (let d = 0; d < numDecks; d++) {
    for (const suit of SUITS) {
      for (let rank = 2; rank <= 14; rank++) {
        deck.push({
          id: `${d}-${suit}-${rank}`,
          suit,
          rank,
          label: rankLabel(rank),
          deckIndex: d,
        });
      }
    }
  }
  return deck;
}

export function shuffleDeck(deck: Card[]): Card[] {
  const arr = [...deck];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function sortCards(cards: Card[]): Card[] {
  const suitOrder: Record<Suit, number> = { S: 0, H: 1, C: 2, D: 3 };
  return [...cards].sort((a, b) => {
    if (suitOrder[a.suit] !== suitOrder[b.suit]) {
      return suitOrder[a.suit] - suitOrder[b.suit];
    }
    return a.rank - b.rank;
  });
}

export function evaluateTeenPattiHand(cards: [Card, Card, Card]): {
  tier: number;
  name: string;
  tiebreaker: number;
} {
  const sorted = [...cards].sort((a, b) => b.rank - a.rank);
  const ranks = sorted.map((c) => c.rank);
  const suits = sorted.map((c) => c.suit);
  const isFlush = suits[0] === suits[1] && suits[1] === suits[2];

  // Check sequence (including A-2-3 special)
  const isRegularSeq = ranks[0] === ranks[1] + 1 && ranks[1] === ranks[2] + 1;
  const isA23 = ranks[0] === 14 && ranks[1] === 3 && ranks[2] === 2;
  const isSeq = isRegularSeq || isA23;
  const seqHigh = isA23 ? 13.5 : ranks[0];

  const baseTie = ranks[0] * 225 + ranks[1] * 15 + ranks[2];

  // Trail (Three of a kind)
  if (ranks[0] === ranks[1] && ranks[1] === ranks[2]) {
    return { tier: 6, name: 'Trail (Trio)', tiebreaker: ranks[0] };
  }
  // Pure Sequence (Straight Flush)
  if (isSeq && isFlush) {
    return { tier: 5, name: 'Pure Sequence', tiebreaker: seqHigh };
  }
  // Sequence (Straight)
  if (isSeq) {
    return { tier: 4, name: 'Sequence', tiebreaker: seqHigh };
  }
  // Color (Flush)
  if (isFlush) {
    return { tier: 3, name: 'Color', tiebreaker: baseTie };
  }
  // Pair
  if (ranks[0] === ranks[1] || ranks[1] === ranks[2]) {
    const pairRank = ranks[0] === ranks[1] ? ranks[0] : ranks[1];
    const kicker = ranks[0] === ranks[1] ? ranks[2] : ranks[0];
    return { tier: 2, name: 'Pair', tiebreaker: pairRank * 20 + kicker };
  }
  // High Card
  return { tier: 1, name: 'High Card', tiebreaker: baseTie };
}

export function cardPointsSatra(card: Card): number {
  if (card.rank === 14) return 1; // Ace counts as 1 (or 11 when smart)
  if (card.rank >= 11) return 10; // J, Q, K count as 10
  return card.rank;
}
