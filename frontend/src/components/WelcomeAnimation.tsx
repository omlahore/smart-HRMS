import { useEffect, useState } from 'react';
import { CheckCircle, Sparkles } from 'lucide-react';

interface WelcomeAnimationProps {
  onComplete: () => void;
}

export default function WelcomeAnimation({ onComplete }: WelcomeAnimationProps) {
  const [showAnimation, setShowAnimation] = useState(true);

  useEffect(() => {
    const timer = setTimeout(() => {
      setShowAnimation(false);
      setTimeout(() => {
        onComplete();
      }, 500);
    }, 3000); // Show animation for 3 seconds

    return () => clearTimeout(timer);
  }, [onComplete]);

  if (!showAnimation) return null;

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-gradient-to-br from-brand-600 via-brand-500 to-indigo-500" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
      <div className="text-center text-white animate-fade-in">
        <div className="mb-6 flex justify-center">
          <div className="relative">
            <div className="absolute inset-0 animate-ping">
              <CheckCircle className="h-24 w-24 text-white opacity-75" />
            </div>
            <CheckCircle className="relative h-24 w-24 text-white" />
          </div>
        </div>
        <h1 className="mb-4 text-4xl font-bold animate-slide-up">Welcome Aboard!</h1>
        <p className="mb-8 text-xl text-white/90 animate-slide-up-delay">
          Your onboarding is complete. Let's get started!
        </p>
        <div className="flex justify-center gap-2">
          {[...Array(3)].map((_, i) => (
            <Sparkles
              key={i}
              className="h-6 w-6 animate-bounce"
              style={{ animationDelay: `${i * 0.2}s` }}
            />
          ))}
        </div>
      </div>
      <style>{`
        @keyframes fade-in {
          from { opacity: 0; }
          to { opacity: 1; }
        }
        @keyframes slide-up {
          from { transform: translateY(20px); opacity: 0; }
          to { transform: translateY(0); opacity: 1; }
        }
        .animate-fade-in {
          animation: fade-in 0.5s ease-out;
        }
        .animate-slide-up {
          animation: slide-up 0.6s ease-out;
        }
        .animate-slide-up-delay {
          animation: slide-up 0.8s ease-out 0.2s both;
        }
      `}</style>
    </div>
  );
}

