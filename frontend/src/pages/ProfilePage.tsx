import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthProvider';
import { uploadFile } from '../lib/storage';
import { API_URL } from '../lib/api';
import { showToast } from '../lib/errorHandler';
import DatePicker from '../components/DatePicker';
import BankTaxDetailsPrompt from '../components/BankTaxDetailsPrompt';
import MaskedValue from '../components/MaskedValue';

import { SetStatusComponent } from '../components/SetStatusComponent';

// Designation options based on department (same as onboarding form)
const DESIGNATION_OPTIONS: Record<string, string[]> = {
  'Account Management': [
    'Brand Solutions - Sr. Manager',
    'Brand Solutions - Manager',
    'Senior AM',
    'AM',
    'Account Executive',
  ],
  'Creative - Content': ['Senior Content Strategist', 'Content Strategist', 'Content Executive'],
  'Creative - Design': [
    'Art Director',
    'Content Lead (All rounder)',
    'Senior Graphic Designer',
    'Junior Graphic Designer',
    'Product Designer',
    'UI UX Designer',
    'Graphic Executive',
  ],
  'Creative - Video': [
    'Senior Video Editor (all rounder)',
    'Video Editor',
    'Video Editor Executive',
  ],
  'Video Production': [
    'Executive Producer',
    'Producer',
    'Production Manager',
    'DOP',
    'Photographer',
    'Cinematographer',
    'VFX Artist',
    'Motion Graphics Artist',
  ],
  'Performance Management': ['Senior Growth Manager', 'Growth Manager', 'Performance Management Executive'],
  Development: ['Project Manager', 'Senior FSD', 'Junior FSD', 'SD Intern'],
  'Human Resources': [
    'HR head',
    'HR Executive',
    'HR intern',
    'Talent Acquisition Specialists/Managers',
  ],
  Finance: ['CFO', 'Accounts Executive'],
  Sales: ['Sales Head', 'Sales Executive'],
};

export default function ProfilePage() {
  const { session, profile, refreshProfile } = useAuth();
  const token = session?.token || '';
  const role = profile?.role || 'employee';
  const isAdmin = role === 'admin';
  const isHR = role === 'hr';
  const canEditDirectly = isAdmin || isHR;

  // local form state (sync when profile changes)
  const [department, setDepartment] = useState(profile?.department || '');
  const [position, setPosition] = useState(profile?.position || '');
  const [changeMessage, setChangeMessage] = useState('');
  const [requestSubmitting, setRequestSubmitting] = useState(false);
  const [requestSuccess, setRequestSuccess] = useState<string | null>(null);

  // Password change state
  const [showPasswordChange, setShowPasswordChange] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordChanging, setPasswordChanging] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  // Managers for reporting manager dropdown
  const [managers, setManagers] = useState<Array<{ id: string; full_name: string; email: string }>>([]);
  const [loadingManagers, setLoadingManagers] = useState(false);

  // Bank/Tax details prompt
  const [showBankTaxDetails, setShowBankTaxDetails] = useState(false);

  useEffect(() => {
    if (!profile) {
      setDepartment('');
      setPosition('');
      return;
    }

    setDepartment(profile.department || '');
    setPosition(profile.position || '');
  }, [profile]);

  const onboarding = {
    first_name: (profile as any)?.first_name,
    last_name: (profile as any)?.last_name,
    date_of_birth: (profile as any)?.date_of_birth,
    gender: (profile as any)?.gender,
    marital_status: (profile as any)?.marital_status,
    personal_email: (profile as any)?.personal_email || profile?.email,
    mobile_number: (profile as any)?.mobile_number,
    permanent_address_line1: (profile as any)?.permanent_address_line1,
    permanent_address_line2: (profile as any)?.permanent_address_line2,
    permanent_city: (profile as any)?.permanent_city,
    permanent_state: (profile as any)?.permanent_state,
    permanent_pin: (profile as any)?.permanent_pin,
    communication_address_line1: (profile as any)?.communication_address_line1,
    communication_address_line2: (profile as any)?.communication_address_line2,
    communication_city: (profile as any)?.communication_city,
    communication_state: (profile as any)?.communication_state,
    communication_pin: (profile as any)?.communication_pin,
    department: profile?.department || '',
    designation: (profile as any)?.designation || profile?.position || '',
    work_role: (profile as any)?.work_role || '',
    nature_of_work: (profile as any)?.nature_of_work || '',
    work_location: (profile as any)?.work_location || profile?.location || '',
    date_of_joining: (profile as any)?.date_of_joining || profile?.hire_date || '',
    reporting_manager_id: (profile as any)?.reporting_manager_id || '',
    source_of_hire: (profile as any)?.source_of_hire || '',
  };

  const [onboardingDraft, setOnboardingDraft] = useState(onboarding);

  useEffect(() => {
    setOnboardingDraft(onboarding);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  // Load managers for reporting manager dropdown
  useEffect(() => {
    async function loadManagers() {
      if (!token || !canEditDirectly) return;
      setLoadingManagers(true);
      try {
        const res = await fetch(`${API_URL}/people?role=manager&active=true`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          // Include HR and admin as potential managers
          const allStaff = data.filter((p: any) => ['admin', 'hr', 'manager'].includes(p.role));
          setManagers(allStaff);
        }
      } catch (error) {
        console.error('Failed to load managers', error);
      } finally {
        setLoadingManagers(false);
      }
    }
    loadManagers();
  }, [token, canEditDirectly]);

  const handleOnboardingChange = (field: keyof typeof onboardingDraft, value: string) => {
    setOnboardingDraft((prev) => {
      const updated = { ...prev, [field]: value };
      // Reset designation when department changes
      if (field === 'department') {
        updated.designation = '';
      }
      // Auto-set work_location to Mumbai for In-office and Hybrid
      if (field === 'nature_of_work') {
        if (value === 'In-office' || value === 'Hybrid') {
          updated.work_location = 'Mumbai';
        }
      }
      return updated;
    });
  };

  // Update designation options when department changes
  const availableDesignations = onboardingDraft.department ? DESIGNATION_OPTIONS[onboardingDraft.department] || [] : [];


  async function submitChangeRequest() {
    setRequestSubmitting(true);
    setRequestSuccess(null);
    try {
      // Compute which fields changed compared to current onboarding snapshot
      const changes: Record<string, any> = {};
      (Object.keys(onboardingDraft) as (keyof typeof onboardingDraft)[]).forEach((key) => {
        if ((onboarding as any)[key] !== (onboardingDraft as any)[key]) {
          changes[key] = (onboardingDraft as any)[key];
        }
      });

      const res = await fetch(`${API_URL}/people/profile-change-request`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          message: changeMessage.trim() || null,
          requested_fields: Object.keys(changes),
          changes,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        throw new Error(data.error || 'Failed to update profile');
      }

      // If admin/HR, changes were applied directly
      if (canEditDirectly) {
        setRequestSuccess('Profile updated successfully.');
        await refreshProfile();

        // Wait a moment for database to commit, then refresh profile to show updated data
        // setTimeout(() => {
        //   refreshProfile();
        //   // Reset draft to match updated profile after refresh
        //   setTimeout(() => {
        //     setOnboardingDraft(onboarding);
        //   }, 500);
        // }, 300);
      } else {
        setRequestSuccess('Your request has been sent to HR and Admin.');
      }
      setChangeMessage('');
    } catch (e: any) {
      console.error('Profile change request error', e);
      setRequestSuccess(e?.message || 'Something went wrong. Please try again or contact HR.');
    } finally {
      setRequestSubmitting(false);
    }
  }

  async function onAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file || !profile?.id || !token) return;

    try {
      const ext = file.name.split('.').pop() || 'jpg';
      const path = `${profile.id}/${Date.now()}.${ext}`;

      const { path: storedPath } = await uploadFile('avatars', path, file, token);

      const res = await fetch(`${API_URL}/me`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ avatar_url: storedPath }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => ({ error: 'Failed to update avatar' }));
        console.error('Avatar update error:', error);
        showToast.error(error.error || 'Failed to update avatar');
        return;
      }

      showToast.success('Avatar updated successfully');
      refreshProfile();
    } catch (error: any) {
      console.error('Avatar change error:', error);
      showToast.error(error?.message || 'Failed to update avatar');
    }
  }

  async function changePassword() {
    setPasswordError(null);
    setPasswordSuccess(null);

    // Validation
    if (!currentPassword) {
      setPasswordError('Current password is required');
      return;
    }
    if (!newPassword) {
      setPasswordError('New password is required');
      return;
    }
    if (newPassword.length < 8) {
      setPasswordError('New password must be at least 8 characters');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match');
      return;
    }
    if (currentPassword === newPassword) {
      setPasswordError('New password must be different from current password');
      return;
    }

    setPasswordChanging(true);

    try {
      const res = await fetch(`${API_URL}/auth/change-password`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      const json = await res.json().catch(() => ({}));

      if (!res.ok) {
        setPasswordError(json.error || 'Failed to update password');
        setPasswordChanging(false);
        return;
      }

      setPasswordSuccess('Password updated successfully');
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setTimeout(() => {
        setShowPasswordChange(false);
        setPasswordSuccess(null);
      }, 2000);
    } catch (e: any) {
      setPasswordError(e?.message || 'Failed to update password');
    } finally {
      setPasswordChanging(false);
    }
  }

  const heroName = profile?.full_name || 'Your name';
  const heroRole = position || profile?.position || 'Role not set';
  const heroDept = department || profile?.department || 'Department not set';

  return (
    <div className="space-y-6">
      <div className="overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-500 to-accent-600 p-6 text-white shadow-xl">
        <div>
          <p className="text-sm uppercase tracking-wide text-white/70">Profile Overview</p>
          <h1 className="text-3xl font-bold leading-tight">{heroName}</h1>
          <p className="mt-1 text-sm text-white/80">{heroRole}</p>
          <p className="text-sm text-white/70">{heroDept}</p>
        </div>
      </div>

      {/* Avatar + Personal info side by side */}
      <div className="grid gap-6 lg:grid-cols-[320px,1fr] items-stretch">
        <div className="h-full rounded-2xl bg-white p-6 text-center shadow-sm ring-1 ring-slate-100">
          <img
            src={profile?.avatar_url || '/user.png'}
            alt="avatar"
            className="mx-auto h-32 w-32 rounded-2xl object-cover ring-2 ring-brand-100"
          />
          <label className="mt-4 inline-flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50">
            Change avatar
            <input type="file" accept="image/*" className="hidden" onChange={onAvatarChange} />
          </label>
          <div className="mt-4 space-y-1 text-sm">
            <div className="text-slate-500">Email</div>
            <div className="break-all font-medium text-slate-900">{profile?.email}</div>
          </div>
          <div className="mt-4">
            <SetStatusComponent />
          </div>
        </div>

        <div className="h-full rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Personal Information</p>
              <h2 className="text-lg font-semibold text-slate-900">Basics</h2>
            </div>
          </div>
          <div className="grid gap-4 md:grid-cols-2">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">Full name</label>
              <input
                value={profile?.full_name || ''}
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">Email</label>
              <input
                value={profile?.email || ''}
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
              />
            </div>
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-medium text-slate-600">Contact No.</label>
              <input
                value={onboardingDraft?.mobile_number || 'Not uploaded'}
                readOnly
                className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-500"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Bank & Tax Details Section */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Financial Information</p>
            <h2 className="text-lg font-semibold text-slate-900">Bank & Tax Details</h2>
            <p className="mt-1 text-xs text-slate-500">
              Manage your bank account and tax information for payroll processing.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          <div>
            <div className="text-xs font-medium text-slate-500 mb-1">PAN</div>
            <MaskedValue
              value={(profile as any)?.pan}
              type="pan"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 mb-1">Aadhaar</div>
            <MaskedValue
              value={(profile as any)?.aadhaar}
              type="aadhaar"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 mb-1">Bank Holder Name</div>
            <div className="text-sm font-medium text-slate-900">
              {(profile as any)?.bank_holder_name || 'Not provided'}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 mb-1">Account Number</div>
            <MaskedValue
              value={(profile as any)?.bank_account_number}
              type="bank"
            />
          </div>

          <div>
            <div className="text-xs font-medium text-slate-500 mb-1">IFSC Code</div>
            <div className="text-sm font-medium text-slate-900">
              {(profile as any)?.bank_ifsc || 'Not provided'}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500 mb-1">Bank Name</div>
            <div className="text-sm font-medium text-slate-900">
              {(profile as any)?.bank_name || 'Not provided'}
            </div>
          </div>
          <div className="md:col-span-2">
            <div className="text-xs font-medium text-slate-500 mb-1">Branch</div>
            <div className="text-sm font-medium text-slate-900">
              {(profile as any)?.bank_branch || 'Not provided'}
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end">
          <button
            type="button"
            onClick={() => setShowBankTaxDetails(true)}
            className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-brand-700"
          >
            {!(profile as any)?.pan ? 'Add Details' : 'Update Details'}
          </button>
        </div>
      </div>

      {/* Password Change Section */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Security</p>
            <h2 className="text-lg font-semibold text-slate-900">Change Password</h2>
            <p className="mt-1 text-xs text-slate-500">
              Update your password to keep your account secure.
            </p>
          </div>
        </div>

        {!showPasswordChange ? (
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => {
                setShowPasswordChange(true);
                setPasswordError(null);
                setPasswordSuccess(null);
                setCurrentPassword('');
                setNewPassword('');
                setConfirmPassword('');
              }}
              className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-slate-800"
            >
              Change password
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Current password</label>
              <input
                type="password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                placeholder="Enter your current password"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">New password</label>
              <input
                type="password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                placeholder="Enter your new password (min. 8 characters)"
                minLength={8}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-slate-600">Confirm new password</label>
              <input
                type="password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                placeholder="Confirm your new password"
                minLength={8}
              />
            </div>

            {passwordError && (
              <div className="rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                {passwordError}
              </div>
            )}

            {passwordSuccess && (
              <div className="rounded-lg bg-green-50 px-3 py-2 text-xs text-green-700">
                {passwordSuccess}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <button
                type="button"
                onClick={() => {
                  setShowPasswordChange(false);
                  setPasswordError(null);
                  setPasswordSuccess(null);
                  setCurrentPassword('');
                  setNewPassword('');
                  setConfirmPassword('');
                }}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                disabled={passwordChanging}
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={changePassword}
                disabled={passwordChanging}
                className="rounded-xl bg-brand-600 px-4 py-2 text-xs font-semibold text-white shadow hover:bg-brand-700 disabled:opacity-60"
              >
                {passwordChanging ? 'Updating…' : 'Update password'}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Company records section - horizontal multi-column layout */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-brand-600">Company Records</p>
            <h2 className="text-lg font-semibold text-slate-900">Onboarding Information</h2>
            <p className="mt-1 text-xs text-slate-500">
              This is the information the company captured during your onboarding.
            </p>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 text-sm">
          <div>
            <div className="text-slate-500">Full name</div>
            <div className="font-medium text-slate-900">
              {onboarding.first_name || onboarding.last_name
                ? `${onboarding.first_name || ''} ${onboarding.last_name || ''}`.trim()
                : heroName}
            </div>
          </div>
          <div>
            <DatePicker
              value={onboardingDraft.date_of_birth || ''}
              onChange={(date) => handleOnboardingChange('date_of_birth', date)}
              label="Date of birth"
              max={new Date().toISOString().split('T')[0]}
            />
          </div>
          <div>
            <div className="text-slate-500">Gender</div>
            <select
              value={onboardingDraft.gender || ''}
              onChange={(e) => handleOnboardingChange('gender', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
            >
              <option value="">Not captured</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Other">Other</option>
              <option value="Prefer not to say">Prefer not to say</option>
            </select>
          </div>
          <div>
            <div className="text-slate-500">Marital status</div>
            <select
              value={onboardingDraft.marital_status || ''}
              onChange={(e) => handleOnboardingChange('marital_status', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
            >
              <option value="">Not captured</option>
              <option value="Single">Single</option>
              <option value="Married">Married</option>
              <option value="Divorced">Divorced</option>
              <option value="Widowed">Widowed</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <div className="text-slate-500">Personal email</div>
            <input
              type="email"
              value={onboardingDraft.personal_email || ''}
              onChange={(e) => handleOnboardingChange('personal_email', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
              placeholder="Not captured"
            />
          </div>
          <div>
            <div className="text-slate-500">Mobile number</div>
            <input
              type="text"
              value={onboardingDraft.mobile_number || ''}
              onChange={(e) => handleOnboardingChange('mobile_number', e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
              placeholder="Not captured"
            />
          </div>
          <div className="md:col-span-2 border-t border-slate-200 pt-4">
            <h3 className="mb-4 text-sm font-semibold text-slate-900">Permanent Address</h3>
            <div className="space-y-4">
              <div>
                <div className="text-slate-500 mb-1">Address Line 1</div>
                <input
                  type="text"
                  value={onboardingDraft.permanent_address_line1 || ''}
                  onChange={(e) => handleOnboardingChange('permanent_address_line1', e.target.value)}
                  placeholder="House/Flat No., Building Name"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                />
              </div>
              <div>
                <div className="text-slate-500 mb-1">Address Line 2</div>
                <input
                  type="text"
                  value={onboardingDraft.permanent_address_line2 || ''}
                  onChange={(e) => handleOnboardingChange('permanent_address_line2', e.target.value)}
                  placeholder="Street, Area"
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <div>
                  <div className="text-slate-500 mb-1">City</div>
                  <input
                    type="text"
                    value={onboardingDraft.permanent_city || ''}
                    onChange={(e) => handleOnboardingChange('permanent_city', e.target.value)}
                    placeholder="City"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                  />
                </div>
                <div>
                  <div className="text-slate-500 mb-1">State</div>
                  <input
                    type="text"
                    value={onboardingDraft.permanent_state || ''}
                    onChange={(e) => handleOnboardingChange('permanent_state', e.target.value)}
                    placeholder="State"
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                  />
                </div>
                <div>
                  <div className="text-slate-500 mb-1">PIN Code</div>
                  <input
                    type="text"
                    value={onboardingDraft.permanent_pin || ''}
                    onChange={(e) => handleOnboardingChange('permanent_pin', e.target.value.replace(/\D/g, '').slice(0, 6))}
                    placeholder="123456"
                    maxLength={6}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                  />
                </div>
              </div>
            </div>
          </div>
          <div className="md:col-span-2 border-t border-slate-200 pt-4">
            <div className="mb-4 flex items-center">
              <input
                type="checkbox"
                id="communication_same"
                checked={
                  onboardingDraft.communication_address_line1 === onboardingDraft.permanent_address_line1 &&
                  onboardingDraft.communication_city === onboardingDraft.permanent_city &&
                  onboardingDraft.communication_state === onboardingDraft.permanent_state &&
                  onboardingDraft.communication_pin === onboardingDraft.permanent_pin &&
                  !!onboardingDraft.permanent_address_line1
                }
                onChange={(e) => {
                  if (e.target.checked) {
                    handleOnboardingChange('communication_address_line1', onboardingDraft.permanent_address_line1 || '');
                    handleOnboardingChange('communication_address_line2', onboardingDraft.permanent_address_line2 || '');
                    handleOnboardingChange('communication_city', onboardingDraft.permanent_city || '');
                    handleOnboardingChange('communication_state', onboardingDraft.permanent_state || '');
                    handleOnboardingChange('communication_pin', onboardingDraft.permanent_pin || '');
                  }
                }}
                className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
              />
              <label htmlFor="communication_same" className="ml-2 text-sm text-slate-700">
                Communication address is same as permanent address
              </label>
            </div>
            {!(
              onboardingDraft.communication_address_line1 === onboardingDraft.permanent_address_line1 &&
              onboardingDraft.communication_city === onboardingDraft.permanent_city &&
              onboardingDraft.communication_state === onboardingDraft.permanent_state &&
              onboardingDraft.communication_pin === onboardingDraft.permanent_pin &&
              !!onboardingDraft.permanent_address_line1
            ) && (
                <div className="space-y-4">
                  <h3 className="text-sm font-semibold text-slate-900">Communication Address</h3>
                  <div className="space-y-4">
                    <div>
                      <div className="text-slate-500 mb-1">Address Line 1</div>
                      <input
                        type="text"
                        value={onboardingDraft.communication_address_line1 || ''}
                        onChange={(e) => handleOnboardingChange('communication_address_line1', e.target.value)}
                        placeholder="House/Flat No., Building Name"
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                      />
                    </div>
                    <div>
                      <div className="text-slate-500 mb-1">Address Line 2</div>
                      <input
                        type="text"
                        value={onboardingDraft.communication_address_line2 || ''}
                        onChange={(e) => handleOnboardingChange('communication_address_line2', e.target.value)}
                        placeholder="Street, Area"
                        className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                      />
                    </div>
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                      <div>
                        <div className="text-slate-500 mb-1">City</div>
                        <input
                          type="text"
                          value={onboardingDraft.communication_city || ''}
                          onChange={(e) => handleOnboardingChange('communication_city', e.target.value)}
                          placeholder="City"
                          className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                        />
                      </div>
                      <div>
                        <div className="text-slate-500 mb-1">State</div>
                        <input
                          type="text"
                          value={onboardingDraft.communication_state || ''}
                          onChange={(e) => handleOnboardingChange('communication_state', e.target.value)}
                          placeholder="State"
                          className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                        />
                      </div>
                      <div>
                        <div className="text-slate-500 mb-1">PIN Code</div>
                        <input
                          type="text"
                          value={onboardingDraft.communication_pin || ''}
                          onChange={(e) => handleOnboardingChange('communication_pin', e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="123456"
                          maxLength={6}
                          className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                </div>
              )}
          </div>
          {canEditDirectly && (
            <>
              <div>
                <div className="text-slate-500">Department</div>
                <select
                  value={onboardingDraft.department || ''}
                  onChange={(e) => handleOnboardingChange('department', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                >
                  <option value="">Select Department</option>
                  <option value="Account Management">Account Management</option>
                  <option value="Creative - Content">Creative - Content</option>
                  <option value="Creative - Design">Creative - Design</option>
                  <option value="Creative - Video">Creative - Video</option>
                  <option value="Video Production">Video Production</option>
                  <option value="Performance Management">Performance Management</option>
                  <option value="Development">Development</option>
                  <option value="Human Resources">Human Resources</option>
                  <option value="Finance">Finance</option>
                  <option value="Sales">Sales</option>
                </select>
              </div>
              <div>
                <div className="text-slate-500">Designation</div>
                <select
                  value={onboardingDraft.designation || ''}
                  onChange={(e) => handleOnboardingChange('designation', e.target.value)}
                  disabled={!onboardingDraft.department}
                  className={`mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm ${!onboardingDraft.department ? 'bg-slate-100 cursor-not-allowed' : ''
                    }`}
                >
                  <option value="">Select Designation</option>
                  {availableDesignations.map((designation) => (
                    <option key={designation} value={designation}>
                      {designation}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="text-slate-500">Work role</div>
                <select
                  value={onboardingDraft.work_role || ''}
                  onChange={(e) => handleOnboardingChange('work_role', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                >
                  <option value="">Not captured</option>
                  <option value="Manager">Manager</option>
                  <option value="Team Member">Team Member</option>
                </select>
              </div>
              <div>
                <div className="text-slate-500">Nature of work</div>
                <select
                  value={onboardingDraft.nature_of_work || ''}
                  onChange={(e) => handleOnboardingChange('nature_of_work', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                >
                  <option value="">Not captured</option>
                  <option value="Remote">Remote</option>
                  <option value="Hybrid">Hybrid</option>
                  <option value="In-office">In-office</option>
                </select>
              </div>
              <div>
                <div className="text-slate-500">Work location</div>
                <input
                  type="text"
                  value={onboardingDraft.work_location || ''}
                  onChange={(e) => handleOnboardingChange('work_location', e.target.value)}
                  disabled={onboardingDraft.nature_of_work === 'In-office' || onboardingDraft.nature_of_work === 'Hybrid'}
                  className={`mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm ${onboardingDraft.nature_of_work === 'In-office' || onboardingDraft.nature_of_work === 'Hybrid'
                    ? 'bg-slate-100 cursor-not-allowed'
                    : ''
                    }`}
                  placeholder={onboardingDraft.nature_of_work === 'In-office' || onboardingDraft.nature_of_work === 'Hybrid' ? 'Mumbai' : 'Office or Remote-India'}
                />
              </div>
              <div>
                <DatePicker
                  value={onboardingDraft.date_of_joining || ''}
                  onChange={(date) => handleOnboardingChange('date_of_joining', date)}
                  label="Date of joining"
                />
              </div>
              <div>
                <div className="text-slate-500">Reporting Manager</div>
                <select
                  value={onboardingDraft.reporting_manager_id || ''}
                  onChange={(e) => handleOnboardingChange('reporting_manager_id', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                  disabled={loadingManagers}
                >
                  <option value="">Select Manager (Optional)</option>
                  {managers.map((manager) => (
                    <option key={manager.id} value={manager.id}>
                      {manager.full_name} ({manager.email})
                    </option>
                  ))}
                </select>
                {loadingManagers && <p className="mt-1 text-xs text-slate-500">Loading managers...</p>}
              </div>
              <div>
                <div className="text-slate-500">Source of hire</div>
                <select
                  value={onboardingDraft.source_of_hire || ''}
                  onChange={(e) => handleOnboardingChange('source_of_hire', e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                >
                  <option value="">Not captured</option>
                  <option value="Referral">Referral</option>
                  <option value="Website">Website</option>
                  <option value="Ads">Ads</option>
                  <option value="Institute">Institute</option>
                  <option value="Direct">Direct</option>
                  <option value="Agency">Agency</option>
                </select>
              </div>
            </>
          )}
        </div>

        <div className="mt-6 border-t border-slate-200 pt-4">
          <h3 className="mb-2 text-sm font-semibold text-slate-900">
            {canEditDirectly ? 'Update profile' : 'Request a change'}
          </h3>
          <p className="mb-2 text-xs text-slate-500">
            {canEditDirectly
              ? 'Adjust the fields above as needed and save your changes. Changes will be applied immediately.'
              : 'Adjust the fields above as needed and send your request. HR and Admin will review and update records.'}
          </p>
          {requestSuccess && (
            <p className={`mt-2 text-xs ${canEditDirectly ? 'text-green-600' : 'text-slate-600'}`}>
              {requestSuccess}
            </p>
          )}
          <div className="mt-3 flex justify-end">
            <button
              type="button"
              disabled={requestSubmitting}
              onClick={submitChangeRequest}
              className={`rounded-xl px-4 py-2 text-xs font-semibold text-white shadow disabled:opacity-60 ${canEditDirectly
                ? 'bg-brand-600 hover:bg-brand-700'
                : 'bg-slate-900 hover:bg-slate-800'
                }`}
            >
              {requestSubmitting
                ? canEditDirectly
                  ? 'Saving…'
                  : 'Sending…'
                : canEditDirectly
                  ? 'Save changes'
                  : 'Send request to HR'}
            </button>
          </div>
        </div>
      </div>

      {/* Bank & Tax Details Prompt */}
      {showBankTaxDetails && (
        <BankTaxDetailsPrompt
          onDismiss={() => {
            setShowBankTaxDetails(false);
            refreshProfile();
          }}
        />
      )}
    </div>
  );
}
