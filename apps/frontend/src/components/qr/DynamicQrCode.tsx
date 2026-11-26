import React, { useEffect, useState, useCallback } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { ShieldCheck, RefreshCw, AlertCircle, Copy, Check } from 'lucide-react';
import { useI18nStore } from '../../lib/i18n/useI18n';
import { useEventStore } from '../../stores/eventStore';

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

  // 300-second cryptographic rotation countdown
  useEffect(() => {
    setSecondsLeft(expiresInSeconds);
    const interval = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          rotateQrToken(ticketId);
          return expiresInSeconds;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [ticketId, expiresInSeconds, rotateQrToken]);

  const handleCopyToken = useCallback(() => {
    navigator.clipboard?.writeText(qrToken);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }, [qrToken]);

  const handleRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await rotateQrToken(ticketId);
    setSecondsLeft(expiresInSeconds);
    setIsRefreshing(false);
  }, [ticketId, expiresInSeconds, rotateQrToken]);

  const progressPercent = (secondsLeft / expiresInSeconds) * 100;
  const minutesLeft = Math.floor(secondsLeft / 60);
  const secsLeft = secondsLeft % 60;
  const timeDisplay = `${minutesLeft}:${secsLeft.toString().padStart(2, '0')}`;

  return (
    <div className="flex flex-col items-center bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl relative overflow-hidden">
      {/* Dynamic Radar Glow Indicator */}
      <div className="absolute top-3 right-3 flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-emerald-400 text-xs font-mono font-medium">
        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-ping"></span>
        <span>DYNAMIC QR</span>
      </div>

      {/* Real QR Code rendered via qrcode.react */}
      <div className="relative mt-2 p-3 bg-white rounded-xl shadow-inner">
        <QRCodeSVG
          value={qrToken}
          size={208}
          level="H"
          includeMargin={false}
          bgColor="#ffffff"
          fgColor="#090d16"
          className="w-44 h-44 sm:w-52 sm:h-52"
        />

        {/* Center Security Badge Icon (safe with level H 30% error correction) */}
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-8 h-8 rounded-lg bg-emerald-600 text-white flex items-center justify-center shadow-md border-2 border-white">
            <ShieldCheck className="w-4 h-4" />
          </div>
        </div>
      </div>

      {/* Countdown Timer Bar */}
      <div className="w-full mt-5">
        <div className="flex justify-between items-center text-xs text-slate-400 mb-1.5 font-medium">
          <span className="flex items-center gap-1">
            <RefreshCw className={`w-3.5 h-3.5 ${secondsLeft <= 30 ? 'text-amber-400 animate-spin' : 'text-slate-400'}`} />
            {t.attendee.qrRotatingIn}
          </span>
          <span className={`font-mono font-bold ${secondsLeft <= 30 ? 'text-rose-400 animate-pulse' : 'text-emerald-400'}`}>
            {timeDisplay}
          </span>
        </div>
        <div className="w-full h-1.5 bg-slate-800 rounded-full overflow-hidden">
          <div
            className={`h-full transition-all duration-1000 ease-linear rounded-full ${
              secondsLeft > 60 ? 'bg-emerald-500' : secondsLeft > 30 ? 'bg-amber-400' : 'bg-rose-500'
            }`}
            style={{ width: `${progressPercent}%` }}
          />
        </div>
      </div>

      {/* Copy QR Token Button (crucial for demo flow: attendee copies -> staff pastes) */}
      <button
        onClick={handleCopyToken}
        className="w-full mt-4 flex items-center justify-center gap-2 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/30 transition-all active:scale-[0.98]"
      >
        {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
        {copied ? t.attendee.copiedToken : t.attendee.copyQrToken}
      </button>

      {/* QR Token Hash Display (truncated) */}
      <div className="w-full mt-3 bg-slate-950 border border-slate-800/80 rounded-lg p-2.5">
        <div className="flex items-center justify-between text-xs text-slate-400 mb-1">
          <span className="font-medium text-slate-300">{t.attendee.qrHash}</span>
          <span className="text-[10px] font-mono text-emerald-400/60">JWT {tier}</span>
        </div>
        <p className="font-mono text-[10px] text-slate-500 truncate bg-slate-900/60 p-1.5 rounded border border-slate-800">
          {qrToken}
        </p>
      </div>

      {/* Instant Refresh Button */}
      <button
        onClick={handleRefresh}
        disabled={isRefreshing}
        className="mt-3 w-full flex items-center justify-center gap-2 py-2 px-3 text-xs font-medium text-slate-300 bg-slate-800/80 hover:bg-slate-800 hover:text-white rounded-lg border border-slate-700/60 transition-all active:scale-[0.98] disabled:opacity-50"
      >
        <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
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
