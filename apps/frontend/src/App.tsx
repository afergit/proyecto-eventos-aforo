import React, { useState, useEffect } from 'react';
import { Navbar, type ActiveTab } from './components/layout/Navbar';
import { AttendeeView } from './components/attendee/AttendeeView';
import { GateStaffView } from './components/gate/GateStaffView';
import { OrganizerDashboard } from './components/organizer/OrganizerDashboard';
import { LoginModal } from './components/auth/LoginModal';
import { ToastContainer } from './components/ui/ToastContainer';
import { ApiClient, telemetryWs } from './lib/api/client';
import { useAuthStore } from './stores/authStore';
import { useEventStore } from './stores/eventStore';
import { useI18nStore } from './lib/i18n/useI18n';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('attendee');
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [isLiveBackend, setIsLiveBackend] = useState<boolean>(false);

  const { user, token, isAuthenticated, syncSessionWithBackend } = useAuthStore();
  const { hydrateFromBackend } = useEventStore();
  const { t } = useI18nStore();

  // Monitor backend availability periodically and hydrate real server truth
  useEffect(() => {
    let isMounted = true;

    const checkAndSync = async () => {
      const health = await ApiClient.getHealth();
      if (!isMounted) return;

      setIsLiveBackend(health.isLive);
      if (health.isLive) {
        telemetryWs.reconnectIfDisconnected();
        await syncSessionWithBackend();
        const hydration = await hydrateFromBackend();
        if (hydration.unauthorized) {
          await syncSessionWithBackend(true);
          await hydrateFromBackend();
        }
      }
    };

    void checkAndSync();
    const interval = setInterval(() => {
      void checkAndSync();
    }, 8000);

    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [syncSessionWithBackend, hydrateFromBackend]);

  // Re-hydrate passes whenever authenticated user/token changes
  useEffect(() => {
    if (isAuthenticated && token && isLiveBackend) {
      void hydrateFromBackend();
    }
  }, [isAuthenticated, token, isLiveBackend, hydrateFromBackend]);

  // Auto-focus matching operational workspace when role changes
  useEffect(() => {
    if (user.role === 'STAFF') {
      setActiveTab('gate');
    } else if (user.role === 'ORGANIZER') {
      setActiveTab('organizer');
    } else if (user.role === 'ATTENDEE') {
      setActiveTab('attendee');
    }
  }, [user.role]);

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col">
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenLoginModal={() => setIsLoginModalOpen(true)}
        isLiveBackend={isLiveBackend}
      />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {activeTab === 'attendee' && <AttendeeView />}
        {activeTab === 'gate' && <GateStaffView />}
        {activeTab === 'organizer' && <OrganizerDashboard />}
      </main>

      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
      />

      <ToastContainer />

      {/* Product Footer */}
      <footer className="border-t border-white/10 bg-zinc-950/90 py-5 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-zinc-400">
          <div className="flex items-center gap-2">
            <span className={`w-2 h-2 rounded-full ${isLiveBackend ? 'bg-emerald-400' : 'bg-amber-400'}`} />
            <span>
              <strong className="text-zinc-200">{t.common.appName}</strong> — {t.common.appTagline}
            </span>
          </div>
          <div className="text-center sm:text-right text-[11px] font-mono text-zinc-500">
            OCC Inventory • Dynamic JWT QR • Real-Time WebSocket Telemetry
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
