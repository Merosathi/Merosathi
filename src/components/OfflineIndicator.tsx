import React from 'react';
import { WifiOff } from 'lucide-react';
import type { Language } from '../types/game';
import { useOnlineStatus } from '../hooks/usePWAInstall';

interface OfflineIndicatorProps {
  language: Language;
}

export const OfflineIndicator: React.FC<OfflineIndicatorProps> = ({ language }) => {
  const isOnline = useOnlineStatus();
  const ne = language === 'ne';

  if (isOnline) return null;

  return (
    <div className="fixed bottom-[70px] left-1/2 z-50 flex -translate-x-1/2 items-center gap-2 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-semibold text-slate-950 shadow-xl md:bottom-4 whitespace-nowrap">
      <WifiOff className="h-3.5 w-3.5" />
      <span>
        {ne
          ? 'अफलाइन मोड — सेभ भएका खेलहरू चलिरहन्छन्'
          : 'Offline Mode — Cached games remain playable'}
      </span>
    </div>
  );
};
