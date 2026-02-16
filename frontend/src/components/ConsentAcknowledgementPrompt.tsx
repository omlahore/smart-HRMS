import { useState } from 'react';
import { FileText, X, PenTool } from 'lucide-react';
import { API_URL } from '../lib/api';
import { useAuth } from '../context/AuthProvider';
import toast from 'react-hot-toast';

interface ConsentAcknowledgementPromptProps {
  onDismiss: () => void;
}

export default function ConsentAcknowledgementPrompt({ onDismiss }: ConsentAcknowledgementPromptProps) {
  const { session, profile, refreshProfile } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [consents, setConsents] = useState({
    policy_acknowledged: false,
    terms_accepted: false,
    data_consent: false,
  });
  const [eSignature, setESignature] = useState('');
  const [showSignaturePad, setShowSignaturePad] = useState(false);

  function handleConsentChange(field: keyof typeof consents, value: boolean) {
    setConsents((prev) => ({ ...prev, [field]: value }));
  }

  function handleSignature() {
    // Simple e-signature implementation - in production, you'd use a proper signature pad library
    const signature = eSignature.trim();
    if (!signature) {
      toast.error('Please provide your signature');
      return;
    }
    handleSubmit(true);
  }

  async function handleSubmit(withSignature = false) {
    // Validate all consents are checked
    if (!consents.policy_acknowledged || !consents.terms_accepted || !consents.data_consent) {
      toast.error('Please acknowledge all policies to continue');
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/me/consent-acknowledgement`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${session?.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          policy_acknowledged: consents.policy_acknowledged,
          terms_accepted: consents.terms_accepted,
          data_consent: consents.data_consent,
          e_signature: withSignature ? eSignature : null,
          consent_date: new Date().toISOString(),
        }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Failed to save consent' }));
        throw new Error(error.error || 'Failed to save consent');
      }

      await refreshProfile();
      toast.success('Consent and acknowledgement saved successfully');
      onDismiss();
    } catch (error: any) {
      console.error('Error saving consent:', error);
      toast.error(error.message || 'Failed to save consent');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl ring-1 ring-slate-200 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="border-b border-slate-200 px-6 py-4 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-brand-100 p-2">
                <FileText className="h-5 w-5 text-brand-600" />
              </div>
              <h2 className="text-xl font-semibold text-slate-900">Consent & Acknowledgement</h2>
            </div>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Please review and acknowledge all the following policies and terms to continue.
          </p>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="space-y-6">
            {/* Policy Acknowledgements */}
            <div className="space-y-4">
              <h3 className="text-lg font-semibold text-slate-900">Policy Acknowledgements</h3>
              
              <label className="flex items-start gap-3 cursor-pointer rounded-lg border border-slate-200 p-4 hover:bg-slate-50 transition-colors">
                <input
                  type="checkbox"
                  checked={consents.policy_acknowledged}
                  onChange={(e) => handleConsentChange('policy_acknowledged', e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <div className="flex-1">
                  <span className="text-sm font-medium text-slate-900">
                    I acknowledge that I have read and understood the company policies
                  </span>
                  <p className="mt-1 text-xs text-slate-500">
                    Including but not limited to code of conduct, data protection, and workplace safety policies.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer rounded-lg border border-slate-200 p-4 hover:bg-slate-50 transition-colors">
                <input
                  type="checkbox"
                  checked={consents.terms_accepted}
                  onChange={(e) => handleConsentChange('terms_accepted', e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <div className="flex-1">
                  <span className="text-sm font-medium text-slate-900">
                    I accept the terms and conditions of employment
                  </span>
                  <p className="mt-1 text-xs text-slate-500">
                    Including compensation structure, benefits, and employment terms as outlined in the offer letter.
                  </p>
                </div>
              </label>

              <label className="flex items-start gap-3 cursor-pointer rounded-lg border border-slate-200 p-4 hover:bg-slate-50 transition-colors">
                <input
                  type="checkbox"
                  checked={consents.data_consent}
                  onChange={(e) => handleConsentChange('data_consent', e.target.checked)}
                  className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                <div className="flex-1">
                  <span className="text-sm font-medium text-slate-900">
                    I consent to the collection and processing of my personal data
                  </span>
                  <p className="mt-1 text-xs text-slate-500">
                    For employment, payroll, benefits administration, and other legitimate business purposes.
                  </p>
                </div>
              </label>
            </div>

            {/* E-Signature Section */}
            <div className="border-t border-slate-200 pt-6">
              <div className="mb-4 flex items-center gap-2">
                <PenTool className="h-5 w-5 text-brand-600" />
                <h3 className="text-lg font-semibold text-slate-900">Electronic Signature (Optional)</h3>
              </div>
              
              {!showSignaturePad ? (
                <button
                  type="button"
                  onClick={() => setShowSignaturePad(true)}
                  className="w-full rounded-lg border-2 border-dashed border-slate-300 p-6 text-center hover:border-brand-400 hover:bg-brand-50 transition-colors"
                >
                  <PenTool className="mx-auto h-8 w-8 text-slate-400 mb-2" />
                  <p className="text-sm font-medium text-slate-700">Click to add your signature</p>
                  <p className="mt-1 text-xs text-slate-500">This is optional</p>
                </button>
              ) : (
                <div className="space-y-4">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      Type your full name as signature
                    </label>
                    <input
                      type="text"
                      value={eSignature}
                      onChange={(e) => setESignature(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                      placeholder="Enter your full name"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowSignaturePad(false);
                      setESignature('');
                    }}
                    className="text-sm text-slate-600 hover:text-slate-700"
                  >
                    Cancel signature
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 px-6 py-4 flex-shrink-0">
          <div className="flex items-center justify-end gap-3">
            {showSignaturePad && eSignature ? (
              <button
                type="button"
                onClick={() => handleSignature()}
                disabled={submitting || !consents.policy_acknowledged || !consents.terms_accepted || !consents.data_consent}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {submitting ? 'Saving...' : 'Save with Signature'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleSubmit(false)}
                disabled={submitting || !consents.policy_acknowledged || !consents.terms_accepted || !consents.data_consent}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {submitting ? 'Saving...' : 'Save Consent'}
              </button>
            )}
          </div>
          {(!consents.policy_acknowledged || !consents.terms_accepted || !consents.data_consent) && (
            <p className="mt-2 text-xs text-red-500 text-right">
              Please acknowledge all policies to continue
            </p>
          )}
        </div>
      </div>
    </div>
  );
}

