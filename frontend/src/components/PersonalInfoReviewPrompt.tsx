import { useState } from 'react';
import { User, Mail, MapPin, CheckCircle, ChevronRight, ChevronLeft } from 'lucide-react';
import { API_URL } from '../lib/api';
import { useAuth } from '../context/AuthProvider';

interface PersonalInfoReviewPromptProps {
  onComplete: () => void;
}

export default function PersonalInfoReviewPrompt({ onComplete }: PersonalInfoReviewPromptProps) {
  const { session, profile, refreshProfile } = useAuth();
  const [currentStep, setCurrentStep] = useState(1);
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Get personal info from profile (cast to any to access onboarding fields)
  const personalInfo = profile as any;

  // Check if communication address is same as permanent or if communication address is empty
  const communicationSame = 
    !personalInfo?.communication_address_line1 || 
    (personalInfo?.permanent_address_line1 && 
     personalInfo?.communication_address_line1 &&
     personalInfo?.permanent_address_line1 === personalInfo?.communication_address_line1 &&
     personalInfo?.permanent_city === personalInfo?.communication_city &&
     personalInfo?.permanent_state === personalInfo?.communication_state &&
     personalInfo?.permanent_pin === personalInfo?.communication_pin);

  const totalSteps = communicationSame ? 4 : 5; // Skip communication address step if same or empty

  async function handleComplete() {
    if (!confirmed) return;
    
    setSubmitting(true);
    try {
      await fetch(`${API_URL}/me/mark-personal-info-reviewed`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${session?.token}`,
          'Content-Type': 'application/json',
        },
      });
      await refreshProfile();
      onComplete();
    } catch (error) {
      console.error('Error marking personal info as reviewed:', error);
      setSubmitting(false);
    }
  }

  function handleNext() {
    if (currentStep < totalSteps) {
      setCurrentStep(currentStep + 1);
    }
  }

  function handlePrevious() {
    if (currentStep > 1) {
      setCurrentStep(currentStep - 1);
    }
  }

  function formatDate(dateString: string | null | undefined) {
    if (!dateString) return 'Not provided';
    try {
      const date = new Date(dateString);
      return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
    } catch {
      return dateString;
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl ring-1 ring-slate-200">
        {/* Header */}
        <div className="border-b border-slate-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-slate-900">Review Your Personal Information</h2>
            <div className="text-sm text-slate-500">
              Step {currentStep} of {totalSteps}
            </div>
          </div>
          {/* Progress bar */}
          <div className="mt-4 h-2 w-full rounded-full bg-slate-200">
            <div
              className="h-2 rounded-full bg-brand-600 transition-all duration-300"
              style={{ width: `${(currentStep / totalSteps) * 100}%` }}
            />
          </div>
        </div>

        {/* Content */}
        <div className="max-h-[60vh] overflow-y-auto px-6 py-6">
          {/* Step 1: Personal Details */}
          {currentStep === 1 && (
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <div className="rounded-full bg-brand-100 p-2">
                  <User className="h-5 w-5 text-brand-600" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">Personal Details</h3>
              </div>
              
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-500">First Name</label>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                    {personalInfo?.first_name || 'Not provided'}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-500">Last Name</label>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                    {personalInfo?.last_name || 'Not provided'}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-500">Date of Birth</label>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                    {formatDate(personalInfo?.date_of_birth)}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-500">Gender</label>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                    {personalInfo?.gender || 'Not provided'}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-500">Marital Status</label>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                    {personalInfo?.marital_status || 'Not provided'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: Contact Information */}
          {currentStep === 2 && (
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <div className="rounded-full bg-brand-100 p-2">
                  <Mail className="h-5 w-5 text-brand-600" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">Contact Information</h3>
              </div>
              
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-500">Personal Email</label>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                    {personalInfo?.personal_email || personalInfo?.email || 'Not provided'}
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-500">Mobile Number</label>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                    {personalInfo?.mobile_number || 'Not provided'}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 3: Permanent Address */}
          {currentStep === 3 && (
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <div className="rounded-full bg-brand-100 p-2">
                  <MapPin className="h-5 w-5 text-brand-600" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">Permanent Address</h3>
              </div>
              
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-500">Address Line 1</label>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                    {personalInfo?.permanent_address_line1 || 'Not provided'}
                  </div>
                </div>
                {personalInfo?.permanent_address_line2 && (
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-500">Address Line 2</label>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                      {personalInfo.permanent_address_line2}
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-500">City</label>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                      {personalInfo?.permanent_city || 'Not provided'}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-500">State</label>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                      {personalInfo?.permanent_state || 'Not provided'}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-500">PIN Code</label>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                      {personalInfo?.permanent_pin || 'Not provided'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Communication Address (only if different) */}
          {currentStep === 4 && !communicationSame && totalSteps === 5 && (
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <div className="rounded-full bg-brand-100 p-2">
                  <MapPin className="h-5 w-5 text-brand-600" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">Communication Address</h3>
              </div>
              
              <div className="grid grid-cols-1 gap-4">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-500">Address Line 1</label>
                  <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                    {personalInfo?.communication_address_line1 || 'Not provided'}
                  </div>
                </div>
                {personalInfo?.communication_address_line2 && (
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-500">Address Line 2</label>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                      {personalInfo.communication_address_line2}
                    </div>
                  </div>
                )}
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-500">City</label>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                      {personalInfo?.communication_city || 'Not provided'}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-500">State</label>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                      {personalInfo?.communication_state || 'Not provided'}
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-500">PIN Code</label>
                    <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-900">
                      {personalInfo?.communication_pin || 'Not provided'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 4/5: Confirmation */}
          {currentStep === (communicationSame ? 4 : 5) && (
            <div className="space-y-6">
              <div className="flex items-center gap-3">
                <div className="rounded-full bg-brand-100 p-2">
                  <CheckCircle className="h-5 w-5 text-brand-600" />
                </div>
                <h3 className="text-lg font-semibold text-slate-900">Confirmation</h3>
              </div>
              
              <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
                <label className="flex items-start gap-3 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <span className="text-sm text-slate-700">
                    I have reviewed my information <span className="text-red-500">*</span>
                  </span>
                </label>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <button
              type="button"
              onClick={handlePrevious}
              disabled={currentStep === 1}
              className="flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <ChevronLeft className="h-4 w-4" />
              Previous
            </button>
            
            {currentStep < totalSteps ? (
              <button
                type="button"
                onClick={handleNext}
                className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 transition-colors"
              >
                Next
                <ChevronRight className="h-4 w-4" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleComplete}
                disabled={!confirmed || submitting}
                className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                {submitting ? 'Submitting...' : 'Confirm & Continue'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

