import React, { useEffect, useState } from 'react';
import { ShieldCheck, RefreshCw, AlertCircle, Copy, Check } from 'lucide-react';
import { useI18nStore } from '../../lib/i18n/useI18n';
import { useEventStore } from '../../stores/eventStore';

interface DynamicQrCodeProps {
  ticketId: string;
  qrHash: string;
  tier: string;
  expiresInSeconds?: number;
}

export const DynamicQrCode: React.FC<DynamicQrCodeProps> = ({
  ticketId,
  qrHash,
  tier,
}) => {
  const { t } = useI18nStore();
  const { rotateQrHash } = useEventStore();
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [copied, setCopied] = useState(false);

  // 30-second cryptographic rotation countdown
  useEffect(() => {
    setSecondsLeft(30);
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          rotateQrHash(ticketId);
          return 30;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [ticketId, rotateQrHash]);

  const handleCopyHash = () => {
    navigator.clipboard?.writeText(qrHash);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  // Generate deterministic SVG pseudo-QR matrix pattern from hash
  const generateMatrix = (seed: string) => {
    const size = 17; // 17x17 grid
    const cells: boolean[][] = [];
    let num = 0;
    for (let i = 0; i < seed.length; i++) {
      num = (num << 5) - num + seed.charCodeAt(i);
      num |= 0;
    }

    for (let r = 0; r < size; r++) {
      const row: boolean[] = [];
      for (let c = 0; c < size; c++) {
        // Corners: standard QR alignment finder patterns
        const isCornerFinder =
          (r < 4 && c < 4) ||
          (r < 4 && c >= size - 4) ||
          (r >= size - 4 && c < 4);

        if (isCornerFinder) {
          const isEdge =
            r === 0 || r === 3 || c === 0 || c === 3 ||
            r === 0 || r === 3 || c === size - 1 || c === size - 4 ||
            r === size - 1 || r === size - 4 || c === 0 || c === 3;
          row.push(isEdge);
        } else {
          const pseudoBit = ((num ^ (r * 31 + c * 17)) & (1 << ((r + c) % 8))) !== 0;
          row.push(pseudoBit);
        }
      }
      cells.push(row);
    }
    return cells;
  };

  const matrix = generateMatrix(qrHash);
  const progressPercent = (secondsLeft / 30) * 100;

  return (
    <div className="flex flex-col items-center bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative overflow-hidden">
      {/* Dynamic Radar Glow Indicator */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono font-medium">
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
        <span>DYNAMIC QR</span>
      </div>

      {/* QR Code Container */}
      <div className="relative mt-2 p-3 bg-white rounded-xl shadow-inner">
        <svg
          viewBox="0 0 17 17"
          className="w-48 h-48 sm:w-56 sm:h-56 transition-all duration-300"
          shapeRendering="crispEdges"
        >
          {matrix.map((row, r) =>
            row.map((active, c) =>
              active ? (
                <rect
                  key={`${r}-${c}`}
                  x={c}
                  y={r}
                  width="1"
                  height="1"
                  fill="#090d16"
                />
              ) : null
            )
          )}
        </svg>

        {/* Center Security Badge Icon */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-10 h-10 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-md border-2 border-white">
            <ShieldCheck className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Countdown Timer Bar */}
      <div className="w-full mt-5">
        <div className="flex justify-between items-center text-xs text-slate-400 mb-1.5 font-medium">
          <span className="flex items-center gap-1">
            <RefreshCw className={`w-3.5 h-3.5 ${secondsLeft <= 5 ? 'text-amber-400 animate-spin' : 'text-slate-400'}`} />
            {t.attendee.qrRotatingIn}
          </span>
          <span className={`font-mono font-bold ${secondsLeft <= 5 ? 'text-rose-400 animate-pulse' : 'text-emerald-400'}`}>
            {secondsLeft} {t.attendee.seconds}
          </span>
        </div>
        <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-1000 ease-linear rounded-full ${
              secondsLeft > 10 ? 'bg-emerald-500' : secondsLeft > 5 ? 'bg-amber-400' : 'bg-rose-500'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Cryptographic Signature Hash Display */}
      <div className="w-full mt-4 bg-slate-950 border border-slate-800/80 rounded-lg p-2.5">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
          <span className="font-medium text-slate-300">{t.attendee.qrHash}</span>
          <button
            onClick={handleCopyHash}
            className="flex items-center gap-1 text-[11px] text-emerald-400 hover:text-emerald-300 transition-colors"
          >
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </div>
        <p className="font-mono text-[11px] text-slate-400 truncate bg-slate-900/60 p-1.5 rounded border border-slate-800">
          {qrHash}
        </p>
      </div>

      {/* Instant Refresh Button */}
      <button
        onClick={() => {
          rotateQrHash(ticketId);
          setSecondsLeft(30);
        }}
        className="mt-4 w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium text-slate-300 bg-slate-800/80 hover:bg-slate-800 hover:text-white rounded-lg border border-slate-700/60 transition-all active:scale-[0.98]"
      >
        <RefreshCw className="w-3.5 h-3.5" />
        {t.attendee.rotateNow}
      </button>

      {/* Security Notice */}
      <p className="mt-3 text-[11px] text-slate-400 text-center leading-relaxed flex items-start gap-1">
        <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
        <span>{t.attendee.securityNotice}</span>
      </p>
    </div>
  );
};
