import React from 'react';

// Generates a deterministic SVG QR matrix based on text input
export const QRCodeSVG: React.FC<{
  value: string;
  size?: number;
  fgColor?: string;
  bgColor?: string;
  includeMargin?: boolean;
}> = ({
  value,
  size = 140,
  fgColor = '#000000',
  bgColor = '#ffffff',
  includeMargin = true,
}) => {
  // Deterministic 25x25 grid simulation based on hash of string
  const gridSize = 25;
  const hash = Array.from(value).reduce(
    (acc, char, i) => acc + char.charCodeAt(0) * (i + 1) * 31,
    0
  );

  const isDark = (r: number, c: number): boolean => {
    // 3 Corner finder patterns (7x7)
    // Top-left
    if (r < 7 && c < 7) {
      if (r === 0 || r === 6 || c === 0 || c === 6) return true;
      if (r >= 2 && r <= 4 && c >= 2 && c <= 4) return true;
      return false;
    }
    // Top-right
    if (r < 7 && c >= gridSize - 7) {
      const oc = c - (gridSize - 7);
      if (r === 0 || r === 6 || oc === 0 || oc === 6) return true;
      if (r >= 2 && r <= 4 && oc >= 2 && oc <= 4) return true;
      return false;
    }
    // Bottom-left
    if (r >= gridSize - 7 && c < 7) {
      const or = r - (gridSize - 7);
      if (or === 0 || or === 6 || c === 0 || c === 6) return true;
      if (or >= 2 && or <= 4 && c >= 2 && c <= 4) return true;
      return false;
    }

    // Timing lines
    if (r === 6 && c >= 8 && c <= gridSize - 9) return c % 2 === 0;
    if (c === 6 && r >= 8 && r <= gridSize - 9) return r % 2 === 0;

    // Center alignment pattern (5x5 around (18, 18))
    if (r >= 16 && r <= 20 && c >= 16 && c <= 20) {
      if (r === 16 || r === 20 || c === 16 || c === 20) return true;
      if (r === 18 && c === 18) return true;
      return false;
    }

    // Deterministic pseudo-random payload pattern
    const cellSeed = (r * 37 + c * 19 + hash + (r * c)) % 100;
    return cellSeed > 46;
  };

  const margin = includeMargin ? 2 : 0;
  const totalCells = gridSize + margin * 2;
  const cellSize = size / totalCells;

  const rects: React.ReactNode[] = [];

  for (let r = 0; r < gridSize; r++) {
    for (let c = 0; c < gridSize; c++) {
      if (isDark(r, c)) {
        rects.push(
          <rect
            key={`${r}-${c}`}
            x={(c + margin) * cellSize}
            y={(r + margin) * cellSize}
            width={cellSize + 0.15}
            height={cellSize + 0.15}
            fill={fgColor}
          />
        );
      }
    }
  }

  return (
    <div
      style={{
        width: size,
        height: size,
        backgroundColor: bgColor,
        padding: 4,
        borderRadius: 8,
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
      }}
      title={`QR Code for: ${value}`}
    >
      <svg
        width={size - 8}
        height={size - 8}
        viewBox={`0 0 ${size} ${size}`}
        style={{ shapeRendering: 'crispEdges' }}
      >
        <rect width={size} height={size} fill={bgColor} />
        {rects}
      </svg>
    </div>
  );
};
