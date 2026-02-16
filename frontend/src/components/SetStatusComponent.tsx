import { useState } from 'react';
import { X } from 'lucide-react';
import EmojiPicker from 'emoji-picker-react';

interface Status {
  icon: string;
  text: string;
  color: string;
}

const STATUS_OPTIONS: Status[] = [
  { icon: 'ONLINE', text: 'Available', color: 'bg-green-100 text-green-700' },
  { icon: '📅', text: 'In a meeting', color: 'bg-red-100 text-red-700' },
  { icon: '🍽️', text: 'Lunch Break', color: 'bg-yellow-100 text-yellow-700' },
  { icon: '🤒', text: 'Out sick', color: 'bg-slate-100 text-slate-700' },
  { icon: '🌴', text: 'Vacationing', color: 'bg-blue-100 text-gray-700' },
  { icon: '⚠️', text: 'Urgent work only', color: 'bg-yellow-100 text-yellow-700' },
];

export function SetStatusComponent() {
  const [currentStatus, setCurrentStatus] = useState<Status>(() => {
    if (typeof window !== 'undefined') {
      try {
        const savedStatus = localStorage.getItem('userStatus');
        if (savedStatus) {
          return JSON.parse(savedStatus);
        }
      } catch (error) {
        console.error('Error loading status from localStorage:', error);
      }
    }
    return STATUS_OPTIONS[0];
  });
  const [customText, setCustomText] = useState('');
  const [showStatusModal, setShowStatusModal] = useState(false);
  const [selectedEmoji, setSelectedEmoji] = useState('😊');
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);

  const handleStatusSelect = (status: Status) => {
    setCurrentStatus(status);
    localStorage.setItem('userStatus', JSON.stringify(status));
    setCustomText('');
    setShowStatusModal(false);
  };

  const handleEmojiClick = (emojiObject: any) => {
    setSelectedEmoji(emojiObject.emoji);
    setShowEmojiPicker(false);
  };

  const handleCustomStatus = () => {
    if (customText.trim()) {
      const customStatus: Status = {
        icon: selectedEmoji,
        text: customText,
        color: 'bg-blue-100 text-blue-700',
      };
      setCurrentStatus(customStatus);
      localStorage.setItem('userStatus', JSON.stringify(customStatus));
      setShowStatusModal(false);
      setCustomText('');
      setShowEmojiPicker(false);
    }
  };

  const clearStatus = () => {
    setCurrentStatus(STATUS_OPTIONS[0]);
    localStorage.setItem('userStatus', JSON.stringify(STATUS_OPTIONS[0]));
    setCustomText('');
    setSelectedEmoji('😊');
    setShowEmojiPicker(false);
  };

  const renderIcon = (icon: string) => {
    if (icon === 'ONLINE' || icon === '🟢') {
      return <div className="h-2.5 w-2.5 rounded-full bg-green-500" />;
    }
    return icon;
  };

  return (
    <>
      <div className="mt-4 w-full">
        <button
          onClick={() => setShowStatusModal(true)}
          className={`w-full flex items-center justify-center rounded-xl border border-slate-200 px-4 py-3 text-sm font-semibold transition-colors hover:bg-slate-50 ${currentStatus.color}`}
        >
          <span className="mr-2 flex items-center justify-center">{renderIcon(currentStatus.icon)}</span>
          {currentStatus.text}
        </button>
      </div>

      {/* set status modal */}
      {showStatusModal && (
        <div className="fixed inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 z-50">
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-200 p-4">
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-semibold text-slate-900">Set status</h2>
              </div>
              <button
                onClick={() => {
                  setShowStatusModal(false);
                  setShowEmojiPicker(false);
                }}
                className="rounded-lg p-1 hover:bg-slate-100"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="p-4">
              {!showEmojiPicker ? (
                <>
                  <div className="mb-6 space-y-2">
                    {STATUS_OPTIONS.map((status) => (
                      <button
                        key={status.text}
                        onClick={() => handleStatusSelect(status)}
                        className={`w-full flex items-center rounded-lg px-4 py-3 text-left text-sm font-medium transition-colors ${currentStatus.text === status.text
                          ? 'bg-blue-50 text-blue-700 ring-2 ring-blue-200'
                          : 'text-slate-700 hover:bg-slate-50'
                          }`}
                      >
                        <span className="mr-3 text-base flex items-center justify-center w-5 h-5">{renderIcon(status.icon)}</span>
                        {status.text}
                      </button>
                    ))}
                  </div>

                  {/* Custom status */}
                  <div className="border-t border-slate-200 pt-4">
                    <div className="mb-4">
                      <label className="mb-2 block text-xs font-medium text-slate-700">
                        What's your status?
                      </label>

                      <div className='flex'>
                        <button
                          onClick={() => setShowEmojiPicker(true)}
                          className="w-fit rounded-lg border border-slate-300 px-4 py-2 text-2xl transition-colors hover:bg-slate-50"
                        >
                          {selectedEmoji}
                        </button>
                        <input
                          type="text"
                          value={customText}
                          onChange={(e) => setCustomText(e.target.value)}
                          onKeyPress={(e) => e.key === 'Enter' && handleCustomStatus()}
                          placeholder="e.g., In a meeting..."
                          maxLength={100}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-100"
                        />
                      </div>
                      <p className="mt-1 text-xs text-slate-500">
                        {customText.length}/100
                      </p>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={handleCustomStatus}
                        disabled={!customText.trim()}
                        className="flex-1 rounded-lg bg-brand-600 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        Set status
                      </button>
                      <button
                        onClick={clearStatus}
                        className="flex-1 rounded-lg border border-slate-300 bg-white py-2 text-sm font-semibold text-slate-700 transition-colors hover:bg-slate-50"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  {/* Emoji Picker */}
                  <button
                    onClick={() => setShowEmojiPicker(false)}
                    className="mb-4 flex items-center gap-2 text-slate-600 hover:text-slate-900 transition-colors"
                  >
                    <span>←</span>
                    <span className="text-sm font-medium">Back</span>
                  </button>
                  <div className="flex justify-center">
                    <EmojiPicker onEmojiClick={handleEmojiClick} />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}