import { useState, useEffect } from 'react';
import { Phone, Users, X } from 'lucide-react';
import { API_URL } from '../lib/api';
import { useAuth } from '../context/AuthProvider';
import toast from 'react-hot-toast';
import DatePicker from './DatePicker';

interface EmergencyContact {
  name: string;
  relationship: string;
  phone: string;
  email: string;
}

interface Nominee {
  name: string;
  relationship: string;
  date_of_birth: string;
  share_percentage: string;
}

interface EmergencyNomineeDetailsPromptProps {
  onDismiss: () => void;
}

export default function EmergencyNomineeDetailsPrompt({ onDismiss }: EmergencyNomineeDetailsPromptProps) {
  const { session, profile, refreshProfile } = useAuth();
  const [submitting, setSubmitting] = useState(false);
  const [emergencyContacts, setEmergencyContacts] = useState<EmergencyContact[]>([
    { name: '', relationship: '', phone: '', email: '' }
  ]);
  const [nominees, setNominees] = useState<Nominee[]>([
    { name: '', relationship: '', date_of_birth: '', share_percentage: '' }
  ]);
  const [errors, setErrors] = useState<{ emergencyContacts?: string; [key: string]: any }>({});

  // Load existing data if available
  useEffect(() => {
    const personalInfo = profile as any;
    if (personalInfo) {
      // Load emergency contacts
      if (personalInfo.emergency_contacts && Array.isArray(personalInfo.emergency_contacts)) {
        if (personalInfo.emergency_contacts.length > 0) {
          setEmergencyContacts(personalInfo.emergency_contacts);
        }
      }
      
      // Load nominees
      if (personalInfo.nominees && Array.isArray(personalInfo.nominees)) {
        if (personalInfo.nominees.length > 0) {
          setNominees(personalInfo.nominees);
        }
      }
    }
  }, [profile]);

  function handleEmergencyContactChange(index: number, field: keyof EmergencyContact, value: string) {
    const updated = [...emergencyContacts];
    updated[index] = { ...updated[index], [field]: value };
    setEmergencyContacts(updated);
    
    // Clear errors when user starts typing
    if (errors.emergencyContacts) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors.emergencyContacts;
        return newErrors;
      });
    }
  }

  function addEmergencyContact() {
    setEmergencyContacts([...emergencyContacts, { name: '', relationship: '', phone: '', email: '' }]);
  }

  function removeEmergencyContact(index: number) {
    if (emergencyContacts.length > 1) {
      setEmergencyContacts(emergencyContacts.filter((_, i) => i !== index));
    }
  }

  function handleNomineeChange(index: number, field: keyof Nominee, value: string) {
    const updated = [...nominees];
    updated[index] = { ...updated[index], [field]: value };
    setNominees(updated);
  }

  function addNominee() {
    setNominees([...nominees, { name: '', relationship: '', date_of_birth: '', share_percentage: '' }]);
  }

  function removeNominee(index: number) {
    if (nominees.length > 1) {
      setNominees(nominees.filter((_, i) => i !== index));
    }
  }

  function validateForm() {
    const newErrors: { emergencyContacts?: string; [key: string]: any } = {};
    
    // Validate at least one complete emergency contact
    const validContacts = emergencyContacts.filter(
      contact => contact.name.trim() && contact.relationship.trim() && contact.phone.trim() && contact.email.trim()
    );
    
    if (validContacts.length === 0) {
      newErrors.emergencyContacts = 'At least one complete emergency contact is required';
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
      // Filter out empty emergency contacts and nominees
      const validEmergencyContacts = emergencyContacts.filter(
        contact => contact.name.trim() && contact.relationship.trim() && contact.phone.trim() && contact.email.trim()
      );
      
      const validNominees = nominees.filter(
        nominee => nominee.name.trim() || nominee.relationship.trim() || nominee.date_of_birth.trim() || nominee.share_percentage.trim()
      );

      const response = await fetch(`${API_URL}/me/emergency-nominee-details`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${session?.token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          emergency_contacts: validEmergencyContacts.length > 0 ? validEmergencyContacts : null,
          nominees: validNominees.length > 0 ? validNominees : null,
        }),
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Failed to save details' }));
        throw new Error(error.error || 'Failed to save details');
      }

      await refreshProfile();
      toast.success('Emergency and nominee details saved successfully');
      onDismiss();
    } catch (error: any) {
      console.error('Error saving emergency/nominee details:', error);
      toast.error(error.message || 'Failed to save details');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
      <div className="w-full max-w-3xl rounded-2xl bg-white shadow-xl ring-1 ring-slate-200 max-h-[90vh] flex flex-col">
        {/* Header */}
        <div className="border-b border-slate-200 px-6 py-4 flex-shrink-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="rounded-full bg-brand-100 p-2">
                <Users className="h-5 w-5 text-brand-600" />
              </div>
              <h2 className="text-xl font-semibold text-slate-900">Emergency & Nominee Details</h2>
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
            Please provide at least one emergency contact. Nominee details are optional.
          </p>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="space-y-8">
            {/* Emergency Contacts Section */}
            <div>
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Phone className="h-5 w-5 text-brand-600" />
                  <h3 className="text-lg font-semibold text-slate-900">
                    Emergency Contacts <span className="text-red-500">*</span>
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={addEmergencyContact}
                  className="text-sm font-medium text-brand-600 hover:text-brand-700"
                >
                  + Add Contact
                </button>
              </div>

              <div className="space-y-4">
                {emergencyContacts.map((contact, index) => (
                  <div key={index} className="rounded-lg border border-slate-200 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-700">Contact {index + 1}</span>
                      {emergencyContacts.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeEmergencyContact(index)}
                          className="text-xs text-red-600 hover:text-red-700"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700">Name</label>
                        <input
                          type="text"
                          value={contact.name}
                          onChange={(e) => handleEmergencyContactChange(index, 'name', e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                          placeholder="Enter name"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700">Relationship</label>
                        <input
                          type="text"
                          value={contact.relationship}
                          onChange={(e) => handleEmergencyContactChange(index, 'relationship', e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                          placeholder="e.g., Spouse, Parent, Sibling"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700">Phone</label>
                        <input
                          type="tel"
                          value={contact.phone}
                          onChange={(e) => handleEmergencyContactChange(index, 'phone', e.target.value.replace(/\D/g, ''))}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                          placeholder="Enter phone number"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700">Email</label>
                        <input
                          type="email"
                          value={contact.email}
                          onChange={(e) => handleEmergencyContactChange(index, 'email', e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                          placeholder="Enter email"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
              {errors.emergencyContacts && (
                <p className="mt-2 text-sm text-red-500">{errors.emergencyContacts}</p>
              )}
            </div>

            {/* Nominee Details Section */}
            <div>
              <div className="mb-4 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Users className="h-5 w-5 text-brand-600" />
                  <h3 className="text-lg font-semibold text-slate-900">Insurance Nominee Details (Optional)</h3>
                </div>
                <button
                  type="button"
                  onClick={addNominee}
                  className="text-sm font-medium text-brand-600 hover:text-brand-700"
                >
                  + Add Nominee
                </button>
              </div>

              <div className="space-y-4">
                {nominees.map((nominee, index) => (
                  <div key={index} className="rounded-lg border border-slate-200 p-4">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-sm font-medium text-slate-700">Nominee {index + 1}</span>
                      {nominees.length > 1 && (
                        <button
                          type="button"
                          onClick={() => removeNominee(index)}
                          className="text-xs text-red-600 hover:text-red-700"
                        >
                          Remove
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700">Name</label>
                        <input
                          type="text"
                          value={nominee.name}
                          onChange={(e) => handleNomineeChange(index, 'name', e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                          placeholder="Enter name"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700">Relationship</label>
                        <input
                          type="text"
                          value={nominee.relationship}
                          onChange={(e) => handleNomineeChange(index, 'relationship', e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                          placeholder="e.g., Spouse, Child, Parent"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700">Date of Birth</label>
                        <DatePicker
                          value={nominee.date_of_birth}
                          onChange={(date) => handleNomineeChange(index, 'date_of_birth', date)}
                          className="w-full"
                        />
                      </div>
                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700">Share %</label>
                        <input
                          type="text"
                          value={nominee.share_percentage}
                          onChange={(e) => handleNomineeChange(index, 'share_percentage', e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:ring-2 focus:ring-brand-200"
                          placeholder="Enter share percentage"
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="border-t border-slate-200 px-6 py-4 flex-shrink-0">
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

