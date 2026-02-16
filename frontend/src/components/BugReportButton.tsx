import { useState, useEffect, useRef } from 'react';
import { Bug } from 'lucide-react';
import BugReportModal from './BugReportModal';

export default function BugReportButton() {
  const [isOpen, setIsOpen] = useState(false);
  const commandBufferRef = useRef('');
  const timeoutRef = useRef<number | null>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      // Ignore if user is typing in an input, textarea, or contenteditable
      const target = e.target as HTMLElement;
      if (
        target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.isContentEditable
      ) {
        return;
      }

      // Build command buffer
      if (e.key === '/') {
        commandBufferRef.current = '/';
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
        }
        timeoutRef.current = window.setTimeout(() => {
          commandBufferRef.current = '';
        }, 2000); // Clear buffer after 2 seconds
      } else if (commandBufferRef.current === '/' && e.key.length === 1) {
        commandBufferRef.current += e.key.toLowerCase();
        
        // Check for /bug command
        if (commandBufferRef.current === '/bug') {
          e.preventDefault();
          setIsOpen(true);
          commandBufferRef.current = '';
          if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
          }
        } else if (commandBufferRef.current.length > 4) {
          // Reset if command doesn't match
          commandBufferRef.current = '';
          if (timeoutRef.current) {
            clearTimeout(timeoutRef.current);
            timeoutRef.current = null;
          }
        }
      } else {
        // Reset buffer on any other key
        commandBufferRef.current = '';
        if (timeoutRef.current) {
          clearTimeout(timeoutRef.current);
          timeoutRef.current = null;
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-6 z-50 flex items-center gap-1.5 rounded-full bg-red-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg hover:bg-red-700 transition-all duration-200 hover:scale-105 active:scale-95"
        title="Report a bug (or type /bug)"
      >
        <Bug className="h-4 w-4" />
        <span>Report Bug</span>
      </button>

      {isOpen && <BugReportModal onClose={() => setIsOpen(false)} />}
    </>
  );
}

