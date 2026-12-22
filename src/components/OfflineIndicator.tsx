import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 md:bottom-4 left-4 right-4 md:right-auto z-50 flex items-center gap-2 rounded-[10px] bg-[#1A1C1E] px-3.5 py-2.5 text-xs font-medium text-white shadow-sm"
    >
      <WifiOff className="w-3.5 h-3.5 shrink-0 text-[#FFDAD6]" />
      <span>Sem conexão — exibindo dados em cache.</span>
    </div>
  );
};
