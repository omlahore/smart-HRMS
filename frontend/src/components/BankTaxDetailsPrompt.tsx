import { useState, useEffect } from 'react';
import { CreditCard, X } from 'lucide-react';
import { API_URL } from '../lib/api';
import { useAuth } from '../context/AuthProvider';
import toast from 'react-hot-toast';

interface BankTaxDetailsPromptProps {
  onDismiss: () => void;
}

export default function BankTaxDetailsPrompt({ onDismiss }: BankTaxDetailsPromptProps) {
  const { session, profile, refreshProfile } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [formData, setFormData] = useState({
    bank_holder_name: '',
    bank_account_number: '',
    bank_ifsc: '',
    bank_name: '',
    bank_branch: '',
    pan: '',
    aadhaar: '',
  });
  const [errors, setErrors] = useState<Partial<typeof formData>>({});

  // Load existing data if available
  useEffect(() => {
    const personalInfo = profile as any;
    if (personalInfo) {
      setFormData({
        bank_holder_name: personalInfo.bank_holder_name || '',
        bank_account_number: personalInfo.bank_account_number || '',
        bank_ifsc: personalInfo.bank_ifsc || '',
        bank_name: personalInfo.bank_name || '',
        bank_branch: personalInfo.bank_branch || '',
        pan: personalInfo.pan || '',
        aadhaar: personalInfo.aadhaar || '',
      });
    }
  }, [profile]);

  function handleInputChange(field: keyof typeof formData, value: string) {
    setFormData((prev) => ({ ...prev, [field]: value }));
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  }

  function validateForm() {
    const newErrors: Partial<typeof formData> = {};
    
    if (!formData.pan.trim()) {
      newErrors.pan = 'PAN is required';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  }

  async function handleSubmit() {
    if (!validateForm()) {
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(`${API_URL}/me/bank-tax-details`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${session?.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          bank_holder_name: formData.bank_holder_name.trim() || null,
          bank_account_number: formData.bank_account_number.trim() || null,
          bank_ifsc: formData.bank_ifsc.trim() || null,
          bank_name: formData.bank_name.trim() || null,
          bank_branch: formData.bank_branch.trim() || null,
          pan: formData.pan.trim(),
          aadhaar: formData.aadhaar.trim() || null,
        }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Failed to save details' }));
        throw new Error(error.error || 'Failed to save details');
      }

      await refreshProfile();
      toast.success('Bank and tax details saved successfully');
      onDismiss();
    } catch (error: any) {
      console.error('Error saving bank/tax details:', error);
      toast.error(error.message || 'Failed to save details');
    } finally {
      setSubmitting(false);
    }
  }

  function maskAadhaar(value: string) {
    if (!value || value.length < 4) return value;
    // Show first 4 and last 4 digits, mask the middle
    return `${value.slice(0, 4)} ${'X'.repeat(4)} ${value.slice(-4)}`;
  }

  const displayAadhaar = formData.aadhaar ? maskAadhaar(formData.aadhaar) : '';

  return (
    <div className="fixed inset-0 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4 z-50" style={{ marginTop: 0, left: 0, right: 0, bottom: 0 }}>
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-xl ring-1 ring-slate-200">
        {/* Header */}
        <div className="border-b border-slate-200 px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-brand-100 p-2">
                <CreditCard className="h-5 w-5 text-brand-600" />
              </div>
              <h2 className="text-xl font-semibold text-slate-900">Bank & Tax Details</h2>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
            >
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-2 text-sm text-slate-600">
            Please provide your bank and tax information. You can skip this and complete it later.
          </p>
        </div>

        {/* Content */}
        <div className="max-h-[60vh] overflow-y-auto px-6 py-6">
          <div className="space-y-6">
            {/* Bank Details Section */}
            <div>
              <h3 className="mb-4 text-lg font-semibold text-slate-900">Bank Details</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Bank Holder Name
                  </label>
                  <input
                    type="text"
                    value={formData.bank_holder_name}
                    onChange={(e) => handleInputChange('bank_holder_name', e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 text-sm ${
                      errors.bank_holder_name ? 'border-red-500' : 'border-slate-300'
                    } focus:border-brand-500 focus:ring-2 focus:ring-brand-200`}
                    placeholder="Enter account holder name"
                  />
                  {errors.bank_holder_name && (
                    <p className="mt-1 text-xs text-red-500">{errors.bank_holder_name}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Account Number
                  </label>
                  <input
                    type="text"
                    value={formData.bank_account_number}
                    onChange={(e) => handleInputChange('bank_account_number', e.target.value.replace(/\D/g, ''))}
                    className={`w-full rounded-lg border px-3 py-2 text-sm ${
                      errors.bank_account_number ? 'border-red-500' : 'border-slate-300'
                    } focus:border-brand-500 focus:ring-2 focus:ring-brand-200`}
                    placeholder="Enter account number"
                  />
                  {errors.bank_account_number && (
                    <p className="mt-1 text-xs text-red-500">{errors.bank_account_number}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    IFSC Code
                  </label>
                  <input
                    type="text"
                    value={formData.bank_ifsc}
                    onChange={(e) => handleInputChange('bank_ifsc', e.target.value.toUpperCase())}
                    className={`w-full rounded-lg border px-3 py-2 text-sm ${
                      errors.bank_ifsc ? 'border-red-500' : 'border-slate-300'
                    } focus:border-brand-500 focus:ring-2 focus:ring-brand-200`}
                    placeholder="Enter IFSC code"
                    maxLength={11}
                  />
                  {errors.bank_ifsc && (
                    <p className="mt-1 text-xs text-red-500">{errors.bank_ifsc}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Bank Name
                  </label>
                  <input
                    type="text"
                    value={formData.bank_name}
                    onChange={(e) => handleInputChange('bank_name', e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 text-sm ${
                      errors.bank_name ? 'border-red-500' : 'border-slate-300'
                    } focus:border-brand-500 focus:ring-2 focus:ring-brand-200`}
                    placeholder="Enter bank name"
                  />
                  {errors.bank_name && (
                    <p className="mt-1 text-xs text-red-500">{errors.bank_name}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Branch
                  </label>
                  <input
                    type="text"
                    value={formData.bank_branch}
                    onChange={(e) => handleInputChange('bank_branch', e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 text-sm ${
                      errors.bank_branch ? 'border-red-500' : 'border-slate-300'
                    } focus:border-brand-500 focus:ring-2 focus:ring-brand-200`}
                    placeholder="Enter branch name"
                  />
                  {errors.bank_branch && (
                    <p className="mt-1 text-xs text-red-500">{errors.bank_branch}</p>
                  )}
                </div>
              </div>
            </div>

            {/* Tax Details Section */}
            <div>
              <h3 className="mb-4 text-lg font-semibold text-slate-900">Tax Details</h3>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    PAN <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.pan}
                    onChange={(e) => handleInputChange('pan', e.target.value.toUpperCase())}
                    className={`w-full rounded-lg border px-3 py-2 text-sm ${
                      errors.pan ? 'border-red-500' : 'border-slate-300'
                    } focus:border-brand-500 focus:ring-2 focus:ring-brand-200`}
                    placeholder="Enter PAN"
                    maxLength={10}
                  />
                  {errors.pan && (
                    <p className="mt-1 text-xs text-red-500">{errors.pan}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Aadhaar (Optional)
                  </label>
                  <input
                    type="text"
                    value={formData.aadhaar}
                    onChange={(e) => handleInputChange('aadhaar', e.target.value.replace(/\D/g, '').slice(0, 12))}
                    className={`w-full rounded-lg border px-3 py-2 text-sm ${
                      errors.aadhaar ? 'border-red-500' : 'border-slate-300'
                    } focus:border-brand-500 focus:ring-2 focus:ring-brand-200`}
                    placeholder="Enter Aadhaar number"
                    maxLength={12}
                  />
                  {formData.aadhaar && (
                    <p className="mt-1 text-xs text-slate-500">
                      Display: {displayAadhaar}
                    </p>
                  )}
                  {errors.aadhaar && (
                    <p className="mt-1 text-xs text-red-500">{errors.aadhaar}</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 px-6 py-4">
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onDismiss}
              disabled={submitting}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
            >
              Skip for Now
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Saving...' : 'Save Details'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

