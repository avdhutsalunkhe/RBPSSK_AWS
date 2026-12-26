import React, { useMemo, useRef, useState, useEffect, useId } from 'react';
import { Download, FileCode2 } from 'lucide-react';
import { buildSugarcaneQrMatrix } from './qrMatrixUtils';
import { SugarcaneSvgDefs, ArchingLeafCrown, SugarAccentsOverlay } from './sugarcaneDefs';

export interface SugarcaneQRCodeProps {
  value: string;
  logoSrc: string;
  size?: number;
  showSugarAccents?: boolean;
  showExportButtons?: boolean;
  fileNamePrefix?: string;
  className?: string;
}

export function SugarcaneQRCode({
  value,
  logoSrc,
  size = 512,
  showSugarAccents = true,
  showExportButtons = true,
  fileNamePrefix = 'rbpssk-sugarcane-qr',
  className = ''
}: SugarcaneQRCodeProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const rawId = useId().replace(/:/g, '');
  const idPrefix = `scqr-${rawId}`;
  const [embeddedLogo, setEmbeddedLogo] = useState<string>(logoSrc);

  // Convert logoSrc to inline base64 data URL so SVG & 300 DPI Canvas PNG exports are 100% self-contained
  useEffect(() => {
    let active = true;
    if (!logoSrc) return;
    if (logoSrc.startsWith('data:')) {
      setEmbeddedLogo(logoSrc);
      return;
    }
    fetch(logoSrc, { credentials: 'include' })
      .then((res) => (res.ok ? res.blob() : null))
      .then((blob) => {
        if (!blob || !active) return;
        const reader = new FileReader();
        reader.onloadend = () => {
          if (active && typeof reader.result === 'string') {
            setEmbeddedLogo(reader.result);
          }
        };
        reader.readAsDataURL(blob);
      })
      .catch(() => {
        if (active) setEmbeddedLogo(logoSrc);
      });
    return () => {
      active = false;
    };
  }, [logoSrc]);

  const matrix = useMemo(() => buildSugarcaneQrMatrix(value), [value]);

  // Fixed internal coordinate space (1000x1000) with >= 4 modules quiet zone
  const viewSize = 1000;
  const quietModules = 5.5;
  const totalModules = matrix.size + quietModules * 2;
  const cell = viewSize / totalModules;
  const offset = quietModules * cell;

  const cx = viewSize / 2;
  const cy = viewSize / 2;
  const qrGridWidth = matrix.size * cell;
  const medallionRadius = qrGridWidth * 0.108; // ~21.6% diameter, safely within H (30%) error correction

  const handleDownloadSvg = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgRef.current);
    const blob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${fileNamePrefix}.svg`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleDownloadPng300Dpi = () => {
    if (!svgRef.current) return;
    const serializer = new XMLSerializer();
    const svgString = serializer.serializeToString(svgRef.current);
    const svgBlob = new Blob([svgString], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);
    const img = new Image();
    img.onload = () => {
      const scale = 4; // 4x scaling for crisp 300 DPI print output
      const exportDim = Math.max(2048, size * scale);
      const canvas = document.createElement('canvas');
      canvas.width = exportDim;
      canvas.height = exportDim;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FAF8F2';
        ctx.fillRect(0, 0, exportDim, exportDim);
        ctx.drawImage(img, 0, 0, exportDim, exportDim);
        const pngUrl = canvas.toDataURL('image/png', 1.0);
        const a = document.createElement('a');
        a.href = pngUrl;
        a.download = `${fileNamePrefix}-300dpi.png`;
        document.body.appendChild(a);
        a.click();
        a.remove();
      }
      URL.revokeObjectURL(url);
    };
    img.src = url;
  };

  return (
    <div className={`inline-flex flex-col items-center gap-3 ${className}`}>
      <svg
        ref={svgRef}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox={`0 0 ${viewSize} ${viewSize}`}
        className="w-full max-w-full h-auto rounded-2xl border border-stone-200 shadow-sm bg-[#FAF8F2]"
        role="img"
        aria-label={`QR Code for ${value}`}
      >
        <SugarcaneSvgDefs idPrefix={idPrefix} />

        {/* Clean Warm Ivory-White Quiet Zone Background */}
        <rect width={viewSize} height={viewSize} fill="#FAF8F2" />

        {/* Decorative Sugar & Cut Cane Accents (Strictly Outer Margins) */}
        {showSugarAccents && <SugarAccentsOverlay viewSize={viewSize} idPrefix={idPrefix} />}

        {/* Connected Segmented Sugarcane Data Stalks */}
        <g>
          {matrix.runs.map((run, idx) => {
            const pad = cell * 0.06;
            const x = offset + run.col * cell + pad;
            const y = offset + run.row * cell + pad;

            if (run.kind === 'horizontal') {
              const totalW = run.length * cell - pad * 2;
              const h = cell - pad * 2;
              const nodes = [];
              for (let k = 1; k < run.length; k++) {
                const nx = offset + (run.col + k) * cell - cell * 0.11;
                nodes.push(
                  <rect
                    key={`hn-${idx}-${k}`}
                    x={nx}
                    y={y - 0.5}
                    width={cell * 0.22}
                    height={h + 1}
                    rx={cell * 0.06}
                    fill={`url(#${idPrefix}-node)`}
                    stroke="#A68A4B"
                    strokeWidth="1.2"
                  />
                );
              }
              return (
                <g key={`h-${idx}`}>
                  <rect
                    x={x}
                    y={y}
                    width={totalW}
                    height={h}
                    rx={cell * 0.22}
                    fill={`url(#${idPrefix}-cane-h)`}
                    stroke="#2B0F1E"
                    strokeWidth="1.5"
                  />
                  <line
                    x1={x + cell * 0.18}
                    y1={y + h * 0.28}
                    x2={x + totalW - cell * 0.18}
                    y2={y + h * 0.28}
                    stroke="#9B4D76"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    opacity="0.55"
                  />
                  {nodes}
                </g>
              );
            }

            if (run.kind === 'vertical') {
              const w = cell - pad * 2;
              const totalH = run.length * cell - pad * 2;
              const nodes = [];
              for (let k = 1; k < run.length; k++) {
                const ny = offset + (run.row + k) * cell - cell * 0.11;
                nodes.push(
                  <rect
                    key={`vn-${idx}-${k}`}
                    x={x - 0.5}
                    y={ny}
                    width={w + 1}
                    height={cell * 0.22}
                    rx={cell * 0.06}
                    fill={`url(#${idPrefix}-node)`}
                    stroke="#A68A4B"
                    strokeWidth="1.2"
                  />
                );
              }
              return (
                <g key={`v-${idx}`}>
                  <rect
                    x={x}
                    y={y}
                    width={w}
                    height={totalH}
                    rx={cell * 0.22}
                    fill={`url(#${idPrefix}-cane-v)`}
                    stroke="#2B0F1E"
                    strokeWidth="1.5"
                  />
                  <line
                    x1={x + w * 0.28}
                    y1={y + cell * 0.18}
                    x2={x + w * 0.28}
                    y2={y + totalH - cell * 0.18}
                    stroke="#9B4D76"
                    strokeWidth="1.3"
                    strokeLinecap="round"
                    opacity="0.55"
                  />
                  {nodes}
                </g>
              );
            }

            const w = cell - pad * 2;
            return (
              <g key={`s-${idx}`}>
                <rect
                  x={x}
                  y={y}
                  width={w}
                  height={w}
                  rx={cell * 0.22}
                  fill={`url(#${idPrefix}-cane-h)`}
                  stroke="#2B0F1E"
                  strokeWidth="1.5"
                />
                <circle
                  cx={x + w * 0.34}
                  cy={y + w * 0.34}
                  r={w * 0.1}
                  fill="#9B4D76"
                  opacity="0.55"
                />
              </g>
            );
          })}
        </g>

        {/* 3 Corner Finder Patterns (Top-Left, Top-Right, Bottom-Left Only) */}
        <g>
          {matrix.finderOrigins.map((origin, i) => {
            const ox = offset + origin.col * cell;
            const oy = offset + origin.row * cell;
            const w7 = cell * 7;
            const w3 = cell * 3;
            const thick = cell * 0.94;
            const isTop = origin.row === 0;

            return (
              <g key={`finder-${i}`}>
                {/* Thick rounded purple sugarcane frame */}
                <rect
                  x={ox + thick * 0.48}
                  y={oy + thick * 0.48}
                  width={w7 - thick * 0.96}
                  height={w7 - thick * 0.96}
                  rx={cell * 1.1}
                  fill="none"
                  stroke={`url(#${idPrefix}-cane-h)`}
                  strokeWidth={thick}
                />
                <rect
                  x={ox + thick * 0.48}
                  y={oy + thick * 0.48}
                  width={w7 - thick * 0.96}
                  height={w7 - thick * 0.96}
                  rx={cell * 1.1}
                  fill="none"
                  stroke="#2B0F1E"
                  strokeWidth="2"
                />
                {/* Golden node wraps on finder joints */}
                <rect x={ox + w7 * 0.46} y={oy} width={cell * 0.55} height={thick} rx={3} fill={`url(#${idPrefix}-node)`} stroke="#A68A4B" strokeWidth="1.2" />
                <rect x={ox + w7 * 0.46} y={oy + w7 - thick} width={cell * 0.55} height={thick} rx={3} fill={`url(#${idPrefix}-node)`} stroke="#A68A4B" strokeWidth="1.2" />
                <rect x={ox} y={oy + w7 * 0.46} width={thick} height={cell * 0.55} rx={3} fill={`url(#${idPrefix}-node)`} stroke="#A68A4B" strokeWidth="1.2" />
                <rect x={ox + w7 - thick} y={oy + w7 * 0.46} width={thick} height={cell * 0.55} rx={3} fill={`url(#${idPrefix}-node)`} stroke="#A68A4B" strokeWidth="1.2" />

                {/* 3x3 Deep Forest-Green Inner Square */}
                <rect
                  x={ox + cell * 2}
                  y={oy + cell * 2}
                  width={w3}
                  height={w3}
                  rx={cell * 0.35}
                  fill="#183D2D"
                />

                {/* Lush arching sugarcane leaf crown on upper edge of finder */}
                {isTop && (
                  <ArchingLeafCrown
                    x={origin.col === 0 ? ox + cell * 1.1 : ox + w7 - cell * 1.1}
                    y={oy + cell * 0.25}
                    scale={0.78}
                    flipX={origin.col !== 0}
                    idPrefix={idPrefix}
                  />
                )}
                {!isTop && (
                  <ArchingLeafCrown
                    x={ox + cell * 1.1}
                    y={oy + cell * 0.25}
                    scale={0.72}
                    idPrefix={idPrefix}
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* Center Logo Medallion with Symmetrical Curved Sugarcane Stalks & Double Border */}
        <g>
          <circle cx={cx} cy={cy} r={medallionRadius + 8} fill="#FAF8F2" />

          {/* Left & Right Flanking Curved Sugarcane Stalks */}
          <path
            d={`M ${cx - medallionRadius * 0.32} ${cy + medallionRadius + 4} Q ${cx - medallionRadius - 20} ${cy} ${cx - medallionRadius * 0.3} ${cy - medallionRadius - 4}`}
            fill="none"
            stroke={`url(#${idPrefix}-cane-v)`}
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d={`M ${cx + medallionRadius * 0.32} ${cy + medallionRadius + 4} Q ${cx + medallionRadius + 20} ${cy} ${cx + medallionRadius * 0.3} ${cy - medallionRadius - 4}`}
            fill="none"
            stroke={`url(#${idPrefix}-cane-v)`}
            strokeWidth="10"
            strokeLinecap="round"
          />

          {/* Arching Green Leaves Flanking Medallion */}
          <ArchingLeafCrown x={cx - medallionRadius * 0.72} y={cy - medallionRadius * 0.65} scale={0.62} idPrefix={idPrefix} />
          <ArchingLeafCrown x={cx + medallionRadius * 0.72} y={cy - medallionRadius * 0.65} scale={0.62} flipX idPrefix={idPrefix} />

          {/* Crisp White Circular Badge with Deep Forest-Green + Thin Gold Double Border */}
          <circle cx={cx} cy={cy} r={medallionRadius} fill="#FFFFFF" stroke="#183D2D" strokeWidth="4.5" />
          <circle cx={cx} cy={cy} r={medallionRadius - 5} fill="none" stroke="#D4AF37" strokeWidth="1.6" />

          {/* Exact Factory Logo */}
          {embeddedLogo && (
            <image
              href={embeddedLogo}
              x={cx - medallionRadius * 0.74}
              y={cy - medallionRadius * 0.74}
              width={medallionRadius * 1.48}
              height={medallionRadius * 1.48}
              preserveAspectRatio="xMidYMid meet"
            />
          )}
        </g>
      </svg>

      {showExportButtons && (
        <div className="flex flex-wrap items-center justify-center gap-2">
          <button
            type="button"
            onClick={handleDownloadSvg}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-stone-800 hover:bg-stone-900 text-white text-xs font-semibold transition-colors"
          >
            <FileCode2 className="w-3.5 h-3.5" /> Download SVG
          </button>
          <button
            type="button"
            onClick={handleDownloadPng300Dpi}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition-colors"
          >
            <Download className="w-3.5 h-3.5" /> Download 300 DPI PNG
          </button>
        </div>
      )}
    </div>
  );
}
