import { useEffect, useState, useMemo, useCallback } from 'react';
import { Download, Plus, Receipt, AlertCircle, CheckCircle, Clock, Search, Upload, X, DollarSign } from 'lucide-react';
import { useAuth } from '../context/AuthProvider';
import toast from 'react-hot-toast';
import { TableSkeleton } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import { API_URL } from '../lib/api';
import DatePicker from '../components/DatePicker';
import { formatDate } from '../lib/dateFormat';
import { uploadFile } from '../lib/storage';

type AdSpendEntry = {
  id: string;
  client_id: string;
  platform: string;
  base_amount: number;
  gst_amount: number;
  total_amount: number;
  spend_date: string;
  proof_url: string | null;
  notes: string | null;
  is_billable: boolean;
  billing_status: string;
  logged_by: string;
  created_at: string;
  clients?: {
    id: string;
    company_name: string;
    client_metadata?: {
      ad_payment_mode?: 'DIRECT' | 'AGENCY';
    };
  } | null;
  profiles?: {
    id: string;
    full_name: string | null;
    email: string | null;
  } | null;
};

type Client = {
  id: string;
  company_name: string;
  client_metadata?: {
    ad_payment_mode?: 'DIRECT' | 'AGENCY';
  };
};

const PLATFORMS = [
  { value: 'facebook', label: 'Facebook/Meta' },
  { value: 'google', label: 'Google Ads' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'instagram', label: 'Instagram' },
  { value: 'twitter', label: 'Twitter/X' },
  { value: 'other', label: 'Other' },
];

const GST_RATE = 0.18;

export default function AdSpendPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';

  const [entries, setEntries] = useState<AdSpendEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState<Client[]>([]);

  const [filters, setFilters] = useState({
    client_id: '',
    platform: '',
    month: '',
    year: new Date().getFullYear().toString(),
    status: '',
  });

  // Log Spend Modal
  const [showModal, setShowModal] = useState(false);
  const [modalLoading, setModalLoading] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [formData, setFormData] = useState({
    client_id: '',
    platform: 'facebook',
    base_amount: '',
    spend_date: new Date().toISOString().split('T')[0],
    proof_url: '',
    notes: '',
  });

  const isFounder = profile?.email?.toLowerCase().includes('founder') || profile?.role === 'admin';
  const isAccounts = profile?.department?.toLowerCase().includes('account') || false;
  const isManager = ['admin', 'hr', 'manager'].includes(profile?.role || '');
  const hasAccess = isFounder || isAccounts || isManager;

  // Get selected client's payment mode
  const selectedClient = useMemo(() => {
    return clients.find(c => c.id === formData.client_id);
  }, [clients, formData.client_id]);

  const selectedClientPaymentMode = selectedClient?.client_metadata?.ad_payment_mode || 'DIRECT';

  // Calculate GST preview
  const baseAmountNum = parseFloat(formData.base_amount) || 0;
  const gstPreview = selectedClientPaymentMode === 'AGENCY' ? baseAmountNum * GST_RATE : 0;
  const totalPreview = baseAmountNum + gstPreview;

  const loadEntries = useCallback(async () => {
    const params = new URLSearchParams();
    if (filters.client_id) params.append('client_id', filters.client_id);
    if (filters.platform) params.append('platform', filters.platform);
    if (filters.month && filters.year) {
      params.append('month', `${filters.year}-${String(filters.month).padStart(2, '0')}`);
    }
    if (filters.status) params.append('status', filters.status);

    const res = await fetch(`${API_URL}/ad-spend?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      throw new Error('Failed to load ad spend entries');
    }

    const data = await res.json();
    setEntries(data || []);
  }, [filters, token]);

  const loadClients = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/clients`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setClients(data || []);
      }
    } catch (error) {
      console.error('Error loading clients:', error);
    }
  }, [token]);

  const loadData = useCallback(async () => {
    if (!token || !hasAccess) return;
    setLoading(true);
    try {
      await loadEntries();
    } catch (error) {
      console.error('Error loading ad spend:', error);
      toast.error('Failed to load ad spend data');
    } finally {
      setLoading(false);
    }
  }, [hasAccess, loadEntries, token]);

  useEffect(() => {
    if (!hasAccess) {
      toast.error('Access denied. Only founders, accounts team, and managers can view Ad Spend.');
      return;
    }
    loadData();
  }, [hasAccess, loadData]);

  useEffect(() => {
    if (token && hasAccess) {
      loadClients();
    }
  }, [token, hasAccess, loadClients]);

  const handleFileUpload = async (file: File) => {
    const safeName = file.name.replace(/[^a-zA-Z0-9.]/g, '_');
    const path = `${Date.now()}_${safeName}`;

    try {
      setUploadingProof(true);
      const { url } = await uploadFile('ad-spend', path, file, token);
      setFormData(prev => ({ ...prev, proof_url: url }));
      toast.success('Screenshot uploaded');
    } catch (error: any) {
      console.error('Upload error:', error);
      toast.error(error.message || 'Upload failed');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleSubmitSpend = async () => {
    if (!formData.client_id) {
      toast.error('Please select a client');
      return;
    }
    if (!formData.base_amount || baseAmountNum <= 0) {
      toast.error('Please enter a valid amount');
      return;
    }
    if (!formData.spend_date) {
      toast.error('Please select a spend date');
      return;
    }
    if (selectedClientPaymentMode === 'AGENCY' && !formData.proof_url) {
      toast.error('Screenshot proof is required for Agency Pay clients');
      return;
    }

    setModalLoading(true);
    try {
      const res = await fetch(`${API_URL}/ad-spend`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          client_id: formData.client_id,
          platform: formData.platform,
          base_amount: baseAmountNum,
          spend_date: formData.spend_date,
          proof_url: formData.proof_url || null,
          notes: formData.notes || null,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        toast.error(data.error || 'Failed to log ad spend');
        return;
      }

      toast.success(data.message || 'Ad spend logged successfully');
      setShowModal(false);
      setFormData({
        client_id: '',
        platform: 'facebook',
        base_amount: '',
        spend_date: new Date().toISOString().split('T')[0],
        proof_url: '',
        notes: '',
      });
      await loadData();
    } catch (error: any) {
      toast.error(error.message || 'Failed to log ad spend');
    } finally {
      setModalLoading(false);
    }
  };

  const updateStatus = async (entryId: string, status: string) => {
    try {
      const res = await fetch(`${API_URL}/ad-spend/${entryId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to update status');
      }

      toast.success('Status updated');
      await loadData();
    } catch (error: any) {
      toast.error(error.message || 'Failed to update status');
    }
  };

  // Summary calculations
  const summary = useMemo(() => {
    const totals = entries.reduce(
      (acc, e) => ({
        base: acc.base + (e.base_amount || 0),
        gst: acc.gst + (e.gst_amount || 0),
        total: acc.total + (e.total_amount || 0),
        billable: acc.billable + (e.is_billable ? 1 : 0),
      }),
      { base: 0, gst: 0, total: 0, billable: 0 }
    );
    return totals;
  }, [entries]);

  if (!hasAccess) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ad Spend</h1>
          <p className="mt-1 text-sm text-slate-600">Access denied</p>
        </div>
        <div className="rounded-2xl bg-white p-12 text-center shadow-sm ring-1 ring-slate-100">
          <AlertCircle className="mx-auto h-12 w-12 text-slate-400" />
          <p className="mt-4 text-sm text-slate-600">
            Only founders, accounts team, and managers can view Ad Spend.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Ad Spend</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track digital media spends and reimbursements
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={() => setShowModal(true)}
            className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Log Spend
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Client</label>
            <select
              value={filters.client_id}
              onChange={(e) => setFilters({ ...filters, client_id: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            >
              <option value="">All Clients</option>
              {clients.map((client) => (
                <option key={client.id} value={client.id}>
                  {client.company_name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Platform</label>
            <select
              value={filters.platform}
              onChange={(e) => setFilters({ ...filters, platform: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            >
              <option value="">All Platforms</option>
              {PLATFORMS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Month</label>
            <select
              value={filters.month}
              onChange={(e) => setFilters({ ...filters, month: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            >
              <option value="">All Months</option>
              {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((month) => (
                <option key={month} value={month}>
                  {new Date(2000, month - 1, 1).toLocaleDateString('en-US', { month: 'long' })}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">Year</label>
            <select
              value={filters.year}
              onChange={(e) => setFilters({ ...filters, year: e.target.value })}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            >
              {[...Array(5)].map((_, i) => {
                const year = new Date().getFullYear() - i;
                return (
                  <option key={year} value={year}>
                    {year}
                  </option>
                );
              })}
            </select>
          </div>
          <div className="flex items-end">
            <button
              onClick={() => setFilters({ client_id: '', platform: '', month: '', year: new Date().getFullYear().toString(), status: '' })}
              className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Clear Filters
            </button>
          </div>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 md:grid-cols-4">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50">
              <DollarSign className="h-6 w-6 text-brand-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Base Spend</p>
              <p className="text-xl font-bold text-slate-900">₹{summary.base.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50">
              <Receipt className="h-6 w-6 text-amber-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">GST (18%)</p>
              <p className="text-xl font-bold text-slate-900">₹{summary.gst.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-blue-50 p-4 shadow-sm ring-1 ring-blue-200">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-100">
              <CheckCircle className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-blue-700">Total to Bill</p>
              <p className="text-xl font-bold text-blue-900">₹{summary.total.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50">
              <Clock className="h-6 w-6 text-emerald-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Entries</p>
              <p className="text-xl font-bold text-slate-900">{entries.length} ({summary.billable} billable)</p>
            </div>
          </div>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <TableSkeleton rows={10} cols={8} />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No ad spend entries"
          description="Start logging ad spend to track reimbursements."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-100 bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Date</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Client</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Platform</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Base Amount</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">GST</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">Total</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Type</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Status</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => {
                  const statusColors: Record<string, string> = {
                    pending: 'text-amber-700 bg-amber-50',
                    approved: 'text-green-700 bg-green-50',
                    invoiced: 'text-blue-700 bg-blue-50',
                  };
                  const statusColor = statusColors[entry.billing_status] || 'text-slate-700 bg-slate-50';
                  const platformLabel = PLATFORMS.find(p => p.value === entry.platform)?.label || entry.platform;

                  return (
                    <tr key={entry.id} className={`hover:bg-slate-50 ${entry.is_billable ? '' : 'opacity-60'}`}>
                      <td className="px-4 py-3 text-sm text-slate-900 whitespace-nowrap">
                        {formatDate(entry.spend_date)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-900">
                        {entry.clients?.company_name || '—'}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {platformLabel}
                      </td>
                      <td className="px-4 py-3 text-sm text-right font-medium text-slate-900">
                        ₹{entry.base_amount?.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3 text-sm text-right text-slate-600">
                        {entry.gst_amount > 0 ? `₹${entry.gst_amount?.toLocaleString('en-IN', { minimumFractionDigits: 2 })}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-sm text-right font-bold text-slate-900">
                        ₹{entry.total_amount?.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-4 py-3">
                        {entry.is_billable ? (
                          <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
                            Reimbursable
                          </span>
                        ) : (
                          <span className="inline-flex items-center rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium text-slate-600">
                            Record Only
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${statusColor}`}>
                          {entry.billing_status}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {entry.is_billable && entry.billing_status === 'pending' && (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => updateStatus(entry.id, 'approved')}
                              className="rounded-lg bg-green-50 px-2 py-1 text-xs font-medium text-green-700 hover:bg-green-100"
                            >
                              Approve
                            </button>
                          </div>
                        )}
                        {entry.is_billable && entry.billing_status === 'approved' && (
                          <button
                            onClick={() => updateStatus(entry.id, 'invoiced')}
                            className="rounded-lg bg-blue-50 px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-100"
                          >
                            Mark Invoiced
                          </button>
                        )}
                        {entry.proof_url && (
                          <a
                            href={entry.proof_url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-2 text-xs text-brand-600 hover:underline"
                          >
                            View Proof
                          </a>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Log Spend Modal */}
      {showModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
            <div className="mb-6 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Log Ad Spend</h3>
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-4">
              {/* Client */}
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Client <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.client_id}
                  onChange={(e) => setFormData({ ...formData, client_id: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  <option value="">Select client...</option>
                  {clients.map((client) => {
                    const mode = client.client_metadata?.ad_payment_mode || 'DIRECT';
                    return (
                      <option key={client.id} value={client.id}>
                        {client.company_name} ({mode === 'AGENCY' ? 'Agency Pay' : 'Direct Pay'})
                      </option>
                    );
                  })}
                </select>
              </div>

              {/* Payment Mode Warning */}
              {formData.client_id && selectedClientPaymentMode === 'DIRECT' && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3">
                  <div className="flex items-start gap-2">
                    <AlertCircle className="h-5 w-5 text-amber-600 flex-shrink-0 mt-0.5" />
                    <div className="text-sm text-amber-800">
                      <p className="font-medium">Direct Pay Client</p>
                      <p className="mt-1">This client pays ad platforms directly. Entry will be logged as "Record Only" (non-billable).</p>
                    </div>
                  </div>
                </div>
              )}

              {/* Platform */}
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Platform <span className="text-red-500">*</span>
                </label>
                <select
                  value={formData.platform}
                  onChange={(e) => setFormData({ ...formData, platform: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                >
                  {PLATFORMS.map((p) => (
                    <option key={p.value} value={p.value}>{p.label}</option>
                  ))}
                </select>
              </div>

              {/* Amount & Date */}
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Amount Spent <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500">₹</span>
                    <input
                      type="number"
                      value={formData.base_amount}
                      onChange={(e) => setFormData({ ...formData, base_amount: e.target.value })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 pl-8 text-sm"
                      placeholder="10000"
                      min="0"
                      step="0.01"
                    />
                  </div>
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Spend Date <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="date"
                    value={formData.spend_date}
                    onChange={(e) => setFormData({ ...formData, spend_date: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              {/* GST Preview (for Agency mode) */}
              {formData.client_id && selectedClientPaymentMode === 'AGENCY' && baseAmountNum > 0 && (
                <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
                  <p className="text-sm font-medium text-blue-900">Billing Preview</p>
                  <div className="mt-2 grid grid-cols-3 gap-2 text-sm">
                    <div>
                      <span className="text-blue-600">Base:</span>
                      <span className="ml-1 font-medium">₹{baseAmountNum.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div>
                      <span className="text-blue-600">GST (18%):</span>
                      <span className="ml-1 font-medium">₹{gstPreview.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div>
                      <span className="text-blue-600">Total:</span>
                      <span className="ml-1 font-bold">₹{totalPreview.toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </div>
                </div>
              )}

              {/* Screenshot Upload */}
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Screenshot Proof {selectedClientPaymentMode === 'AGENCY' && <span className="text-red-500">*</span>}
                </label>
                <div className="flex items-center gap-3">
                  {formData.proof_url ? (
                    <>
                      <a
                        href={formData.proof_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm text-brand-600 hover:underline"
                      >
                        View uploaded file
                      </a>
                      <button
                        onClick={() => setFormData({ ...formData, proof_url: '' })}
                        className="text-xs text-red-600 hover:underline"
                      >
                        Remove
                      </button>
                    </>
                  ) : (
                    <label className="inline-flex cursor-pointer items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                      <Upload className="h-4 w-4" />
                      {uploadingProof ? 'Uploading...' : 'Upload Screenshot'}
                      <input
                        type="file"
                        accept="image/*"
                        className="hidden"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) handleFileUpload(file);
                        }}
                      />
                    </label>
                  )}
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">Notes</label>
                <textarea
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  rows={2}
                  placeholder="Optional notes about this spend..."
                />
              </div>
            </div>

            {/* Actions */}
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={handleSubmitSpend}
                disabled={modalLoading}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {modalLoading ? 'Saving...' : 'Log Spend'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
