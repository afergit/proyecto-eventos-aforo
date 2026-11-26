import React, { useEffect, useState } from 'react';
import {
  Users,
  AlertTriangle,
  Radio,
  Zap,
  TrendingUp,
  ShieldAlert,
  RotateCcw,
  UserPlus,
  UserMinus,
  CheckCircle2,
} from 'lucide-react';
import { useI18nStore } from '../../lib/i18n/useI18n';
import { useEventStore } from '../../stores/eventStore';
import { telemetryWs } from '../../lib/api/client';

export const OrganizerDashboard: React.FC = () => {
  const { t } = useI18nStore();
  const {
    currentCapacity,
    totalCapacity,
    simulateBurstEntry,
    simulateExit,
    resetCapacity,
  } = useEventStore();

  const [wsLive, setWsLive] = useState<boolean>(telemetryWs.getIsLive());
  const [telemetryEvents, setTelemetryEvents] = useState<
    { id: string; time: string; text: string; type: 'in' | 'out' | 'alert' }[]
  >([
    {
      id: 'e-1',
      time: '19:44:18',
      text: 'Entrada registrada en Torniquete #1 (+1 asistente)',
      type: 'in',
    },
    {
      id: 'e-2',
      time: '19:43:02',
      text: 'Entrada VIP validada en Torniquete #2 (+1 asistente)',
      type: 'in',
    },
    {
      id: 'e-3',
      time: '19:40:11',
      text: 'Salida de asistentes por Puerta Emergencia Sur (-2 personas)',
      type: 'out',
    },
  ]);

  // Subscribe to telemetry WebSocket feed
  useEffect(() => {
    const unsubscribe = telemetryWs.subscribe((data) => {
      setWsLive(telemetryWs.getIsLive());
      if (data.lastScan) {
        setTelemetryEvents((prev) => [
          {
            id: `evt-${Date.now()}-${Math.random()}`,
            time: data.lastScan?.timestamp || new Date().toLocaleTimeString(),
            text: `${data.lastScan?.status === 'VALID' ? 'Acceso Válido' : 'Rechazo'}: ${data.lastScan?.attendeeName} (${data.lastScan?.tier}) en ${data.lastScan?.gate}`,
            type: data.lastScan?.status === 'VALID' ? 'in' : 'alert',
          },
          ...prev.slice(0, 15),
        ]);
      }
    });

    return () => unsubscribe();
  }, []);

  const occupancyPercent = Math.round((currentCapacity / totalCapacity) * 100);
  const availableSpots = Math.max(0, totalCapacity - currentCapacity);

  // Determine saturation status
  let statusColor = 'text-emerald-400 bg-emerald-500/10 border-emerald-500/30';
  let statusText = t.organizer.statusNormal;
  let barGradient = 'from-emerald-500 to-teal-400';
  let isAlertActive = false;

  if (occupancyPercent >= 100) {
    statusColor = 'text-rose-400 bg-rose-500/20 border-rose-500/50 animate-pulse';
    statusText = t.organizer.statusOvercapacity;
    barGradient = 'from-rose-600 to-red-500';
    isAlertActive = true;
  } else if (occupancyPercent >= 90) {
    statusColor = 'text-rose-400 bg-rose-500/20 border-rose-500/40';
    statusText = t.organizer.statusCritical;
    barGradient = 'from-amber-500 to-rose-500';
    isAlertActive = true;
  } else if (occupancyPercent >= 80) {
    statusColor = 'text-amber-400 bg-amber-500/20 border-amber-500/30';
    statusText = t.organizer.statusWarning;
    barGradient = 'from-emerald-500 to-amber-500';
  }

  const handleSimulateThresholdAlert = () => {
    // Jump straight to 95% capacity for instant demo presentation
    const target = Math.round(totalCapacity * 0.95);
    const delta = target - currentCapacity;
    if (delta > 0) {
      simulateBurstEntry(delta);
    }
  };

  return (
    <div className="space-y-6">
      {/* Dashboard Title & Connection Status */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-800 pb-4">
        <div>
          <span className="px-2.5 py-0.5 rounded text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-400 border border-emerald-500/30">
            TELEMETRÍA EN TIEMPO REAL • ORGANIZADOR
          </span>
          <h2 className="text-xl font-bold text-white mt-1">
            {t.organizer.title}
          </h2>
          <p className="text-xs text-slate-400">
            {t.organizer.subtitle}
          </p>
        </div>

        {/* WebSocket Connection State Pill */}
        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono">
          <Radio className={`w-3.5 h-3.5 ${wsLive ? 'text-emerald-400 animate-pulse' : 'text-blue-400'}`} />
          <span className="text-slate-300">
            {wsLive ? t.organizer.wsLive : t.organizer.wsSimulated}
          </span>
        </div>
      </div>

      {/* Saturation Alert Banner (Appears when >= 90%) */}
      {isAlertActive && (
        <div className="p-4 rounded-2xl bg-rose-950/40 border border-rose-500/60 shadow-xl shadow-rose-950/50 text-rose-300 text-xs flex items-center justify-between gap-3 animate-in zoom-in-95">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 shrink-0">
              <ShieldAlert className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <p className="font-bold text-white text-sm">
                {t.organizer.alertBanner}
              </p>
              <p className="text-[11px] text-rose-400 mt-0.5">
                Capacidad actual: {occupancyPercent}% ({currentCapacity} / {totalCapacity} personas). Cerrando compuertas perimetrales preventivas.
              </p>
            </div>
          </div>
          <button
            onClick={() => simulateExit(100)}
            className="hidden sm:inline-flex px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs transition-colors shrink-0"
          >
            Evacuar / Salida Rápida
          </button>
        </div>
      )}

      {/* 4 Metric KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Metric 1: Current Capacity */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>{t.organizer.currentOccupancy}</span>
            <Users className="w-4 h-4 text-emerald-400" />
          </div>
          <p className="text-3xl font-black text-white font-mono tracking-tight">
            {currentCapacity.toLocaleString()}
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-400">
            <TrendingUp className="w-3.5 h-3.5" />
            <span>Telemetría continua</span>
          </div>
        </div>

        {/* Metric 2: Max Allowed Capacity */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>{t.organizer.maxCapacity}</span>
            <ShieldAlert className="w-4 h-4 text-slate-400" />
          </div>
          <p className="text-3xl font-black text-white font-mono tracking-tight">
            {totalCapacity.toLocaleString()}
          </p>
          <p className="mt-2 text-[11px] text-slate-500">
            Límite regulatorio de Defensa Civil
          </p>
        </div>

        {/* Metric 3: Occupancy Rate % */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>{t.organizer.occupancyRate}</span>
            <Zap className="w-4 h-4 text-amber-400" />
          </div>
          <div className="flex items-baseline gap-2">
            <p className="text-3xl font-black text-white font-mono tracking-tight">
              {occupancyPercent}%
            </p>
          </div>
          <div className="mt-2">
            <span className={`px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${statusColor}`}>
              {statusText}
            </span>
          </div>
        </div>

        {/* Metric 4: Remaining Available Spots */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl">
          <div className="flex items-center justify-between text-slate-400 text-xs mb-2">
            <span>{t.organizer.availableSpots}</span>
            <CheckCircle2 className="w-4 h-4 text-teal-400" />
          </div>
          <p className="text-3xl font-black text-white font-mono tracking-tight">
            {availableSpots.toLocaleString()}
          </p>
          <p className="mt-2 text-[11px] text-slate-500">
            Plazas libres en el recinto
          </p>
        </div>
      </div>

      {/* Real-time Saturation Gauge Bar */}
      <div className="bg-slate-900 border border-slate-800 rounded-2xl p-6 shadow-xl space-y-3">
        <div className="flex items-center justify-between text-xs font-semibold text-slate-300">
          <span className="flex items-center gap-2">
            <span>Barra de Saturación del Recinto</span>
            <span className="font-mono text-slate-400 text-[11px]">
              ({currentCapacity} / {totalCapacity})
            </span>
          </span>
          <span className="font-mono text-emerald-400">{occupancyPercent}%</span>
        </div>

        {/* Progress Bar with Colored Gradient */}
        <div className="w-full h-4 bg-slate-950 rounded-full p-0.5 border border-slate-800 overflow-hidden">
          <div
            className={`h-full rounded-full bg-gradient-to-r ${barGradient} transition-all duration-700 ease-out`}
            style={{ width: `${Math.min(100, occupancyPercent)}%` }}
          />
        </div>

        <div className="flex justify-between text-[10px] font-mono text-slate-500 pt-1">
          <span>0 (Vacío)</span>
          <span>80% (Preventivo)</span>
          <span>90% (Saturación)</span>
          <span>100% (Aforo Máximo)</span>
        </div>
      </div>

      {/* Grid: Demo Traffic Injector + Real-time Telemetry Stream */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Traffic Injector for 5-Minute Evaluation (5 cols) */}
        <div className="lg:col-span-5 bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-4">
          <div>
            <h3 className="text-xs font-bold text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span>{t.organizer.trafficSimulator}</span>
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Controla el flujo de personas en directo para demostrar la reacción del aforo en tiempo real.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              onClick={() => simulateBurstEntry(5)}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-600/20 hover:bg-emerald-600/30 border border-emerald-500/40 text-emerald-300 text-xs font-semibold transition-all active:scale-95"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{t.organizer.simulateBurstEntrance}</span>
            </button>

            <button
              onClick={() => simulateExit(3)}
              className="flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 text-xs font-semibold transition-all active:scale-95"
            >
              <UserMinus className="w-3.5 h-3.5" />
              <span>{t.organizer.simulateExit}</span>
            </button>
          </div>

          {/* Preset Buttons: Jump to 95% (Demo Alert) & Reset */}
          <div className="space-y-2 pt-2 border-t border-slate-800">
            <button
              onClick={handleSimulateThresholdAlert}
              className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-rose-600/20 hover:bg-rose-600/30 border border-rose-500/50 text-rose-300 text-xs font-bold transition-all active:scale-95"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              <span>Disparar Alerta de Aforo Crítico (95%)</span>
            </button>

            <button
              onClick={resetCapacity}
              className="w-full flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 text-xs font-mono transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.organizer.resetCapacity}</span>
            </button>
          </div>
        </div>

        {/* Right: Real-time Telemetry Stream Feed (7 cols) */}
        <div className="lg:col-span-7 bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-xl space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
              <span>{t.organizer.liveFeed}</span>
            </h3>
            <span className="text-[10px] font-mono text-emerald-400 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
              WebSocket Stream
            </span>
          </div>

          <div className="space-y-2 max-h-[220px] overflow-y-auto pr-1">
            {telemetryEvents.map((evt) => (
              <div
                key={evt.id}
                className="flex items-start justify-between gap-3 p-2.5 rounded-xl bg-slate-950/60 border border-slate-800/80 text-xs hover:border-slate-700 transition-colors"
              >
                <div className="flex items-center gap-2">
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      evt.type === 'in'
                        ? 'bg-emerald-400'
                        : evt.type === 'out'
                        ? 'bg-blue-400'
                        : 'bg-rose-400'
                    }`}
                  />
                  <span className="text-slate-300 text-[11px] leading-tight">
                    {evt.text}
                  </span>
                </div>
                <span className="font-mono text-[10px] text-slate-500 shrink-0">
                  {evt.time}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
