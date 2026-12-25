import React, { useEffect, useRef } from 'react';

interface LudoDice3DProps {
  /** 0 = Red, 1 = Green, 2 = Yellow, 3 = Blue */
  colorIdx: 0 | 1 | 2 | 3;
  value: number;
  rolling: boolean;
  disabled?: boolean;
  onClick?: () => void;
  size?: number;
  ariaLabel?: string;
}

const DICE_PALETTES: Record<
  0 | 1 | 2 | 3,
  { faceTop: string; faceMid: string; faceDark: string; border: string; glow: string; rim: string }
> = {
  // Red
  0: {
    faceTop: '#FF5C6C',
    faceMid: '#E11D48',
    faceDark: '#881337',
    border: '#FDA4AF',
    glow: 'rgba(244,63,94,0.52)',
    rim: '#9F1239',
  },
  // Green
  1: {
    faceTop: '#34D399',
    faceMid: '#059669',
    faceDark: '#064E3B',
    border: '#A7F3D0',
    glow: 'rgba(16,185,129,0.52)',
    rim: '#065F46',
  },
  // Yellow / Gold
  2: {
    faceTop: '#FDE047',
    faceMid: '#EAB308',
    faceDark: '#854D0E',
    border: '#FEF08A',
    glow: 'rgba(234,179,8,0.52)',
    rim: '#A16207',
  },
  // Blue
  3: {
    faceTop: '#60A5FA',
    faceMid: '#2563EB',
    faceDark: '#1E3A8A',
    border: '#BFDBFE',
    glow: 'rgba(59,130,246,0.55)',
    rim: '#1D4ED8',
  },
};

// Rotations that bring each face to the front with a rich isometric 3D tilt (matching reference)
const FACE_ROTATIONS: Record<number, { rx: number; ry: number }> = {
  1: { rx: -18, ry: 22 },
  2: { rx: -18, ry: -68 },
  3: { rx: -108, ry: 22 },
  4: { rx: 72, ry: 22 },
  5: { rx: -18, ry: 112 },
  6: { rx: -18, ry: 202 },
};

// Pip grid positions in 3x3 coordinates (0, 1, 2)
const PIP_LAYOUTS: Record<number, Array<[number, number]>> = {
  1: [[1, 1]],
  2: [
    [0, 0],
    [2, 2],
  ],
  3: [
    [0, 0],
    [1, 1],
    [2, 2],
  ],
  4: [
    [0, 0],
    [0, 2],
    [2, 0],
    [2, 2],
  ],
  5: [
    [0, 0],
    [0, 2],
    [1, 1],
    [2, 0],
    [2, 2],
  ],
  6: [
    [0, 0],
    [1, 0],
    [2, 0],
    [0, 2],
    [1, 2],
    [2, 2],
  ],
};

export const LudoDice3D: React.FC<LudoDice3DProps> = ({
  colorIdx,
  value,
  rolling,
  disabled = false,
  onClick,
  size = 64,
  ariaLabel = 'Roll 3D Dice',
}) => {
  const cubeRef = useRef<HTMLDivElement | null>(null);
  const palette = DICE_PALETTES[colorIdx];
  const safeVal = value >= 1 && value <= 6 ? value : 6;
  const target = FACE_ROTATIONS[safeVal];
  const half = size / 2;

  useEffect(() => {
    const el = cubeRef.current;
    if (!el || !rolling || typeof el.animate !== 'function') return;
    const anim = el.animate(
      [
        { transform: 'rotateX(-18deg) rotateY(22deg) rotateZ(0deg) translateY(0px) scale(0.95)' },
        { transform: 'rotateX(220deg) rotateY(190deg) rotateZ(95deg) translateY(-14px) scale(1.14)' },
        { transform: 'rotateX(490deg) rotateY(380deg) rotateZ(200deg) translateY(-6px) scale(1.06)' },
        { transform: 'rotateX(702deg) rotateY(562deg) rotateZ(360deg) translateY(0px) scale(1)' },
      ],
      {
        duration: 460,
        iterations: Infinity,
        easing: 'cubic-bezier(0.32, 0.08, 0.24, 1)',
      },
    );
    return () => anim.cancel();
  }, [rolling]);

  const faceTransforms: Array<{ num: number; transform: string; shade: number }> = [
    { num: 1, transform: `rotateY(0deg) translateZ(${half}px)`, shade: 1 },
    { num: 2, transform: `rotateY(90deg) translateZ(${half}px)`, shade: 0.92 },
    { num: 3, transform: `rotateX(90deg) translateZ(${half}px)`, shade: 1.06 },
    { num: 4, transform: `rotateX(-90deg) translateZ(${half}px)`, shade: 0.8 },
    { num: 5, transform: `rotateY(-90deg) translateZ(${half}px)`, shade: 0.86 },
    { num: 6, transform: `rotateY(180deg) translateZ(${half}px)`, shade: 0.95 },
  ];

  const staticTransform = `rotateX(${target.rx}deg) rotateY(${target.ry}deg) rotateZ(0deg) scale(1)`;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={ariaLabel}
      style={{
        width: size + 24,
        height: size + 24,
        perspective: 360,
      }}
      className={`group relative flex shrink-0 items-center justify-center rounded-2xl transition-transform focus:outline-none ${
        disabled ? 'cursor-default opacity-90' : 'cursor-pointer active:scale-95 hover:scale-105'
      }`}
    >
      {/* Dynamic soft contact shadow */}
      <div
        aria-hidden="true"
        style={{
          width: size * 0.9,
          height: size * 0.28,
          background: rolling ? 'rgba(0,0,0,0.28)' : 'rgba(0,0,0,0.48)',
          boxShadow: `0 0 22px ${palette.glow}`,
        }}
        className={`absolute bottom-1 rounded-full blur-md transition-all duration-300 ${
          rolling ? 'scale-75 opacity-60' : 'scale-100 opacity-90'
        }`}
      />

      {/* 3D Cube Container */}
      <div
        ref={cubeRef}
        style={{
          width: size,
          height: size,
          transformStyle: 'preserve-3d',
          transform: staticTransform,
          transition: rolling ? 'none' : 'transform 380ms cubic-bezier(0.22, 1, 0.36, 1)',
        }}
        className="relative"
      >
        {faceTransforms.map(({ num, transform: faceTransform, shade }) => (
          <div
            key={num}
            style={{
              width: size,
              height: size,
              transform: faceTransform,
              backfaceVisibility: 'hidden',
              background: `linear-gradient(145deg, ${palette.faceTop} 0%, ${palette.faceMid} 52%, ${palette.faceDark} 100%)`,
              borderColor: palette.border,
              boxShadow: `inset 0 2px 5px rgba(255,255,255,0.42), inset 0 -4px 8px rgba(0,0,0,0.34), 0 0 0 1px ${palette.rim}`,
              filter: `brightness(${shade})`,
            }}
            className="absolute inset-0 grid grid-cols-3 grid-rows-3 place-items-center rounded-[22%] border p-[13%]"
          >
            {/* Subtle glossy top-left sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-[6%] rounded-[18%] bg-gradient-to-br from-white/30 via-transparent to-transparent"
            />
            {[0, 1, 2].map((row) =>
              [0, 1, 2].map((col) => {
                const hasPip = PIP_LAYOUTS[num].some(([r, c]) => r === row && c === col);
                if (!hasPip) return <span key={`${row}-${col}`} />;
                return (
                  <span
                    key={`${row}-${col}`}
                    style={{
                      width: Math.max(8, size * 0.21),
                      height: Math.max(8, size * 0.21),
                      boxShadow:
                        'inset 0 2px 2.5px rgba(0,0,0,0.28), 0 1px 1px rgba(255,255,255,0.5)',
                    }}
                    className="relative z-10 rounded-full bg-gradient-to-b from-white via-slate-50 to-slate-200"
                  />
                );
              }),
            )}
          </div>
        ))}
      </div>
    </button>
  );
};
