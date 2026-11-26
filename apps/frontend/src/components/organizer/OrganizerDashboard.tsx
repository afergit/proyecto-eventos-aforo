import React, { useEffect, useState, useCallback } from 'react';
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
  Send,
  Bot,
  Camera,
  Loader2,
} from 'lucide-react';
import { useI18nStore } from '../../lib/i18n/useI18n';
import { useEventStore } from '../../stores/eventStore';
import { telemetryWs, ApiClient, type WebSocketConnectionState } from '../../lib/api/client';
import { notifyToast } from '../../stores/toastStore';

interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
}

export const OrganizerDashboard: React.FC = () => {
  const { t } = useI18nStore();
  const {
    currentCapacity,
    totalCapacity,
    isHydrating,
    hasHydratedLive,
    syncTelemetryFromBackend,
    triggerVisionCheckOut,
    simulateBurstEntry,
    resetCapacity,
  } = useEventStore();

  const [wsStatus, setWsStatus] = useState<WebSocketConnectionState>(telemetryWs.getStatus());
  const [telemetryEvents, setTelemetryEvents] = useState<
    { id: string; time: string; text: string; type: 'in' | 'out' | 'alert' }[]
  >([
    {
      id: 'e-1',
      time: '19:44:18',
      text: 'Turnstile #1 check-in (+1)',
      type: 'in',
    },
    {
      id: 'e-2',
      time: '19:43:02',
      text: 'VIP Fast-Track #2 validated (+1)',
      type: 'in',
    },
  ]);

  // Operational AI Assistant state
  const [isAssistantOpen, setIsAssistantOpen] = useState<boolean>(true);
  const [assistantInput, setAssistantInput] = useState<string>('');
  const [assistantMessages, setAssistantMessages] = useState<AssistantMessage[]>([
    {
      id: 'welcome',
      role: 'assistant',
      content: t.organizer.assistantWelcome,
      timestamp: new Date().toLocaleTimeString(),
    },
  ]);
  const [isAssistantLoading, setIsAssistantLoading] = useState<boolean>(false);

  // Resilient WebSocket subscription with exponential backoff + HTTP telemetry fallback
  useEffect(() => {
    telemetryWs.reconnectIfDisconnected();
    void syncTelemetryFromBackend();

    const unsubStatus = telemetryWs.subscribeStatus((status) => {
      setWsStatus(status);
    });

    const httpFallbackTimer = setInterval(() => {
      if (telemetryWs.getStatus() !== 'CONNECTED') {
        void syncTelemetryFromBackend();
      }
    }, 5000);

    const unsubscribe = telemetryWs.subscribe((data) => {
      if (data.isLiveWs && typeof data.currentCapacity === 'number') {
        useEventStore.setState((s) => ({
          currentCapacity: data.currentCapacity,
          totalCapacity: data.totalCapacity || s.totalCapacity,
        }));
      }
      if (data.lastScan) {
        const isEgress = data.lastScan.status === 'EGRESS';
        const isValid = data.lastScan.status === 'VALID';
        setTelemetryEvents((prev) => [
          {
            id: `evt-${Date.now()}-${Math.random()}`,
            time: data.lastScan?.timestamp || new Date().toLocaleTimeString(),
            text: isEgress
              ? `VISION EXIT: ${data.lastScan?.ticketId} @ ${data.lastScan?.gate}`
              : `${isValid ? 'CHECK-IN' : 'BLOCKED'}: ${data.lastScan?.attendeeName} (${data.lastScan?.tier}) @ ${data.lastScan?.gate}`,
            type: isEgress ? 'out' : isValid ? 'in' : 'alert',
          },
          ...prev.slice(0, 15),
        ]);
      }
    });

    return () => {
      clearInterval(httpFallbackTimer);
      unsubStatus();
      unsubscribe();
    };
  }, [syncTelemetryFromBackend]);

  const occupancyPercent = totalCapacity > 0 ? Math.round((currentCapacity / totalCapacity) * 100) : 0;
  const availableSpots = Math.max(0, totalCapacity - currentCapacity);

  // Determine threshold styling (NORMAL -> WARNING >= 80% -> CRITICAL >= 90%)
  let statusColor = 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30';
  let statusText = t.organizer.statusNormal;
  let barGradient = 'from-emerald-500 to-teal-400';
  let isAlertActive = false;

  if (occupancyPercent >= 100) {
    statusColor = 'text-rose-300 bg-rose-500/20 border-rose-500/50 animate-pulse';
    statusText = t.organizer.statusOvercapacity;
    barGradient = 'from-rose-600 to-red-500';
    isAlertActive = true;
  } else if (occupancyPercent >= 90) {
    statusColor = 'text-rose-300 bg-rose-500/15 border-rose-500/40';
    statusText = t.organizer.statusCritical;
    barGradient = 'from-amber-500 to-rose-500';
    isAlertActive = true;
  } else if (occupancyPercent >= 80) {
    statusColor = 'text-amber-300 bg-amber-500/15 border-amber-500/35';
    statusText = t.organizer.statusWarning;
    barGradient = 'from-emerald-500 to-amber-500';
  }

  const handleSimulateThresholdAlert = () => {
    const target = Math.round(totalCapacity * 0.95);
    const delta = target - currentCapacity;
    if (delta > 0) {
      simulateBurstEntry(delta);
    }
  };

  const handleVisionExit = async (count: number) => {
    const res = await triggerVisionCheckOut(count);
    notifyToast({
      variant: 'info',
      title: `Vision Egress -${res.exitedCount}`,
      description: `${res.currentCapacity}/${res.totalCapacity} (${res.occupancyPercentage}%)`,
    });
  };

  const handleAssistantSend = useCallback(async () => {
    if (!assistantInput.trim() || isAssistantLoading) return;

    const query = assistantInput.trim();
    const userMsg: AssistantMessage = {
      id: `msg-${Date.now()}`,
      role: 'user',
      content: query,
      timestamp: new Date().toLocaleTimeString(),
    };

    setAssistantMessages((prev) => [...prev, userMsg]);
    setAssistantInput('');
    setIsAssistantLoading(true);

    const response = await ApiClient.askAssistant(query);

    const assistantMsg: AssistantMessage = {
      id: `msg-${Date.now()}-reply`,
      role: 'assistant',
      content: response.data?.reply || response.error || 'No response available.',
      timestamp: new Date().toLocaleTimeString(),
    };

    setAssistantMessages((prev) => [...prev, assistantMsg]);
    setIsAssistantLoading(false);
  }, [assistantInput, isAssistantLoading]);

  const wsBadgeStyle =
    wsStatus === 'CONNECTED'
      ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
      : wsStatus === 'RECONNECTING'
      ? 'border-amber-500/30 bg-amber-500/10 text-amber-300'
      : 'border-white/10 bg-white/[0.03] text-zinc-300';

  const wsBadgeText =
    wsStatus === 'CONNECTED'
      ? t.organizer.wsLive
      : wsStatus === 'RECONNECTING'
      ? t.organizer.wsReconnecting
      : t.organizer.wsSimulated;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-white/10 pb-4">
        <div>
          <span className="px-2.5 py-0.5 rounded-full text-[10px] font-mono font-semibold bg-emerald-500/10 text-emerald-300 border border-emerald-500/25">
            {t.organizer.badge}
          </span>
          <h2 className="text-xl font-bold text-white mt-1.5 tracking-tight">
            {t.organizer.title}
          </h2>
          <p className="text-xs text-zinc-400">
            {t.organizer.subtitle}
          </p>
        </div>

        {/* Resilient WebSocket Connection Badge */}
        <div className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-mono self-start sm:self-auto ${wsBadgeStyle}`}>
          <Radio
            className={`w-3.5 h-3.5 ${
              wsStatus === 'CONNECTED'
                ? 'text-emerald-400 animate-pulse'
                : wsStatus === 'RECONNECTING'
                ? 'text-amber-400 animate-ping'
                : 'text-sky-400'
            }`}
          />
          <span>{wsBadgeText}</span>
        </div>
      </div>

      {/* Critical Saturation Alert Banner */}
      {isAlertActive && (
        <div className="p-4 rounded-2xl bg-rose-950/35 border border-rose-500/45 text-rose-200 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-3">
            <div className="p-2 rounded-xl bg-rose-500/20 text-rose-400 shrink-0">
              <ShieldAlert className="w-5 h-5 animate-bounce" />
            </div>
            <div>
              <p className="font-semibold text-white text-sm">
                {t.organizer.alertBanner}
              </p>
              <p className="text-[11px] text-rose-300 mt-0.5 font-mono tabular-nums">
                {t.organizer.capacityDetail}: {occupancyPercent}% ({currentCapacity} / {totalCapacity})
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void handleVisionExit(10)}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs transition-colors shrink-0 flex items-center justify-center gap-1.5"
          >
            <Camera className="w-3.5 h-3.5" />
            <span>{t.organizer.emergencyExit}</span>
          </button>
        </div>
      )}

      {/* KPI Metric Cards */}
      {isHydrating && !hasHydratedLive ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((idx) => (
            <div key={idx} className="h-32 rounded-2xl bg-white/[0.03] border border-white/10 animate-pulse p-5" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between text-zinc-400 text-xs mb-2">
              <span>{t.organizer.currentOccupancy}</span>
              <Users className="w-4 h-4 text-emerald-400" />
            </div>
            <p className="text-3xl font-bold text-white font-mono tracking-tight tabular-nums">
              {currentCapacity.toLocaleString()}
            </p>
            <div className="mt-2 flex items-center gap-1.5 text-[11px] text-emerald-400">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>{t.organizer.continuousTelemetry}</span>
            </div>
          </div>

          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between text-zinc-400 text-xs mb-2">
              <span>{t.organizer.maxCapacity}</span>
              <ShieldAlert className="w-4 h-4 text-zinc-400" />
            </div>
            <p className="text-3xl font-bold text-white font-mono tracking-tight tabular-nums">
              {totalCapacity.toLocaleString()}
            </p>
            <p className="mt-2 text-[11px] text-zinc-500">
              {t.organizer.regulatoryLimit}
            </p>
          </div>

          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between text-zinc-400 text-xs mb-2">
              <span>{t.organizer.occupancyRate}</span>
              <Zap className="w-4 h-4 text-amber-400" />
            </div>
            <p className="text-3xl font-bold text-white font-mono tracking-tight tabular-nums">
              {occupancyPercent}%
            </p>
            <div className="mt-2">
              <span className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-mono font-semibold border ${statusColor}`}>
                {statusText}
              </span>
            </div>
          </div>

          <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 backdrop-blur-xl">
            <div className="flex items-center justify-between text-zinc-400 text-xs mb-2">
              <span>{t.organizer.availableSpots}</span>
              <CheckCircle2 className="w-4 h-4 text-teal-400" />
            </div>
            <p className="text-3xl font-bold text-white font-mono tracking-tight tabular-nums">
              {availableSpots.toLocaleString()}
            </p>
            <p className="mt-2 text-[11px] text-zinc-500">
              {t.organizer.spotsRemaining}
            </p>
          </div>
        </div>
      )}

      {/* Saturation Gauge Bar */}
      <div className="bg-white/[0.03] border border-white/10 rounded-2xl p-5 sm:p-6 backdrop-blur-xl space-y-3">
        <div className="flex items-center justify-between text-xs font-semibold text-zinc-300">
          <span className="flex items-center gap-2">
            <span>{t.organizer.saturationBar}</span>
            <span className="font-mono text-zinc-400 text-[11px] tabular-nums">
              ({currentCapacity} / {totalCapacity})
            </span>
          </span>
          <span className="font-mono text-emerald-400 tabular-nums">{occupancyPercent}%</span>
        </div>

        <div className="relative w-full h-3.5 bg-zinc-950 rounded-full p-0.5 border border-white/10 overflow-hidden">
          <div
            className={`h-full rounded-full bg-gradient-to-r ${barGradient} transition-all duration-500 ease-out`}
            style={{ width: `${Math.min(100, occupancyPercent)}%` }}
          />
          {/* Threshold ticks */}
          <div className="absolute top-0 bottom-0 left-[80%] w-px bg-amber-400/50" />
          <div className="absolute top-0 bottom-0 left-[90%] w-px bg-rose-400/60" />
        </div>

        <div className="flex justify-between text-[10px] font-mono text-zinc-500">
          <span>0%</span>
          <span className="text-amber-400/80">{t.organizer.preventive}</span>
          <span className="text-rose-400/80">{t.organizer.saturation}</span>
          <span>100%</span>
        </div>
      </div>

      {/* Controls + Live Event Feed */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 bg-white/[0.03] border border-white/10 rounded-2xl p-5 backdrop-blur-xl space-y-4">
          <div>
            <h3 className="text-xs font-semibold text-white flex items-center gap-2">
              <Zap className="w-4 h-4 text-amber-400" />
              <span>{t.organizer.trafficSimulator}</span>
            </h3>
            <p className="text-[11px] text-zinc-400 mt-1 leading-relaxed">
              {t.organizer.trafficSimulatorDesc}
            </p>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => simulateBurstEntry(5)}
              className="min-h-[44px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-xs font-semibold transition-all active:scale-95"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>{t.organizer.simulateBurstEntrance}</span>
            </button>

            <button
              type="button"
              onClick={() => void handleVisionExit(3)}
              className="min-h-[44px] flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 text-xs font-semibold transition-all active:scale-95"
            >
              <UserMinus className="w-3.5 h-3.5" />
              <span>{t.organizer.simulateExit}</span>
            </button>
          </div>

          <div className="space-y-2 pt-3 border-t border-white/10">
            <button
              type="button"
              onClick={handleSimulateThresholdAlert}
              className="w-full min-h-[44px] flex items-center justify-center gap-2 py-2 px-3 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 border border-rose-500/35 text-rose-300 text-xs font-semibold transition-all active:scale-95"
            >
              <AlertTriangle className="w-3.5 h-3.5 text-rose-400" />
              <span>{t.organizer.triggerCriticalAlert}</span>
            </button>

            <button
              type="button"
              onClick={resetCapacity}
              className="w-full min-h-[44px] flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-white/[0.03] hover:bg-white/[0.08] border border-white/10 text-zinc-400 hover:text-zinc-100 text-xs font-mono transition-all"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>{t.organizer.resetCapacity}</span>
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 bg-white/[0.03] border border-white/10 rounded-2xl p-5 backdrop-blur-xl space-y-3 min-w-0">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-semibold text-white flex items-center gap-2">
              <Radio className="w-4 h-4 text-emerald-400 animate-pulse" />
              <span>{t.organizer.liveFeed}</span>
            </h3>
            <span className="text-[10px] font-mono text-emerald-300 bg-emerald-500/10 px-2 py-0.5 rounded border border-emerald-500/20">
              WebSocket Feed
            </span>
          </div>

          <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
            {telemetryEvents.length === 0 ? (
              <p className="text-xs text-zinc-500 py-8 text-center">{t.organizer.noFeed}</p>
            ) : (
              telemetryEvents.map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-start justify-between gap-3 p-3 rounded-xl bg-black/40 border border-white/5 text-xs hover:border-white/15 transition-colors"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`w-2 h-2 rounded-full shrink-0 ${
                        evt.type === 'in'
                          ? 'bg-emerald-400'
                          : evt.type === 'out'
                          ? 'bg-sky-400'
                          : 'bg-rose-400'
                      }`}
                    />
                    <span className="text-zinc-200 text-[11px] leading-snug break-words">
                      {evt.text}
                    </span>
                  </div>
                  <span className="font-mono text-[10px] text-zinc-500 shrink-0 tabular-nums">
                    {evt.time}
                  </span>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* AI Operational Assistant Widget */}
      <div className="bg-white/[0.03] border border-white/10 rounded-2xl backdrop-blur-xl overflow-hidden">
        <button
          type="button"
          onClick={() => setIsAssistantOpen(!isAssistantOpen)}
          className="w-full min-h-[52px] flex items-center justify-between p-4 hover:bg-white/[0.03] transition-colors"
        >
          <div className="flex items-center gap-2.5">
            <Bot className="w-5 h-5 text-violet-400" />
            <span className="text-sm font-semibold text-white">{t.organizer.aiAssistant}</span>
            <span className="hidden sm:inline-block text-[10px] font-mono px-2 py-0.5 rounded bg-violet-500/15 text-violet-300 border border-violet-500/30">
              POST /api/v1/assistant
            </span>
          </div>
          <span className="text-zinc-400 text-xs">{isAssistantOpen ? '▲' : '▼'}</span>
        </button>

        {isAssistantOpen && (
          <div className="border-t border-white/10 p-4 space-y-4">
            <div className="space-y-3 max-h-[280px] overflow-y-auto pr-1">
              {assistantMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] p-3 rounded-xl text-xs whitespace-pre-wrap leading-relaxed ${
                      msg.role === 'user'
                        ? 'bg-zinc-100 text-zinc-950 font-medium rounded-br-sm'
                        : 'bg-black/50 text-zinc-200 border border-white/10 rounded-bl-sm'
                    }`}
                  >
                    {msg.role === 'assistant' && (
                      <div className="flex items-center gap-1.5 mb-1.5 text-violet-300 text-[10px] font-mono">
                        <Bot className="w-3 h-3" />
                        <span>{t.organizer.aiAssistant}</span>
                        <span className="text-zinc-500">• {msg.timestamp}</span>
                      </div>
                    )}
                    {msg.content}
                  </div>
                </div>
              ))}
              {isAssistantLoading && (
                <div className="flex justify-start">
                  <div className="p-3 rounded-xl bg-black/50 border border-white/10 text-xs text-zinc-400 flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-violet-400" />
                    <span>{t.common.loading}</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {['list_events', 'occupancy_status'].map((intent) => (
                <button
                  key={intent}
                  type="button"
                  onClick={() => setAssistantInput(intent)}
                  className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-[11px] font-mono text-violet-300 border border-white/10 transition-colors"
                >
                  {intent}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void handleAssistantSend();
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                value={assistantInput}
                onChange={(e) => setAssistantInput(e.target.value)}
                placeholder={t.organizer.assistantPlaceholder}
                className="flex-1 min-h-[44px] bg-zinc-950/80 border border-white/10 rounded-xl px-3.5 py-2 text-xs text-white font-mono placeholder:text-zinc-600 focus:outline-none focus:border-violet-500"
              />
              <button
                type="submit"
                disabled={!assistantInput.trim() || isAssistantLoading}
                className="min-h-[44px] px-4 py-2 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold transition-all disabled:opacity-40 flex items-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{t.organizer.send}</span>
              </button>
            </form>
          </div>
        )}
      </div>
    </div>
  );
};
