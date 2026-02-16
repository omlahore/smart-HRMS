import { useOffline } from '../hooks/useOffline';
import { WifiOff } from 'lucide-react';

export default function OfflineIndicator() {
  const isOnline = useOffline();

  if (isOnline) return null;

  return (
    <div className="fixed bottom-6 left-6 z-50 flex items-center gap-2 rounded-full bg-red-600 px-4 py-2 text-sm font-semibold text-white shadow-lg">
      <WifiOff className="h-4 w-4" />
      <span>Offline</span>
    </div>
  );
}

