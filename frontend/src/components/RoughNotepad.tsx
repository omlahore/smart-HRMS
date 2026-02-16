import { useEffect, useState, useCallback } from 'react';

const STORAGE_KEY = 'mojito-rough-notepad';

export default function RoughNotepad() {
  const [notes, setNotes] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [showClearModal, setShowClearModal] = useState(false);

  // Load notes from localStorage on mount
  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
      setNotes(saved);
    }
  }, []);

  // Save to localStorage with debouncing
  useEffect(() => {
    if (notes === '') {
      // If notes are empty, we still want to save (in case user cleared)
      setIsSaving(true);
      localStorage.setItem(STORAGE_KEY, '');
      setTimeout(() => setIsSaving(false), 300);
      return;
    }

    setIsSaving(true);
    const timer = setTimeout(() => {
      localStorage.setItem(STORAGE_KEY, notes);
      setIsSaving(false);
    }, 500); // Debounce: save 500ms after user stops typing

    return () => clearTimeout(timer);
  }, [notes]);

  const handleClear = useCallback(() => {
    setShowClearModal(true);
  }, []);

  const confirmClear = useCallback(() => {
    setNotes('');
    localStorage.removeItem(STORAGE_KEY);
    setShowClearModal(false);
  }, []);

  const cancelClear = useCallback(() => {
    setShowClearModal(false);
  }, []);

  return (
    <div className="relative rounded-2xl bg-yellow-50 p-5 shadow-sm ring-1 ring-yellow-200">
      {/* Sticky note pin decoration */}
      <div className="absolute right-4 top-3">
        <div className="h-3 w-3 rounded-full bg-yellow-300 shadow-sm" />
      </div>

      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-yellow-900">Rough Notepad</h3>
        <div className="flex items-center gap-2">
          {isSaving && (
            <span className="text-xs text-yellow-700">Saving...</span>
          )}
          <button
            onClick={handleClear}
            className="rounded-lg border border-yellow-300 bg-white px-2.5 py-1 text-xs font-medium text-yellow-800 hover:bg-yellow-100 transition-colors"
          >
            Clear
          </button>
        </div>
      </div>

      <textarea
        value={notes}
        onChange={(e) => setNotes(e.target.value)}
        placeholder="Jot down quick notes, reminders, or tasks..."
        className="w-full resize-none rounded-lg border border-yellow-200 bg-white/80 px-3 py-2 text-sm text-slate-800 placeholder:text-yellow-600/50 focus:border-yellow-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-yellow-200 transition-colors"
        rows={6}
      />

      <div className="mt-2 flex items-center justify-between text-xs text-yellow-700/70">
        <span>Auto-saved locally</span>
        <span>{notes.length} characters</span>
      </div>

      {/* Clear Confirmation Modal */}
      {showClearModal && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/30 backdrop-blur-sm"
          style={{ top: 0, left: 0, right: 0, bottom: 0 }}
          onClick={cancelClear}
        >
          <div
            className="relative w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="mb-2 text-lg font-semibold text-slate-900">
              Clear all notes?
            </h3>
            <p className="mb-6 text-sm text-slate-600">
              This action cannot be undone. All your notes will be permanently deleted.
            </p>
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={cancelClear}
                className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                Cancel
              </button>
              <button
                onClick={confirmClear}
                className="rounded-xl bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 transition-colors"
              >
                Clear
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

