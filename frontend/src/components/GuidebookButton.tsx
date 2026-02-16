import { useState } from 'react';
import { BookOpen } from 'lucide-react';
import GuidebookModal from './GuidebookModal';

export default function GuidebookButton() {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <>
      <button
        onClick={() => setIsOpen(true)}
        className="fixed bottom-6 right-36 z-50 flex items-center gap-1.5 rounded-full bg-brand-600 px-3 py-1.5 text-xs font-semibold text-white shadow-lg hover:bg-brand-700 transition-all duration-200 hover:scale-105 active:scale-95"
        title="Open Guidebook"
      >
        <BookOpen className="h-4 w-4" />
        <span>Open Guidebook</span>
      </button>

      {isOpen && <GuidebookModal onClose={() => setIsOpen(false)} />}
    </>
  );
}
