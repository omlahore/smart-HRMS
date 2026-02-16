import { useState, useEffect } from 'react';
import { X, ChevronLeft, ChevronRight, Upload, Link as LinkIcon, Check } from 'lucide-react';
import { useAuth } from '../context/AuthProvider';
import { API_URL } from '../lib/api';
import { uploadFile } from '../lib/storage';
import toast from 'react-hot-toast';
import DatePicker from './DatePicker';

type User = {
  id: string;
  full_name: string;
  email: string;
  role: string;
};

type DecisionMaker = {
  name: string;
  email: string;
  phone: string;
  designation: string;
};

type DayToDayPOC = {
  name: string;
  email: string;
  phone: string;
  whatsapp: string;
  designation: string;
  whatsappSameAsPhone: boolean;
};

type ClientFormData = {
  // Step 1: Client Ecosystem
  company_legal_name: string;
  brand_name: string;
  industry_niche: string;
  location_timezone: string;
  status: string;
  decision_makers: DecisionMaker[];
  day_to_day_pocs: DayToDayPOC[];
  escalation_matrix: string;

  // Step 2: The Vault
  existing_assets_link: string;
  social_media_handles: {
    instagram?: string;
    linkedin?: string;
    youtube?: string;
    facebook?: string;
    twitter?: string;
  };
  access_status: {
    meta_business_manager: boolean;
    google_analytics: boolean;
    website_admin: boolean;
    domain_dns: boolean;
  };
  brand_guidelines_file: string | null;

  // Step 3: The Contract
  contract_type: string;
  service_mix: string[];
  retainer_amount: string;
  payment_terms: string;
  billing_cycle: string;
  gst_tax_id: string;
  ad_payment_mode: 'DIRECT' | 'AGENCY';
  contract_start_date: string;
  contract_end_date: string;
  contract_file: string[];

  // Step 4: Operational Setup
  project_folder_link: string;
  communication_channel: string;
  reporting_frequency: string;
  account_manager_id: string;
  content_writer_id: string;
  designer_id: string;
  performance_marketer_id: string;
  kickoff_meeting_date: string;
};

const SERVICE_OPTIONS = [
  'Social Media Retainer',
  'SEO',
  'Performance Ads',
  'Website Development',
  'Content Creation',
  'Brand Strategy',
  'Email Marketing',
  'Influencer Marketing',
];

const COMMUNICATION_CHANNELS = [
  'Slack Connect',
  'WhatsApp Group',
  'Email only',
  'Microsoft Teams',
  'Other',
];

const REPORTING_FREQUENCIES = [
  'Weekly',
  'Bi-weekly',
  'Monthly',
  'Quarterly',
];

type ClientOnboardingFormProps = {
  onClose: () => void;
  onSuccess: () => void;
  mode?: 'create' | 'edit';
  initialData?: any;
};

export default function ClientOnboardingForm({
  onClose,
  onSuccess,
  mode = 'create',
  initialData,
}: ClientOnboardingFormProps) {
  const { session } = useAuth();
  const token = session?.token || '';

  const [currentStep, setCurrentStep] = useState(1);
  const [submitting, setSubmitting] = useState(false);
  const [users, setUsers] = useState<User[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(true);
  const [uploadingBrandGuidelines, setUploadingBrandGuidelines] = useState(false);
  const [uploadingContract, setUploadingContract] = useState(false);

  const [formData, setFormData] = useState<ClientFormData>({
    company_legal_name: '',
    brand_name: '',
    industry_niche: '',
    location_timezone: '',
    status: 'prospect',
    decision_makers: [{ name: '', email: '', phone: '', designation: '' }],
    day_to_day_pocs: [{ name: '', email: '', phone: '', whatsapp: '', designation: '', whatsappSameAsPhone: false }],
    escalation_matrix: '',
    existing_assets_link: '',
    social_media_handles: {},
    access_status: {
      meta_business_manager: false,
      google_analytics: false,
      website_admin: false,
      domain_dns: false,
    },
    brand_guidelines_file: null,
    contract_type: '',
    service_mix: [],
    retainer_amount: '',
    payment_terms: '',
    billing_cycle: '',
    gst_tax_id: '',
    ad_payment_mode: 'DIRECT',
    contract_start_date: '',
    contract_end_date: '',
    contract_file: [],
    project_folder_link: '',
    communication_channel: '',
    reporting_frequency: '',
    account_manager_id: '',
    content_writer_id: '',
    designer_id: '',
    performance_marketer_id: '',
    kickoff_meeting_date: '',
  });

  const [errors, setErrors] = useState<Partial<Record<keyof ClientFormData, string>>>({});

  useEffect(() => {
    if (initialData) {
      // Extract client_metadata if it exists
      const metadata = initialData.client_metadata || {};

      // Handle decision_maker - check multiple possible locations
      let decisionMakers: DecisionMaker[] = [{ name: '', email: '', phone: '', designation: '' }];

      // Check in client_metadata first, then top-level, then legacy fields
      const decisionMakerData = metadata.decision_maker || initialData.decision_maker;
      if (decisionMakerData) {
        if (Array.isArray(decisionMakerData)) {
          decisionMakers = decisionMakerData.length > 0
            ? decisionMakerData.map((dm: any) => ({ ...dm, designation: dm.designation || '' }))
            : [{ name: '', email: '', phone: '', designation: '' }];
        } else {
          // Single object - convert to array
          decisionMakers = [{ ...decisionMakerData, designation: decisionMakerData.designation || '' }];
        }
      } else if (metadata.decision_maker_name || metadata.decision_maker_email || metadata.decision_maker_phone ||
        initialData.decision_maker_name || initialData.decision_maker_email || initialData.decision_maker_phone) {
        // Legacy format - convert to array
        decisionMakers = [{
          name: metadata.decision_maker_name || initialData.decision_maker_name || '',
          email: metadata.decision_maker_email || initialData.decision_maker_email || '',
          phone: metadata.decision_maker_phone || initialData.decision_maker_phone || '',
          designation: metadata.decision_maker_designation || initialData.decision_maker_designation || '',
        }];
      }

      // Handle day_to_day_poc - check multiple possible locations
      let dayToDayPOCs: DayToDayPOC[] = [{ name: '', email: '', phone: '', whatsapp: '', designation: '', whatsappSameAsPhone: false }];
      const dayToDayPOCData = metadata.day_to_day_poc || initialData.day_to_day_pocs || initialData.day_to_day_poc;
      if (dayToDayPOCData) {
        if (Array.isArray(dayToDayPOCData)) {
          dayToDayPOCs = dayToDayPOCData.length > 0
            ? dayToDayPOCData.map((poc: any) => ({
              ...poc,
              designation: poc.designation || '',
              whatsappSameAsPhone: poc.whatsappSameAsPhone || false
            }))
            : [{ name: '', email: '', phone: '', whatsapp: '', designation: '', whatsappSameAsPhone: false }];
        } else {
          dayToDayPOCs = [{
            ...dayToDayPOCData,
            designation: dayToDayPOCData.designation || '',
            whatsappSameAsPhone: dayToDayPOCData.whatsappSameAsPhone || false
          }];
        }
      } else if (metadata.day_to_day_poc_name || metadata.day_to_day_poc_email || metadata.day_to_day_poc_phone || metadata.day_to_day_poc_whatsapp ||
        initialData.day_to_day_poc_name || initialData.day_to_day_poc_email || initialData.day_to_day_poc_phone || initialData.day_to_day_poc_whatsapp) {
        dayToDayPOCs = [{
          name: metadata.day_to_day_poc_name || initialData.day_to_day_poc_name || '',
          email: metadata.day_to_day_poc_email || initialData.day_to_day_poc_email || '',
          phone: metadata.day_to_day_poc_phone || initialData.day_to_day_poc_phone || '',
          whatsapp: metadata.day_to_day_poc_whatsapp || initialData.day_to_day_poc_whatsapp || '',
          designation: metadata.day_to_day_poc_designation || initialData.day_to_day_poc_designation || '',
          whatsappSameAsPhone: false
        }];
      }

      // Handle team_assignment - check in metadata
      const teamAssignment = metadata.team_assignment || initialData.team_assignment || {};

      // Handle contract_file - can be array or single value, check metadata first
      let contractFiles: string[] = [];
      const contractFileData = metadata.contract_file || initialData.contract_file;
      if (contractFileData) {
        if (Array.isArray(contractFileData)) {
          contractFiles = contractFileData;
        } else {
          contractFiles = [contractFileData];
        }
      }

      setFormData({
        company_legal_name: initialData.company_legal_name || initialData.company_name || '',
        brand_name: metadata.brand_name || initialData.brand_name || initialData.company_name || '',
        industry_niche: metadata.industry_niche || initialData.industry_niche || '',
        location_timezone: metadata.location_timezone || initialData.location_timezone || '',
        status: initialData.status || 'prospect',
        decision_makers: decisionMakers,
        day_to_day_pocs: dayToDayPOCs,
        escalation_matrix: metadata.escalation_matrix || initialData.escalation_matrix || '',
        existing_assets_link: metadata.existing_assets_link || initialData.existing_assets_link || '',
        social_media_handles: metadata.social_media_handles || initialData.social_media_handles || {},
        access_status: metadata.access_status || initialData.access_status || {
          meta_business_manager: false,
          google_analytics: false,
          website_admin: false,
          domain_dns: false,
        },
        brand_guidelines_file: metadata.brand_guidelines_file || initialData.brand_guidelines_file || null,
        contract_type: initialData.contract_type || metadata.contract_type || '',
        service_mix: metadata.service_mix || initialData.service_mix || [],
        retainer_amount: metadata.retainer_amount ? String(metadata.retainer_amount) : (initialData.retainer_amount ? String(initialData.retainer_amount) : ''),
        payment_terms: metadata.payment_terms || initialData.payment_terms || '',
        billing_cycle: metadata.billing_cycle || initialData.billing_cycle || '',
        gst_tax_id: metadata.gst_tax_id || initialData.gst_tax_id || '',
        ad_payment_mode: metadata.ad_payment_mode || initialData.ad_payment_mode || 'DIRECT',
        contract_start_date: metadata.contract_start_date || initialData.contract_start_date || '',
        contract_end_date: metadata.contract_end_date || initialData.contract_end_date || '',
        contract_file: contractFiles,
        project_folder_link: metadata.project_folder_link || initialData.project_folder_link || '',
        communication_channel: metadata.communication_channel || initialData.communication_channel || '',
        reporting_frequency: metadata.reporting_frequency || initialData.reporting_frequency || '',
        account_manager_id: teamAssignment.account_manager_id || metadata.account_manager_id || initialData.account_manager_id || '',
        content_writer_id: teamAssignment.content_writer_id || metadata.content_writer_id || initialData.content_writer_id || '',
        designer_id: teamAssignment.designer_id || metadata.designer_id || initialData.designer_id || '',
        performance_marketer_id: teamAssignment.performance_marketer_id || metadata.performance_marketer_id || initialData.performance_marketer_id || '',
        kickoff_meeting_date: metadata.kickoff_meeting_date || initialData.kickoff_meeting_date || '',
      });
    }
  }, [initialData]);

  useEffect(() => {
    async function loadUsers() {
      try {
        const res = await fetch(`${API_URL}/people`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setUsers(data.filter((u: User) => u.role !== 'admin' || true)); // Include all users
        }
      } catch (error) {
        console.error('Failed to load users', error);
      } finally {
        setLoadingUsers(false);
      }
    }
    if (token) loadUsers();
  }, [token]);

  const validateStep = (step: number): boolean => {
    const newErrors: Partial<Record<keyof ClientFormData, string>> = {};

    if (step === 1) {
      if (!formData.company_legal_name.trim()) newErrors.company_legal_name = 'Company legal name is required';
      if (!formData.brand_name.trim()) newErrors.brand_name = 'Brand name is required';

      // Validate Decision Makers
      formData.decision_makers.forEach((dm, index) => {
        if ((dm.name || dm.email || dm.phone) && !dm.designation.trim()) {
          newErrors.decision_makers = `Designation is required for Decision Maker ${index + 1}`;
        }
      });

      // Validate Day-to-Day POCs
      formData.day_to_day_pocs.forEach((poc, index) => {
        if ((poc.name || poc.email || poc.phone || poc.whatsapp) && !poc.designation.trim()) {
          newErrors.day_to_day_pocs = `Designation is required for POC ${index + 1}`;
        }
      });
    } else if (step === 2) {
      // Step 2 is mostly optional
    } else if (step === 3) {
      if (!formData.contract_type || !formData.contract_type.trim()) {
        newErrors.contract_type = 'Contract type is required';
      }
      if (formData.service_mix.length === 0) {
        newErrors.service_mix = 'At least one service must be selected';
      }
      if (!formData.retainer_amount || !formData.retainer_amount.trim() || parseFloat(formData.retainer_amount) <= 0) {
        newErrors.retainer_amount = 'Retainer amount is required and must be greater than 0';
      }
    } else if (step === 4) {
      // Step 4 validation is optional
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleInputChange = (field: keyof ClientFormData, value: any) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => {
        const newErrors = { ...prev };
        delete newErrors[field];
        return newErrors;
      });
    }
  };

  const handleSocialMediaChange = (platform: string, value: string) => {
    setFormData((prev) => ({
      ...prev,
      social_media_handles: {
        ...prev.social_media_handles,
        [platform]: value,
      },
    }));
  };

  const handleAccessStatusChange = (key: keyof ClientFormData['access_status'], checked: boolean) => {
    setFormData((prev) => ({
      ...prev,
      access_status: {
        ...prev.access_status,
        [key]: checked,
      },
    }));
  };

  const handleServiceMixToggle = (service: string) => {
    setFormData((prev) => ({
      ...prev,
      service_mix: prev.service_mix.includes(service)
        ? prev.service_mix.filter((s) => s !== service)
        : [...prev.service_mix, service],
    }));
  };

  const addDecisionMaker = () => {
    setFormData((prev) => ({
      ...prev,
      decision_makers: [...prev.decision_makers, { name: '', email: '', phone: '', designation: '' }],
    }));
  };

  const removeDecisionMaker = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      decision_makers: prev.decision_makers.filter((_, i) => i !== index),
    }));
  };

  const updateDecisionMaker = (index: number, field: keyof DecisionMaker, value: string) => {
    setFormData((prev) => ({
      ...prev,
      decision_makers: prev.decision_makers.map((dm, i) =>
        i === index ? { ...dm, [field]: value } : dm
      ),
    }));
  };

  const addDayToDayPOC = () => {
    setFormData((prev) => ({
      ...prev,
      day_to_day_pocs: [...prev.day_to_day_pocs, { name: '', email: '', phone: '', whatsapp: '', designation: '', whatsappSameAsPhone: false }],
    }));
  };

  const removeDayToDayPOC = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      day_to_day_pocs: prev.day_to_day_pocs.filter((_, i) => i !== index),
    }));
  };

  const updateDayToDayPOC = (index: number, field: keyof DayToDayPOC, value: string | boolean) => {
    setFormData((prev) => ({
      ...prev,
      day_to_day_pocs: prev.day_to_day_pocs.map((poc, i) => {
        if (i !== index) return poc;

        // Handle whatsappSameAsPhone checkbox
        if (field === 'whatsappSameAsPhone') {
          return {
            ...poc,
            whatsappSameAsPhone: value as boolean,
            whatsapp: value ? poc.phone : poc.whatsapp
          };
        }

        // If phone changes and whatsappSameAsPhone is checked, sync whatsapp
        if (field === 'phone' && poc.whatsappSameAsPhone) {
          return { ...poc, phone: value as string, whatsapp: value as string };
        }

        return { ...poc, [field]: value };
      }),
    }));
  };

  const removeContractFile = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      contract_file: prev.contract_file.filter((_, i) => i !== index),
    }));
  };

  const handleFileUpload = async (file: File, type: 'brand_guidelines' | 'contract') => {
    const safeName = file.name.replace(/[^a-zA-Z0-9.]/g, '_');
    const path = `clients/${Date.now()}_${safeName}`;

    try {
      if (type === 'brand_guidelines') {
        setUploadingBrandGuidelines(true);
      } else {
        setUploadingContract(true);
      }

      const { url } = await uploadFile('client-assets', path, file, token);

      if (type === 'brand_guidelines') {
        handleInputChange('brand_guidelines_file', url);
        toast.success('Brand guidelines uploaded');
      } else {
        const currentFiles = formData.contract_file || [];
        handleInputChange('contract_file', [...currentFiles, url]);
        toast.success('Contract uploaded');
      }
    } catch (error: any) {
      console.error('Upload error:', error);
      toast.error(error.message || 'Upload failed');
    } finally {
      setUploadingBrandGuidelines(false);
      setUploadingContract(false);
    }
  };

  const handleNext = () => {
    if (validateStep(currentStep)) {
      setCurrentStep((prev) => Math.min(prev + 1, 4));
    }
  };

  const handlePrevious = () => {
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  const handleSubmit = async () => {
    if (!validateStep(4)) {
      setCurrentStep(4);
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        // Map to existing client structure + new fields
        company_name: formData.company_legal_name,
        brand_name: formData.brand_name,
        industry_niche: formData.industry_niche,
        location_timezone: formData.location_timezone,
        decision_maker: formData.decision_makers.filter(dm => dm.name || dm.email || dm.phone),
        day_to_day_poc: formData.day_to_day_pocs.filter(poc => poc.name || poc.email || poc.phone || poc.whatsapp),
        escalation_matrix: formData.escalation_matrix,
        existing_assets_link: formData.existing_assets_link,
        social_media_handles: formData.social_media_handles,
        access_status: formData.access_status,
        brand_guidelines_file: formData.brand_guidelines_file,
        contract_type: formData.contract_type || null,
        service_mix: formData.service_mix,
        retainer_amount: formData.retainer_amount ? parseFloat(formData.retainer_amount) || null : null,
        payment_terms: formData.payment_terms,
        billing_cycle: formData.billing_cycle,
        gst_tax_id: formData.gst_tax_id,
        ad_payment_mode: formData.ad_payment_mode,
        contract_start_date: formData.contract_start_date,
        contract_end_date: formData.contract_end_date,
        contract_file: formData.contract_file,
        project_folder_link: formData.project_folder_link,
        communication_channel: formData.communication_channel,
        reporting_frequency: formData.reporting_frequency,
        team_assignment: {
          account_manager_id: formData.account_manager_id,
          content_writer_id: formData.content_writer_id,
          designer_id: formData.designer_id,
          performance_marketer_id: formData.performance_marketer_id,
        },
        kickoff_meeting_date: formData.kickoff_meeting_date,
        // Use first day-to-day POC as primary POC for backward compatibility, or first decision maker
        primary_poc_name: formData.day_to_day_pocs[0]?.name || (formData.decision_makers[0]?.name || ''),
        primary_poc_email: formData.day_to_day_pocs[0]?.email || (formData.decision_makers[0]?.email || ''),
        primary_poc_phone: formData.day_to_day_pocs[0]?.phone || (formData.decision_makers[0]?.phone || ''),
        status: formData.status || 'prospect',
      };

      const url = mode === 'edit' && initialData?.id
        ? `${API_URL}/clients/${initialData.id}`
        : `${API_URL}/clients`;

      const res = await fetch(url, {
        method: mode === 'edit' ? 'PATCH' : 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      const json = await res.json();

      if (!res.ok) {
        toast.error(json.error || 'Failed to save client');
        setSubmitting(false);
        return;
      }

      toast.success(`Client ${mode === 'edit' ? 'updated' : 'created'} successfully`);
      onSuccess();
      onClose();
    } catch (error) {
      console.error('Error saving client:', error);
      toast.error('An error occurred. Please try again.');
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
      <div className="relative w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {mode === 'edit' ? 'Edit Client' : 'Add New Client'}
            </h2>
            <p className="text-sm text-slate-500">Step {currentStep} of 4</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6">
          {/* Progress Bar */}
          <div className="mb-6">
            <div className="flex items-center justify-between">
              {[1, 2, 3, 4].map((step) => (
                <div key={step} className="flex items-center flex-1">
                  <div className="flex items-center">
                    <div
                      className={`flex h-8 w-8 items-center justify-center rounded-full ${currentStep >= step
                        ? 'bg-brand-600 text-white'
                        : 'bg-slate-200 text-slate-600'
                        }`}
                    >
                      {currentStep > step ? <Check className="h-5 w-5" /> : step}
                    </div>
                    <div className="ml-2 hidden sm:block">
                      <div className="text-xs font-medium text-slate-600">
                        {step === 1 && 'Ecosystem'}
                        {step === 2 && 'Vault'}
                        {step === 3 && 'Contract'}
                        {step === 4 && 'Setup'}
                      </div>
                    </div>
                  </div>
                  {step < 4 && (
                    <div
                      className={`mx-2 h-1 flex-1 ${currentStep > step ? 'bg-brand-600' : 'bg-slate-200'
                        }`}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>

          {/* Step 1: Client Ecosystem */}
          {currentStep === 1 && (
            <div className="space-y-6">
              <h3 className="text-lg font-semibold text-slate-900">Client Ecosystem</h3>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Company Legal Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.company_legal_name}
                    onChange={(e) => handleInputChange('company_legal_name', e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 ${errors.company_legal_name ? 'border-red-500' : 'border-slate-300'
                      }`}
                    placeholder="For invoicing"
                  />
                  {errors.company_legal_name && (
                    <p className="mt-1 text-xs text-red-500">{errors.company_legal_name}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Brand Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={formData.brand_name}
                    onChange={(e) => handleInputChange('brand_name', e.target.value)}
                    className={`w-full rounded-lg border px-3 py-2 ${errors.brand_name ? 'border-red-500' : 'border-slate-300'
                      }`}
                    placeholder="For creative use"
                  />
                  {errors.brand_name && (
                    <p className="mt-1 text-xs text-red-500">{errors.brand_name}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Industry/Niche
                  </label>
                  <input
                    type="text"
                    value={formData.industry_niche}
                    onChange={(e) => handleInputChange('industry_niche', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    placeholder="e.g., D2C Skincare, B2B SaaS"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Location/Timezone
                  </label>
                  <input
                    type="text"
                    value={formData.location_timezone}
                    onChange={(e) => handleInputChange('location_timezone', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    placeholder="e.g., Mumbai, IST (UTC+5:30)"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Status <span className="text-red-500">*</span>
                  </label>
                  <select
                    value={formData.status}
                    onChange={(e) => handleInputChange('status', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="prospect">Prospect</option>
                    <option value="active">Active</option>
                    <option value="lapsed">Lapsed</option>
                  </select>
                </div>
              </div>

              <div className="border-t border-slate-200 pt-4">
                <h4 className="mb-4 text-sm font-semibold text-slate-900">Key Stakeholders</h4>

                <div className="space-y-4">
                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <h5 className="text-xs font-medium text-slate-600">Decision Makers</h5>
                      <button
                        type="button"
                        onClick={addDecisionMaker}
                        className="text-xs font-medium text-brand-600 hover:text-brand-700"
                      >
                        + Add Decision Maker
                      </button>
                    </div>
                    <div className="space-y-3">
                      {formData.decision_makers.map((dm, index) => (
                        <div key={index} className="flex items-start gap-2">
                          <div className="flex-1 grid gap-3 md:grid-cols-4">
                            <input
                              type="text"
                              value={dm.name}
                              onChange={(e) => updateDecisionMaker(index, 'name', e.target.value)}
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                              placeholder="Name"
                            />
                            <input
                              type="email"
                              value={dm.email}
                              onChange={(e) => updateDecisionMaker(index, 'email', e.target.value)}
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                              placeholder="Email"
                            />
                            <input
                              type="tel"
                              value={dm.phone}
                              onChange={(e) => updateDecisionMaker(index, 'phone', e.target.value)}
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                              placeholder="Phone"
                            />
                            <input
                              type="text"
                              value={dm.designation}
                              onChange={(e) => updateDecisionMaker(index, 'designation', e.target.value)}
                              className={`rounded-lg border px-3 py-2 text-sm ${errors.decision_makers && !dm.designation.trim() ? 'border-red-500' : 'border-slate-300'
                                }`}
                              placeholder="Designation/Role *"
                            />
                          </div>
                          {formData.decision_makers.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeDecisionMaker(index)}
                              className="mt-1 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                              title="Remove decision maker"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="mb-2 flex items-center justify-between">
                      <h5 className="text-xs font-medium text-slate-600">Day-to-Day POC</h5>
                      <button
                        type="button"
                        onClick={addDayToDayPOC}
                        className="text-xs font-medium text-brand-600 hover:text-brand-700"
                      >
                        + Add POC
                      </button>
                    </div>
                    <div className="space-y-3">
                      {formData.day_to_day_pocs.map((poc, index) => (
                        <div key={index} className="flex items-start gap-2">
                          <div className="flex-1 grid gap-3 md:grid-cols-5 items-start">
                            <input
                              type="text"
                              value={poc.name}
                              onChange={(e) => updateDayToDayPOC(index, 'name', e.target.value)}
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                              placeholder="Name"
                            />
                            <input
                              type="email"
                              value={poc.email}
                              onChange={(e) => updateDayToDayPOC(index, 'email', e.target.value)}
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                              placeholder="Email"
                            />
                            <input
                              type="tel"
                              value={poc.phone}
                              onChange={(e) => updateDayToDayPOC(index, 'phone', e.target.value)}
                              className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                              placeholder="Phone"
                            />
                            <div className="flex flex-col gap-1">
                              <input
                                type="tel"
                                value={poc.whatsapp}
                                onChange={(e) => updateDayToDayPOC(index, 'whatsapp', e.target.value)}
                                className={`w-full rounded-lg border border-slate-300 px-3 py-2 text-sm ${poc.whatsappSameAsPhone ? 'bg-slate-100 text-slate-500' : ''}`}
                                placeholder="WhatsApp"
                                disabled={poc.whatsappSameAsPhone}
                              />
                              <label className="flex items-center gap-1.5 text-[10px] text-slate-500 cursor-pointer whitespace-nowrap px-1">
                                <input
                                  type="checkbox"
                                  checked={poc.whatsappSameAsPhone}
                                  onChange={(e) => updateDayToDayPOC(index, 'whatsappSameAsPhone', e.target.checked)}
                                  className="h-3 w-3 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                                />
                                Same as phone
                              </label>
                            </div>
                            <input
                              type="text"
                              value={poc.designation}
                              onChange={(e) => updateDayToDayPOC(index, 'designation', e.target.value)}
                              className={`rounded-lg border px-3 py-2 text-sm ${errors.day_to_day_pocs && !poc.designation.trim() ? 'border-red-500' : 'border-slate-300'
                                }`}
                              placeholder="Designation/Role *"
                            />
                          </div>
                          {formData.day_to_day_pocs.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeDayToDayPOC(index)}
                              className="mt-1 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-red-600"
                              title="Remove POC"
                            >
                              <X className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-sm font-medium text-slate-700">
                      Escalation Matrix
                    </label>
                    <textarea
                      value={formData.escalation_matrix}
                      onChange={(e) => handleInputChange('escalation_matrix', e.target.value)}
                      rows={3}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      placeholder="Who to call if things go wrong..."
                    />
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Step 2: The Vault */}
          {currentStep === 2 && (
            <div className="space-y-6">
              <h3 className="text-lg font-semibold text-slate-900">The Vault (Assets & Access)</h3>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Existing Assets
                </label>
                <input
                  type="url"
                  value={formData.existing_assets_link}
                  onChange={(e) => handleInputChange('existing_assets_link', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  placeholder="Link to Google Drive/Dropbox (Logos, Raw Images, Videos)"
                />
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Social Media Handles
                </label>
                <div className="grid gap-3 md:grid-cols-2">
                  <input
                    type="url"
                    value={formData.social_media_handles.instagram || ''}
                    onChange={(e) => handleSocialMediaChange('instagram', e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="Instagram URL"
                  />
                  <input
                    type="url"
                    value={formData.social_media_handles.linkedin || ''}
                    onChange={(e) => handleSocialMediaChange('linkedin', e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="LinkedIn URL"
                  />
                  <input
                    type="url"
                    value={formData.social_media_handles.youtube || ''}
                    onChange={(e) => handleSocialMediaChange('youtube', e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="YouTube URL"
                  />
                  <input
                    type="url"
                    value={formData.social_media_handles.facebook || ''}
                    onChange={(e) => handleSocialMediaChange('facebook', e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="Facebook URL"
                  />
                  <input
                    type="url"
                    value={formData.social_media_handles.twitter || ''}
                    onChange={(e) => handleSocialMediaChange('twitter', e.target.value)}
                    className="rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    placeholder="Twitter/X URL"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Access Status
                </label>
                <div className="space-y-2">
                  {[
                    { key: 'meta_business_manager', label: 'Meta Business Manager / Ad Account' },
                    { key: 'google_analytics', label: 'Google Analytics / GTM' },
                    { key: 'website_admin', label: 'Website Admin / CMS' },
                    { key: 'domain_dns', label: 'Domain DNS (if applicable)' },
                  ].map((item) => (
                    <label key={item.key} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={formData.access_status[item.key as keyof typeof formData.access_status]}
                        onChange={(e) =>
                          handleAccessStatusChange(
                            item.key as keyof typeof formData.access_status,
                            e.target.checked
                          )
                        }
                        className="rounded border-slate-300 text-brand-600"
                      />
                      <span className="text-sm text-slate-700">{item.label}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Brand Guidelines
                </label>
                <div className="flex items-center gap-3">
                  {formData.brand_guidelines_file ? (
                    <a
                      href={formData.brand_guidelines_file}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-sm text-brand-600 hover:underline"
                    >
                      View uploaded file
                    </a>
                  ) : (
                    <span className="text-sm text-slate-500">No file uploaded</span>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                    <Upload className="h-4 w-4" />
                    {uploadingBrandGuidelines ? 'Uploading...' : 'Upload PDF'}
                    <input
                      type="file"
                      accept=".pdf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileUpload(file, 'brand_guidelines');
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Step 3: The Contract */}
          {currentStep === 3 && (
            <div className="space-y-6">
              <h3 className="text-lg font-semibold text-slate-900">The Contract (Scope & Finance)</h3>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Type of Contract <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.contract_type}
                  onChange={(e) => handleInputChange('contract_type', e.target.value)}
                  className={`w-full rounded-lg border px-3 py-2 ${errors.contract_type ? 'border-red-500' : 'border-slate-300'
                    }`}
                >
                  <option value="">Select contract type...</option>
                  <option value="one-time-project">One-time Project</option>
                  <option value="ongoing-retainer">Ongoing/Retainer</option>
                </select>
                {errors.contract_type && (
                  <p className="mt-1 text-xs text-red-500">{errors.contract_type}</p>
                )}
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Service Mix <span className="text-red-500">*</span>
                </label>
                <div className="grid gap-2 md:grid-cols-2">
                  {SERVICE_OPTIONS.map((service) => (
                    <label key={service} className="flex items-center gap-2 rounded-lg border border-slate-200 p-3 hover:bg-slate-50">
                      <input
                        type="checkbox"
                        checked={formData.service_mix.includes(service)}
                        onChange={() => handleServiceMixToggle(service)}
                        className="rounded border-slate-300 text-brand-600"
                      />
                      <span className="text-sm text-slate-700">{service}</span>
                    </label>
                  ))}
                </div>
                {errors.service_mix && (
                  <p className="mt-1 text-xs text-red-500">{errors.service_mix}</p>
                )}
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Retainer Amount / Project Fee <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">₹</span>
                    <input
                      type="number"
                      value={formData.retainer_amount}
                      onChange={(e) => handleInputChange('retainer_amount', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 pl-8"
                      placeholder="50000"
                      min="0"
                      step="0.01"
                    />
                  </div>
                  {errors.retainer_amount && (
                    <p className="mt-1 text-xs text-red-500">{errors.retainer_amount}</p>
                  )}
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Payment Terms
                  </label>
                  <input
                    type="text"
                    value={formData.payment_terms}
                    onChange={(e) => handleInputChange('payment_terms', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    placeholder="e.g., 100% Advance, Net 30"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Billing Cycle
                  </label>
                  <input
                    type="text"
                    value={formData.billing_cycle}
                    onChange={(e) => handleInputChange('billing_cycle', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    placeholder="e.g., 1st of every month"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    GST/Tax ID Details
                  </label>
                  <input
                    type="text"
                    value={formData.gst_tax_id}
                    onChange={(e) => handleInputChange('gst_tax_id', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                    placeholder="GST Number"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Ad Payment Mode
                  </label>
                  <select
                    value={formData.ad_payment_mode}
                    onChange={(e) => handleInputChange('ad_payment_mode', e.target.value as 'DIRECT' | 'AGENCY')}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="DIRECT">Direct Pay (Client's Card)</option>
                    <option value="AGENCY">Agency Pay (Reimbursement)</option>
                  </select>
                  <p className="mt-1 text-xs text-slate-500">
                    {formData.ad_payment_mode === 'DIRECT'
                      ? 'Client pays ad platforms directly. Ad spend logged as record-only.'
                      : 'Agency pays ad platforms. Spend + 18% GST billed to client.'}
                  </p>
                </div>
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Contract Start Date
                  </label>
                  <DatePicker
                    value={formData.contract_start_date}
                    onChange={(date) => handleInputChange('contract_start_date', date)}
                    label=""
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Contract End Date
                  </label>
                  <DatePicker
                    value={formData.contract_end_date}
                    onChange={(date) => handleInputChange('contract_end_date', date)}
                    label=""
                  />
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Signed Contract Copy
                </label>
                <div className="flex flex-col gap-3">
                  {formData.contract_file && formData.contract_file.length > 0 ? (
                    formData.contract_file.map((fileUrl, index) => (
                      <div key={index} className="flex items-center gap-2">
                        <a
                          href={fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sm text-brand-600 hover:underline"
                        >
                          View Contract {index + 1}
                        </a>
                        <button
                          type="button"
                          onClick={() => removeContractFile(index)}
                          className="text-slate-400 hover:text-red-600"
                          title="Remove file"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ))
                  ) : (
                    <span className="text-sm text-slate-500">No file uploaded</span>
                  )}
                  <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 w-fit">
                    <Upload className="h-4 w-4" />
                    {uploadingContract ? 'Uploading...' : 'Add PDF'}
                    <input
                      type="file"
                      accept=".pdf"
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) handleFileUpload(file, 'contract');
                      }}
                    />
                  </label>
                </div>
              </div>
            </div>
          )}

          {/* Step 4: Operational Setup */}
          {currentStep === 4 && (
            <div className="space-y-6">
              <h3 className="text-lg font-semibold text-slate-900">Operational Setup</h3>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Project Folder Link
                </label>
                <input
                  type="url"
                  value={formData.project_folder_link}
                  onChange={(e) => handleInputChange('project_folder_link', e.target.value)}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  placeholder="Auto-generate or paste the internal server link"
                />
              </div>

              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Communication Channel
                  </label>
                  <select
                    value={formData.communication_channel}
                    onChange={(e) => handleInputChange('communication_channel', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="">Select channel</option>
                    {COMMUNICATION_CHANNELS.map((channel) => (
                      <option key={channel} value={channel}>
                        {channel}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Reporting Frequency
                  </label>
                  <select
                    value={formData.reporting_frequency}
                    onChange={(e) => handleInputChange('reporting_frequency', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2"
                  >
                    <option value="">Select frequency</option>
                    {REPORTING_FREQUENCIES.map((freq) => (
                      <option key={freq} value={freq}>
                        {freq}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Kickoff Meeting Date
                </label>
                <DatePicker
                  value={formData.kickoff_meeting_date}
                  onChange={(date) => handleInputChange('kickoff_meeting_date', date)}
                  label=""
                />
              </div>

              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  The "Marketing Mojito" Squad (Team Assignment)
                </label>
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Account Manager
                    </label>
                    <select
                      value={formData.account_manager_id}
                      onChange={(e) => handleInputChange('account_manager_id', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      disabled={loadingUsers}
                    >
                      <option value="">Select user</option>
                      {users.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.full_name} ({user.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Content Writer
                    </label>
                    <select
                      value={formData.content_writer_id}
                      onChange={(e) => handleInputChange('content_writer_id', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      disabled={loadingUsers}
                    >
                      <option value="">Select user</option>
                      {users.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.full_name} ({user.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Designer
                    </label>
                    <select
                      value={formData.designer_id}
                      onChange={(e) => handleInputChange('designer_id', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      disabled={loadingUsers}
                    >
                      <option value="">Select user</option>
                      {users.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.full_name} ({user.email})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs font-medium text-slate-600">
                      Performance Marketer
                    </label>
                    <select
                      value={formData.performance_marketer_id}
                      onChange={(e) => handleInputChange('performance_marketer_id', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      disabled={loadingUsers}
                    >
                      <option value="">Select user</option>
                      {users.map((user) => (
                        <option key={user.id} value={user.id}>
                          {user.full_name} ({user.email})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className="sticky bottom-0 flex justify-between border-t border-slate-200 bg-white px-6 py-4">
          <button
            onClick={currentStep === 1 ? onClose : handlePrevious}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            disabled={submitting}
          >
            {currentStep === 1 ? 'Cancel' : <><ChevronLeft className="mr-1 inline h-4 w-4" /> Previous</>}
          </button>

          <div className="flex gap-3">
            {currentStep < 4 ? (
              <button
                onClick={handleNext}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Next <ChevronRight className="ml-1 inline h-4 w-4" />
              </button>
            ) : (
              <button
                onClick={handleSubmit}
                disabled={submitting}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {submitting ? 'Saving...' : mode === 'edit' ? 'Save Changes' : 'Create Client'}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
