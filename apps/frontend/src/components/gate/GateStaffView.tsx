import React, { useState } from 'react';
import {
  Scan,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  History,
  ShieldCheck,
  ClipboardPaste,
  Zap,
  Camera,
  LogOut,
  Loader2,
} from 'lucide-react';
import { useI18nStore } from '../../lib/i18n/useI18n';
import { useEventStore } from '../../stores/eventStore';
import { notifyToast } from '../../stores/toastStore';

export const GateStaffView: React.FC = () => {
  const { t } = useI18nStore();
  const {
    userTickets,
    gateLogs,
    lastScanResult,
    lastVisionCheckOut,
    validateGateAccess,
    triggerVisionCheckOut,
  } = useEventStore();

  const [qrTokenInput, setQrTokenInput] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [exitCount, setExitCount] = useState<number>(1);
  const [isRecordingExit, setIsRecordingExit] = useState<boolean>(false);

  const handleCheckIn = async (qrToken: string) => {
    setIsScanning(true);
    const result = await validateGateAccess(qrToken);
    setIsScanning(false);

    if (result.status === 'VALID') {
      notifyToast({
        variant: 'success',
        title: t.gate.statusValid,
        description: `${result.ticketId} • ${result.attendeeName}`,
      });
    } else {
      notifyToast({
        variant: 'error',
        title: result.status === 'USED' ? t.gate.statusDuplicate : t.gate.statusInvalid,
        description: result.reason,
      });
    }
  };

  const handleManualSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!qrTokenInput.trim()) return;
    await handleCheckIn(qrTokenInput.trim());
    setQrTokenInput('');
  };

  const handlePasteToken = async () => {
    try {
      const text = await navigator.clipboard?.readText();
      if (text) {
        setQrTokenInput(text.trim());
      }
    } catch {
      // Clipboard API requires user permission
    }
  };

  const handleVisionCheckOut = async () => {
    setIsRecordingExit(true);
    const res = await triggerVisionCheckOut(exitCount);
    setIsRecordingExit(false);
    notifyToast({
      variant: 'info',
      title: t.gate.visionCheckOutSuccess,
      description: `-${res.exitedCount} • Occupancy: ${res.currentCapacity}/${res.totalCapacity} (${res.occupancyPercentage}%)`,
    });
  };

  const validTicket = userTickets.find((tk) => tk.status === 'VALID');
  const usedTicket = userTickets.find((tk) => tk.status === 'USED');
  const transferredTicket = userTickets.find((tk) => tk.status === 'TRANSFERRED');

  return (
    <div className="space-y-6">
      {/* Console Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-amber-500/10 text-amber-300 border border-amber-500/25">
            {t.gate.stationBadge}
          </span>
          <h2 className="text-xl font-bold text-white mt-1.5 tracking-tight">
            {t.gate.title}
          </h2>
          <p className="text-xs text-zinc-400">
            {t.gate.subtitle}
          </p>
        </div>
        <div className="inline-flex items-center gap-2 text-xs font-mono bg-white/[0.03] border border-white/10 px-3 py-2 rounded-xl text-zinc-200 self-start sm:self-auto">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
          <span>{t.gate.turnstileOnline}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Controls (5 cols) */}
        <div className="lg:col-span-5 space-y-6 min-w-0">
          {/* Primary Check-In Form */}
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 backdrop-blur-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-white flex items-center gap-2">
                <ClipboardPaste className="w-4 h-4 text-emerald-400" />
                <span>{t.gate.qrTokenInput}</span>
              </h3>
              <button
                type="button"
                onClick={handlePasteToken}
                className="text-[11px] font-mono text-emerald-400 hover:text-emerald-300 px-2 py-1 rounded-md bg-emerald-500/10 border border-emerald-500/20"
              >
                {t.gate.pasteFromClipboard}
              </button>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {t.gate.qrTokenInputDesc}
            </p>

            <form onSubmit={handleManualSubmit} className="space-y-3">
              <textarea
                value={qrTokenInput}
                onChange={(e) => setQrTokenInput(e.target.value)}
                placeholder={t.gate.qrTokenPlaceholder}
                rows={3}
                className="w-full bg-zinc-950/80 border border-white/10 rounded-xl px-3.5 py-2.5 text-xs text-white font-mono placeholder:text-zinc-600 focus:outline-none focus:border-emerald-500 resize-none"
              />
              <button
                type="submit"
                disabled={!qrTokenInput.trim() || isScanning}
                className="w-full min-h-[44px] py-2.5 px-4 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs transition-all disabled:opacity-40 flex items-center justify-center gap-2"
              >
                {isScanning ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
                <span>{isScanning ? t.gate.scanning : t.gate.checkInButton}</span>
              </button>
            </form>
          </div>

          {/* Edge Vision Check-Out Control (POST /api/v1/vision/check-out) */}
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 backdrop-blur-xl space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-white flex items-center gap-2">
                <Camera className="w-4 h-4 text-sky-400" />
                <span>{t.gate.visionCheckOutTitle}</span>
              </h3>
              <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-sky-500/10 text-sky-300 border border-sky-500/25">
                Vision Edge
              </span>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">
              {t.gate.visionCheckOutDesc}
            </p>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 bg-zinc-950 border border-white/10 rounded-xl p-1">
                {[1, 2, 5].map((val) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setExitCount(val)}
                    className={`min-h-[38px] px-3 rounded-lg text-xs font-mono font-semibold transition-colors ${
                      exitCount === val
                        ? 'bg-sky-500 text-zinc-950'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    -{val}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={handleVisionCheckOut}
                disabled={isRecordingExit}
                className="flex-1 min-h-[44px] px-3 py-2.5 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-semibold transition-all flex items-center justify-center gap-2 disabled:opacity-50"
              >
                {isRecordingExit ? <Loader2 className="w-4 h-4 animate-spin" /> : <LogOut className="w-4 h-4" />}
                <span>{t.gate.visionCheckOutBtn}</span>
              </button>
            </div>

            {lastVisionCheckOut && (
              <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 text-[11px] font-mono text-zinc-300 flex items-center justify-between">
                <span>-{lastVisionCheckOut.exitedCount} exited • {lastVisionCheckOut.timestamp}</span>
                <span className="text-sky-400 font-semibold">
                  {lastVisionCheckOut.currentCapacity}/{lastVisionCheckOut.totalCapacity} ({lastVisionCheckOut.occupancyPercentage}%)
                </span>
              </div>
            )}
          </div>

          {/* Quick Verification Matrix */}
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 backdrop-blur-xl space-y-3">
            <h3 className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider flex items-center gap-2">
              <Zap className="w-3.5 h-3.5 text-emerald-400" />
              <span>{t.gate.quickTestTitle}</span>
            </h3>

            <div className="space-y-2">
              <button
                type="button"
                onClick={() => handleCheckIn(validTicket?.qrToken || validTicket?.id || 'tck_vip_pass_001')}
                disabled={isScanning}
                className="w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/15 border border-emerald-500/25 text-left transition-all"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
                    ✓
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-emerald-300">{t.gate.testValid}</p>
                    <p className="text-[11px] text-zinc-400 font-mono truncate">
                      {validTicket ? `${validTicket.id} (${validTicket.tier})` : 'Valid QR Credential'}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 shrink-0">+1</span>
              </button>

              <button
                type="button"
                onClick={() => handleCheckIn(usedTicket?.qrToken || usedTicket?.id || 'tck_duplicate')}
                disabled={isScanning}
                className="w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl bg-rose-500/10 hover:bg-rose-500/15 border border-rose-500/25 text-left transition-all"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-rose-500/20 text-rose-300 flex items-center justify-center font-bold text-xs shrink-0">
                    ✕
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-rose-300">{t.gate.testDuplicate}</p>
                    <p className="text-[11px] text-zinc-400 font-mono">{t.gate.testDuplicateDesc}</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/20 text-rose-300 shrink-0">409</span>
              </button>

              <button
                type="button"
                onClick={() => handleCheckIn(transferredTicket?.qrToken || transferredTicket?.id || 'tck_resold_transferred')}
                disabled={isScanning}
                className="w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/15 border border-amber-500/25 text-left transition-all"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-300 flex items-center justify-center font-bold text-xs shrink-0">
                    !
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-amber-300">{t.gate.testResold}</p>
                    <p className="text-[11px] text-zinc-400 font-mono">{t.gate.testResoldDesc}</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-300 shrink-0">
                  {t.gate.rejected}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handleCheckIn('bad_sig')}
                disabled={isScanning}
                className="w-full min-h-[44px] flex items-center justify-between p-3 rounded-xl bg-white/[0.02] hover:bg-white/[0.06] border border-white/10 text-left transition-all"
              >
                <div className="flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-lg bg-white/10 text-zinc-300 flex items-center justify-center font-bold text-xs shrink-0">
                    ⚠
                  </span>
                  <div>
                    <p className="text-xs font-semibold text-zinc-300">{t.gate.testInvalid}</p>
                    <p className="text-[11px] text-zinc-500 font-mono">{t.gate.testInvalidDesc}</p>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/5 text-zinc-400 shrink-0">
                  {t.gate.invalid}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Right Verdict & Logs (7 cols) */}
        <div className="lg:col-span-7 space-y-6 min-w-0">
          {/* High-Contrast Gate Verdict Card */}
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-6 backdrop-blur-xl min-h-[220px] flex flex-col justify-center">
            {isScanning ? (
              <div className="text-center py-8 space-y-3">
                <div className="w-10 h-10 rounded-full border-2 border-emerald-400 border-t-transparent animate-spin mx-auto" />
                <p className="text-xs font-mono text-emerald-400">{t.gate.scanning}</p>
              </div>
            ) : lastScanResult ? (
              <div
                className={`p-5 sm:p-6 rounded-2xl border transition-all ${
                  lastScanResult.status === 'VALID'
                    ? 'bg-emerald-950/35 border-emerald-500/40'
                    : lastScanResult.status === 'TRANSFERRED'
                    ? 'bg-amber-950/35 border-amber-500/40'
                    : 'bg-rose-950/40 border-rose-500/45'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`p-3 rounded-xl shrink-0 ${
                      lastScanResult.status === 'VALID'
                        ? 'bg-emerald-500 text-zinc-950'
                        : lastScanResult.status === 'TRANSFERRED'
                        ? 'bg-amber-500 text-zinc-950'
                        : 'bg-rose-500 text-white'
                    }`}
                  >
                    {lastScanResult.status === 'VALID' ? (
                      <CheckCircle2 className="w-7 h-7" />
                    ) : lastScanResult.status === 'USED' ? (
                      <XCircle className="w-7 h-7" />
                    ) : (
                      <AlertTriangle className="w-7 h-7" />
                    )}
                  </div>

                  <div className="space-y-1.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-zinc-400">
                        {lastScanResult.timestamp}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold bg-black/50 border border-white/10 text-zinc-300">
                        {lastScanResult.gate}
                      </span>
                    </div>

                    <h3
                      className={`text-base sm:text-lg font-bold tracking-tight ${
                        lastScanResult.status === 'VALID'
                          ? 'text-emerald-300'
                          : lastScanResult.status === 'TRANSFERRED'
                          ? 'text-amber-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {lastScanResult.status === 'VALID'
                        ? t.gate.statusValid
                        : lastScanResult.status === 'USED'
                        ? t.gate.statusDuplicate
                        : lastScanResult.status === 'TRANSFERRED'
                        ? t.gate.statusResold
                        : lastScanResult.status === 'EXPIRED'
                        ? t.gate.statusExpired
                        : t.gate.statusInvalid}
                    </h3>

                    <p className="text-xs text-zinc-200 leading-relaxed">
                      {lastScanResult.reason}
                    </p>

                    <div className="mt-3 pt-3 border-t border-white/10 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="truncate">
                        <span className="text-zinc-400">Pass: </span>
                        <span className="font-mono text-white font-semibold">{lastScanResult.ticketId}</span>
                      </div>
                      <div className="truncate">
                        <span className="text-zinc-400">{t.gate.attendeeCol}: </span>
                        <span className="text-zinc-100 font-medium">{lastScanResult.attendeeName}</span>
                      </div>
                      {lastScanResult.occupancyPercentage !== undefined && (
                        <>
                          <div>
                            <span className="text-zinc-400">{t.gate.capacity}: </span>
                            <span className="font-mono text-emerald-400 tabular-nums">
                              {lastScanResult.currentCapacity}/{lastScanResult.totalCapacity} ({lastScanResult.occupancyPercentage}%)
                            </span>
                          </div>
                          <div>
                            <span className="text-zinc-400">{t.gate.alertLevelLabel}: </span>
                            <span
                              className={`font-mono font-semibold ${
                                lastScanResult.alertLevel === 'NORMAL'
                                  ? 'text-emerald-400'
                                  : lastScanResult.alertLevel === 'WARNING_SATURATION'
                                  ? 'text-amber-400'
                                  : 'text-rose-400'
                              }`}
                            >
                              {lastScanResult.alertLevel}
                            </span>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 space-y-2">
                <Scan className="w-10 h-10 mx-auto text-zinc-600" />
                <p className="text-xs font-semibold text-zinc-300">
                  {t.gate.waitingScan}
                </p>
                <p className="text-[11px] text-zinc-500 max-w-sm mx-auto">
                  {t.gate.waitingScanDesc}
                </p>
              </div>
            )}
          </div>

          {/* Audit Table */}
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-semibold text-white flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-400" />
                <span>{t.gate.gateHistory}</span>
              </h3>
              <span className="text-[11px] font-mono text-zinc-400 tabular-nums">
                {gateLogs.length} {t.gate.records}
              </span>
            </div>

            {gateLogs.length === 0 ? (
              <div className="text-center py-10 border border-dashed border-white/10 rounded-xl">
                <p className="text-xs font-medium text-zinc-300">{t.gate.gateLogEmpty}</p>
                <p className="text-[11px] text-zinc-500 mt-1">{t.gate.gateLogEmptyDesc}</p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-white/10 text-[11px] text-zinc-400 font-mono">
                      <th className="pb-2.5 pr-3">{t.gate.timeCol}</th>
                      <th className="pb-2.5 pr-3">ID</th>
                      <th className="pb-2.5 pr-3">{t.gate.attendeeCol}</th>
                      <th className="pb-2.5">{t.gate.statusCol}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/5">
                    {gateLogs.slice(0, 15).map((log) => (
                      <tr key={log.id} className="hover:bg-white/[0.02] transition-colors">
                        <td className="py-2.5 pr-3 font-mono text-zinc-400 text-[11px] whitespace-nowrap">
                          {log.timestamp}
                        </td>
                        <td className="py-2.5 pr-3 font-mono font-medium text-zinc-100 text-[11px] whitespace-nowrap">
                          {log.ticketId.substring(0, 16)}
                        </td>
                        <td className="py-2.5 pr-3 text-zinc-300 truncate max-w-[160px]">
                          {log.attendeeName}
                        </td>
                        <td className="py-2.5">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-semibold whitespace-nowrap ${
                              log.status === 'VALID'
                                ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/25'
                                : log.status === 'EGRESS'
                                ? 'bg-sky-500/15 text-sky-300 border border-sky-500/25'
                                : log.status === 'TRANSFERRED'
                                ? 'bg-amber-500/15 text-amber-300 border border-amber-500/25'
                                : 'bg-rose-500/15 text-rose-300 border border-rose-500/25'
                            }`}
                          >
                            {log.status}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
