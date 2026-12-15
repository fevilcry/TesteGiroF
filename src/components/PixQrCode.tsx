import { useMemo } from 'react';
import { buildQrMatrix } from '../utils/pix';

interface PixQrCodeProps {
  payload: string;
  size?: number;
}

export function PixQrCode({ payload, size = 188 }: PixQrCodeProps) {
  const matrix = useMemo(() => buildQrMatrix(payload, 29), [payload]);
  const modules = matrix.length;
  const quietZone = 2;
  const totalViewBox = modules + quietZone * 2;

  return (
    <div
      className="inline-flex items-center justify-center rounded-2xl bg-white p-3"
      style={{ border: '1px solid var(--border-subtle)' }}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${totalViewBox} ${totalViewBox}`}
        role="img"
        aria-label="QR Code Pix para pagamento da assinatura"
        shapeRendering="crispEdges"
      >
        <rect x="0" y="0" width={totalViewBox} height={totalViewBox} fill="#FFFFFF" />
        {matrix.map((row, r) =>
          row.map((cell, c) =>
            cell ? (
              <rect
                key={`${r}-${c}`}
                x={c + quietZone}
                y={r + quietZone}
                width={1}
                height={1}
                fill="#0B0E14"
              />
            ) : null
          )
        )}
      </svg>
    </div>
  );
}
