import { useState, useEffect, useCallback } from 'react';
import { Receipt, CheckCircle2, XCircle, Clock, FileText } from 'lucide-react';
import { useAuth } from '../context/AuthProvider';
import toast from 'react-hot-toast';
import { API_URL } from '../lib/api';
import { formatDate } from '../lib/dateFormat';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/Skeleton';
import ConfirmDialog from '../components/ConfirmDialog';

type Expense = {
  id: string;
  user_id: string;
  expense_date: string;
  category: string;
  amount: number;
  description: string;
  proof_url: string;
  billable: boolean;
  client_id: string | null;
  status?: string;
  level1_status: string;
  level1_rejection_reason?: string | null;
  created_at: string;
  profiles?: {
    id: string;
    full_name: string | null;
    email: string | null;
    reporting_manager_id: string | null;
  };
  clients?: {
    id: string;
    company_name: string;
  } | null;
};

export default function ExpenseApprovalPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [approvingId, setApprovingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>(''); // Empty = all statuses
  const [rejectDialog, setRejectDialog] = useState<{ show: boolean; expenseId: string | null; reason: string }>({
    show: false,
    expenseId: null,
    reason: '',
  });

  const isManager = profile?.role === 'manager';
  const isAdmin = profile?.role === 'admin';

  const loadExpenses = useCallback(async () => {
    if (!token || (!isManager && !isAdmin)) return;
    setLoading(true);
    try {
      // Use main expenses endpoint - fetch all expenses regardless of status
      const res = await fetch(`${API_URL}/expenses`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        // Filter by level1_status on frontend if filter is set
        let filteredData = data || [];
        if (statusFilter) {
          filteredData = filteredData.filter((expense: Expense) => expense.level1_status === statusFilter);
        }
        setExpenses(filteredData);
      } else {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Failed to load expenses: ${res.status} ${res.statusText}`);
      }
    } catch (error) {
      console.error('Error loading expenses:', error);
      toast.error('Failed to load expenses');
    } finally {
      setLoading(false);
    }
  }, [token, isManager, isAdmin, API_URL, statusFilter]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const handleApprove = async (expenseId: string) => {
    setApprovingId(expenseId);
    try {
      const res = await fetch(`${API_URL}/expenses/${expenseId}/level1-approval`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'approve' }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to approve expense');
      }

      toast.success('Expense approved');
      await loadExpenses();
    } catch (error: any) {
      console.error('Approve error:', error);
      toast.error(error.message || 'Failed to approve expense');
    } finally {
      setApprovingId(null);
    }
  };

  const handleReject = async (expenseId: string, reason: string) => {
    setApprovingId(expenseId);
    try {
      const res = await fetch(`${API_URL}/expenses/${expenseId}/level1-approval`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ action: 'reject', rejection_reason: reason }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to reject expense');
      }

      toast.success('Expense rejected');
      setRejectDialog({ show: false, expenseId: null, reason: '' });
      await loadExpenses();
    } catch (error: any) {
      console.error('Reject error:', error);
      toast.error(error.message || 'Failed to reject expense');
    } finally {
      setApprovingId(null);
    }
  };

  if (!isManager && !isAdmin) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Expense Approval</h1>
          <p className="mt-1 text-sm text-slate-600">Access denied</p>
        </div>
        <div className="rounded-2xl bg-white p-12 text-center shadow-sm ring-1 ring-slate-100">
          <XCircle className="mx-auto h-12 w-12 text-slate-400" />
          <p className="mt-4 text-sm text-slate-600">
            Only managers and admins can approve expenses.
          </p>
        </div>
      </div>
    );
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'approved':
        return (
          <span className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Approved
          </span>
        );
      case 'rejected':
        return (
          <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-medium text-red-700">
            <XCircle className="mr-1 h-3 w-3" />
            Rejected
          </span>
        );
      case 'pending':
      default:
        return (
          <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
            <Clock className="mr-1 h-3 w-3" />
            Pending
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Status Filter */}
      <div className="flex items-center justify-between">
        <div></div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
        >
          <option value="">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="approved">Approved</option>
          <option value="rejected">Rejected</option>
        </select>
      </div>

      {/* Content */}
      {loading ? (
        <TableSkeleton rows={5} cols={9} />
      ) : expenses.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No expenses found"
          description={statusFilter ? `No expenses with status "${statusFilter}" found.` : "You don't have any expense claims."}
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
                    Employee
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
                  <tr key={expense.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm text-slate-900">
                      {formatDate(expense.expense_date)}
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-900">
                      {expense.profiles?.full_name || expense.profiles?.email || 'Unknown'}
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
                        <span className="inline-flex items-center gap-1 text-green-700">
                          <CheckCircle2 className="h-3 w-3" />
                          {expense.clients.company_name}
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      {getStatusBadge(expense.level1_status || 'pending')}
                    </td>
                    <td className="px-4 py-3">
                      <a
                        href={expense.proof_url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-brand-600 hover:text-brand-700 text-sm font-medium inline-flex items-center gap-1"
                      >
                        <FileText className="h-4 w-4" />
                        View
                      </a>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2">
                        {expense.level1_status === 'pending' ? (
                          <>
                            <button
                              onClick={() => handleApprove(expense.id)}
                              disabled={approvingId === expense.id}
                              className="flex items-center gap-1 rounded-lg bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700 hover:bg-green-100 disabled:opacity-60"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Approve
                            </button>
                            <button
                              onClick={() => setRejectDialog({ show: true, expenseId: expense.id, reason: '' })}
                              disabled={approvingId === expense.id}
                              className="flex items-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-100 disabled:opacity-60"
                            >
                              <XCircle className="h-3 w-3" />
                              Reject
                            </button>
                          </>
                        ) : expense.level1_status === 'rejected' && expense.level1_rejection_reason ? (
                          <span className="text-xs text-red-600 italic" title={expense.level1_rejection_reason}>
                            {expense.level1_rejection_reason.length > 50 
                              ? expense.level1_rejection_reason.substring(0, 50) + '...'
                              : expense.level1_rejection_reason}
                          </span>
                        ) : (
                          <span className="text-xs text-slate-400">—</span>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Reject Dialog */}
      {rejectDialog.show && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
            <h3 className="mb-4 text-lg font-semibold text-slate-900">Reject Expense</h3>
            <p className="mb-4 text-sm text-slate-600">
              Please provide a reason for rejecting this expense claim.
            </p>
            <textarea
              value={rejectDialog.reason}
              onChange={(e) => setRejectDialog({ ...rejectDialog, reason: e.target.value })}
              placeholder="Enter rejection reason..."
              className="mb-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              rows={4}
              required
            />
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={() => setRejectDialog({ show: false, expenseId: null, reason: '' })}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (!rejectDialog.reason.trim()) {
                    toast.error('Please enter a rejection reason');
                    return;
                  }
                  if (rejectDialog.expenseId) {
                    handleReject(rejectDialog.expenseId, rejectDialog.reason);
                  }
                }}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700"
              >
                Reject
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

