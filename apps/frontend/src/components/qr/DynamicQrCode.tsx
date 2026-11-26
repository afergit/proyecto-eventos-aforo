import React, { useEffect, useState, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ShieldCheck, RefreshCw, AlertCircle, Copy, Check, QrCode } from 'lucide-react';
import { useI18nStore } from '../../lib/i18n/useI18n';
import { useEventStore } from '../../stores/eventStore';
import { notifyToast } from '../../stores/toastStore';

interface DynamicQrCodeProps {
  ticketId: string;
  qrToken: string;
  tier: string;
  expiresInSeconds?: number;
}

export const DynamicQrCode: React.FC<DynamicQrCodeProps> = ({
  ticketId,
  qrToken,
  tier,
  expiresInSeconds = 300,
}) => {
  const { t } = useI18nStore();
  const { rotateQrToken } = useEventStore();
  const [secondsLeft, setSecondsLeft] = useState(expiresInSeconds);
  const [copied, setCopied] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // Synchronized 300-second cryptographic TTL countdown
  useEffect(() => {
    setSecondsLeft(expiresInSeconds);
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          void rotateQrToken(ticketId);
          return expiresInSeconds;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [ticketId, expiresInSeconds, rotateQrToken]);

  const handleCopyToken = useCallback(async () => {
    try {
      await navigator.clipboard?.writeText(qrToken);
      setCopied(true);
      notifyToast({
        variant: 'success',
        title: t.attendee.copiedToken,
        description: t.attendee.copiedTokenToast,
      });
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [qrToken, t]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    const res = await rotateQrToken(ticketId);
    setSecondsLeft(expiresInSeconds);
    setIsRefreshing(false);
    if (res.success) {
      notifyToast({
        variant: 'info',
        title: t.attendee.qrRotatedTitle,
        description: t.attendee.qrRotatedDesc,
      });
    }
  }, [ticketId, expiresInSeconds, rotateQrToken, t]);

  const progressRatio = Math.max(0, Math.min(1, secondsLeft / expiresInSeconds));
  const progressPercent = progressRatio * 100;
  const minutesLeft = Math.floor(secondsLeft / 60);
  const secsLeft = secondsLeft % 60;
  const timeDisplay = `${minutesLeft}:${secsLeft.toString().padStart(2, '0')}`;

  // SVG countdown ring geometry
  const ringRadius = 16;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringDashOffset = ringCircumference * (1 - progressRatio);
  const ringStrokeClass =
    secondsLeft > 60 ? 'stroke-emerald-400' : secondsLeft > 30 ? 'stroke-amber-400' : 'stroke-rose-400';

  return (
    <div className="flex flex-col items-center bg-zinc-950/80 border border-white/10 rounded-xl p-4 sm:p-5 relative overflow-hidden">
      {/* Dynamic Header Pill + Live Ring */}
      <div className="w-full flex items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/25 text-emerald-300 text-[10px] font-mono font-semibold">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
          <span>{t.attendee.dynamicQrBadge}</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative w-9 h-9 flex items-center justify-center">
            <svg className="w-9 h-9 -rotate-90" viewBox="0 0 40 40">
              <circle
                cx="20"
                cy="20"
                r={ringRadius}
                fill="none"
                strokeWidth="3"
                className="stroke-white/10"
              />
              <circle
                cx="20"
                cy="20"
                r={ringRadius}
                fill="none"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringDashOffset}
                className={`transition-all duration-1000 ease-linear ${ringStrokeClass}`}
              />
            </svg>
            <QrCode className="w-3.5 h-3.5 text-zinc-300 absolute" />
          </div>
          <span
            className={`font-mono text-xs font-bold tabular-nums ${
              secondsLeft <= 30 ? 'text-rose-400 animate-pulse' : 'text-emerald-400'
            }`}
          >
            {timeDisplay}
          </span>
        </div>
      </div>

      {/* Real Scannable QR Code rendered via qrcode.react */}
      <div className="relative p-3 bg-white rounded-xl shadow-lg ring-1 ring-black/5">
        <QRCodeSVG
          value={qrToken}
          size={196}
          level="H"
          includeMargin={false}
          bgColor="#ffffff"
          fgColor="#09090b"
          className="w-40 h-40 sm:w-48 sm:h-48"
        />

        {/* Center Brand Crest (safe within 30% Level H error correction) */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-8 h-8 rounded-lg bg-zinc-950 text-emerald-400 flex items-center justify-center shadow-md border-2 border-white">
            <ShieldCheck className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Countdown Progress Bar */}
      <div className="w-full mt-4">
        <div className="flex justify-between items-center text-[11px] text-zinc-400 mb-1.5">
          <span className="flex items-center gap-1.5">
            <RefreshCw className={`w-3 h-3 ${secondsLeft <= 30 ? 'text-amber-400 animate-spin' : 'text-zinc-500'}`} />
            {t.attendee.qrRotatingIn}
          </span>
          <span className="font-mono text-zinc-300 tabular-nums">{secondsLeft}s / 300s</span>
        </div>
        <div className="w-full h-1.5 bg-white/5 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-1000 ease-linear rounded-full ${
              secondsLeft > 60 ? 'bg-emerald-500' : secondsLeft > 30 ? 'bg-amber-400' : 'bg-rose-500'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Primary Action Row (44px touch targets) */}
      <div className="w-full grid grid-cols-1 sm:grid-cols-2 gap-2 mt-4">
        <button
          type="button"
          onClick={handleCopyToken}
          className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs transition-all active:scale-[0.98]"
        >
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          <span>{copied ? t.attendee.copiedToken : t.attendee.copyQrToken}</span>
        </button>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={isRefreshing}
          className="min-h-[44px] flex items-center justify-center gap-2 py-2.5 px-3 text-xs font-medium text-zinc-200 bg-white/5 hover:bg-white/10 rounded-xl border border-white/10 transition-all active:scale-[0.98] disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
          <span>{t.attendee.rotateNow}</span>
        </button>
      </div>

      {/* Signed Token Preview */}
      <div className="w-full mt-3 bg-black/40 border border-white/10 rounded-lg p-2.5">
        <div className="flex items-center justify-between text-[11px] text-zinc-400 mb-1">
          <span className="font-medium text-zinc-300">{t.attendee.qrHash}</span>
          <span className="text-[10px] font-mono text-emerald-400/80 uppercase">JWT • {tier}</span>
        </div>
        <p className="font-mono text-[10px] text-zinc-500 truncate">
          {qrToken}
        </p>
      </div>

      {/* Security Notice */}
      <p className="mt-3 text-[11px] text-zinc-400 text-center leading-relaxed flex items-start gap-1.5">
        <AlertCircle className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
        <span>{t.attendee.securityNotice}</span>
      </p>
    </div>
  );
};
