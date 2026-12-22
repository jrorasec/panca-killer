import React, { useState } from 'react';
import {
  BarChart3,
  Calendar,
  Home,
  Loader2,
  Trophy,
  User as UserIcon,
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { ChallengeProvider, useChallenges } from './context/ChallengeContext';
import { AuthScreen } from './pages/AuthScreen';
import { OnboardingScreen } from './pages/OnboardingScreen';
import { TodayScreen } from './pages/TodayScreen';
import { ProgramScreen } from './pages/ProgramScreen';
import { EvolutionScreen } from './pages/EvolutionScreen';
import { ChallengesScreen } from './pages/ChallengesScreen';
import { ProfileSheet } from './components/ProfileSheet';
import { AcceptInviteModal } from './components/AcceptInviteModal';
import { ErrorNotice, ToastBanner } from './components/ui/Primitives';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OfflineIndicator } from './components/OfflineIndicator';
import { PrimaryTab } from './types/domain';

const AppShell: React.FC = () => {
  const {
    db,
    authReady,
    dataLoading,
    isAuthenticated,
    needsOnboarding,
    activeTab,
    setActiveTab,
    toast,
    dismissToast,
    storageCorruptedError,
    resetAppData,
    clearStorageCorruptionNotice,
  } = useApp();
  const { pendingIncomingInvitesCount } = useChallenges();

  const [profileOpen, setProfileOpen] = useState(false);

  const navItems: Array<{
    id: PrimaryTab;
    label: string;
    icon: React.ReactNode;
    badge?: number;
  }> = [
    { id: 'hoje', label: 'Hoje', icon: <Home className="w-5 h-5" /> },
    { id: 'programa', label: 'Programa', icon: <Calendar className="w-5 h-5" /> },
    { id: 'evolucao', label: 'Evolução', icon: <BarChart3 className="w-5 h-5" /> },
    {
      id: 'desafios',
      label: 'Desafios',
      icon: <Trophy className="w-5 h-5" />,
      badge: pendingIncomingInvitesCount > 0 ? pendingIncomingInvitesCount : undefined,
    },
  ];

  if (!authReady || dataLoading) {
    return (
      <div className="min-h-screen bg-[#FAF9FC] flex flex-col items-center justify-center gap-3 px-4">
        <span className="text-xl font-bold tracking-tight text-[#1A1C1E]">
          Pança Killer
        </span>
        <div className="flex items-center gap-2 text-sm text-[#43474E]">
          <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
          <span>Carregando seus treinos...</span>
        </div>
      </div>
    );
  }

  return (
    <>
      {!isAuthenticated ? (
        <AuthScreen />
      ) : needsOnboarding ? (
        <OnboardingScreen />
      ) : (
        <div className="min-h-screen bg-[#FAF9FC] flex flex-col md:flex-row pb-20 md:pb-0">
          {/* Desktop Compact Left Sidebar */}
          <aside className="hidden md:flex md:w-60 lg:w-64 shrink-0 flex-col justify-between bg-white border-r border-[#C4C6CF]/70 sticky top-0 h-screen px-4 py-6">
            <div className="space-y-8">
              <div className="px-2">
                <span className="text-xl font-bold tracking-tight text-[#1A1C1E]">
                  Pança Killer
                </span>
              </div>

              <nav aria-label="Navegação principal" className="space-y-1.5">
                {navItems.map((item) => {
                  const active = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => setActiveTab(item.id)}
                      aria-current={active ? 'page' : undefined}
                      className={`w-full min-h-[44px] px-3.5 rounded-[10px] flex items-center justify-between gap-3 text-sm transition-colors duration-[120ms] ease-out cursor-pointer ${
                        active
                          ? 'bg-blue-50 text-blue-700 font-semibold'
                          : 'text-[#43474E] hover:bg-[#F4F3F7] hover:text-[#1A1C1E] font-medium'
                      }`}
                    >
                      <span className="flex items-center gap-3">
                        {item.icon}
                        <span>{item.label}</span>
                      </span>
                      {item.badge !== undefined && (
                        <span className="text-xs font-bold tabular-nums text-[#E05A47]">
                          {item.badge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="pt-4 border-t border-[#C4C6CF]/50">
              <button
                type="button"
                onClick={() => setProfileOpen(true)}
                aria-label="Perfil e configurações"
                className="w-full min-h-[44px] px-3.5 rounded-[10px] bg-[#F4F3F7] hover:bg-[#EEEDF1] flex items-center gap-3 text-sm font-medium text-[#1A1C1E] transition-colors cursor-pointer"
              >
                <UserIcon className="w-4 h-4 text-blue-500 shrink-0" />
                <span className="truncate">
                  {db.user?.name ?? 'Perfil'}
                </span>
              </button>
            </div>
          </aside>

          {/* Mobile Compact Top App Bar */}
          <header className="md:hidden sticky top-0 z-30 bg-[#FAF9FC]/95 backdrop-blur-md border-b border-[#C4C6CF]/60 px-4 h-14 flex items-center justify-between gap-4">
            <span className="text-lg font-bold tracking-tight text-[#1A1C1E] whitespace-nowrap shrink-0">
              Pança Killer
            </span>

            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              aria-label="Perfil e configurações"
              className="inline-flex items-center justify-center min-h-[44px] min-w-[44px] rounded-[10px] bg-[#F4F3F7] hover:bg-[#EEEDF1] text-blue-500 cursor-pointer shrink-0"
            >
              <UserIcon className="w-4 h-4" />
            </button>
          </header>

          {/* Main Workspace Container */}
          <main className="flex-1 min-w-0">
            <div className="max-w-5xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
              {storageCorruptedError && (
                <ErrorNotice
                  message={storageCorruptedError}
                  actionLabel="Reiniciar aplicativo"
                  onAction={() => {
                    clearStorageCorruptionNotice();
                    resetAppData();
                  }}
                />
              )}

              {activeTab === 'hoje' && <TodayScreen />}
              {activeTab === 'programa' && <ProgramScreen />}
              {activeTab === 'evolucao' && <EvolutionScreen />}
              {activeTab === 'desafios' && <ChallengesScreen />}
            </div>
          </main>

          {/* Mobile Fixed Bottom Navigation (4 items: Hoje, Programa, Evolução, Desafios) */}
          <nav
            aria-label="Navegação inferior"
            className="md:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 backdrop-blur-md border-t border-[#C4C6CF]/70"
          >
            <div className="grid grid-cols-4 h-16">
              {navItems.map((item) => {
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setActiveTab(item.id)}
                    aria-current={active ? 'page' : undefined}
                    className={`relative flex flex-col items-center justify-center gap-1 min-h-[44px] transition-colors duration-[120ms] cursor-pointer ${
                      active
                        ? 'text-blue-500 font-semibold'
                        : 'text-[#43474E] hover:text-[#1A1C1E]'
                    }`}
                  >
                    <span className="relative">
                      {item.icon}
                      {item.badge !== undefined && (
                        <span
                          aria-label={`${item.badge} convite pendente`}
                          className="absolute -top-1 -right-2 min-w-[16px] h-4 px-1 rounded-full bg-[#E05A47] text-white text-[10px] font-bold leading-4 text-center tabular-nums"
                        >
                          {item.badge}
                        </span>
                      )}
                    </span>
                    <span className="text-[11px] leading-none">{item.label}</span>
                  </button>
                );
              })}
            </div>
          </nav>

          <ProfileSheet open={profileOpen} onClose={() => setProfileOpen(false)} />
          <AcceptInviteModal />
        </div>
      )}

      <OfflineIndicator />

      {toast && (
        <ToastBanner
          key={toast.id}
          message={toast.message}
          tone={toast.tone}
          undoLabel={toast.undoLabel}
          onUndo={toast.onUndo}
          onDismiss={dismissToast}
        />
      )}
    </>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <ChallengeProvider>
          <AppShell />
        </ChallengeProvider>
      </AppProvider>
    </ErrorBoundary>
  );
}
