import React from 'react';
import { type Card, SUIT_COLOR, SUIT_SYMBOL } from '../utils/cards';

interface PlayingCardProps {
  card?: Card;
  faceDown?: boolean;
  selected?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  isWild?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  onClick?: () => void;
  className?: string;
}

const SIZE_CLASSES = {
  xs: 'h-12 w-9 rounded-md text-[10px] p-1',
  sm: 'h-[68px] w-[48px] rounded-lg text-xs p-1.5',
  md: 'h-[86px] w-[60px] rounded-lg text-sm p-1.5',
  lg: 'h-[108px] w-[76px] rounded-xl text-base p-2',
};

export const PlayingCard: React.FC<PlayingCardProps> = ({
  card,
  faceDown = false,
  selected = false,
  highlighted = false,
  dimmed = false,
  isWild = false,
  size = 'md',
  onClick,
  className = '',
}) => {
  const interactive = Boolean(onClick);
  const Wrapper = interactive ? 'button' : 'div';

  if (faceDown || !card) {
    return (
      <Wrapper
        type={interactive ? 'button' : undefined}
        onClick={onClick}
        className={`relative flex shrink-0 items-center justify-center border border-amber-400/30 bg-gradient-to-br from-[#16344B] via-[#0F263A] to-[#0B1C2B] shadow-md ${SIZE_CLASSES[size]} ${className}`}
      >
        <div className="h-full w-full rounded border border-amber-400/25 bg-[repeating-linear-gradient(45deg,rgba(245,158,11,0.08)_0,rgba(245,158,11,0.08)_4px,transparent_4px,transparent_8px)]" />
      </Wrapper>
    );
  }

  const isRed = SUIT_COLOR[card.suit] === 'red';
  const symbol = SUIT_SYMBOL[card.suit];

  return (
    <Wrapper
      type={interactive ? 'button' : undefined}
      onClick={onClick}
      className={`relative flex shrink-0 select-none flex-col justify-between bg-[#FAF8F4] text-left shadow-md transition-transform duration-150 ${SIZE_CLASSES[size]} ${
        isRed ? 'text-rose-600' : 'text-slate-900'
      } ${
        selected
          ? '-translate-y-2.5 ring-2 ring-amber-400 shadow-lg shadow-amber-500/25'
          : isWild
            ? 'ring-2 ring-amber-400'
            : highlighted
              ? 'ring-2 ring-teal-400 hover:-translate-y-1.5'
              : 'ring-1 ring-slate-300/90'
      } ${dimmed ? 'opacity-45' : ''} ${
        interactive && !dimmed ? 'cursor-pointer active:scale-95' : ''
      } ${className}`}
    >
      <div className="flex flex-col leading-none">
        <span className="font-mono font-bold tracking-tight">{card.label}</span>
        <span className="text-[0.85em]">{symbol}</span>
      </div>
      <div className="flex items-center justify-center text-[1.45em] leading-none">
        {symbol}
      </div>
      <div className="flex items-end justify-end leading-none">
        {isWild ? (
          <span className="rounded bg-amber-500 px-1 text-[8px] font-bold uppercase text-slate-950">
            M
          </span>
        ) : (
          <span className="font-mono text-[0.7em] font-bold opacity-75">
            {symbol}
          </span>
        )}
      </div>
    </Wrapper>
  );
};
