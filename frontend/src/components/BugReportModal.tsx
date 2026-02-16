import { useState, useRef } from 'react';
import { X, Upload, Loader, AlertCircle, ArrowRight, ArrowLeft } from 'lucide-react';
import { useAuth } from '../context/AuthProvider';
import { uploadFile } from '../lib/storage';
import { showToast } from '../lib/toast';
import { API_URL } from '../lib/api';

type Props = {
  onClose: () => void;
};

type Step = 1 | 2;

const MODULES = [
  'Dashboard',
  'Tasks',
  'Leave',
  'Attendance',
  'People',
  'Calendar',
  'Client Directory',
  'Policies',
  'Lime Board',
  'Profile',
  'Other',
];

export default function BugReportModal({ onClose }: Props) {
  const { session } = useAuth();
  const token = session?.token || '';

  const [step, setStep] = useState<Step>(1);
  
  // Step 1 fields (Required)
  const [title, setTitle] = useState('');
  const [severity, setSeverity] = useState<'low' | 'medium' | 'high' | 'critical'>('medium');
  const [area, setArea] = useState('');
  const [attachmentFile, setAttachmentFile] = useState<File | null>(null);
  const [attachmentPreview, setAttachmentPreview] = useState<string | null>(null);
  const [attachmentType, setAttachmentType] = useState<'image' | 'video' | null>(null);
  
  // Step 2 fields (Optional)
  const [stepsToReproduce, setStepsToReproduce] = useState('');
  const [expectedBehavior, setExpectedBehavior] = useState('');
  const [actualBehavior, setActualBehavior] = useState('');

  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLDivElement>(null);

  function handleFileSelect(file: File) {
    // Validate file type
    if (file.type.startsWith('image/')) {
      setAttachmentType('image');
    } else if (file.type.startsWith('video/')) {
      setAttachmentType('video');
    } else {
      showToast.error('Please select an image or video file');
      return;
    }

    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      showToast.error('File size must be less than 10MB');
      return;
    }

    setAttachmentFile(file);

    // Create preview
    const reader = new FileReader();
    reader.onloadend = () => {
      setAttachmentPreview(reader.result as string);
    };
    reader.readAsDataURL(file);
  }

  function handleFileInput(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) handleFileSelect(file);
  }

  function handleDragOver(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(true);
  }

  function handleDragLeave(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    const file = e.dataTransfer.files?.[0];
    if (file) handleFileSelect(file);
  }

  function removeAttachment() {
    setAttachmentFile(null);
    setAttachmentPreview(null);
    setAttachmentType(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  async function uploadAttachment(): Promise<string | null> {
    if (!attachmentFile || !token) return null;

    setUploading(true);
    try {
      const fileName = `${Date.now()}_${attachmentFile.name}`;
      const path = fileName;

      const { url } = await uploadFile('bug-reports', path, attachmentFile, token);
      return url;
    } catch (e: any) {
      console.error('Attachment upload failed:', e);
      throw e;
    } finally {
      setUploading(false);
    }
  }

  function getBrowserInfo(): string {
    const ua = navigator.userAgent;
    const browser = /firefox/i.test(ua) ? 'Firefox' :
                   /edg/i.test(ua) ? 'Edge' :
                   /chrome/i.test(ua) ? 'Chrome' :
                   /safari/i.test(ua) ? 'Safari' :
                   /opera/i.test(ua) ? 'Opera' : 'Unknown';
    return `${browser} - ${navigator.userAgent}`;
  }

  function getDeviceInfo(): string {
    const isMobile = /mobile/i.test(navigator.userAgent);
    const isTablet = /tablet/i.test(navigator.userAgent);
    const device = isMobile ? 'Mobile' : isTablet ? 'Tablet' : 'Desktop';
    return `${device} - ${window.screen.width}x${window.screen.height}`;
  }

  function canProceedToStep2(): boolean {
    return title.trim().length > 0 && area.trim().length > 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!canProceedToStep2()) {
      setError('Please fill in all required fields');
      return;
    }

    setSubmitting(true);

    try {
      // Upload attachment if provided
      let attachmentUrl: string | null = null;
      if (attachmentFile) {
        try {
          attachmentUrl = await uploadAttachment();
        } catch (uploadErr: any) {
          setError(`Failed to upload attachment: ${uploadErr.message}`);
          setSubmitting(false);
          return;
        }
      }

      // Collect browser and device info
      const browserInfo = getBrowserInfo();
      const deviceInfo = getDeviceInfo();
      const pageUrl = window.location.href;

      // Build description from step 2 fields
      let description = '';
      if (stepsToReproduce) {
        description += `Steps to Reproduce:\n${stepsToReproduce}\n\n`;
      }
      if (expectedBehavior || actualBehavior) {
        description += `Expected Behavior:\n${expectedBehavior || 'N/A'}\n\n`;
        description += `Actual Behavior:\n${actualBehavior || 'N/A'}\n\n`;
      }
      if (!description) {
        description = 'No additional details provided.';
      }

      // Submit bug report
      const res = await fetch(`${API_URL}/bug-reports`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          steps_to_replicate: stepsToReproduce.trim() || null,
          how_encountered: actualBehavior.trim() || null,
          severity,
          image_url: attachmentUrl,
          browser_info: browserInfo,
          device_info: deviceInfo,
          page_url: pageUrl,
          // Note: area and assignee_id may need backend support
          // For now, we'll include them but backend might ignore them
        }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to submit bug report');
      }

      // Success - close modal and reset form
      showToast.success('Bug report submitted successfully! Thank you for your feedback.');
      onClose();
      resetForm();
    } catch (e: any) {
      console.error('Submit error:', e);
      setError(e?.message || 'Failed to submit bug report. Please try again.');
    } finally {
      setSubmitting(false);
    }
  }

  function resetForm() {
    setStep(1);
    setTitle('');
    setSeverity('medium');
    setArea('');
    setAttachmentFile(null);
    setAttachmentPreview(null);
    setAttachmentType(null);
    setStepsToReproduce('');
    setExpectedBehavior('');
    setActualBehavior('');
    setError(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      style={{ top: 0, left: 0, right: 0, bottom: 0 }}
      onClick={onClose}
    >
      <div
        className="relative w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">Report a Bug</h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Step {step} of 2 {step === 1 ? '(Required)' : '(Optional)'}
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Progress Indicator */}
        <div className="px-6 py-4 border-b border-slate-100 bg-slate-50">
          <div className="flex items-center gap-2">
            <div className={`flex-1 h-2 rounded-full ${step >= 1 ? 'bg-brand-600' : 'bg-slate-200'}`} />
            <div className={`flex-1 h-2 rounded-full ${step >= 2 ? 'bg-brand-600' : 'bg-slate-200'}`} />
          </div>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 flex items-center gap-2">
              <AlertCircle className="h-4 w-4 shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {step === 1 ? (
            <>
              {/* Step 1: Required Fields */}
              <div className="space-y-4">
                {/* Title */}
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Title <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Brief description of the bug"
                    className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    required
                    disabled={submitting}
                    autoFocus
                  />
                </div>

                {/* Severity */}
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Severity <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={severity}
                    onChange={(e) => setSeverity(e.target.value as any)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    disabled={submitting}
                  >
                    <option value="low">Low - Minor issue</option>
                    <option value="medium">Medium - Somewhat important</option>
                    <option value="high">High - Important issue</option>
                    <option value="critical">Critical - Blocks functionality</option>
                  </select>
                </div>

                {/* Area/Module */}
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Area / Module <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={area}
                    onChange={(e) => setArea(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                    required
                    disabled={submitting}
                  >
                    <option value="">Select module...</option>
                    {MODULES.map((module) => (
                      <option key={module} value={module}>
                        {module}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Screenshot/Recording */}
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Screenshot / Recording <span className="text-slate-400 text-xs font-normal">(optional)</span>
                  </label>
                  {!attachmentPreview ? (
                    <div
                      ref={dropZoneRef}
                      onDragOver={handleDragOver}
                      onDragLeave={handleDragLeave}
                      onDrop={handleDrop}
                      className={`border-2 border-dashed rounded-xl p-6 text-center transition-colors ${
                        isDragging
                          ? 'border-brand-500 bg-brand-50'
                          : 'border-slate-300 hover:border-brand-400'
                      }`}
                    >
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/*,video/*"
                        onChange={handleFileInput}
                        className="hidden"
                        disabled={submitting || uploading}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={submitting || uploading}
                        className="flex flex-col items-center gap-2 text-slate-600 hover:text-brand-600 transition-colors disabled:opacity-50 w-full"
                      >
                        {uploading ? (
                          <>
                            <Loader className="h-8 w-8 animate-spin" />
                            <span className="text-sm">Uploading...</span>
                          </>
                        ) : (
                          <>
                            <Upload className="h-8 w-8" />
                            <span className="text-sm font-medium">Click to upload or drag and drop</span>
                            <span className="text-xs text-slate-500">Image or video up to 10MB</span>
                          </>
                        )}
                      </button>
                    </div>
                  ) : (
                    <div className="relative rounded-xl border border-slate-300 overflow-hidden">
                      {attachmentType === 'image' ? (
                        <img
                          src={attachmentPreview}
                          alt="Preview"
                          className="w-full h-auto max-h-64 object-contain bg-slate-50"
                        />
                      ) : (
                        <video
                          src={attachmentPreview}
                          controls
                          className="w-full h-auto max-h-64 object-contain bg-slate-50"
                        />
                      )}
                      <button
                        type="button"
                        onClick={removeAttachment}
                        disabled={submitting || uploading}
                        className="absolute top-2 right-2 rounded-lg bg-red-600 p-1.5 text-white hover:bg-red-700 transition-colors disabled:opacity-50"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* Step 1 Actions */}
              <div className="flex items-center justify-end gap-3 pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={onClose}
                  disabled={submitting}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (canProceedToStep2()) {
                      setStep(2);
                    } else {
                      setError('Please fill in all required fields');
                    }
                  }}
                  disabled={submitting || uploading || !canProceedToStep2()}
                  className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  Continue
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </>
          ) : (
            <>
              {/* Step 2: Optional Details */}
              <div className="space-y-4">
                <div className="mb-2 flex items-center gap-2 text-sm text-slate-600">
                  <span className="font-semibold">{title}</span>
                  <span className="text-slate-400">•</span>
                  <span className="capitalize">{severity}</span>
                  <span className="text-slate-400">•</span>
                  <span>{area}</span>
                </div>

                {/* Steps to Reproduce */}
                <div>
                  <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                    Steps to Reproduce <span className="text-slate-400 text-xs font-normal">(optional)</span>
                  </label>
                  <textarea
                    value={stepsToReproduce}
                    onChange={(e) => setStepsToReproduce(e.target.value)}
                    placeholder="1. Go to...&#10;2. Click on...&#10;3. Observe..."
                    rows={4}
                    className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 resize-none"
                    disabled={submitting}
                  />
                </div>

                {/* Expected vs Actual */}
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Expected <span className="text-slate-400 text-xs font-normal">(optional)</span>
                    </label>
                    <textarea
                      value={expectedBehavior}
                      onChange={(e) => setExpectedBehavior(e.target.value)}
                      placeholder="What should happen..."
                      rows={3}
                      className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 resize-none"
                      disabled={submitting}
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-semibold text-slate-700 mb-1.5">
                      Actual <span className="text-slate-400 text-xs font-normal">(optional)</span>
                    </label>
                    <textarea
                      value={actualBehavior}
                      onChange={(e) => setActualBehavior(e.target.value)}
                      placeholder="What actually happens..."
                      rows={3}
                      className="w-full rounded-xl border border-slate-300 px-4 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100 resize-none"
                      disabled={submitting}
                    />
                  </div>
                </div>
              </div>

              {/* Step 2 Actions */}
              <div className="flex items-center justify-between pt-4 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  disabled={submitting}
                  className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50 flex items-center gap-2"
                >
                  <ArrowLeft className="h-4 w-4" />
                  Back
                </button>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={onClose}
                    disabled={submitting}
                    className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors disabled:opacity-50"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting || uploading}
                    className="rounded-xl bg-red-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-red-700 transition-colors disabled:opacity-50 flex items-center gap-2"
                  >
                    {submitting ? (
                      <>
                        <Loader className="h-4 w-4 animate-spin" />
                        Submitting...
                      </>
                    ) : (
                      'Submit Report'
                    )}
                  </button>
                </div>
              </div>
            </>
          )}
        </form>
      </div>
    </div>
  );
}
