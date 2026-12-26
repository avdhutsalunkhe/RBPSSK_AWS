import React from 'react';

export function SugarcaneSvgDefs({ idPrefix }: { idPrefix: string }) {
  return (
    <defs>
      <linearGradient id={`${idPrefix}-cane-h`} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#6E2B4E" />
        <stop offset="45%" stopColor="#561F3C" />
        <stop offset="100%" stopColor="#3B1228" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-cane-v`} x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stopColor="#6E2B4E" />
        <stop offset="45%" stopColor="#561F3C" />
        <stop offset="100%" stopColor="#3B1228" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-leaf`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#7CB342" />
        <stop offset="55%" stopColor="#43A047" />
        <stop offset="100%" stopColor="#2E7D32" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-node`} x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stopColor="#F0DC9E" />
        <stop offset="100%" stopColor="#C9A85C" />
      </linearGradient>
      <linearGradient id={`${idPrefix}-jute`} x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stopColor="#D7B377" />
        <stop offset="100%" stopColor="#9E7B46" />
      </linearGradient>
    </defs>
  );
}

/**
 * Smooth multi-blade cubic Bezier sugarcane leaf crown (no stiff triangles or floating tiny leaves).
 */
export function ArchingLeafCrown({
  x,
  y,
  scale = 1,
  flipX = false,
  idPrefix
}: {
  x: number;
  y: number;
  scale?: number;
  flipX?: boolean;
  idPrefix: string;
}) {
  const sx = flipX ? -scale : scale;
  return (
    <g transform={`translate(${x}, ${y}) scale(${sx}, ${scale})`}>
      <path
        d="M0,0 C-14,-22 -36,-38 -56,-28 C-34,-20 -18,-10 0,0 Z"
        fill={`url(#${idPrefix}-leaf)`}
        stroke="#183D2D"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M0,0 C-6,-28 8,-52 28,-54 C12,-34 4,-16 0,0 Z"
        fill={`url(#${idPrefix}-leaf)`}
        stroke="#183D2D"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <path
        d="M0,0 C18,-18 42,-20 58,-4 C36,-6 18,-4 0,0 Z"
        fill={`url(#${idPrefix}-leaf)`}
        stroke="#183D2D"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </g>
  );
}

/**
 * Isometric white sugar cube rendered cleanly in outer margin.
 */
function SugarCube({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x}, ${y}) scale(${s})`}>
      <polygon points="0,-10 11,-4 0,2 -11,-4" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1" />
      <polygon points="-11,-4 0,2 0,14 -11,8" fill="#F1F5F9" stroke="#CBD5E1" strokeWidth="1" />
      <polygon points="11,-4 0,2 0,14 11,8" fill="#E2E8F0" stroke="#CBD5E1" strokeWidth="1" />
    </g>
  );
}

/**
 * Illustrated jute sugar sack overflowing with white sugar crystals.
 */
function SugarSack({
  x,
  y,
  label,
  idPrefix
}: {
  x: number;
  y: number;
  label: string;
  idPrefix: string;
}) {
  return (
    <g transform={`translate(${x}, ${y})`}>
      {/* Overflowing white sugar crystals */}
      <path
        d="M-18,-22 C-12,-34 12,-34 18,-22 Z"
        fill="#FFFFFF"
        stroke="#CBD5E1"
        strokeWidth="1.2"
      />
      {/* Jute sack body */}
      <path
        d="M-22,-22 C-28,0 -26,24 -18,30 L18,30 C26,24 28,0 22,-22 Z"
        fill={`url(#${idPrefix}-jute)`}
        stroke="#6B4F28"
        strokeWidth="1.8"
      />
      {/* Sack tie */}
      <path d="M-20,-18 Q0,-12 20,-18" fill="none" stroke="#6B4F28" strokeWidth="2.5" />
      {/* Printed Label */}
      <text
        x="0"
        y="9"
        textAnchor="middle"
        fontSize="8.5"
        fontWeight="800"
        fontFamily="Inter, sans-serif"
        fill="#3B2313"
        letterSpacing="0.4"
      >
        {label}
      </text>
    </g>
  );
}

/**
 * Non-intrusive outer border/corner sugar & sugarcane accents (never touches dark QR modules).
 */
export function SugarAccentsOverlay({
  viewSize,
  idPrefix
}: {
  viewSize: number;
  idPrefix: string;
}) {
  return (
    <g aria-hidden="true">
      {/* Bottom-left & Bottom-right Jute Sugar Sacks */}
      <SugarSack x={46} y={viewSize - 44} label="SUGAR" idPrefix={idPrefix} />
      <SugarSack x={viewSize - 46} y={viewSize - 44} label="PURE SUGAR" idPrefix={idPrefix} />

      {/* Scattered Isometric Sugar Cubes along bottom & side margins */}
      <SugarCube x={95} y={viewSize - 26} s={0.95} />
      <SugarCube x={120} y={viewSize - 20} s={0.8} />
      <SugarCube x={viewSize - 95} y={viewSize - 26} s={0.95} />
      <SugarCube x={viewSize - 120} y={viewSize - 20} s={0.8} />
      <SugarCube x={24} y={viewSize * 0.52} s={0.85} />
      <SugarCube x={viewSize - 24} y={viewSize * 0.48} s={0.85} />

      {/* Cut Sugarcane Rounds at outer bottom corners */}
      <ellipse cx={86} cy={viewSize - 46} rx="12" ry="7.5" fill="#F5E6B3" stroke="#4A1C34" strokeWidth="3" />
      <ellipse cx={viewSize - 86} cy={viewSize - 46} rx="12" ry="7.5" fill="#F5E6B3" stroke="#4A1C34" strokeWidth="3" />

      {/* Subtle crystalline sparkle accents near outer corners */}
      {[
        [34, 34],
        [viewSize - 34, 34],
        [34, viewSize - 92],
        [viewSize - 34, viewSize - 92]
      ].map(([sx, sy], i) => (
        <path
          key={i}
          d={`M${sx},${sy - 8} L${sx + 2},${sy - 2} L${sx + 8},${sy} L${sx + 2},${sy + 2} L${sx},${sy + 8} L${sx - 2},${sy + 2} L${sx - 8},${sy} L${sx - 2},${sy - 2} Z`}
          fill="#FFFFFF"
          stroke="#CBD5E1"
          strokeWidth="0.9"
        />
      ))}
    </g>
  );
}
