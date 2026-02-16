import React from 'react';
import { Monitor, Smartphone } from 'lucide-react';

function isMobileDevice(): boolean {
  // Check user agent
  const userAgent = navigator.userAgent || navigator.vendor || (window as any).opera;
  const mobileRegex = /android|webos|iphone|ipad|ipod|blackberry|iemobile|opera mini/i;
  
  // Check screen width (mobile devices typically have width <= 768px)
  const isMobileWidth = window.innerWidth <= 768;
  
  // Check touch capability (most mobile devices have touch)
  const hasTouch = 'ontouchstart' in window || navigator.maxTouchPoints > 0;
  
  // Consider it mobile if user agent matches OR (small width AND touch capable)
  return mobileRegex.test(userAgent.toLowerCase()) || (isMobileWidth && hasTouch);
}

export default function MobileBlock({ children }: { children: React.ReactNode }) {
  const [isMobile, setIsMobile] = React.useState(false);

  React.useEffect(() => {
    const checkMobile = () => {
      setIsMobile(isMobileDevice());
    };
    
    checkMobile();
    window.addEventListener('resize', checkMobile);
    
    return () => {
      window.removeEventListener('resize', checkMobile);
    };
  }, []);

  if (isMobile) {
    return (
      <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-gradient-to-br from-slate-50 to-slate-100 p-4">
        <div className="w-full max-w-md rounded-2xl bg-white p-8 shadow-xl ring-1 ring-slate-200 text-center">
          <div className="mb-6 flex justify-center">
            <div className="flex h-16 w-16 items-center justify-center rounded-full bg-amber-50 ring-4 ring-amber-100">
              <Smartphone className="h-8 w-8 text-amber-600" />
            </div>
          </div>
          <h1 className="mb-3 text-2xl font-bold text-slate-900">
            Desktop Only
          </h1>
          <p className="mb-6 text-base text-slate-600 leading-relaxed">
            Please use only on desktop.
            <br />
            This application is optimized for desktop browsers.
          </p>
          <div className="flex items-center justify-center gap-2 text-sm text-slate-500">
            <Monitor className="h-5 w-5" />
            <span>Switch to a desktop or laptop to continue</span>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

