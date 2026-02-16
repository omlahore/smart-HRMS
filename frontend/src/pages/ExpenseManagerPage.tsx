import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { Receipt, Upload, X, CheckCircle2, XCircle, Clock, DollarSign, FileText, Edit2 } from 'lucide-react';
import { useAuth } from '../context/AuthProvider';
import toast from 'react-hot-toast';
import { API_URL } from '../lib/api';
import { uploadFile } from '../lib/storage';
import DatePicker from '../components/DatePicker';
import { formatDate } from '../lib/dateFormat';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/Skeleton';

type Expense = {
  id: string;
  user_id: string;
  expense_date: string;
  category: 'Travel' | 'Food' | 'Software' | 'Stationary' | 'Other';
  amount: number;
  description: string;
  proof_url: string;
  billable: boolean;
  client_id: string | null;
  status: 'pending_approval' | 'approved' | 'rejected';
  level1_status?: 'pending' | 'approved' | 'rejected';
  level2_status?: 'pending' | 'queued' | 'paid';
  reviewed_by: string | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  level1_rejection_reason?: string | null;
  created_at: string;
  profiles?: {
    id: string;
    full_name: string | null;
    email: string | null;
  };
  clients?: {
    id: string;
    company_name: string;
  } | null;
  reviewers?: {
    id: string;
    full_name: string | null;
    email: string | null;
  } | null;
};

const CATEGORIES = ['Travel', 'Food', 'Software', 'Stationary', 'Other'] as const;

export default function ExpenseManagerPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [clients, setClients] = useState<Array<{ id: string; company_name: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [uploadingProof, setUploadingProof] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [formVisible, setFormVisible] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    expense_date: '',
    category: '' as '' | typeof CATEGORIES[number],
    amount: '',
    description: '',
    proof_file: null as File | null,
    proof_url: '',
    billable: false,
    client_id: '',
  });

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isDragging, setIsDragging] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const isStaff = ['admin', 'hr', 'manager'].includes(profile?.role || '');

  const loadExpenses = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/expenses`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setExpenses(data || []);
      }
    } catch (error) {
      console.error('Error loading expenses:', error);
      toast.error('Failed to load expenses');
    } finally {
      setLoading(false);
    }
  }, [token, API_URL]);

  const loadClients = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/clients`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setClients(Array.isArray(data) ? data.map((c: any) => ({ id: c.id, company_name: c.company_name })) : []);
      }
    } catch (error) {
      console.error('Error loading clients:', error);
    }
  }, [token, API_URL]);

  useEffect(() => {
    loadExpenses();
    loadClients();
  }, [loadExpenses, loadClients]);

  // Handle form animation when showForm changes
  useEffect(() => {
    if (showForm) {
      // Small delay to ensure DOM is ready, then trigger animation
      const timer = setTimeout(() => setFormVisible(true), 10);
      return () => clearTimeout(timer);
    } else {
      setFormVisible(false);
    }
  }, [showForm]);

  const handleFileUpload = async (file: File) => {
    // Validate file size (max 10MB)
    if (file.size > 10 * 1024 * 1024) {
      toast.error('File size must be less than 10MB');
      return;
    }

    // Validate file type
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'];
    if (!validTypes.includes(file.type)) {
      toast.error('Please upload an image (JPEG, PNG, GIF, WebP) or PDF file');
      return;
    }

    setUploadingProof(true);
    try {
      const safeName = file.name.replace(/[^a-zA-Z0-9.]/g, '_');
      const path = `${Date.now()}_${safeName}`;

      const { url } = await uploadFile('expenses', path, file, token);

      setFormData({ ...formData, proof_file: file, proof_url: url });
      toast.success('Proof uploaded successfully');
    } catch (error: any) {
      console.error('Upload error:', error);
      toast.error(error.message || 'Failed to upload proof');
    } finally {
      setUploadingProof(false);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await handleFileUpload(file);
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!uploadingProof) {
      setIsDragging(true);
    }
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);

    if (uploadingProof || formData.proof_url) return;

    const file = e.dataTransfer.files?.[0];
    if (file) {
      await handleFileUpload(file);
    }
  };

  const removeProof = () => {
    setFormData({ ...formData, proof_file: null, proof_url: '' });
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const validateForm = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.expense_date) {
      newErrors.expense_date = 'Expense date is required';
    }
    if (!formData.category) {
      newErrors.category = 'Category is required';
    }
    if (!formData.amount || parseFloat(formData.amount) <= 0) {
      newErrors.amount = 'Amount must be greater than 0';
    }
    if (!formData.description.trim()) {
      newErrors.description = 'Description is required';
    }
    if (!formData.proof_url) {
      newErrors.proof = 'Proof file is required';
    }
    if (formData.billable && !formData.client_id) {
      newErrors.client_id = 'Client is required when expense is billable';
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!validateForm()) {
      toast.error('Please fix the errors in the form');
      return;
    }

    setSubmitting(true);
    try {
      const isEditing = !!editingExpenseId;
      const url = isEditing ? `${API_URL}/expenses/${editingExpenseId}` : `${API_URL}/expenses`;
      const method = isEditing ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          expense_date: formData.expense_date,
          category: formData.category,
          amount: parseFloat(formData.amount),
          description: formData.description.trim(),
          proof_url: formData.proof_url,
          billable: formData.billable,
          client_id: formData.billable ? formData.client_id : null,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Failed to ${isEditing ? 'update' : 'submit'} expense`);
      }

      toast.success(isEditing ? 'Expense updated successfully' : 'Expense claim submitted successfully');
      setShowForm(false);
      resetForm();
      await loadExpenses();
    } catch (error: any) {
      console.error('Submit error:', error);
      toast.error(error.message || 'Failed to submit expense');
    } finally {
      setSubmitting(false);
    }
  };

  const resetForm = () => {
    setFormData({
      expense_date: '',
      category: '',
      amount: '',
      description: '',
      proof_file: null,
      proof_url: '',
      billable: false,
      client_id: '',
    });
    setErrors({});
    setEditingExpenseId(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const openEditForm = (expense: Expense) => {
    setEditingExpenseId(expense.id);
    setFormData({
      expense_date: expense.expense_date,
      category: expense.category,
      amount: expense.amount.toString(),
      description: expense.description,
      proof_file: null,
      proof_url: expense.proof_url,
      billable: expense.billable,
      client_id: expense.client_id || '',
    });
    setErrors({});
    setShowForm(true);
  };

  // Calculate summary statistics
  const summaryStats = useMemo(() => {
    const now = new Date();
    const currentMonth = now.getMonth();
    const currentYear = now.getFullYear();

    let totalPending = 0;
    let totalReimbursed = 0;
    let totalRejected = 0;

    expenses.forEach((expense) => {
      const expenseDate = new Date(expense.expense_date);
      const isCurrentMonth = expenseDate.getMonth() === currentMonth && expenseDate.getFullYear() === currentYear;

      const level1Status = expense.level1_status || 'pending';
      const level2Status = expense.level2_status || 'pending';

      if (level1Status === 'rejected') {
        totalRejected += expense.amount;
      } else if (level1Status === 'pending') {
        totalPending += expense.amount;
      } else if (level1Status === 'approved' && level2Status === 'paid' && isCurrentMonth) {
        totalReimbursed += expense.amount;
      }
    });

    return {
      totalPending: totalPending.toFixed(2),
      totalReimbursed: totalReimbursed.toFixed(2),
      totalRejected: totalRejected.toFixed(2),
    };
  }, [expenses]);

  const getStatusBadge = (expense: Expense) => {
    const level1Status = expense.level1_status || 'pending';
    const level2Status = expense.level2_status || 'pending';

    // If Level 1 is rejected, show rejected
    if (level1Status === 'rejected') {
      return (
        <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
          <XCircle className="mr-1 h-3 w-3" />
          Rejected
        </span>
      );
    }

    // If Level 1 is approved, check Level 2 status
    if (level1Status === 'approved') {
      if (level2Status === 'paid') {
        return (
          <span className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Paid
          </span>
        );
      }
      if (level2Status === 'queued') {
        return (
          <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            <Clock className="mr-1 h-3 w-3" />
            Queued
          </span>
        );
      }
      return (
        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-700">
          <CheckCircle2 className="mr-1 h-3 w-3" />
          Approved - Pending Payout
        </span>
      );
    }

    // Level 1 pending
    return (
      <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
        <Clock className="mr-1 h-3 w-3" />
        Pending Approval
      </span>
    );
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Expense Manager</h1>
          <p className="mt-1 text-sm text-slate-600">
            Submit and track your expense claims
          </p>
        </div>
        <button
          onClick={() => {
            if (!showForm) {
              setShowForm(true);
            } else {
              setFormVisible(false);
              // Wait for animation to complete before hiding
              setTimeout(() => setShowForm(false), 300);
            }
          }}
          className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
        >
          <Receipt className="h-4 w-4" />
          {showForm ? 'Cancel' : 'Claim Expense'}
        </button>
      </div>

      {/* Claim Form */}
      {showForm && (
        <div
          className={`rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100 transition-all duration-300 ease-out ${formVisible
              ? 'opacity-100 translate-y-0'
              : 'opacity-0 -translate-y-4'
            }`}
        >
          <h2 className="mb-4 text-lg font-semibold text-slate-900">{editingExpenseId ? 'Edit Expense' : 'Claim Expense'}</h2>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <DatePicker
                  value={formData.expense_date}
                  onChange={(date) => {
                    setFormData({ ...formData, expense_date: date });
                    setErrors({ ...errors, expense_date: '' });
                  }}
                  label="Expense Date *"
                  max={new Date().toISOString().split('T')[0]}
                  className={errors.expense_date ? 'ring-2 ring-red-200' : ''}
                />
                {errors.expense_date && (
                  <p className="mt-1 text-xs text-red-500">{errors.expense_date}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Category *
                </label>
                <select
                  value={formData.category}
                  onChange={(e) => {
                    setFormData({ ...formData, category: e.target.value as typeof formData.category });
                    setErrors({ ...errors, category: '' });
                  }}
                  className={`w-full rounded-lg border px-3 py-2 text-sm ${errors.category ? 'border-red-500 ring-2 ring-red-200' : 'border-slate-300'
                    } focus:border-brand-400 focus:ring-2 focus:ring-brand-100`}
                >
                  <option value="">Select Category</option>
                  {CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                {errors.category && (
                  <p className="mt-1 text-xs text-red-500">{errors.category}</p>
                )}
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Amount (₹) *
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  value={formData.amount}
                  onChange={(e) => {
                    setFormData({ ...formData, amount: e.target.value });
                    setErrors({ ...errors, amount: '' });
                  }}
                  className={`w-full rounded-lg border px-3 py-2 text-sm ${errors.amount ? 'border-red-500 ring-2 ring-red-200' : 'border-slate-300'
                    } focus:border-brand-400 focus:ring-2 focus:ring-brand-100`}
                  placeholder="0.00"
                />
                {errors.amount && (
                  <p className="mt-1 text-xs text-red-500">{errors.amount}</p>
                )}
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  Description *
                </label>
                <input
                  type="text"
                  value={formData.description}
                  onChange={(e) => {
                    setFormData({ ...formData, description: e.target.value });
                    setErrors({ ...errors, description: '' });
                  }}
                  className={`w-full rounded-lg border px-3 py-2 text-sm ${errors.description ? 'border-red-500 ring-2 ring-red-200' : 'border-slate-300'
                    } focus:border-brand-400 focus:ring-2 focus:ring-brand-100`}
                  placeholder="Brief description of the expense"
                />
                {errors.description && (
                  <p className="mt-1 text-xs text-red-500">{errors.description}</p>
                )}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">
                Proof (Receipt/Invoice) *
              </label>
              {!formData.proof_url ? (
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  className={`relative rounded-lg border-2 border-dashed transition-colors ${isDragging
                      ? 'border-brand-500 bg-brand-50'
                      : 'border-slate-300 bg-slate-50 hover:border-slate-400'
                    } ${uploadingProof ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'}`}
                >
                  <div className="flex flex-col items-center justify-center p-8 text-center">
                    <Upload className={`h-10 w-10 mb-3 ${isDragging ? 'text-brand-600' : 'text-slate-400'}`} />
                    <div className="text-sm font-medium text-slate-700 mb-1">
                      {uploadingProof ? (
                        'Uploading...'
                      ) : isDragging ? (
                        'Drop file here'
                      ) : (
                        <>
                          Drag and drop a file here, or{' '}
                          <label className="text-brand-600 hover:text-brand-700 cursor-pointer underline">
                            browse
                            <input
                              ref={fileInputRef}
                              type="file"
                              accept="image/*,.pdf"
                              onChange={handleFileChange}
                              className="hidden"
                              disabled={uploadingProof}
                            />
                          </label>
                        </>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Supports images (JPEG, PNG, GIF, WebP) and PDF • Max 10MB
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <FileText className="h-4 w-4 text-slate-600" />
                  <span className="flex-1 text-sm text-slate-700">
                    {formData.proof_file?.name || 'Proof uploaded'}
                  </span>
                  <button
                    type="button"
                    onClick={removeProof}
                    className="rounded p-1 text-slate-400 hover:bg-slate-200 hover:text-slate-600"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              )}
              {errors.proof && (
                <p className="mt-1 text-xs text-red-500">{errors.proof}</p>
              )}
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
              <label className="flex cursor-pointer items-center gap-3">
                <input
                  type="checkbox"
                  checked={formData.billable}
                  onChange={(e) => {
                    setFormData({
                      ...formData,
                      billable: e.target.checked,
                      client_id: e.target.checked ? formData.client_id : '',
                    });
                    setErrors({ ...errors, client_id: '' });
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-200"
                />
                <span className="text-sm font-medium text-slate-700">
                  Is this Billable?
                </span>
              </label>
              {formData.billable && (
                <div className="mt-3">
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    Select Client *
                  </label>
                  <select
                    value={formData.client_id}
                    onChange={(e) => {
                      setFormData({ ...formData, client_id: e.target.value });
                      setErrors({ ...errors, client_id: '' });
                    }}
                    className={`w-full rounded-lg border px-3 py-2 text-sm ${errors.client_id ? 'border-red-500 ring-2 ring-red-200' : 'border-slate-300'
                      } focus:border-brand-400 focus:ring-2 focus:ring-brand-100`}
                  >
                    <option value="">Select Client</option>
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.company_name}
                      </option>
                    ))}
                  </select>
                  {errors.client_id && (
                    <p className="mt-1 text-xs text-red-500">{errors.client_id}</p>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-3 pt-4">
              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  resetForm();
                }}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting || uploadingProof}
                className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700 disabled:opacity-60"
              >
                {submitting ? 'Submitting...' : (editingExpenseId ? 'Update Expense' : 'Submit Expense')}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Summary Cards */}
      {!loading && expenses.length > 0 && (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {/* Total Pending Card */}
          <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-slate-100 p-2.5">
                  <Clock className="h-5 w-5 text-slate-600" />
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-600">Total Pending</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">₹{summaryStats.totalPending}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Reimbursed (Month) Card */}
          <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-green-100 p-2.5">
                  <CheckCircle2 className="h-5 w-5 text-green-600" />
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-600">Reimbursed (Month)</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">₹{summaryStats.totalReimbursed}</div>
                </div>
              </div>
            </div>
          </div>

          {/* Rejected Card */}
          <div className="rounded-xl bg-white p-5 shadow-sm ring-1 ring-slate-100">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-red-100 p-2.5">
                  <XCircle className="h-5 w-5 text-red-600" />
                </div>
                <div>
                  <div className="text-sm font-medium text-slate-600">Rejected</div>
                  <div className="mt-1 text-2xl font-bold text-slate-900">₹{summaryStats.totalRejected}</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Expenses List */}
      {loading ? (
        <TableSkeleton rows={5} cols={6} />
      ) : expenses.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No expense claims"
          description={showForm ? 'Fill out the form above to submit your first expense claim.' : 'You haven\'t submitted any expense claims yet.'}
        />
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-100 bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Date
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Category
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Amount
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Description
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Client
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Proof
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {expenses.map((expense) => (
                  <React.Fragment key={expense.id}>
                    <tr className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm text-slate-900">
                        {formatDate(expense.expense_date)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {expense.category}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-slate-900">
                        ₹{expense.amount.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {expense.description}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {expense.billable && expense.clients ? (
                          <span className="inline-flex items-center gap-1">
                            <DollarSign className="h-3 w-3 text-green-600" />
                            {expense.clients.company_name}
                          </span>
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>
                      <td className="px-4 py-3">
                        {getStatusBadge(expense)}
                      </td>
                      <td className="px-4 py-3">
                        <a
                          href={expense.proof_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-brand-600 hover:text-brand-700 text-sm font-medium"
                        >
                          View
                        </a>
                      </td>
                      <td className="px-4 py-3">
                        {expense.level1_status === 'pending' && (
                          <button
                            onClick={() => openEditForm(expense)}
                            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-200 transition-colors"
                          >
                            <Edit2 className="h-3 w-3" />
                            Edit
                          </button>
                        )}
                      </td>
                    </tr>
                    {expense.level1_status === 'rejected' && expense.level1_rejection_reason && (
                      <tr className="bg-red-50">
                        <td colSpan={8} className="px-4 py-3">
                          <div className="flex items-start gap-2">
                            <XCircle className="h-4 w-4 text-red-600 mt-0.5 flex-shrink-0" />
                            <div className="flex-1">
                              <div className="text-xs font-semibold text-red-900 mb-1">Rejection Reason:</div>
                              <div className="text-sm text-red-800">{expense.level1_rejection_reason}</div>
                            </div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

