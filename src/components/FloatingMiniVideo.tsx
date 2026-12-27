import React, { useRef, useState } from 'react';
import { GripHorizontal, Maximize2, Minimize2, X } from 'lucide-react';
import type { Language } from '../types/game';

export interface MiniVideoItem {
  id: string;
  title: string;
  channel: string;
  url: string;
}

interface FloatingMiniVideoProps {
  video: MiniVideoItem;
  language: Language;
  onClose: () => void;
  onExpandToTab: () => void;
}

export const FloatingMiniVideo: React.FC<FloatingMiniVideoProps> = ({
  video,
  language,
  onClose,
  onExpandToTab,
}) => {
  const ne = language === 'ne';
  const [large, setLarge] = useState(false);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const dragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(
    null,
  );

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origX: offset.x,
      origY: offset.y,
    };
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current) return;
    const dx = e.clientX - dragRef.current.startX;
    const dy = e.clientY - dragRef.current.startY;
    // Clamp softly so the mini player can't be dragged completely off-screen
    const nextX = Math.max(-window.innerWidth + 160, Math.min(40, dragRef.current.origX + dx));
    const nextY = Math.max(-window.innerHeight + 180, Math.min(20, dragRef.current.origY + dy));
    setOffset({ x: nextX, y: nextY });
  };

  const handleDragEnd = () => {
    dragRef.current = null;
  };

  return (
    <div
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
      }}
      className={`fixed bottom-[70px] right-3 z-50 flex flex-col overflow-hidden rounded-2xl bg-[#0B1220] shadow-[0_18px_48px_rgba(0,0,0,0.8)] ring-1 ring-amber-500/45 transition-[width] duration-200 md:bottom-5 md:right-5 ${
        large ? 'w-[310px] sm:w-[370px]' : 'w-[224px] sm:w-[270px]'
      }`}
    >
      {/* Draggable Header Bar */}
      <div
        onPointerDown={handleDragStart}
        onPointerMove={handleDragMove}
        onPointerUp={handleDragEnd}
        onPointerCancel={handleDragEnd}
        className="flex h-8 cursor-grab touch-none items-center justify-between gap-1.5 bg-slate-900 px-2.5 text-slate-200 active:cursor-grabbing"
      >
        <div className="flex min-w-0 items-center gap-1.5">
          <GripHorizontal className="h-3.5 w-3.5 shrink-0 text-amber-400" />
          <span className="truncate text-[11px] font-semibold text-white">{video.title}</span>
        </div>

        <div
          className="flex shrink-0 items-center gap-0.5"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            onClick={() => setLarge((v) => !v)}
            aria-label={large ? 'Shrink player' : 'Enlarge player'}
            title={ne ? (large ? 'सानो' : 'ठूलो') : large ? 'Compact' : 'Larger'}
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-300 hover:bg-slate-800 hover:text-amber-300"
          >
            {large ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            onClick={onExpandToTab}
            className="rounded-md px-1.5 py-0.5 text-[10px] font-semibold text-amber-300 hover:bg-slate-800"
          >
            {ne ? 'भिडिओ' : 'Full'}
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label={ne ? 'बन्द गर्नुहोस्' : 'Close mini player'}
            className="flex h-6 w-6 items-center justify-center rounded-md text-slate-300 hover:bg-rose-500/20 hover:text-rose-300"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live YouTube Video Embed */}
      <div className="aspect-video w-full bg-black">
        <iframe
          title={video.title}
          src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0&modestbranding=1&playsinline=1`}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen
          className="h-full w-full border-0"
        />
      </div>
    </div>
  );
};
