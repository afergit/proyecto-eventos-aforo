import React, { useState, useEffect } from 'react';
import { Navbar, type ActiveTab } from './components/layout/Navbar';
import { AttendeeView } from './components/attendee/AttendeeView';
import { GateStaffView } from './components/gate/GateStaffView';
import { OrganizerDashboard } from './components/organizer/OrganizerDashboard';
import { LoginModal } from './components/auth/LoginModal';
import { ApiClient, telemetryWs } from './lib/api/client';
import { useAuthStore } from './stores/authStore';
import { useEventStore } from './stores/eventStore';

export const App: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ActiveTab>('attendee');
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [isLiveBackend, setIsLiveBackend] = useState<boolean>(false);
  const { user, syncSessionWithBackend } = useAuthStore();
  const { syncTelemetryFromBackend } = useEventStore();

  // Check backend health periodically (every 5 seconds)
  useEffect(() => {
    let isMounted = true;
    const checkHealth = async () => {
      const health = await ApiClient.getHealth();
      if (isMounted) {
        setIsLiveBackend(health.isLive);
        if (health.isLive) {
          telemetryWs.reconnectIfDisconnected();
          void syncSessionWithBackend();
          void syncTelemetryFromBackend();
        }
      }
    };

    void checkHealth();
    const interval = setInterval(checkHealth, 5000);
    return () => {
      isMounted = false;
      clearInterval(interval);
    };
  }, [syncSessionWithBackend, syncTelemetryFromBackend]);

  // Synchronize view tab if user switches role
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
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col">
      {/* Top Navigation Bar */}
      <Navbar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenLoginModal={() => setIsLoginModalOpen(true)}
        isLiveBackend={isLiveBackend}
      />

      {/* Main Content Area */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
        {activeTab === 'attendee' && <AttendeeView />}
        {activeTab === 'gate' && <GateStaffView />}
        {activeTab === 'organizer' && <OrganizerDashboard />}
      </main>

      {/* SSO / Demo Login Modal */}
      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => setIsLoginModalOpen(false)}
      />

      {/* Academic Footer */}
      <footer className="border-t border-slate-900 bg-slate-950/80 py-6 mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
            <span>
              <strong>TICS316 • Diseño de Software</strong> — USIL (Ciclo 8)
            </span>
          </div>
          <div className="text-center sm:text-right text-[11px] text-slate-400">
            <span>PO: Prof. Nicolás Cenzano • Demo Técnica (30% Evaluación)</span>
            <span className="block text-slate-400">
              Arquitectura Hexagonal + Monorepo Bun • Agente 2 (Frontend)
            </span>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default App;
