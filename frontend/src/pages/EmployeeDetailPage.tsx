import { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';
import { showToast } from '../lib/toast';
import { API_URL } from '../lib/api';
import { handleApiError } from '../lib/errorHandler';
import ConfirmDialog from '../components/ConfirmDialog';
import MaskedValue from '../components/MaskedValue';


// Designation options based on department (matching onboarding)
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

type ProfileChangeRequest = {
  id: string;
  user_id: string;
  changes: Record<string, any>;
  message: string | null;
  requested_fields: string[];
  status: string;
  created_at: string;
};

type EmployeeProfile = {
  id: string;
  email: string;
  full_name: string;
  first_name?: string;
  last_name?: string;
  date_of_birth?: string;
  gender?: string;
  marital_status?: string;
  personal_email?: string;
  mobile_number?: string;
  permanent_address_line1?: string;
  permanent_address_line2?: string;
  permanent_city?: string;
  permanent_state?: string;
  permanent_pin?: string;
  communication_address_line1?: string;
  communication_address_line2?: string;
  communication_city?: string;
  communication_state?: string;
  communication_pin?: string;
  department?: string;
  designation?: string;
  position?: string;
  work_role?: string;
  nature_of_work?: string;
  work_location?: string;
  date_of_joining?: string;
  hire_date?: string;
  source_of_hire?: string;
  role?: string;
  avatar_url?: string;
  reporting_manager_id?: string;
  salary?: number;
  // Bank & Tax Details
  bank_holder_name?: string;
  bank_account_number?: string;
  bank_ifsc?: string;
  bank_name?: string;
  bank_branch?: string;
  pan?: string;
  aadhaar?: string;
  // Emergency & Nominee Details
  emergency_contacts?: Array<{
    name: string;
    relationship: string;
    phone: string;
    email: string;
  }>;
  nominees?: Array<{
    name: string;
    relationship: string;
    date_of_birth: string;
    share_percentage: string;
  }>;
  // Consent & Acknowledgement
  policy_acknowledged?: boolean;
  terms_accepted?: boolean;
  data_consent?: boolean;
  e_signature?: string;
  consent_date?: string;
  // Offer Details
  offer_letter?: string;
  joining_letter?: string;
  nda_signed?: string;
  // Background Verification
  last_payslip?: string;
  references?: Array<{
    name: string;
    company: string;
    role_relationship: string;
    phone: string;
    email: string;
    reference_letter?: string;
  }>;
  previous_employments?: Array<{
    company: string;
    title: string;
    start_date: string;
    end_date: string;
    relieving_letter?: string;
  }>;
};

export default function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { session, profile } = useAuth();
  const token = session?.token || '';

  const [employee, setEmployee] = useState<EmployeeProfile | null>(null);
  const [changeRequests, setChangeRequests] = useState<ProfileChangeRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [rejectConfirm, setRejectConfirm] = useState<{ show: boolean; id: string | null }>({ show: false, id: null });
  const [processing, setProcessing] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState<Record<string, string>>({});
  const [isEditing, setIsEditing] = useState(false);
  const [editData, setEditData] = useState<Partial<EmployeeProfile>>({});
  const [saving, setSaving] = useState(false);

  const isAdminOrHR = ['admin', 'hr'].includes(profile?.role || '');

  useEffect(() => {
    if (token && id) {
      loadEmployee();
      loadChangeRequests();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, id]);

  async function loadEmployee() {
    if (!id) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/people/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setEmployee(data);
      } else {
        navigate('/people');
      }
    } catch (error) {
      console.error('Error loading employee:', error);
      navigate('/people');
    } finally {
      setLoading(false);
    }
  }

  async function loadChangeRequests() {
    if (!id) return;
    try {
      const res = await fetch(`${API_URL}/people/${id}/profile-change-requests`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setChangeRequests(data || []);
      }
    } catch (error) {
      console.error('Error loading change requests:', error);
    }
  }

  async function approveRequest(requestId: string) {
    setProcessing(requestId);
    try {
      const res = await fetch(`${API_URL}/people/profile-change-request/${requestId}/approve`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      });
      if (res.ok) {
        await loadEmployee();
        await loadChangeRequests();
        showToast.success('Changes applied successfully');
      } else {
        const json = await res.json();
        showToast.error(json.error || 'Failed to approve request');
      }
    } catch (error) {
      console.error('Error approving request:', error);
      showToast.error('An error occurred while approving the request');
    } finally {
      setProcessing(null);
    }
  }

  function openRejectConfirm(requestId: string) {
    setRejectConfirm({ show: true, id: requestId });
  }

  function closeRejectConfirm() {
    setRejectConfirm({ show: false, id: null });
  }

  async function rejectRequest() {
    const requestId = rejectConfirm.id;
    if (!requestId) return;

    const reason = rejectReason[requestId] || '';
    setProcessing(requestId);
    try {
      const res = await fetch(`${API_URL}/people/profile-change-request/${requestId}/reject`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason || null }),
      });
      if (!res.ok) {
        await handleApiError(res, 'Failed to reject request');
        return;
      }

      await loadChangeRequests();
      setRejectReason((prev) => {
        const next = { ...prev };
        delete next[requestId];
        return next;
      });
      closeRejectConfirm();
      showToast.success('Change request rejected');
    } catch (error) {
      console.error('Error rejecting request:', error);
      // Error already handled by handleApiError
    } finally {
      setProcessing(null);
    }
  }

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="text-slate-500">Loading...</div>
      </div>
    );
  }

  if (!employee) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="text-slate-500">Employee not found</div>
      </div>
    );
  }

  const formatAddress = (line1?: string, line2?: string, city?: string, state?: string, pin?: string) => {
    return [line1, line2, city, state, pin].filter(Boolean).join(', ') || 'Not captured';
  };

  function startEditing() {
    if (!employee) return;
    setEditData({ ...employee });
    setIsEditing(true);
  }

  function cancelEditing() {
    setEditData({});
    setIsEditing(false);
  }

  async function saveChanges() {
    if (!id || !employee) return;
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/people/${id}/details`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(editData),
      });

      if (!res.ok) {
        const json = await res.json();
        showToast.error(json.error || 'Failed to update employee details');
        return;
      }

      const updated = await res.json();
      setEmployee(updated);
      setIsEditing(false);
      setEditData({});
      showToast.success('Employee details updated successfully');
    } catch (error) {
      console.error('Error saving changes:', error);
      showToast.error('An error occurred while saving changes');
    } finally {
      setSaving(false);
    }
  }

  function updateField(field: keyof EmployeeProfile, value: any) {
    setEditData((prev) => {
      const updated = { ...prev, [field]: value };
      // Reset designation when department changes
      if (field === 'department') {
        updated.designation = undefined;
      }
      return updated;
    });
  }

  // Get available designations based on selected department
  const selectedDepartment = editData.department !== undefined ? editData.department : employee.department;
  const availableDesignations = selectedDepartment ? DESIGNATION_OPTIONS[selectedDepartment] || [] : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <button
            onClick={() => navigate('/people')}
            className="mb-2 text-sm text-slate-600 hover:text-slate-900"
          >
            ← Back to People
          </button>
          <h2 className="text-2xl font-bold text-slate-900">{employee.full_name || 'Employee Profile'}</h2>
        </div>
        {isAdminOrHR && (
          <div>
            {!isEditing ? (
              <button
                onClick={startEditing}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 transition-colors"
              >
                Edit Details
              </button>
            ) : (
              <div className="flex gap-2">
                <button
                  onClick={cancelEditing}
                  disabled={saving}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  onClick={saveChanges}
                  disabled={saving}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  {saving ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Employee Info */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h3 className="mb-4 text-lg font-semibold text-slate-900">Employee Information</h3>
        <div className="grid gap-4 md:grid-cols-2 text-sm">
          <div>
            <div className="text-slate-500 mb-1">Full name</div>
            {isEditing ? (
              <input
                type="text"
                value={editData.full_name || ''}
                onChange={(e) => updateField('full_name', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              />
            ) : (
              <div className="font-medium text-slate-900">
                {employee.first_name || employee.last_name
                  ? `${employee.first_name || ''} ${employee.last_name || ''}`.trim()
                  : employee.full_name || 'Not captured'}
              </div>
            )}
          </div>
          <div>
            <div className="text-slate-500 mb-1">Email</div>
            <div className="font-medium text-slate-900">{employee.email}</div>
          </div>
          <div>
            <div className="text-slate-500 mb-1">Date of birth</div>
            {isEditing ? (
              <input
                type="date"
                value={editData.date_of_birth || ''}
                onChange={(e) => updateField('date_of_birth', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              />
            ) : (
              <div className="font-medium text-slate-900">{employee.date_of_birth || 'Not captured'}</div>
            )}
          </div>
          <div>
            <div className="text-slate-500 mb-1">Gender</div>
            {isEditing ? (
              <select
                value={editData.gender || ''}
                onChange={(e) => updateField('gender', e.target.value || null)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              >
                <option value="">Select Gender</option>
                <option value="Male">Male</option>
                <option value="Female">Female</option>
                <option value="Other">Other</option>
                <option value="Prefer not to say">Prefer not to say</option>
              </select>
            ) : (
              <div className="font-medium text-slate-900">{employee.gender || 'Not captured'}</div>
            )}
          </div>
          <div>
            <div className="text-slate-500 mb-1">Marital status</div>
            {isEditing ? (
              <select
                value={editData.marital_status || ''}
                onChange={(e) => updateField('marital_status', e.target.value || null)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              >
                <option value="">Select Status</option>
                <option value="Single">Single</option>
                <option value="Married">Married</option>
                <option value="Divorced">Divorced</option>
                <option value="Widowed">Widowed</option>
                <option value="Other">Other</option>
              </select>
            ) : (
              <div className="font-medium text-slate-900">{employee.marital_status || 'Not captured'}</div>
            )}
          </div>
          <div>
            <div className="text-slate-500 mb-1">Personal email</div>
            {isEditing ? (
              <input
                type="email"
                value={editData.personal_email || ''}
                onChange={(e) => updateField('personal_email', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              />
            ) : (
              <div className="font-medium text-slate-900">{employee.personal_email || employee.email || 'Not captured'}</div>
            )}
          </div>
          <div>
            <div className="text-slate-500 mb-1">Mobile number</div>
            {isEditing ? (
              <input
                type="tel"
                value={editData.mobile_number || ''}
                onChange={(e) => updateField('mobile_number', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              />
            ) : (
              <div className="font-medium text-slate-900">{employee.mobile_number || 'Not captured'}</div>
            )}
          </div>
          <div className="md:col-span-2">
            <div className="text-slate-500 mb-1">Permanent address</div>
            {isEditing ? (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Address Line 1"
                  value={editData.permanent_address_line1 || ''}
                  onChange={(e) => updateField('permanent_address_line1', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                />
                <input
                  type="text"
                  placeholder="Address Line 2"
                  value={editData.permanent_address_line2 || ''}
                  onChange={(e) => updateField('permanent_address_line2', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="City"
                    value={editData.permanent_city || ''}
                    onChange={(e) => updateField('permanent_city', e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                  />
                  <input
                    type="text"
                    placeholder="State"
                    value={editData.permanent_state || ''}
                    onChange={(e) => updateField('permanent_state', e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                  />
                  <input
                    type="text"
                    placeholder="PIN"
                    value={editData.permanent_pin || ''}
                    onChange={(e) => updateField('permanent_pin', e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                  />
                </div>
              </div>
            ) : (
              <div className="font-medium text-slate-900">
                {formatAddress(
                  employee.permanent_address_line1,
                  employee.permanent_address_line2,
                  employee.permanent_city,
                  employee.permanent_state,
                  employee.permanent_pin
                )}
              </div>
            )}
          </div>
          <div className="md:col-span-2">
            <div className="text-slate-500 mb-1">Communication address</div>
            {isEditing ? (
              <div className="space-y-2">
                <input
                  type="text"
                  placeholder="Address Line 1"
                  value={editData.communication_address_line1 || ''}
                  onChange={(e) => updateField('communication_address_line1', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                />
                <input
                  type="text"
                  placeholder="Address Line 2"
                  value={editData.communication_address_line2 || ''}
                  onChange={(e) => updateField('communication_address_line2', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="City"
                    value={editData.communication_city || ''}
                    onChange={(e) => updateField('communication_city', e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                  />
                  <input
                    type="text"
                    placeholder="State"
                    value={editData.communication_state || ''}
                    onChange={(e) => updateField('communication_state', e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                  />
                  <input
                    type="text"
                    placeholder="PIN"
                    value={editData.communication_pin || ''}
                    onChange={(e) => updateField('communication_pin', e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                  />
                </div>
              </div>
            ) : (
              <div className="font-medium text-slate-900">
                {formatAddress(
                  employee.communication_address_line1,
                  employee.communication_address_line2,
                  employee.communication_city,
                  employee.communication_state,
                  employee.communication_pin
                )}
              </div>
            )}
          </div>
          <div>
            <div className="text-slate-500 mb-1">Department</div>
            {isEditing ? (
              <select
                value={editData.department || ''}
                onChange={(e) => updateField('department', e.target.value || null)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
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
            ) : (
              <div className="font-medium text-slate-900">{employee.department || 'Not captured'}</div>
            )}
          </div>
          <div>
            <div className="text-slate-500 mb-1">Designation</div>
            {isEditing ? (
              <select
                value={editData.designation || editData.position || ''}
                onChange={(e) => updateField('designation', e.target.value || null)}
                disabled={!selectedDepartment}
                className={`w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100 ${!selectedDepartment ? 'bg-slate-100 cursor-not-allowed' : ''
                  }`}
              >
                <option value="">Select Designation</option>
                {availableDesignations.map((designation) => (
                  <option key={designation} value={designation}>
                    {designation}
                  </option>
                ))}
              </select>
            ) : (
              <div className="font-medium text-slate-900">{employee.designation || employee.position || 'Not captured'}</div>
            )}
          </div>
          <div>
            <div className="text-slate-500 mb-1">Work role</div>
            {isEditing ? (
              <select
                value={editData.work_role || ''}
                onChange={(e) => updateField('work_role', e.target.value || null)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              >
                <option value="">Select Role</option>
                <option value="Manager">Manager</option>
                <option value="Team Member">Team Member</option>
              </select>
            ) : (
              <div className="font-medium text-slate-900">{employee.work_role || 'Not captured'}</div>
            )}
          </div>
          {isAdminOrHR && (
            <div>
              <div className="text-slate-500 mb-1">System Role</div>
              {isEditing ? (
                <select
                  value={editData.role || 'employee'}
                  onChange={(e) => updateField('role', e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                >
                  <option value="employee">Employee</option>
                  <option value="manager">Manager</option>
                  <option value="hr">HR</option>
                  <option value="admin">Admin</option>
                </select>
              ) : (
                <div className="font-medium text-slate-900 uppercase text-xs">{employee.role || 'employee'}</div>
              )}
            </div>
          )}
          <div>
            <div className="text-slate-500 mb-1">Nature of work</div>
            {isEditing ? (
              <select
                value={editData.nature_of_work || ''}
                onChange={(e) => updateField('nature_of_work', e.target.value || null)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              >
                <option value="">Select Nature of Work</option>
                <option value="Remote">Remote</option>
                <option value="Hybrid">Hybrid</option>
                <option value="In-office">In-office</option>
              </select>
            ) : (
              <div className="font-medium text-slate-900">{employee.nature_of_work || 'Not captured'}</div>
            )}
          </div>
          <div>
            <div className="text-slate-500 mb-1">Work location</div>
            {isEditing ? (
              <input
                type="text"
                value={editData.work_location || ''}
                onChange={(e) => updateField('work_location', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              />
            ) : (
              <div className="font-medium text-slate-900">{employee.work_location || 'Not captured'}</div>
            )}
          </div>
          <div>
            <div className="text-slate-500 mb-1">Date of joining</div>
            {isEditing ? (
              <input
                type="date"
                value={editData.date_of_joining || editData.hire_date || ''}
                onChange={(e) => updateField('date_of_joining', e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              />
            ) : (
              <div className="font-medium text-slate-900">{employee.date_of_joining || employee.hire_date || 'Not captured'}</div>
            )}
          </div>
          <div className="md:col-span-2">
            <div className="text-slate-500 mb-1">Source of hire</div>
            {isEditing ? (
              <select
                value={editData.source_of_hire || ''}
                onChange={(e) => updateField('source_of_hire', e.target.value || null)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              >
                <option value="">Select Source</option>
                <option value="Referral">Referral</option>
                <option value="Website">Website</option>
                <option value="Ads">Ads</option>
                <option value="Institute">Institute</option>
                <option value="Direct">Direct</option>
                <option value="Agency">Agency</option>
              </select>
            ) : (
              <div className="font-medium text-slate-900">{employee.source_of_hire || 'Not captured'}</div>
            )}
          </div>
        </div>
      </div>

      {/* Bank & Tax Details */}
      {(employee.pan || employee.bank_holder_name || employee.aadhaar) && (
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h3 className="mb-4 text-lg font-semibold text-slate-900">Bank & Tax Details</h3>
          <div className="grid gap-4 md:grid-cols-2 text-sm">
            <div>
              <div className="text-slate-500 mb-1">PAN</div>
              <MaskedValue
                value={employee.pan}
                type="pan"
              />
            </div>

            <div>
              <div className="text-slate-500 mb-1">Aadhaar</div>
              <MaskedValue
                value={employee.aadhaar}
                type="aadhaar"
              />
            </div>

            <div>
              <div className="text-slate-500 mb-1">Bank Holder Name</div>
              <div className="font-medium text-slate-900">{employee.bank_holder_name || 'Not provided'}</div>
            </div>
            <div>
              <div className="text-slate-500 mb-1">Account Number</div>
              <MaskedValue
                value={employee.bank_account_number}
                type="bank"
              />
            </div>

            <div>
              <div className="text-slate-500 mb-1">IFSC Code</div>
              <div className="font-medium text-slate-900">{employee.bank_ifsc || 'Not provided'}</div>
            </div>
            <div>
              <div className="text-slate-500 mb-1">Bank Name</div>
              <div className="font-medium text-slate-900">{employee.bank_name || 'Not provided'}</div>
            </div>
            <div className="md:col-span-2">
              <div className="text-slate-500 mb-1">Branch</div>
              <div className="font-medium text-slate-900">{employee.bank_branch || 'Not provided'}</div>
            </div>
          </div>
        </div>
      )}

      {/* Emergency Contacts */}
      {employee.emergency_contacts && Array.isArray(employee.emergency_contacts) && employee.emergency_contacts.length > 0 && (
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h3 className="mb-4 text-lg font-semibold text-slate-900">Emergency Contacts</h3>
          <div className="space-y-4">
            {employee.emergency_contacts.map((contact, idx) => (
              <div key={idx} className="rounded-lg border border-slate-200 p-4">
                <div className="mb-2 text-sm font-medium text-slate-700">Contact {idx + 1}</div>
                <div className="grid gap-2 md:grid-cols-2 text-sm">
                  <div>
                    <div className="text-slate-500">Name</div>
                    <div className="font-medium text-slate-900">{contact.name}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Relationship</div>
                    <div className="font-medium text-slate-900">{contact.relationship}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Phone</div>
                    <div className="font-medium text-slate-900">{contact.phone}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Email</div>
                    <div className="font-medium text-slate-900">{contact.email}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Nominees */}
      {employee.nominees && Array.isArray(employee.nominees) && employee.nominees.length > 0 && (
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h3 className="mb-4 text-lg font-semibold text-slate-900">Insurance Nominees</h3>
          <div className="space-y-4">
            {employee.nominees.map((nominee, idx) => (
              <div key={idx} className="rounded-lg border border-slate-200 p-4">
                <div className="mb-2 text-sm font-medium text-slate-700">Nominee {idx + 1}</div>
                <div className="grid gap-2 md:grid-cols-2 text-sm">
                  <div>
                    <div className="text-slate-500">Name</div>
                    <div className="font-medium text-slate-900">{nominee.name}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Relationship</div>
                    <div className="font-medium text-slate-900">{nominee.relationship}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Date of Birth</div>
                    <div className="font-medium text-slate-900">{nominee.date_of_birth || 'Not provided'}</div>
                  </div>
                  <div>
                    <div className="text-slate-500">Share %</div>
                    <div className="font-medium text-slate-900">{nominee.share_percentage || 'Not provided'}</div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Consent & Acknowledgement */}
      {(employee.policy_acknowledged || employee.terms_accepted || employee.data_consent) && (
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h3 className="mb-4 text-lg font-semibold text-slate-900">Consent & Acknowledgement</h3>
          <div className="space-y-3 text-sm">
            <div className="flex items-center gap-2">
              <div className={`h-4 w-4 rounded ${employee.policy_acknowledged ? 'bg-green-500' : 'bg-slate-300'}`} />
              <span className={employee.policy_acknowledged ? 'text-slate-900' : 'text-slate-500'}>
                Policy Acknowledged
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className={`h-4 w-4 rounded ${employee.terms_accepted ? 'bg-green-500' : 'bg-slate-300'}`} />
              <span className={employee.terms_accepted ? 'text-slate-900' : 'text-slate-500'}>
                Terms Accepted
              </span>
            </div>
            <div className="flex items-center gap-2">
              <div className={`h-4 w-4 rounded ${employee.data_consent ? 'bg-green-500' : 'bg-slate-300'}`} />
              <span className={employee.data_consent ? 'text-slate-900' : 'text-slate-500'}>
                Data Consent
              </span>
            </div>
            {employee.e_signature && (
              <div className="mt-3 pt-3 border-t border-slate-200">
                <div className="text-slate-500">E-Signature</div>
                <div className="font-medium text-slate-900">{employee.e_signature}</div>
              </div>
            )}
            {employee.consent_date && (
              <div className="text-slate-500 text-xs">
                Consent Date: {new Date(employee.consent_date).toLocaleDateString()}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Offer Section */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h3 className="mb-4 text-lg font-semibold text-slate-900">Offer</h3>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 text-sm">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Offer Letter (PDF/DOCX) (Optional)
            </label>
            {employee.offer_letter ? (
              <a
                href={employee.offer_letter}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-brand-600 hover:text-brand-700 font-medium"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                View Offer Letter
              </a>
            ) : (
              <div className="text-slate-400 italic">Not uploaded</div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Joining Letter (PDF/DOCX) (Optional)
            </label>
            {employee.joining_letter ? (
              <a
                href={employee.joining_letter}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-brand-600 hover:text-brand-700 font-medium"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                View Joining Letter
              </a>
            ) : (
              <div className="text-slate-400 italic">Not uploaded</div>
            )}
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              Signed NDA (PDF/DOCX)
            </label>
            {employee.nda_signed ? (
              <a
                href={employee.nda_signed}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-brand-600 hover:text-brand-700 font-medium"
              >
                <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                </svg>
                View Signed NDA
              </a>
            ) : (
              <div className="text-slate-400 italic">Not uploaded</div>
            )}
          </div>
        </div>
      </div>

      {/* References */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h3 className="mb-4 text-lg font-semibold text-slate-900">References</h3>
        {employee.references && employee.references.length > 0 ? (
          <div className="space-y-3">
            {employee.references.map((ref, idx) => (
              <div key={idx} className="rounded-lg border border-slate-200 p-4">
                <div className="mb-2 text-sm font-medium text-slate-700">Reference {idx + 1}</div>
                <div className="grid gap-3 md:grid-cols-2 text-sm">
                  <div>
                    <div className="text-slate-500 mb-1">Name</div>
                    <div className="font-medium text-slate-900">{ref.name || 'Not provided'}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-1">Company</div>
                    <div className="font-medium text-slate-900">{ref.company || 'Not provided'}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-1">Role/Relationship</div>
                    <div className="font-medium text-slate-900">{ref.role_relationship || 'Not provided'}</div>
                  </div>
                  <div>
                    <div className="text-slate-500 mb-1">Phone</div>
                    <div className="font-medium text-slate-900">{ref.phone || 'Not provided'}</div>
                  </div>
                  <div className="md:col-span-2">
                    <div className="text-slate-500 mb-1">Email</div>
                    <div className="font-medium text-slate-900">{ref.email || 'Not provided'}</div>
                  </div>
                  {ref.reference_letter && (
                    <div className="md:col-span-2">
                      <div className="text-slate-500 mb-1">Reference Letter</div>
                      <a
                        href={ref.reference_letter}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 text-brand-600 hover:text-brand-700 font-medium"
                      >
                        <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                        </svg>
                        View Reference Letter
                      </a>
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="text-sm text-slate-400 italic">No references provided</div>
        )}
      </div>

      {/* Background Verification */}
      {(employee.last_payslip || (employee.previous_employments && employee.previous_employments.length > 0)) && (
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h3 className="mb-4 text-lg font-semibold text-slate-900">Background Verification</h3>
          <div className="space-y-6">
            {employee.last_payslip && (
              <div>
                <div className="text-slate-500 mb-1">Last Payslip</div>
                <div className="font-medium text-slate-900">Uploaded</div>
              </div>
            )}
            {employee.previous_employments && employee.previous_employments.length > 0 && (
              <div>
                <div className="mb-3 text-sm font-medium text-slate-700">Previous Employment</div>
                <div className="space-y-3">
                  {employee.previous_employments.map((emp, idx) => (
                    <div key={idx} className="rounded-lg border border-slate-200 p-3">
                      <div className="mb-2 text-xs font-medium text-slate-600">Employment {idx + 1}</div>
                      <div className="grid gap-2 md:grid-cols-2 text-sm">
                        <div>
                          <div className="text-slate-500">Company</div>
                          <div className="font-medium text-slate-900">{emp.company}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Title</div>
                          <div className="font-medium text-slate-900">{emp.title}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">Start Date</div>
                          <div className="font-medium text-slate-900">{emp.start_date}</div>
                        </div>
                        <div>
                          <div className="text-slate-500">End Date</div>
                          <div className="font-medium text-slate-900">{emp.end_date}</div>
                        </div>
                        {emp.relieving_letter && (
                          <div>
                            <div className="text-slate-500">Relieving Letter</div>
                            <div className="font-medium text-slate-900">Uploaded</div>
                          </div>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Pending Change Requests */}
      {changeRequests.length > 0 && (
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <h3 className="mb-4 text-lg font-semibold text-slate-900">
            Pending Change Requests ({changeRequests.length})
          </h3>
          <div className="space-y-4">
            {changeRequests.map((request) => (
              <div key={request.id} className="rounded-lg border border-slate-200 p-4">
                <div className="mb-3 flex items-start justify-between">
                  <div>
                    <div className="text-xs text-slate-500">
                      Requested {new Date(request.created_at).toLocaleString()}
                    </div>
                    {request.message && (
                      <div className="mt-1 text-sm text-slate-700">{request.message}</div>
                    )}
                  </div>
                </div>

                <div className="mb-3 space-y-2 text-sm">
                  <div className="font-medium text-slate-700">Requested Changes:</div>
                  <div className="rounded bg-slate-50 p-3">
                    {Object.keys(request.changes || {}).map((field) => {
                      const currentValue = employee[field as keyof EmployeeProfile];
                      const newValue = request.changes[field];

                      const formatValue = (value: any): string => {
                        if (value === null || value === undefined) return 'Not set';
                        if (typeof value === 'boolean') return value ? 'Yes' : 'No';
                        if (Array.isArray(value)) return `${value.length} item(s)`;
                        if (typeof value === 'object') return JSON.stringify(value);
                        return String(value);
                      };

                      return (
                        <div key={field} className="mb-2 last:mb-0">
                          <div className="font-medium text-slate-600 capitalize">{field.replace(/_/g, ' ')}:</div>
                          <div className="text-slate-900">
                            <span className="text-slate-500 line-through">
                              {formatValue(currentValue)}
                            </span>
                            {' → '}
                            <span className="font-medium text-green-700">
                              {formatValue(newValue)}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="flex items-end gap-2">
                  <div className="flex-1">
                    <label className="mb-1 block text-xs text-slate-600">Rejection reason (optional)</label>
                    <input
                      type="text"
                      value={rejectReason[request.id] || ''}
                      onChange={(e) =>
                        setRejectReason((prev) => ({ ...prev, [request.id]: e.target.value }))
                      }
                      placeholder="Reason for rejection..."
                      className="w-full rounded-lg border border-slate-200 px-2 py-1 text-sm"
                    />
                  </div>
                  <button
                    onClick={() => openRejectConfirm(request.id)}
                    disabled={processing === request.id}
                    className="rounded-lg border border-red-300 bg-white px-4 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-50"
                  >
                    {processing === request.id ? 'Rejecting...' : 'Reject'}
                  </button>
                  <button
                    onClick={() => approveRequest(request.id)}
                    disabled={processing === request.id}
                    className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
                  >
                    {processing === request.id ? 'Approving...' : 'Approve'}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {changeRequests.length === 0 && (
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <p className="text-center text-slate-500">No pending change requests</p>
        </div>
      )}
    </div>
  );
}
