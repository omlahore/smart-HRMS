import { useEffect, useState, useMemo, useCallback } from 'react';
import { Download, DollarSign, AlertCircle, CheckCircle2, XCircle, CheckCircle, FileX, Receipt } from 'lucide-react';
import { useAuth } from '../context/AuthProvider';
import toast from 'react-hot-toast';
import { TableSkeleton } from '../components/Skeleton';
import EmptyState from '../components/EmptyState';
import { API_URL } from '../lib/api';
import DatePicker from '../components/DatePicker';
import { formatDate } from '../lib/dateFormat';
import ConfirmDialog from '../components/ConfirmDialog';

type BillableEntry = {
  id: string;
  user_id: string;
  clock_in?: string;
  clock_out?: string;
  expense_date?: string; // For expenses
  total_hours?: number | null;
  amount?: number; // For expenses
  billable: boolean;
  extra?: boolean;
  extra_billing_reason?: string | null;
  billing_status?: string | null;
  waive_note?: string | null;
  project_id?: string | null;
  task_id?: string | null;
  notes?: string | null;
  plan_today?: string | null;
  description?: string; // For expenses
  category?: string; // For expenses
  type?: 'expense' | 'time_entry'; // Distinguish between expenses and time entries
  created_at: string;
  projects?: {
    id: string;
    name: string;
    color: string | null;
    client_id: string | null;
    clients?: {
      id: string;
      company_name: string;
    } | null;
  } | null;
  clients?: { // For expenses
    id: string;
    company_name: string;
  } | null;
  tasks?: {
    id: string;
    title: string;
  } | null;
  profiles?: {
    id: string;
    full_name: string | null;
    email: string | null;
  } | null;
};

export default function BillablesPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';

  const [entries, setEntries] = useState<BillableEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [clients, setClients] = useState<Array<{ id: string; company_name: string }>>([]);
  const [projects, setProjects] = useState<Array<{ id: string; name: string; client_id: string | null }>>([]);
  const [employees, setEmployees] = useState<Array<{ id: string; full_name: string | null; email: string | null }>>([]);
  const [filters, setFilters] = useState({
    client_id: '',
    project_id: '',
    start_date: '',
    end_date: '',
    month: '',
    year: '',
    user_id: '',
    extra_only: false,
  });

  // Waive modal state
  const [waiveModal, setWaiveModal] = useState<{ show: boolean; entryId: string | null; note: string }>({
    show: false,
    entryId: null,
    note: '',
  });

  // Reject confirmation dialog state
  const [rejectDialog, setRejectDialog] = useState<{ show: boolean; entryId: string | null }>({
    show: false,
    entryId: null,
  });

  const isFounder = profile?.email?.toLowerCase().includes('founder') || profile?.role === 'admin';
  const isAccounts = profile?.department?.toLowerCase().includes('account') || false;
  const isManager = ['admin', 'hr', 'manager'].includes(profile?.role || '');

  const hasAccess = isFounder || isAccounts || isManager;

  const loadEntries = useCallback(async () => {
    const params = new URLSearchParams();
    if (filters.client_id) params.append('client_id', filters.client_id);
    if (filters.project_id) params.append('project_id', filters.project_id);
    if (filters.start_date) params.append('start_date', filters.start_date);
    if (filters.end_date) params.append('end_date', filters.end_date);
    // Combine month and year if both are selected
    if (filters.month && filters.year) {
      const monthValue = `${filters.year}-${String(filters.month).padStart(2, '0')}`;
      params.append('month', monthValue);
    }
    if (filters.user_id) params.append('user_id', filters.user_id);
    if (filters.extra_only) params.append('extra_only', 'true');

    const res = await fetch(`${API_URL}/billables?${params.toString()}`, {
      headers: { Authorization: `Bearer ${token}` },
    });

    if (!res.ok) {
      throw new Error('Failed to load billable entries');
    }

    const data = await res.json();
    setEntries(data || []);
  }, [API_URL, filters.client_id, filters.end_date, filters.extra_only, filters.project_id, filters.start_date, filters.month, filters.year, filters.user_id, token]);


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

  const loadProjects = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/projects`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setProjects(Array.isArray(data) ? data.map((p: any) => ({ id: p.id, name: p.name, client_id: p.client_id })) : []);
      }
    } catch (error) {
      console.error('Error loading projects:', error);
    }
  }, [token, API_URL]);

  const loadEmployees = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/people?active=true&limit=1000`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setEmployees(Array.isArray(data) ? data.map((e: any) => ({
          id: e.id,
          full_name: e.full_name,
          email: e.email
        })) : []);
      }
    } catch (error) {
      console.error('Error loading employees:', error);
    }
  }, [token, API_URL]);

  const loadData = useCallback(async () => {
    if (!token || !hasAccess) return;
    setLoading(true);
    try {
      await loadEntries();
    } catch (error) {
      console.error('Error loading billables:', error);
      toast.error('Failed to load billables data');
    } finally {
      setLoading(false);
    }
  }, [hasAccess, loadEntries, token]);

  useEffect(() => {
    if (!hasAccess) {
      toast.error('Access denied. Only founders, accounts team, and managers can view billables.');
      return;
    }
    loadData();
  }, [hasAccess, loadData]);

  useEffect(() => {
    if (token && hasAccess) {
      loadClients();
      loadProjects();
      loadEmployees();
    }
  }, [token, hasAccess, loadClients, loadProjects, loadEmployees]);

  async function handleExport() {
    try {
      const params = new URLSearchParams();
      if (filters.client_id) params.append('client_id', filters.client_id);
      if (filters.project_id) params.append('project_id', filters.project_id);
      if (filters.start_date) params.append('start_date', filters.start_date);
      if (filters.end_date) params.append('end_date', filters.end_date);
      if (filters.month && filters.year) {
        const monthValue = `${filters.year}-${String(filters.month).padStart(2, '0')}`;
        params.append('month', monthValue);
      }
      if (filters.user_id) params.append('user_id', filters.user_id);

      const res = await fetch(`${API_URL}/billables/export?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        throw new Error('Failed to export');
      }

      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `billables-${new Date().toISOString().split('T')[0]}.csv`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.URL.revokeObjectURL(url);

      toast.success('Report exported successfully');
    } catch (error: any) {
      toast.error(error?.message || 'Failed to export report');
    }
  }

  async function updateBillingStatus(entryId: string, action: 'confirm' | 'waive' | 'reject', note?: string) {
    try {
      const res = await fetch(`${API_URL}/billables/${entryId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          action,
          waive_note: note,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to update status');
      }

      toast.success(`Entry ${action === 'confirm' ? 'approved' : action === 'waive' ? 'waived' : 'rejected'}`);
      await loadData();
      setWaiveModal({ show: false, entryId: null, note: '' });
    } catch (error: any) {
      toast.error(error?.message || 'Failed to update status');
    }
  }

  async function toggleBillableStatus(entryId: string, currentBillable: boolean, currentExtra: boolean) {
    try {
      const res = await fetch(`${API_URL}/billables/${entryId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          billable: !currentBillable,
          extra: currentExtra,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to update status');
      }

      toast.success('Status updated');
      await loadData();
    } catch (error: any) {
      toast.error(error?.message || 'Failed to update status');
    }
  }

  async function toggleExtraStatus(entryId: string, currentBillable: boolean, currentExtra: boolean) {
    try {
      const res = await fetch(`${API_URL}/billables/${entryId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          billable: currentBillable,
          extra: !currentExtra,
        }),
      });

      if (!res.ok) {
        throw new Error('Failed to update status');
      }

      toast.success('Status updated');
      await loadData();
    } catch (error: any) {
      toast.error(error?.message || 'Failed to update status');
    }
  }

  const totalHours = useMemo(() => {
    return entries.reduce((sum, e) => {
      if (e.type === 'expense') return sum;
      const hours = e.total_hours || (e.clock_out && e.clock_in
        ? (new Date(e.clock_out).getTime() - new Date(e.clock_in).getTime()) / (1000 * 60 * 60)
        : 0);
      return sum + hours;
    }, 0);
  }, [entries]);

  const totalExpenseAmount = useMemo(() => {
    return entries.reduce((sum, e) => {
      if (e.type === 'expense') {
        return sum + (e.amount || 0);
      }
      return sum;
    }, 0);
  }, [entries]);

  if (!hasAccess) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Billables</h1>
          <p className="mt-1 text-sm text-slate-600">Access denied</p>
        </div>
        <div className="rounded-2xl bg-white p-12 text-center shadow-sm ring-1 ring-slate-100">
          <AlertCircle className="mx-auto h-12 w-12 text-slate-400" />
          <p className="mt-4 text-sm text-slate-600">
            Only founders, accounts team, and managers can view billables.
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
          <h1 className="text-2xl font-bold text-slate-900">Billables</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track billable time and extra billables by client and project
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={handleExport}
            className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
        <div className="space-y-4">
          {/* First Row */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Client</label>
              <select
                value={filters.client_id}
                onChange={(e) => {
                  setFilters({ ...filters, client_id: e.target.value, project_id: '' });
                }}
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
              <label className="mb-1 block text-sm font-medium text-slate-700">Project</label>
              <select
                value={filters.project_id}
                onChange={(e) => setFilters({ ...filters, project_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              >
                <option value="">All Projects</option>
                {projects
                  .filter((p) => !filters.client_id || p.client_id === filters.client_id)
                  .map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Month</label>
              <select
                value={filters.month}
                onChange={(e) => {
                  setFilters({
                    ...filters,
                    month: e.target.value,
                    start_date: e.target.value ? '' : filters.start_date,
                    end_date: e.target.value ? '' : filters.end_date,
                  });
                }}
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
                onChange={(e) => {
                  setFilters({
                    ...filters,
                    year: e.target.value,
                    start_date: e.target.value ? '' : filters.start_date,
                    end_date: e.target.value ? '' : filters.end_date,
                  });
                }}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              >
                <option value="">All Years</option>
                {(() => {
                  const years = [];
                  const currentYear = new Date().getFullYear();
                  // Generate last 5 years
                  for (let i = 0; i < 5; i++) {
                    const year = currentYear - i;
                    years.push(year);
                  }
                  return years.map((year) => (
                    <option key={year} value={year}>
                      {year}
                    </option>
                  ));
                })()}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">Employee</label>
              <select
                value={filters.user_id}
                onChange={(e) => setFilters({ ...filters, user_id: e.target.value })}
                className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              >
                <option value="">All Employees</option>
                {employees.map((emp) => (
                  <option key={emp.id} value={emp.id}>
                    {emp.full_name || emp.email || 'Unknown'}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Second Row */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            <div>
              <DatePicker
                value={filters.start_date}
                onChange={(date: string) => {
                  setFilters({ ...filters, start_date: date, month: '', year: '' });
                }}
                label="Start Date"
              />
            </div>
            <div>
              <DatePicker
                value={filters.end_date}
                onChange={(date: string) => {
                  setFilters({ ...filters, end_date: date, month: '', year: '' });
                }}
                label="End Date"
              />
            </div>
            <div className="flex items-end">
              <button
                onClick={() => setFilters({
                  client_id: '',
                  project_id: '',
                  start_date: '',
                  end_date: '',
                  month: '',
                  year: '',
                  user_id: '',
                  extra_only: false,
                })}
                className="w-full rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Clear Filters
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Summary */}
      <div className="grid gap-4 md:grid-cols-4">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-brand-50">
              <DollarSign className="h-6 w-6 text-brand-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Hours</p>
              <p className="text-xl font-bold text-slate-900">{totalHours.toFixed(2)}</p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-50">
              <Receipt className="h-6 w-6 text-purple-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Expenses</p>
              <p className="text-xl font-bold text-slate-900">
                ₹{totalExpenseAmount.toFixed(2)}
              </p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50">
              <CheckCircle2 className="h-6 w-6 text-emerald-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Billable Entries</p>
              <p className="text-xl font-bold text-slate-900">
                {entries.length}
              </p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50">
              <AlertCircle className="h-6 w-6 text-amber-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Extra Billables</p>
              <p className="text-xl font-bold text-slate-900">
                {entries.filter(e => e.extra).length}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <TableSkeleton rows={10} cols={10} />
      ) : entries.length === 0 ? (
        <EmptyState
          icon={DollarSign}
          title="No billable entries"
          description="No billable time entries or expenses found for the selected filters."
        />
      ) : (
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-slate-100 bg-slate-50">
                <tr>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500 w-32">
                    Date
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Employee
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Client
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Project
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Task/Notes
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Hours
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Amount
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Reason
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Status
                  </th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {entries.map((entry) => {
                  const isExpense = entry.type === 'expense';
                  const hours = isExpense ? 0 : (entry.total_hours || (entry.clock_out && entry.clock_in
                    ? (new Date(entry.clock_out).getTime() - new Date(entry.clock_in).getTime()) / (1000 * 60 * 60)
                    : 0));
                  const status = entry.billing_status || 'pending';
                  const statusDisplay = status === 'approved_billed' ? 'Approved-Billed' :
                    status === 'waived' ? 'Waived' :
                      status === 'rejected' ? 'Rejected' : 'Pending';
                  const statusColor = status === 'approved_billed' ? 'text-green-700 bg-green-50' :
                    status === 'waived' ? 'text-amber-700 bg-amber-50' :
                      status === 'rejected' ? 'text-red-700 bg-red-50' :
                        'text-slate-700 bg-slate-50';
                  const taskNotes = isExpense
                    ? entry.description || '—'
                    : (entry.tasks?.title || entry.plan_today || entry.notes || '—');
                  const date = entry.clock_in || entry.expense_date || '';
                  const clientName = entry.projects?.clients?.company_name || entry.clients?.company_name || '—';

                  return (
                    <tr key={entry.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm text-slate-900 w-32 whitespace-nowrap">
                        {date ? formatDate(date) : '—'}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-900">
                        {entry.profiles?.full_name || entry.profiles?.email || 'Unknown'}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {clientName}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {entry.projects?.name || (isExpense ? <span className="text-xs text-slate-400">Expense</span> : '—')}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {taskNotes}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-slate-900">
                        {isExpense ? '—' : hours.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-sm font-medium text-slate-900">
                        {isExpense ? `₹${entry.amount?.toFixed(2) || '0.00'}` : '—'}
                      </td>
                      <td className="px-4 py-3 text-sm text-slate-600">
                        {entry.extra_billing_reason || '—'}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${statusColor}`}>
                          {statusDisplay}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {status === 'pending' && !isExpense ? (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => updateBillingStatus(entry.id, 'confirm')}
                              className="flex items-center gap-1 rounded-lg bg-green-50 px-2 py-1 text-xs font-medium text-green-700 hover:bg-green-100"
                              title="Confirm Billing"
                            >
                              <CheckCircle className="h-3 w-3" />
                              Confirm
                            </button>
                            <button
                              onClick={() => setWaiveModal({ show: true, entryId: entry.id, note: '' })}
                              className="flex items-center gap-1 rounded-lg bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700 hover:bg-amber-100"
                              title="Waive"
                            >
                              <FileX className="h-3 w-3" />
                              Waive
                            </button>
                            <button
                              onClick={() => setRejectDialog({ show: true, entryId: entry.id })}
                              className="flex items-center gap-1 rounded-lg bg-red-50 px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                              title="Reject"
                            >
                              <XCircle className="h-3 w-3" />
                              Reject
                            </button>
                          </div>
                        ) : isExpense ? (
                          <span className="text-xs text-slate-400">Expense</span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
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

      {/* Waive Modal */}
      {waiveModal.show && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
            <h3 className="mb-4 text-lg font-semibold text-slate-900">Waive Billing</h3>
            <p className="mb-4 text-sm text-slate-600">
              Please provide a reason for waiving this billing entry (e.g., "Waived for goodwill/relationship").
            </p>
            <textarea
              value={waiveModal.note}
              onChange={(e) => setWaiveModal({ ...waiveModal, note: e.target.value })}
              placeholder="Enter reason for waiving..."
              className="mb-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              rows={4}
              required
            />
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={() => setWaiveModal({ show: false, entryId: null, note: '' })}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (!waiveModal.note.trim()) {
                    toast.error('Please enter a reason for waiving');
                    return;
                  }
                  if (waiveModal.entryId) {
                    updateBillingStatus(waiveModal.entryId, 'waive', waiveModal.note);
                  }
                }}
                className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-medium text-white hover:bg-amber-700"
              >
                Waive
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Reject Confirmation Dialog */}
      <ConfirmDialog
        isOpen={rejectDialog.show}
        onClose={() => setRejectDialog({ show: false, entryId: null })}
        onConfirm={() => {
          if (rejectDialog.entryId) {
            updateBillingStatus(rejectDialog.entryId, 'reject');
            setRejectDialog({ show: false, entryId: null });
          }
        }}
        title="Reject Billing Entry"
        message="Are you sure you want to reject this billing entry? This will turn off billables for this entry and clear the billing reason."
        confirmText="Reject"
        cancelText="Cancel"
        confirmVariant="danger"
      />
    </div>
  );
}

