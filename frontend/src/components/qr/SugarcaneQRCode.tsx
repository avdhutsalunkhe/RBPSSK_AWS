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
  const medallionRadius = qrGridWidth * 0.095; // ~19% diameter for maximum compatibility with older scanners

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

        {/* Connected Segmented Sugarcane Data Stalks (High-Contrast Dark Plum for Instant Scanning) */}
        <g>
          {matrix.runs.map((run, idx) => {
            const pad = cell * 0.02;
            const x = offset + run.col * cell + pad;
            const y = offset + run.row * cell + pad;

            if (run.kind === 'horizontal') {
              const totalW = run.length * cell - pad * 2;
              const h = cell - pad * 2;
              const nodes = [];
              for (let k = 1; k < run.length; k++) {
                const nx = offset + (run.col + k) * cell;
                nodes.push(
                  <line
                    key={`hn-${idx}-${k}`}
                    x1={nx}
                    y1={y + 1.5}
                    x2={nx}
                    y2={y + h - 1.5}
                    stroke="#8C6D32"
                    strokeWidth="2"
                    opacity="0.85"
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
                    rx={cell * 0.12}
                    fill="#2D0D1E"
                  />
                  <line
                    x1={x + cell * 0.15}
                    y1={y + h * 0.25}
                    x2={x + totalW - cell * 0.15}
                    y2={y + h * 0.25}
                    stroke="#5C2340"
                    strokeWidth="1.5"
                    strokeLinecap="round"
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
                const ny = offset + (run.row + k) * cell;
                nodes.push(
                  <line
                    key={`vn-${idx}-${k}`}
                    x1={x + 1.5}
                    y1={ny}
                    x2={x + w - 1.5}
                    y2={ny}
                    stroke="#8C6D32"
                    strokeWidth="2"
                    opacity="0.85"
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
                    rx={cell * 0.12}
                    fill="#2D0D1E"
                  />
                  <line
                    x1={x + w * 0.25}
                    y1={y + cell * 0.15}
                    x2={x + w * 0.25}
                    y2={y + totalH - cell * 0.15}
                    stroke="#5C2340"
                    strokeWidth="1.5"
                    strokeLinecap="round"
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
                  rx={cell * 0.12}
                  fill="#2D0D1E"
                />
              </g>
            );
          })}
        </g>

        {/* 3 Corner Finder Patterns (Crisp High-Contrast Geometry for All Scanners) */}
        <g>
          {matrix.finderOrigins.map((origin, i) => {
            const ox = offset + origin.col * cell;
            const oy = offset + origin.row * cell;
            const w7 = cell * 7;
            const w3 = cell * 3;
            const thick = cell;
            const isTop = origin.row === 0;

            return (
              <g key={`finder-${i}`}>
                {/* Crisp 7x7 outer ring in dark sugarcane plum */}
                <rect
                  x={ox + thick * 0.5}
                  y={oy + thick * 0.5}
                  width={w7 - thick}
                  height={w7 - thick}
                  rx={cell * 0.45}
                  fill="none"
                  stroke="#2D0D1E"
                  strokeWidth={thick}
                />
                {/* 3x3 Deep Forest-Green Inner Square */}
                <rect
                  x={ox + cell * 2}
                  y={oy + cell * 2}
                  width={w3}
                  height={w3}
                  rx={cell * 0.2}
                  fill="#123023"
                />

                {/* Lush arching sugarcane leaf crown strictly outside the finder quiet zone */}
                {isTop && (
                  <ArchingLeafCrown
                    x={origin.col === 0 ? ox - cell * 0.2 : ox + w7 + cell * 0.2}
                    y={oy - cell * 0.2}
                    scale={0.75}
                    flipX={origin.col !== 0}
                    idPrefix={idPrefix}
                  />
                )}
                {!isTop && (
                  <ArchingLeafCrown
                    x={ox - cell * 0.2}
                    y={oy - cell * 0.2}
                    scale={0.7}
                    idPrefix={idPrefix}
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* Center Logo Medallion (Compact & High-Contrast) */}
        <g>
          <circle cx={cx} cy={cy} r={medallionRadius + 4} fill="#FAF8F2" />
          <circle cx={cx} cy={cy} r={medallionRadius} fill="#FFFFFF" stroke="#183D2D" strokeWidth="4" />
          <circle cx={cx} cy={cy} r={medallionRadius - 4.5} fill="none" stroke="#D4AF37" strokeWidth="1.4" />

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
