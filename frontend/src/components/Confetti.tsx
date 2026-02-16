import { useEffect, useRef, useImperativeHandle, forwardRef } from 'react';

export interface ConfettiRef {
  fire: (options?: {}) => void;
}

interface ConfettiProps {
  className?: string;
  trigger?: boolean;
  onComplete?: () => void;
}

const Confetti = forwardRef<ConfettiRef, ConfettiProps>(
  ({ className = '', trigger = false, onComplete }, ref) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const animationFrameRef = useRef<number | null>(null);
    const particlesRef = useRef<Array<{
      x: number;
      y: number;
      vx: number;
      vy: number;
      color: string;
      size: number;
      rotation: number;
      rotationSpeed: number;
      shape: 'circle' | 'square';
    }>>([]);

    const fire = () => {
      if (!canvasRef.current) return;

      const canvas = canvasRef.current;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Set canvas size
      canvas.width = canvas.offsetWidth;
      canvas.height = canvas.offsetHeight;

      const colors = ['#82C341', '#FDC934', '#0DCE8E', '#FF6B6B', '#4ECDC4', '#FFE66D', '#FFA07A', '#98D8C8'];
      const centerX = canvas.width / 2;
      const centerY = canvas.height / 2;

      // Generate particles
      const particles: typeof particlesRef.current = [];
      for (let i = 0; i < 100; i++) {
        const angle = (Math.PI * 2 * i) / 100 + (Math.random() - 0.5) * 0.5;
        const speed = Math.random() * 8 + 4;
        particles.push({
          x: centerX,
          y: centerY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          color: colors[Math.floor(Math.random() * colors.length)],
          size: Math.random() * 8 + 4,
          rotation: Math.random() * 360,
          rotationSpeed: (Math.random() - 0.5) * 15,
          shape: Math.random() > 0.5 ? 'circle' : 'square',
        });
      }

      particlesRef.current = particles;

      const startTime = Date.now();
      const duration = 2500; // 2.5 seconds

      const animate = () => {
        if (!ctx || !canvasRef.current) return;

        const elapsed = Date.now() - startTime;
        const progress = Math.min(elapsed / duration, 1);

        // Clear canvas
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Update and draw particles
        particlesRef.current = particlesRef.current
          .map((p) => {
            const newParticle = {
              ...p,
              x: p.x + p.vx * 0.1,
              y: p.y + p.vy * 0.1,
              vy: p.vy + 0.2, // gravity
              rotation: p.rotation + p.rotationSpeed,
            };
            return newParticle;
          })
          .filter((p) => {
            // Keep particles that are still in bounds
            return p.y < canvas.height + 50 && p.x > -50 && p.x < canvas.width + 50;
          });

        // Draw particles
        particlesRef.current.forEach((p) => {
          const opacity = progress > 0.7 ? Math.max(0, 1 - (progress - 0.7) / 0.3) : 1;
          ctx.save();
          ctx.globalAlpha = opacity;
          ctx.fillStyle = p.color;
          ctx.translate(p.x, p.y);
          ctx.rotate((p.rotation * Math.PI) / 180);

          if (p.shape === 'circle') {
            ctx.beginPath();
            ctx.arc(0, 0, p.size / 2, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
          }

          ctx.restore();
        });

        if (progress < 1 && particlesRef.current.length > 0) {
          animationFrameRef.current = requestAnimationFrame(animate);
        } else {
          particlesRef.current = [];
          if (onComplete) {
            setTimeout(() => onComplete(), 100);
          }
        }
      };

      // Cancel any existing animation
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }

      animate();
    };

    useImperativeHandle(ref, () => ({
      fire,
    }));

    useEffect(() => {
      if (trigger) {
        fire();
      }
    }, [trigger]);

    useEffect(() => {
      return () => {
        if (animationFrameRef.current) {
          cancelAnimationFrame(animationFrameRef.current);
        }
      };
    }, []);

    return (
      <canvas
        ref={canvasRef}
        className={className}
        style={{ pointerEvents: 'none' }}
      />
    );
  }
);

Confetti.displayName = 'Confetti';

export default Confetti;
