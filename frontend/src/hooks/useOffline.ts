import { useState, useEffect, useRef } from 'react';
import toast from 'react-hot-toast';

export function useOffline() {
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const wasOfflineRef = useRef(false);
  const toastShownRef = useRef(false);

  useEffect(() => {
    function handleOnline() {
      setIsOnline(true);
      if (wasOfflineRef.current) {
        toast.success('Connection restored!', {
          icon: '🌐',
        });
        wasOfflineRef.current = false;
        toastShownRef.current = false;
      }
    }

    function handleOffline() {
      setIsOnline(false);
      wasOfflineRef.current = true;
      
      // Only show toast once per offline session
      if (!toastShownRef.current) {
        toast.error('You are offline. Some features may be limited.', {
          icon: '📡',
          duration: 5000,
        });
        toastShownRef.current = true;
      }
    }

    // Check initial state
    if (!navigator.onLine && !toastShownRef.current) {
      handleOffline();
    }

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}

