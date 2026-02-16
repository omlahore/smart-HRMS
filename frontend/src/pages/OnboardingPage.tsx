import { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthProvider';
import toast from 'react-hot-toast';
import { API_URL } from '../lib/api';
import DatePicker from '../components/DatePicker';
import { X } from 'lucide-react';

// Designation options based on department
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

type Reference = {
  name: string;
  company: string;
  role_relationship: string;
  phone: string;
  email: string;
  reference_letter: File | null;
};

type PreviousEmployment = {
  company: string;
  title: string;
  start_date: string;
  end_date: string;
  relieving_letter: File | null;
};

type FormData = {
  // Personal Details
  first_name: string;
  last_name: string;
  date_of_birth: string;
  gender: string;
  marital_status: string;
  // Contact & Address
  personal_email: string;
  mobile_number: string;
  permanent_address_line1: string;
  permanent_address_line2: string;
  permanent_city: string;
  permanent_state: string;
  permanent_pin: string;
  communication_same: boolean;
  communication_address_line1: string;
  communication_address_line2: string;
  communication_city: string;
  communication_state: string;
  communication_pin: string;
  // Job Details
  department: string;
  designation: string;
  work_role: string;
  nature_of_work: string;
  work_location: string;
  date_of_joining: string;
  reporting_manager_id: string;
  source_of_hire: string;
  salary: string;
  role: string;
  // Offer
  offer_letter: File | null;
  joining_letter: File | null;
  nda_signed: File | null;
  // Background Verification
  last_payslip: File | null;
  references: Reference[];
  previous_employments: PreviousEmployment[];
};

type Manager = {
  id: string;
  full_name: string;
  email: string;
  role: string;
};

export default function OnboardingPage() {
  const navigate = useNavigate();
  const { session, profile } = useAuth();
  const token = session?.token || '';

  const [currentStep, setCurrentStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submittedData, setSubmittedData] = useState<any>(null);
  const [managers, setManagers] = useState<Manager[]>([]);
  const [loadingManagers, setLoadingManagers] = useState(true);

  // File input refs for resetting
  const offerLetterInputRef = useRef<HTMLInputElement>(null);
  const joiningLetterInputRef = useRef<HTMLInputElement>(null);
  const ndaSignedInputRef = useRef<HTMLInputElement>(null);

  const [formData, setFormData] = useState<FormData>({
    first_name: '',
    last_name: '',
    date_of_birth: '',
    gender: '',
    marital_status: '',
    personal_email: '',
    mobile_number: '',
    permanent_address_line1: '',
    permanent_address_line2: '',
    permanent_city: '',
    permanent_state: '',
    permanent_pin: '',
    communication_same: true,
    communication_address_line1: '',
    communication_address_line2: '',
    communication_city: '',
    communication_state: '',
    communication_pin: '',
    department: '',
    designation: '',
    work_role: '',
    nature_of_work: '',
    work_location: '',
    date_of_joining: '',
    reporting_manager_id: '',
    source_of_hire: '',
    salary: '',
    role: 'employee',
    // Offer
    offer_letter: null,
    joining_letter: null,
    nda_signed: null,
    // Background Verification
    last_payslip: null,
    references: [],
    previous_employments: [],
  });

  const [errors, setErrors] = useState<Partial<Record<keyof FormData, string>>>({});

  // Load managers for reporting manager dropdown
  useEffect(() => {
    async function loadManagers() {
      const isStaff = ['admin', 'hr'].includes(profile?.role || '');
      if (!token || !isStaff) return;
      try {
        const res = await fetch(`${API_URL}/people?role=manager&active=true`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          // Also include HR and admin as potential managers
          const allStaff = data.filter((p: Manager) => ['admin', 'hr', 'manager'].includes(p.role));
          setManagers(allStaff);
        }
      } catch (error) {
        console.error('Failed to load managers', error);
      } finally {
        setLoadingManagers(false);
      }
    }
    if (token) loadManagers();
  }, [token, profile?.role]);

  // Check if user has HR/Admin access
  useEffect(() => {
    if (profile && !['admin', 'hr'].includes(profile.role || '')) {
      toast.error('Only HR and Admin can access onboarding');
      navigate('/people');
    }
  }, [profile, navigate]);

  const validateStep = (step: number): boolean => {
    const newErrors: Partial<Record<keyof FormData, string>> = {};

    if (step === 1) {
      // Personal Details - Only first name and last name are required
      if (!formData.first_name.trim()) newErrors.first_name = 'First name is required';
      if (!formData.last_name.trim()) newErrors.last_name = 'Last name is required';
      // Validate date format if provided
      if (formData.date_of_birth && !/^\d{4}-\d{2}-\d{2}$/.test(formData.date_of_birth)) {
        newErrors.date_of_birth = 'Invalid date format';
      }
    } else if (step === 2) {
      // Contact & Address - Only email is required
      if (!formData.personal_email.trim()) {
        newErrors.personal_email = 'Personal email is required';
      } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.personal_email)) {
        newErrors.personal_email = 'Invalid email format';
      }
      // Validate mobile number format if provided
      if (formData.mobile_number.trim() && !/^[+]?[(]?[0-9]{1,4}[)]?[-\s.]?[(]?[0-9]{1,4}[)]?[-\s.]?[0-9]{1,9}$/.test(formData.mobile_number)) {
        newErrors.mobile_number = 'Invalid mobile number';
      }
      // Validate PIN format if provided
      if (formData.permanent_pin.trim() && !/^\d{6}$/.test(formData.permanent_pin)) {
        newErrors.permanent_pin = 'PIN must be 6 digits';
      }
      // Validate communication PIN format if provided
      if (!formData.communication_same && formData.communication_pin.trim() && !/^\d{6}$/.test(formData.communication_pin)) {
        newErrors.communication_pin = 'PIN must be 6 digits';
      }
    } else if (step === 3) {
      // Job Details - Department, designation, date_of_joining, and role are required
      if (!formData.department) newErrors.department = 'Department is required';
      if (!formData.designation) newErrors.designation = 'Designation is required';
      if (!formData.date_of_joining) newErrors.date_of_joining = 'Date of joining is required';
      if (!formData.role) newErrors.role = 'Role is required';
    } else if (step === 4) {
      // Offer - No required fields (all optional)
    } else if (step === 5) {
      // Background Verification - References are optional (no validation)
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (field: keyof FormData, value: string | boolean) => {
    setFormData((prev) => {
      const updated = { ...prev, [field]: value };

      // Auto-set work_location to Mumbai for In-office and Hybrid
      if (field === 'nature_of_work') {
        if (value === 'In-office' || value === 'Hybrid') {
          updated.work_location = 'Mumbai';
        }
      }

      return updated;
    });
    // Clear error when user starts typing
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(prev + 1, 6));
    }
  };

  const handlePrevious = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSubmit = async () => {
    // Validate all required steps before submission
    if (!validateStep(3)) {
      setCurrentStep(3);
      return;
    }
    if (!validateStep(4)) {
      setCurrentStep(4);
      return;
    }
    if (!validateStep(5)) {
      setCurrentStep(5);
      return;
    }

    setSubmitting(true);
    try {
      // Prepare submission data - clean up empty strings to null for optional fields
      const submitData = {
        ...formData,
        // Copy communication address from permanent if same
        communication_address_line1: formData.communication_same
          ? formData.permanent_address_line1
          : formData.communication_address_line1 || null,
        communication_address_line2: formData.communication_same
          ? formData.permanent_address_line2
          : formData.communication_address_line2 || null,
        communication_city: formData.communication_same ? formData.permanent_city : formData.communication_city || null,
        communication_state: formData.communication_same ? formData.permanent_state : formData.communication_state || null,
        communication_pin: formData.communication_same ? formData.permanent_pin : formData.communication_pin || null,
        // Clean optional fields
        date_of_birth: formData.date_of_birth || null,
        gender: formData.gender || null,
        marital_status: formData.marital_status || null,
        permanent_address_line2: formData.permanent_address_line2 || null,
        reporting_manager_id: formData.reporting_manager_id || null,
        salary: formData.salary ? parseFloat(formData.salary) || null : null,
      };

      const res = await fetch(`${API_URL}/people/onboard`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(submitData),
      });

      const json = await res.json();

      if (!res.ok) {
        console.error('Onboarding submission error:', json);

        // Handle specific backend error codes for better UX
        if (json?.details === 'INVITE_EMAIL_RATE_LIMIT') {
          toast.error(
            'We could not send the invite email because of a temporary rate limit. Please try again in a few minutes.'
          );
        } else {
          const errorMessage = json.error || `Failed to onboard employee (${res.status})`;
          toast.error(errorMessage);
        }

        setSubmitting(false);
        return;
      }

      // Show success confirmation - ensure we have the data
      const userData = json.user || {
        email: formData.personal_email,
        full_name: `${formData.first_name} ${formData.last_name}`,
      };
      setSubmittedData(userData);
      setSubmitting(false);
      setSubmitted(true);
      // Don't show toast here, let the confirmation screen speak for itself
    } catch (error) {
      console.error('Onboarding error:', error);
      toast.error('An error occurred. Please try again.');
      setSubmitting(false);
    }
  };

  const handleGoToPeople = () => {
    navigate('/people');
  };

  const handleStartNew = () => {
    // Reset form
    setFormData({
      first_name: '',
      last_name: '',
      date_of_birth: '',
      gender: '',
      marital_status: '',
      personal_email: '',
      mobile_number: '',
      permanent_address_line1: '',
      permanent_address_line2: '',
      permanent_city: '',
      permanent_state: '',
      permanent_pin: '',
      communication_same: true,
      communication_address_line1: '',
      communication_address_line2: '',
      communication_city: '',
      communication_state: '',
      communication_pin: '',
      department: '',
      designation: '',
      work_role: '',
      nature_of_work: '',
      work_location: '',
      date_of_joining: '',
      reporting_manager_id: '',
      source_of_hire: '',
      salary: '',
      role: 'employee',
      // Offer
      offer_letter: null,
      joining_letter: null,
      nda_signed: null,
      // Background Verification
      last_payslip: null,
      references: [],
      previous_employments: [],
    });
    setCurrentStep(1);
    setSubmitted(false);
    setSubmittedData(null);
    setErrors({});
  };

  // Update designation options when department changes
  const availableDesignations = formData.department ? DESIGNATION_OPTIONS[formData.department] || [] : [];

  if (!profile || !['admin', 'hr'].includes(profile.role || '')) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="text-slate-500">Loading...</div>
      </div>
    );
  }

  // Show confirmation screen after successful submission
  if (submitted && submittedData) {
    return (
      <div className="mx-auto max-w-2xl">
        <div className="rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-200">
          <div className="text-center">
            <div className="mx-auto mb-6 flex h-20 w-20 items-center justify-center rounded-full bg-green-100">
              <svg
                className="h-12 w-12 text-green-600"
                fill="none"
                stroke="currentColor"
                strokeWidth={3}
                viewBox="0 0 24 24"
                xmlns="http://www.w3.org/2000/svg"
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
              </svg>
            </div>
            <h2 className="mb-2 text-3xl font-bold text-slate-900">Done!</h2>
            <p className="mb-4 text-lg text-slate-600">
              The employee has been successfully onboarded.
            </p>

            <div className="mb-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-left">
              <p className="text-sm text-amber-800">
                <strong>Default Password:</strong> The employee's default password is <strong>1234</strong>.
                They will be prompted to change it on their first login.
              </p>
            </div>

            <div className="mb-6 rounded-lg border border-slate-200 bg-slate-50 p-4 text-left">
              <h3 className="mb-3 font-semibold text-slate-900">Employee Details</h3>
              <div className="space-y-2 text-sm">
                <div>
                  <span className="text-slate-600">Name:</span>{' '}
                  <span className="font-medium">{submittedData.full_name || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-600">Email:</span>{' '}
                  <span className="font-medium">{submittedData.email || formData.personal_email}</span>
                </div>
                <div>
                  <span className="text-slate-600">Department:</span>{' '}
                  <span className="font-medium">{formData.department || 'N/A'}</span>
                </div>
                <div>
                  <span className="text-slate-600">Designation:</span>{' '}
                  <span className="font-medium">{formData.designation || 'N/A'}</span>
                </div>
              </div>
            </div>

            <div className="flex justify-center gap-3">
              <button
                onClick={handleGoToPeople}
                className="rounded-lg bg-brand-600 px-6 py-2 font-medium text-white hover:bg-brand-700"
              >
                View People Section
              </button>
              <button
                onClick={handleStartNew}
                className="rounded-lg border border-slate-300 bg-white px-6 py-2 font-medium text-slate-700 hover:bg-slate-50"
              >
                Onboard Another Employee
              </button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-slate-900">Employee Onboarding</h1>
        <p className="mt-1 text-sm text-slate-600">Fill in all employee details to complete onboarding</p>
      </div>

      {/* Progress Steps */}
      <div className="mb-8">
        <div className="flex items-center justify-between">
          {[1, 2, 3, 4, 5, 6].map((step) => (
            <div key={step} className="flex flex-1 items-center">
              <div className="flex flex-col items-center">
                <div
                  className={`flex h-10 w-10 items-center justify-center rounded-full border-2 ${currentStep >= step
                    ? 'border-brand-600 bg-brand-600 text-white'
                    : 'border-slate-300 bg-white text-slate-400'
                    }`}
                >
                  {currentStep > step ? '✓' : step}
                </div>
                <div className="mt-2 text-xs text-slate-600">
                  {step === 1 && 'Personal'}
                  {step === 2 && 'Contact'}
                  {step === 3 && 'Job Details'}
                  {step === 4 && 'Offer'}
                  {step === 5 && 'Background'}
                  {step === 6 && 'Review'}
                </div>
              </div>
              {step < 6 && (
                <div
                  className={`mx-2 h-0.5 flex-1 ${currentStep > step ? 'bg-brand-600' : 'bg-slate-300'
                    }`}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Form Steps */}
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
        {/* Step 1: Personal Details */}
        {currentStep === 1 && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold text-slate-900">Personal Details</h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  First Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.first_name}
                  onChange={(e) => handleInputChange('first_name', e.target.value)}
                  className={`w-full rounded-lg border px-3 py-2 ${errors.first_name ? 'border-red-500' : 'border-slate-300'
                    }`}
                  placeholder="John"
                />
                {errors.first_name && <p className="mt-1 text-xs text-red-500">{errors.first_name}</p>}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Last Name <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={formData.last_name}
                  onChange={(e) => handleInputChange('last_name', e.target.value)}
                  className={`w-full rounded-lg border px-3 py-2 ${errors.last_name ? 'border-red-500' : 'border-slate-300'
                    }`}
                  placeholder="Doe"
                />
                {errors.last_name && <p className="mt-1 text-xs text-red-500">{errors.last_name}</p>}
              </div>

              <div>
                <DatePicker
                  value={formData.date_of_birth}
                  onChange={(date) => handleInputChange('date_of_birth', date)}
                  label="Date of Birth"
                  max={new Date().toISOString().split('T')[0]}
                  className={errors.date_of_birth ? 'ring-2 ring-red-200' : ''}
                />
                {errors.date_of_birth && <p className="mt-1 text-xs text-red-500">{errors.date_of_birth}</p>}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Gender
                </label>
                <select
                  value={formData.gender}
                  onChange={(e) => handleInputChange('gender', e.target.value)}
                  className={`w-full rounded-lg border px-3 py-2 ${errors.gender ? 'border-red-500' : 'border-slate-300'
                    }`}
                >
                  <option value="">Select Gender</option>
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                  <option value="Prefer not to say">Prefer not to say</option>
                </select>
                {errors.gender && <p className="mt-1 text-xs text-red-500">{errors.gender}</p>}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Marital Status
                </label>
                <select
                  value={formData.marital_status}
                  onChange={(e) => handleInputChange('marital_status', e.target.value)}
                  className={`w-full rounded-lg border px-3 py-2 ${errors.marital_status ? 'border-red-500' : 'border-slate-300'
                    }`}
                >
                  <option value="">Select Status</option>
                  <option value="Single">Single</option>
                  <option value="Married">Married</option>
                  <option value="Divorced">Divorced</option>
                  <option value="Widowed">Widowed</option>
                  <option value="Other">Other</option>
                </select>
                {errors.marital_status && <p className="mt-1 text-xs text-red-500">{errors.marital_status}</p>}
              </div>
            </div>
          </div>
        )}

        {/* Step 2: Contact & Address */}
        {currentStep === 2 && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold text-slate-900">Contact & Address</h2>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Personal Email <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="email"
                    value={formData.personal_email}
                    onChange={(e) => handleInputChange('personal_email', e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 ${errors.personal_email ? 'border-red-500' : 'border-slate-300'
                      }`}
                    placeholder="john.doe@example.com"
                  />
                  {errors.personal_email && <p className="mt-1 text-xs text-red-500">{errors.personal_email}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Mobile Number
                  </label>
                  <input
                    type="tel"
                    value={formData.mobile_number}
                    onChange={(e) => handleInputChange('mobile_number', e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 ${errors.mobile_number ? 'border-red-500' : 'border-slate-300'
                      }`}
                    placeholder="+91 9876543210"
                  />
                  {errors.mobile_number && <p className="mt-1 text-xs text-red-500">{errors.mobile_number}</p>}
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <h3 className="mb-4 text-sm font-semibold text-slate-900">Permanent Address</h3>
                <div className="space-y-4">
                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      Address Line 1
                    </label>
                    <input
                      type="text"
                      value={formData.permanent_address_line1}
                      onChange={(e) => handleInputChange('permanent_address_line1', e.target.value)}
                      className={`w-full rounded-lg border px-3 py-2 ${errors.permanent_address_line1 ? 'border-red-500' : 'border-slate-300'
                        }`}
                      placeholder="House/Flat No., Building Name"
                    />
                    {errors.permanent_address_line1 && (
                      <p className="mt-1 text-xs text-red-500">{errors.permanent_address_line1}</p>
                    )}
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">Address Line 2</label>
                    <input
                      type="text"
                      value={formData.permanent_address_line2}
                      onChange={(e) => handleInputChange('permanent_address_line2', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2"
                      placeholder="Street, Area"
                    />
                  </div>

                  <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">
                        City
                      </label>
                      <input
                        type="text"
                        value={formData.permanent_city}
                        onChange={(e) => handleInputChange('permanent_city', e.target.value)}
                        className={`w-full rounded-lg border px-3 py-2 ${errors.permanent_city ? 'border-red-500' : 'border-slate-300'
                          }`}
                        placeholder="City"
                      />
                      {errors.permanent_city && <p className="mt-1 text-xs text-red-500">{errors.permanent_city}</p>}
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">
                        State
                      </label>
                      <input
                        type="text"
                        value={formData.permanent_state}
                        onChange={(e) => handleInputChange('permanent_state', e.target.value)}
                        className={`w-full rounded-lg border px-3 py-2 ${errors.permanent_state ? 'border-red-500' : 'border-slate-300'
                          }`}
                        placeholder="State"
                      />
                      {errors.permanent_state && <p className="mt-1 text-xs text-red-500">{errors.permanent_state}</p>}
                    </div>

                    <div>
                      <label className="mb-1 block text-sm font-medium text-slate-700">
                        PIN Code
                      </label>
                      <input
                        type="text"
                        value={formData.permanent_pin}
                        onChange={(e) => handleInputChange('permanent_pin', e.target.value.replace(/\D/g, '').slice(0, 6))}
                        className={`w-full rounded-lg border px-3 py-2 ${errors.permanent_pin ? 'border-red-500' : 'border-slate-300'
                          }`}
                        placeholder="123456"
                        maxLength={6}
                      />
                      {errors.permanent_pin && <p className="mt-1 text-xs text-red-500">{errors.permanent_pin}</p>}
                    </div>
                  </div>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <div className="mb-4 flex items-center">
                  <input
                    type="checkbox"
                    id="communication_same"
                    checked={formData.communication_same}
                    onChange={(e) => handleInputChange('communication_same', e.target.checked)}
                    className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <label htmlFor="communication_same" className="ml-2 text-sm text-slate-700">
                    Communication address is same as permanent address
                  </label>
                </div>

                {!formData.communication_same && (
                  <div className="space-y-4">
                    <h3 className="text-sm font-semibold text-slate-900">Communication Address</h3>
                    <div className="space-y-4">
                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700">Address Line 1</label>
                        <input
                          type="text"
                          value={formData.communication_address_line1}
                          onChange={(e) => handleInputChange('communication_address_line1', e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2"
                          placeholder="House/Flat No., Building Name"
                        />
                      </div>

                      <div>
                        <label className="mb-1 block text-sm font-medium text-slate-700">Address Line 2</label>
                        <input
                          type="text"
                          value={formData.communication_address_line2}
                          onChange={(e) => handleInputChange('communication_address_line2', e.target.value)}
                          className="w-full rounded-lg border border-slate-300 px-3 py-2"
                          placeholder="Street, Area"
                        />
                      </div>

                      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                        <div>
                          <label className="mb-1 block text-sm font-medium text-slate-700">City</label>
                          <input
                            type="text"
                            value={formData.communication_city}
                            onChange={(e) => handleInputChange('communication_city', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2"
                            placeholder="City"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-sm font-medium text-slate-700">State</label>
                          <input
                            type="text"
                            value={formData.communication_state}
                            onChange={(e) => handleInputChange('communication_state', e.target.value)}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2"
                            placeholder="State"
                          />
                        </div>

                        <div>
                          <label className="mb-1 block text-sm font-medium text-slate-700">PIN Code</label>
                          <input
                            type="text"
                            value={formData.communication_pin}
                            onChange={(e) => handleInputChange('communication_pin', e.target.value.replace(/\D/g, '').slice(0, 6))}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2"
                            placeholder="123456"
                            maxLength={6}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Step 3: Job Details */}
        {currentStep === 3 && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold text-slate-900">Job Details</h2>

            <div className="space-y-4">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Department <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.department}
                    onChange={(e) => {
                      handleInputChange('department', e.target.value);
                      handleInputChange('designation', ''); // Reset designation when department changes
                    }}
                    className={`w-full rounded-lg border px-3 py-2 ${errors.department ? 'border-red-500' : 'border-slate-300'
                      }`}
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
                  {errors.department && <p className="mt-1 text-xs text-red-500">{errors.department}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Designation <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.designation}
                    onChange={(e) => handleInputChange('designation', e.target.value)}
                    disabled={!formData.department}
                    className={`w-full rounded-lg border px-3 py-2 ${errors.designation ? 'border-red-500' : 'border-slate-300'
                      } ${!formData.department ? 'bg-slate-100 cursor-not-allowed' : ''}`}
                  >
                    <option value="">Select Designation</option>
                    {availableDesignations.map((designation) => (
                      <option key={designation} value={designation}>
                        {designation}
                      </option>
                    ))}
                  </select>
                  {errors.designation && <p className="mt-1 text-xs text-red-500">{errors.designation}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Nature of Work
                  </label>
                  <select
                    value={formData.nature_of_work}
                    onChange={(e) => handleInputChange('nature_of_work', e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 ${errors.nature_of_work ? 'border-red-500' : 'border-slate-300'
                      }`}
                  >
                    <option value="">Select Nature of Work</option>
                    <option value="Remote">Remote</option>
                    <option value="Hybrid">Hybrid</option>
                    <option value="In-office">In-office</option>
                  </select>
                  {errors.nature_of_work && <p className="mt-1 text-xs text-red-500">{errors.nature_of_work}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Work Location
                  </label>
                  <input
                    type="text"
                    value={formData.work_location}
                    onChange={(e) => handleInputChange('work_location', e.target.value)}
                    disabled={formData.nature_of_work === 'In-office' || formData.nature_of_work === 'Hybrid'}
                    className={`w-full rounded-lg border px-3 py-2 ${errors.work_location ? 'border-red-500' : 'border-slate-300'
                      } ${formData.nature_of_work === 'In-office' || formData.nature_of_work === 'Hybrid'
                        ? 'bg-slate-100 cursor-not-allowed'
                        : ''
                      }`}
                    placeholder="Office or Remote-India"
                  />
                  {errors.work_location && <p className="mt-1 text-xs text-red-500">{errors.work_location}</p>}
                </div>

                <div>
                  <DatePicker
                    value={formData.date_of_joining}
                    onChange={(date) => handleInputChange('date_of_joining', date)}
                    label={
                      <>
                        Date of Joining <span className="text-red-500">*</span>
                      </>
                    }
                    className={errors.date_of_joining ? 'ring-2 ring-red-200' : ''}
                  />
                  {errors.date_of_joining && <p className="mt-1 text-xs text-red-500">{errors.date_of_joining}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">Reporting Manager</label>
                  <select
                    value={formData.reporting_manager_id}
                    onChange={(e) => handleInputChange('reporting_manager_id', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    disabled={loadingManagers}
                  >
                    <option value="">Select Manager</option>
                    {managers.map((manager) => (
                      <option key={manager.id} value={manager.id}>
                        {manager.full_name} ({manager.email})
                      </option>
                    ))}
                  </select>
                  {loadingManagers && <p className="mt-1 text-xs text-slate-500">Loading managers...</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Source of Hire
                  </label>
                  <select
                    value={formData.source_of_hire}
                    onChange={(e) => handleInputChange('source_of_hire', e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 ${errors.source_of_hire ? 'border-red-500' : 'border-slate-300'
                      }`}
                  >
                    <option value="">Select Source</option>
                    <option value="Referral">Referral</option>
                    <option value="Website">Website</option>
                    <option value="Ads">Ads</option>
                    <option value="Institute">Institute</option>
                    <option value="Direct">Direct</option>
                    <option value="Agency">Agency</option>
                  </select>
                  {errors.source_of_hire && <p className="mt-1 text-xs text-red-500">{errors.source_of_hire}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Salary (monthly)
                  </label>
                  <input
                    type="number"
                    value={formData.salary}
                    onChange={(e) => handleInputChange('salary', e.target.value)}
                    placeholder="Enter monthly salary amount"
                    className={`w-full rounded-lg border px-3 py-2 ${errors.salary ? 'border-red-500' : 'border-slate-300'
                      }`}
                  />
                  {errors.salary && <p className="mt-1 text-xs text-red-500">{errors.salary}</p>}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Role <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.role}
                    onChange={(e) => handleInputChange('role', e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 ${errors.role ? 'border-red-500' : 'border-slate-300'
                      }`}
                  >
                    <option value="">Select Role</option>
                    <option value="employee">Employee</option>
                    <option value="manager">Manager</option>
                    <option value="hr">HR</option>
                  </select>
                  {errors.role && <p className="mt-1 text-xs text-red-500">{errors.role}</p>}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 4: Offer */}
        {currentStep === 4 && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold text-slate-900">Offer</h2>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Offer Letter (PDF/DOCX)
                </label>
                <input
                  ref={offerLetterInputRef}
                  type="file"
                  accept=".pdf,.docx"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setFormData((prev) => ({ ...prev, offer_letter: file }));
                    if (errors.offer_letter) {
                      setErrors((prev) => {
                        const newErrors = { ...prev };
                        delete newErrors.offer_letter;
                        return newErrors;
                      });
                    }
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {formData.offer_letter && (
                  <div className="mt-1 flex items-center gap-2">
                    <p className="text-sm font-medium text-green-600">{formData.offer_letter.name}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({ ...prev, offer_letter: null }));
                        if (offerLetterInputRef.current) {
                          offerLetterInputRef.current.value = '';
                        }
                      }}
                      className="text-red-600 hover:text-red-700 transition-colors"
                      aria-label="Remove file"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Joining Letter (PDF/DOCX)
                </label>
                <input
                  ref={joiningLetterInputRef}
                  type="file"
                  accept=".pdf,.docx"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setFormData((prev) => ({ ...prev, joining_letter: file }));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {formData.joining_letter && (
                  <div className="mt-1 flex items-center gap-2">
                    <p className="text-sm font-medium text-green-600">{formData.joining_letter.name}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({ ...prev, joining_letter: null }));
                        if (joiningLetterInputRef.current) {
                          joiningLetterInputRef.current.value = '';
                        }
                      }}
                      className="text-red-600 hover:text-red-700 transition-colors"
                      aria-label="Remove file"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Signed NDA (PDF/DOCX)
                </label>
                <input
                  ref={ndaSignedInputRef}
                  type="file"
                  accept=".pdf,.docx"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setFormData((prev) => ({ ...prev, nda_signed: file }));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {formData.nda_signed && (
                  <div className="mt-1 flex items-center gap-2">
                    <p className="text-sm font-medium text-green-600">{formData.nda_signed.name}</p>
                    <button
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({ ...prev, nda_signed: null }));
                        if (ndaSignedInputRef.current) {
                          ndaSignedInputRef.current.value = '';
                        }
                      }}
                      className="text-red-600 hover:text-red-700 transition-colors"
                      aria-label="Remove file"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Step 5: Background Verification */}
        {currentStep === 5 && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold text-slate-900">Background Verification</h2>

            <div className="space-y-6">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Last Payslip
                </label>
                <input
                  type="file"
                  accept=".pdf,.docx,.jpg,.jpeg,.png"
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setFormData((prev) => ({ ...prev, last_payslip: file }));
                  }}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
                {formData.last_payslip && (
                  <p className="mt-1 text-xs text-slate-500">{formData.last_payslip.name}</p>
                )}
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <label className="block text-sm font-medium text-slate-700">
                    References (1-3)
                  </label>
                  {formData.references.length < 3 && (
                    <button
                      type="button"
                      onClick={() => {
                        setFormData((prev) => ({
                          ...prev,
                          references: [
                            ...prev.references,
                            { name: '', company: '', role_relationship: '', phone: '', email: '', reference_letter: null },
                          ],
                        }));
                      }}
                      className="text-xs text-brand-600 hover:text-brand-700 font-medium"
                    >
                      + Add Reference
                    </button>
                  )}
                </div>
                {formData.references.length === 0 && (
                  <p className="text-sm text-slate-500 italic">No references added</p>
                )}
                {formData.references.length > 0 && (
                  <div className="space-y-4">
                    {formData.references.map((ref, idx) => (
                      <div key={idx} className="rounded-lg border border-slate-200 p-4 space-y-3">
                        <div className="flex items-center justify-between">
                          <h4 className="text-sm font-medium text-slate-700">Reference {idx + 1}</h4>
                          <button
                            type="button"
                            onClick={() => {
                              setFormData((prev) => ({
                                ...prev,
                                references: prev.references.filter((_, i) => i !== idx),
                              }));
                            }}
                            className="text-xs text-red-600 hover:text-red-700"
                          >
                            Remove
                          </button>
                        </div>
                        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                          <input
                            type="text"
                            placeholder="Name"
                            value={ref.name}
                            onChange={(e) => {
                              const updated = [...formData.references];
                              updated[idx].name = e.target.value;
                              setFormData((prev) => ({ ...prev, references: updated }));
                            }}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                          <input
                            type="text"
                            placeholder="Company"
                            value={ref.company}
                            onChange={(e) => {
                              const updated = [...formData.references];
                              updated[idx].company = e.target.value;
                              setFormData((prev) => ({ ...prev, references: updated }));
                            }}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                          <input
                            type="text"
                            placeholder="Role/Relationship"
                            value={ref.role_relationship}
                            onChange={(e) => {
                              const updated = [...formData.references];
                              updated[idx].role_relationship = e.target.value;
                              setFormData((prev) => ({ ...prev, references: updated }));
                            }}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                          <input
                            type="tel"
                            placeholder="Phone"
                            value={ref.phone}
                            onChange={(e) => {
                              const updated = [...formData.references];
                              updated[idx].phone = e.target.value;
                              setFormData((prev) => ({ ...prev, references: updated }));
                            }}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                          <input
                            type="email"
                            placeholder="Email"
                            value={ref.email}
                            onChange={(e) => {
                              const updated = [...formData.references];
                              updated[idx].email = e.target.value;
                              setFormData((prev) => ({ ...prev, references: updated }));
                              if (errors.references) {
                                setErrors((prev) => {
                                  const newErrors = { ...prev };
                                  delete newErrors.references;
                                  return newErrors;
                                });
                              }
                            }}
                            className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                          <div>
                            <label className="mb-1 block text-xs font-medium text-slate-500">
                              Reference Letter (PDF)
                            </label>
                            <input
                              type="file"
                              accept=".pdf"
                              onChange={(e) => {
                                const file = e.target.files?.[0] || null;
                                const updated = [...formData.references];
                                updated[idx].reference_letter = file;
                                setFormData((prev) => ({ ...prev, references: updated }));
                              }}
                              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                            />
                            {ref.reference_letter && (
                              <p className="mt-1 text-xs text-slate-500">{ref.reference_letter.name}</p>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                {errors.references && <p className="mt-1 text-xs text-red-500">{errors.references}</p>}
              </div>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <label className="block text-sm font-medium text-slate-700">
                    Previous Employment
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setFormData((prev) => ({
                        ...prev,
                        previous_employments: [
                          ...prev.previous_employments,
                          { company: '', title: '', start_date: '', end_date: '', relieving_letter: null },
                        ],
                      }));
                    }}
                    className="text-xs text-brand-600 hover:text-brand-700 font-medium"
                  >
                    + Add Employment
                  </button>
                </div>
                <div className="space-y-4">
                  {formData.previous_employments.map((emp, idx) => (
                    <div key={idx} className="rounded-lg border border-slate-200 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h4 className="text-sm font-medium text-slate-700">Employment {idx + 1}</h4>
                        <button
                          type="button"
                          onClick={() => {
                            setFormData((prev) => ({
                              ...prev,
                              previous_employments: prev.previous_employments.filter((_, i) => i !== idx),
                            }));
                          }}
                          className="text-xs text-red-600 hover:text-red-700"
                        >
                          Remove
                        </button>
                      </div>
                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <input
                          type="text"
                          placeholder="Company"
                          value={emp.company}
                          onChange={(e) => {
                            const updated = [...formData.previous_employments];
                            updated[idx].company = e.target.value;
                            setFormData((prev) => ({ ...prev, previous_employments: updated }));
                          }}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                        <input
                          type="text"
                          placeholder="Title"
                          value={emp.title}
                          onChange={(e) => {
                            const updated = [...formData.previous_employments];
                            updated[idx].title = e.target.value;
                            setFormData((prev) => ({ ...prev, previous_employments: updated }));
                          }}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                        <input
                          type="date"
                          placeholder="Start Date"
                          value={emp.start_date}
                          onChange={(e) => {
                            const updated = [...formData.previous_employments];
                            updated[idx].start_date = e.target.value;
                            setFormData((prev) => ({ ...prev, previous_employments: updated }));
                          }}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                        <input
                          type="date"
                          placeholder="End Date"
                          value={emp.end_date}
                          onChange={(e) => {
                            const updated = [...formData.previous_employments];
                            updated[idx].end_date = e.target.value;
                            setFormData((prev) => ({ ...prev, previous_employments: updated }));
                          }}
                          className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                        <div className="md:col-span-2">
                          <input
                            type="file"
                            accept=".pdf,.docx"
                            onChange={(e) => {
                              const file = e.target.files?.[0] || null;
                              const updated = [...formData.previous_employments];
                              updated[idx].relieving_letter = file;
                              setFormData((prev) => ({ ...prev, previous_employments: updated }));
                            }}
                            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                          {emp.relieving_letter && (
                            <p className="mt-1 text-xs text-slate-500">{emp.relieving_letter.name}</p>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                  {formData.previous_employments.length === 0 && (
                    <p className="text-sm text-slate-500 italic">No previous employment added</p>
                  )}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step 6: Review */}
        {currentStep === 6 && (
          <div className="space-y-6">
            <h2 className="text-lg font-semibold text-slate-900">Review & Submit</h2>
            <p className="text-sm text-slate-600">Please review all information before submitting</p>

            <div className="space-y-6 rounded-lg border border-slate-200 bg-slate-50 p-4">
              {/* Personal Details Summary */}
              <div>
                <h3 className="mb-3 font-semibold text-slate-900">Personal Details</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-slate-600">Name:</span>{' '}
                    <span className="font-medium">{`${formData.first_name} ${formData.last_name}`}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Date of Birth:</span>{' '}
                    <span className="font-medium">{formData.date_of_birth || 'Not provided'}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Gender:</span>{' '}
                    <span className="font-medium">{formData.gender || 'Not provided'}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Marital Status:</span>{' '}
                    <span className="font-medium">{formData.marital_status || 'Not provided'}</span>
                  </div>
                </div>
              </div>

              {/* Contact Summary */}
              <div className="border-t border-slate-300 pt-4">
                <h3 className="mb-3 font-semibold text-slate-900">Contact & Address</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-slate-600">Email:</span>{' '}
                    <span className="font-medium">{formData.personal_email}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Mobile:</span>{' '}
                    <span className="font-medium">{formData.mobile_number}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="text-slate-600">Permanent Address:</span>{' '}
                    <span className="font-medium">
                      {[
                        formData.permanent_address_line1,
                        formData.permanent_address_line2,
                        formData.permanent_city,
                        formData.permanent_state,
                        formData.permanent_pin,
                      ]
                        .filter(Boolean)
                        .join(', ')}
                    </span>
                  </div>
                </div>
              </div>

              {/* Job Details Summary */}
              <div className="border-t border-slate-300 pt-4">
                <h3 className="mb-3 font-semibold text-slate-900">Job Details</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-slate-600">Department:</span>{' '}
                    <span className="font-medium">{formData.department}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Designation:</span>{' '}
                    <span className="font-medium">{formData.designation}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Nature of Work:</span>{' '}
                    <span className="font-medium">{formData.nature_of_work}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Work Location:</span>{' '}
                    <span className="font-medium">{formData.work_location}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Date of Joining:</span>{' '}
                    <span className="font-medium">{formData.date_of_joining}</span>
                  </div>
                  {formData.reporting_manager_id && (
                    <div>
                      <span className="text-slate-600">Reporting Manager:</span>{' '}
                      <span className="font-medium">
                        {managers.find((m) => m.id === formData.reporting_manager_id)?.full_name || 'N/A'}
                      </span>
                    </div>
                  )}
                  <div>
                    <span className="text-slate-600">Source of Hire:</span>{' '}
                    <span className="font-medium">{formData.source_of_hire}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Role:</span>{' '}
                    <span className="font-medium">{formData.role}</span>
                  </div>
                </div>
              </div>

              {/* Offer Summary */}
              <div className="border-t border-slate-300 pt-4">
                <h3 className="mb-3 font-semibold text-slate-900">Offer</h3>
                <div className="grid grid-cols-2 gap-2 text-sm">
                  <div>
                    <span className="text-slate-600">Offer Letter:</span>{' '}
                    <span className="font-medium">{formData.offer_letter?.name || 'Not uploaded'}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Joining Letter:</span>{' '}
                    <span className="font-medium">{formData.joining_letter?.name || 'Not uploaded'}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">Signed NDA:</span>{' '}
                    <span className="font-medium">{formData.nda_signed?.name || 'Not uploaded'}</span>
                  </div>
                </div>
              </div>

              {/* Background Verification Summary */}
              <div className="border-t border-slate-300 pt-4">
                <h3 className="mb-3 font-semibold text-slate-900">Background Verification</h3>
                <div className="space-y-3 text-sm">
                  <div>
                    <span className="text-slate-600">Last Payslip:</span>{' '}
                    <span className="font-medium">{formData.last_payslip?.name || 'Not uploaded'}</span>
                  </div>
                  <div>
                    <span className="text-slate-600">References:</span>{' '}
                    <span className="font-medium">{formData.references.filter(r => r.name.trim()).length} provided</span>
                    {formData.references.filter(r => r.name.trim()).length > 0 && (
                      <ul className="mt-2 ml-4 list-disc space-y-1">
                        {formData.references.filter(r => r.name.trim()).map((ref, idx) => (
                          <li key={idx}>
                            {ref.name} - {ref.company} ({ref.role_relationship})
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                  <div>
                    <span className="text-slate-600">Previous Employment:</span>{' '}
                    <span className="font-medium">{formData.previous_employments.length} entries</span>
                    {formData.previous_employments.length > 0 && (
                      <ul className="mt-2 ml-4 list-disc space-y-1">
                        {formData.previous_employments.map((emp, idx) => (
                          <li key={idx}>
                            {emp.company} - {emp.title} ({emp.start_date} to {emp.end_date})
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Navigation Buttons */}
        <div className="mt-8 flex justify-between border-t border-slate-200 pt-6">
          <button
            type="button"
            onClick={handlePrevious}
            disabled={currentStep === 1}
            className={`rounded-lg px-4 py-2 font-medium ${currentStep === 1
              ? 'cursor-not-allowed bg-slate-100 text-slate-400'
              : 'bg-white text-slate-700 ring-1 ring-slate-300 hover:bg-slate-50'
              }`}
          >
            Previous
          </button>

          {currentStep < 6 ? (
            <button
              type="button"
              onClick={handleNext}
              className="rounded-lg bg-brand-600 px-6 py-2 font-medium text-white hover:bg-brand-700"
            >
              Next
            </button>
          ) : (
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className={`rounded-lg bg-brand-600 px-6 py-2 font-medium text-white hover:bg-brand-700 ${submitting ? 'cursor-not-allowed opacity-50' : ''
                }`}
            >
              {submitting ? 'Submitting...' : 'Submit Onboarding'}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

