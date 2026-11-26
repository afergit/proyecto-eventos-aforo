import React, { useState } from 'react';
import {
  Scan,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  History,
  ShieldCheck,
  Search,
  Sparkles,
  Ticket,
} from 'lucide-react';
import { useI18nStore } from '../../lib/i18n/useI18n';
import { useEventStore, type GateLogEntry } from '../../stores/eventStore';

export const GateStaffView: React.FC = () => {
  const { t } = useI18nStore();
  const {
    userTickets,
    gateLogs,
    lastScanResult,
    validateGateAccess,
    clearLastScanResult,
  } = useEventStore();

  const [manualInput, setManualInput] = useState<string>('');
  const [isScanning, setIsScanning] = useState<boolean>(false);

  const handleSimulateScan = (ticketCodeOrHash: string) => {
    setIsScanning(true);
    setTimeout(() => {
      validateGateAccess(ticketCodeOrHash);
      setIsScanning(false);
    }, 400);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput.trim()) return;
    handleSimulateScan(manualInput.trim());
    setManualInput('');
  };

  // Find sample ticket for quick demo buttons
  const validTicket = userTickets.find((t) => t.status === 'VALID');
  const usedTicket = userTickets.find((t) => t.status === 'USED') || { id: 'TCK-USIL-GEN-102_DUPLICATE' };
  const resoldTicket = userTickets.find((t) => t.status === 'RESOLD') || { id: 'TCK-USIL-VIP-701_RESOLD' };

  return (
    <div className="space-y-6">
      {/* Station Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-amber-500/10 text-amber-400 border border-amber-500/30">
            PUESTO DE CONTROL • STAFF
          </span>
          <h2 className="text-xl font-bold text-white mt-1">
            {t.gate.title}
          </h2>
          <p className="text-xs text-slate-400">
            {t.gate.subtitle}
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl text-slate-300">
          <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse"></span>
          <span>Torniquete #01 - Online</span>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left Column: QR Scanner & Test Simulation (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Quick Scanner Simulator Actions (Crucial for 5-minute Demo!) */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider mb-3 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-emerald-400" />
              <span>Simulador de Escáner Rápido (Demo Técnica)</span>
            </h3>

            <div className="space-y-2">
              <button
                onClick={() => handleSimulateScan(validTicket?.id || 'TCK-USIL-VIP-701')}
                disabled={isScanning}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-emerald-950/30 hover:bg-emerald-950/60 border border-emerald-500/40 text-left transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-emerald-500/20 text-emerald-400 flex items-center justify-center font-bold text-xs">
                    ✓
                  </div>
                  <div>
                    <p className="text-xs font-bold text-emerald-300">
                      Escanear Entrada Válida
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono">
                      {validTicket ? `${validTicket.id} (${validTicket.tier})` : 'Entrada VIP válida'}
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-400">
                  Acceso +1
                </span>
              </button>

              <button
                onClick={() => handleSimulateScan('TCK-USIL-GEN-102_DUPLICATE')}
                disabled={isScanning}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-rose-950/30 hover:bg-rose-950/60 border border-rose-500/40 text-left transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-rose-500/20 text-rose-400 flex items-center justify-center font-bold text-xs">
                    ✕
                  </div>
                  <div>
                    <p className="text-xs font-bold text-rose-300">
                      Probar Entrada Duplicada (Fraude)
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono">
                      Ya escaneada previamente
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-rose-500/20 text-rose-400">
                  Rechazo
                </span>
              </button>

              <button
                onClick={() => handleSimulateScan('TCK-USIL-RESOLD_REVENTA')}
                disabled={isScanning}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-amber-950/30 hover:bg-amber-950/60 border border-amber-500/40 text-left transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold text-xs">
                    !
                  </div>
                  <div>
                    <p className="text-xs font-bold text-amber-300">
                      Probar Entrada en Reventa
                    </p>
                    <p className="text-[11px] text-slate-400 font-mono">
                      Código original revocado
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-amber-500/20 text-amber-400">
                  Invalidada
                </span>
              </button>

              <button
                onClick={() => handleSimulateScan('TCK-QR-EXPIRED-TOKEN')}
                disabled={isScanning}
                className="w-full flex items-center justify-between p-3 rounded-xl bg-slate-950/40 hover:bg-slate-800 border border-slate-800 text-left transition-all group"
              >
                <div className="flex items-center gap-2.5">
                  <div className="w-7 h-7 rounded-lg bg-slate-800 text-slate-300 flex items-center justify-center font-bold text-xs">
                    ⏱
                  </div>
                  <div>
                    <p className="text-xs font-bold text-slate-300">
                      Probar Token QR Expirado
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      Superó los 30s de vigencia
                    </p>
                  </div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-slate-800 text-slate-400">
                  Caducado
                </span>
              </button>
            </div>
          </div>

          {/* Manual Voucher / Ticket ID Validation Form */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <h3 className="text-xs font-bold text-white mb-2 flex items-center gap-2">
              <Search className="w-4 h-4 text-emerald-400" />
              <span>{t.gate.manualVoucher}</span>
            </h3>
            <p className="text-xs text-slate-400 mb-3">
              Ingresa Ticket ID, Voucher corporativo o Hash criptográfico:
            </p>

            <form onSubmit={handleManualSubmit} className="space-y-3">
              <input
                type="text"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                placeholder={t.gate.voucherPlaceholder}
                className="w-full bg-slate-950 border border-slate-800 rounded-xl px-3 py-2.5 text-xs text-white font-mono placeholder:text-slate-600 focus:outline-none focus:border-emerald-500"
              />
              <button
                type="submit"
                disabled={!manualInput.trim()}
                className="w-full py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs shadow-md shadow-emerald-600/20 transition-all disabled:opacity-40"
              >
                {t.gate.validateVoucher}
              </button>
            </form>
          </div>
        </div>

        {/* Right Column: Instant Result Screen & Audit Log (7 cols) */}
        <div className="lg:col-span-7 space-y-6">
          {/* Instant Validation Result Card */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl min-h-[220px] flex flex-col justify-center">
            {isScanning ? (
              <div className="text-center py-8 space-y-3">
                <div className="w-12 h-12 rounded-full border-4 border-emerald-500 border-t-transparent animate-spin mx-auto" />
                <p className="text-xs font-mono text-emerald-400 animate-pulse">
                  {t.gate.scanning}
                </p>
              </div>
            ) : lastScanResult ? (
              <div
                className={`p-6 rounded-2xl border transition-all animate-in zoom-in-95 ${
                  lastScanResult.status === 'VALID'
                    ? 'bg-emerald-950/40 border-emerald-500/50'
                    : lastScanResult.status === 'USED'
                    ? 'bg-rose-950/40 border-rose-500/50'
                    : 'bg-amber-950/40 border-amber-500/50'
                }`}
              >
                <div className="flex items-start gap-4">
                  <div
                    className={`p-3 rounded-2xl shrink-0 ${
                      lastScanResult.status === 'VALID'
                        ? 'bg-emerald-500 text-white'
                        : lastScanResult.status === 'USED'
                        ? 'bg-rose-500 text-white'
                        : 'bg-amber-500 text-white'
                    }`}
                  >
                    {lastScanResult.status === 'VALID' ? (
                      <CheckCircle2 className="w-8 h-8" />
                    ) : lastScanResult.status === 'USED' ? (
                      <XCircle className="w-8 h-8" />
                    ) : (
                      <AlertTriangle className="w-8 h-8" />
                    )}
                  </div>

                  <div className="space-y-1 flex-1">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-mono font-bold text-slate-400">
                        {lastScanResult.timestamp}
                      </span>
                      <span className="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-slate-900 text-slate-300">
                        {lastScanResult.gate}
                      </span>
                    </div>

                    <h3
                      className={`text-base font-black tracking-tight ${
                        lastScanResult.status === 'VALID'
                          ? 'text-emerald-400'
                          : lastScanResult.status === 'USED'
                          ? 'text-rose-400'
                          : 'text-amber-400'
                      }`}
                    >
                      {lastScanResult.status === 'VALID'
                        ? t.gate.statusValid
                        : lastScanResult.status === 'USED'
                        ? t.gate.statusDuplicate
                        : t.gate.statusResold}
                    </h3>

                    <p className="text-xs text-slate-300 font-medium">
                      {lastScanResult.reason}
                    </p>

                    <div className="mt-3 pt-3 border-t border-slate-800/80 grid grid-cols-2 gap-2 text-xs">
                      <div>
                        <span className="text-slate-400">Ticket: </span>
                        <span className="font-mono text-white font-bold">{lastScanResult.ticketId}</span>
                      </div>
                      <div>
                        <span className="text-slate-400">Asistente: </span>
                        <span className="text-white font-medium">{lastScanResult.attendeeName}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-8 text-slate-500 space-y-2">
                <Scan className="w-12 h-12 mx-auto stroke-1 text-slate-600" />
                <p className="text-xs font-medium text-slate-400">
                  Esperando escaneo en el torniquete...
                </p>
                <p className="text-[11px] text-slate-600">
                  Usa los botones de prueba rápida para simular lecturas ópticas de QR.
                </p>
              </div>
            )}
          </div>

          {/* Gate Access Audit History Table */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-white flex items-center gap-2">
                <History className="w-4 h-4 text-emerald-400" />
                <span>{t.gate.gateHistory}</span>
              </h3>
              <span className="text-[11px] font-mono text-slate-400">
                {gateLogs.length} registros
              </span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-slate-800 text-[11px] text-slate-400 font-mono">
                    <th className="pb-2">{t.gate.timeCol}</th>
                    <th className="pb-2">Ticket</th>
                    <th className="pb-2">{t.gate.attendeeCol}</th>
                    <th className="pb-2">{t.gate.statusCol}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/60 font-sans">
                  {gateLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-slate-800/40 transition-colors">
                      <td className="py-2.5 font-mono text-slate-400 text-[11px]">
                        {log.timestamp}
                      </td>
                      <td className="py-2.5 font-mono font-medium text-white text-[11px]">
                        {log.ticketId}
                      </td>
                      <td className="py-2.5 text-slate-300">
                        {log.attendeeName}
                      </td>
                      <td className="py-2.5">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-mono font-bold ${
                            log.status === 'VALID'
                              ? 'bg-emerald-500/20 text-emerald-400'
                              : log.status === 'USED'
                              ? 'bg-rose-500/20 text-rose-400'
                              : 'bg-amber-500/20 text-amber-400'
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
          </div>
        </div>
      </div>
    </div>
  );
};
