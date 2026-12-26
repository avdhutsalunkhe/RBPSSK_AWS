import QRCode from 'qrcode';

export interface StalkSegmentRun {
  kind: 'horizontal' | 'vertical' | 'single';
  row: number;
  col: number;
  length: number;
}

export interface QrMatrixResult {
  size: number;
  runs: StalkSegmentRun[];
  finderOrigins: Array<{ row: number; col: number }>;
}

/**
 * Checks whether (row, col) belongs to one of the three 7x7 corner finder patterns.
 */
export function isFinderCell(row: number, col: number, size: number): boolean {
  return (
    (row < 7 && col < 7) ||
    (row < 7 && col >= size - 7) ||
    (row >= size - 7 && col < 7)
  );
}

/**
 * Checks whether (row, col) lies inside the circular center safe zone reserved for the logo medallion.
 * Kept compact (~19% diameter, ~3% area) so Error Correction Level 'H' (30%) has huge headroom for old scanners.
 */
export function isCenterSafeCell(row: number, col: number, size: number): boolean {
  const center = size / 2;
  const clearRadius = size * 0.112;
  return Math.hypot(row + 0.5 - center, col + 0.5 - center) < clearRadius;
}

/**
 * Extracts the exact QR matrix and groups adjacent dark modules into continuous
 * horizontal and vertical sugarcane stalk runs for clean botanical rendering.
 */
export function buildSugarcaneQrMatrix(value: string): QrMatrixResult {
  const qr = QRCode.create(value || 'https://rbpssk.in', { errorCorrectionLevel: 'H' });
  const size = qr.modules.size;
  const data = qr.modules.data;

  const isDark = (r: number, c: number): boolean => {
    if (r < 0 || c < 0 || r >= size || c >= size) return false;
    if (isFinderCell(r, c, size) || isCenterSafeCell(r, c, size)) return false;
    return Boolean(data[r * size + c]);
  };

  const visited: boolean[][] = Array.from({ length: size }, () => Array(size).fill(false));
  const runs: StalkSegmentRun[] = [];

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (visited[r][c] || !isDark(r, c)) continue;

      // Measure horizontal and vertical contiguous runs from (r, c)
      let hLen = 1;
      while (c + hLen < size && !visited[r][c + hLen] && isDark(r, c + hLen)) {
        hLen++;
      }

      let vLen = 1;
      while (r + vLen < size && !visited[r + vLen][c] && isDark(r + vLen, c)) {
        vLen++;
      }

      if (hLen >= vLen && hLen > 1) {
        for (let k = 0; k < hLen; k++) visited[r][c + k] = true;
        runs.push({ kind: 'horizontal', row: r, col: c, length: hLen });
      } else if (vLen > 1) {
        for (let k = 0; k < vLen; k++) visited[r + k][c] = true;
        runs.push({ kind: 'vertical', row: r, col: c, length: vLen });
      } else {
        visited[r][c] = true;
        runs.push({ kind: 'single', row: r, col: c, length: 1 });
      }
    }
  }

  return {
    size,
    runs,
    finderOrigins: [
      { row: 0, col: 0 },
      { row: 0, col: size - 7 },
      { row: size - 7, col: 0 }
    ]
  };
}
