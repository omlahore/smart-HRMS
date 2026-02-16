import { useState, useEffect, useCallback } from 'react';
import { Receipt, CheckCircle2, Clock, FileText, DollarSign } from 'lucide-react';
import { useAuth } from '../context/AuthProvider';
import toast from 'react-hot-toast';
import { API_URL } from '../lib/api';
import { formatDate } from '../lib/dateFormat';
import EmptyState from '../components/EmptyState';
import { TableSkeleton } from '../components/Skeleton';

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
  level1_status: string;
  level1_reviewed_at: string | null;
  level2_status: string;
  level2_reviewed_at: string | null;
  payout_notes: string | null;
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
  level1_reviewers?: {
    id: string;
    full_name: string | null;
    email: string | null;
  } | null;
};

export default function ExpensePayoutQueuePage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);
  const [payoutModal, setPayoutModal] = useState<{ show: boolean; expenseId: string | null; status: 'queued' | 'paid' | null; notes: string }>({
    show: false,
    expenseId: null,
    status: null,
    notes: '',
  });

  const isFinance = profile?.role === 'admin' || profile?.role === 'hr';

  const loadExpenses = useCallback(async () => {
    if (!token || !isFinance) return;
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/expenses/payout-queue`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      // Check response status
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Failed to load payout queue: ${res.status} ${res.statusText}`);
      }

      // Check content type
      const contentType = res.headers.get('content-type');
      if (!contentType || !contentType.includes('application/json')) {
        const text = await res.text();
        console.error('Unexpected response type:', contentType, 'Body:', text);
        throw new Error('Invalid response format from server');
      }

      // Parse JSON
      const data = await res.json();

      // Ensure data is an array
      if (!Array.isArray(data)) {
        console.error('Expected array but got:', typeof data, data);
        throw new Error('Invalid data format: expected array');
      }

      setExpenses(data);
    } catch (error: any) {
      console.error('Error loading payout queue:', error);
      toast.error(error.message || 'Failed to load payout queue');
      setExpenses([]);
    } finally {
      setLoading(false);
    }
  }, [token, isFinance, API_URL]);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const handlePayoutStatus = async (expenseId: string, status: 'queued' | 'paid', notes: string) => {
    setUpdatingId(expenseId);
    try {
      const res = await fetch(`${API_URL}/expenses/${expenseId}/payout-status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status, payout_notes: notes || null }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || 'Failed to update payout status');
      }

      toast.success(`Expense marked as ${status}`);
      setPayoutModal({ show: false, expenseId: null, status: null, notes: '' });
      await loadExpenses();
    } catch (error: any) {
      console.error('Update error:', error);
      toast.error(error.message || 'Failed to update payout status');
    } finally {
      setUpdatingId(null);
    }
  };

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'paid':
        return (
          <span className="inline-flex items-center rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-medium text-green-700">
            <CheckCircle2 className="mr-1 h-3 w-3" />
            Paid
          </span>
        );
      case 'queued':
        return (
          <span className="inline-flex items-center rounded-full bg-blue-50 px-2.5 py-0.5 text-xs font-medium text-blue-700">
            <Clock className="mr-1 h-3 w-3" />
            Queued
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-medium text-amber-700">
            <Clock className="mr-1 h-3 w-3" />
            Pending
          </span>
        );
    }
  };

  if (!isFinance) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Expense Payout Queue</h1>
          <p className="mt-1 text-sm text-slate-600">Access denied</p>
        </div>
        <div className="rounded-2xl bg-white p-12 text-center shadow-sm ring-1 ring-slate-100">
          <Receipt className="mx-auto h-12 w-12 text-slate-400" />
          <p className="mt-4 text-sm text-slate-600">
            Only finance/admin can access the payout queue.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">

      {/* Summary */}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-50">
              <Clock className="h-6 w-6 text-amber-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Pending</p>
              <p className="text-xl font-bold text-slate-900">
                {expenses.filter(e => e.level2_status === 'pending').length}
              </p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50">
              <Clock className="h-6 w-6 text-blue-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Queued</p>
              <p className="text-xl font-bold text-slate-900">
                {expenses.filter(e => e.level2_status === 'queued').length}
              </p>
            </div>
          </div>
        </div>
        <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-50">
              <DollarSign className="h-6 w-6 text-green-600" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">Total Amount</p>
              <p className="text-xl font-bold text-slate-900">
                ₹{expenses.reduce((sum, e) => sum + e.amount, 0).toFixed(2)}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      {loading ? (
        <TableSkeleton rows={5} cols={9} />
      ) : expenses.length === 0 ? (
        <EmptyState
          icon={Receipt}
          title="No expenses in payout queue"
          description="There are no approved expenses waiting for payout processing."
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
                    Approved By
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
                      {expense.level1_reviewers?.full_name || expense.level1_reviewers?.email || '—'}
                    </td>
                    <td className="px-4 py-3">
                      {getStatusBadge(expense.level2_status || 'pending')}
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
                        <button
                          onClick={() => setPayoutModal({ show: true, expenseId: expense.id, status: 'queued', notes: expense.payout_notes || '' })}
                          disabled={updatingId === expense.id || expense.level2_status === 'queued'}
                          className="flex items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          <Clock className="h-3 w-3" />
                          Queue
                        </button>
                        <button
                          onClick={() => setPayoutModal({ show: true, expenseId: expense.id, status: 'paid', notes: expense.payout_notes || '' })}
                          disabled={updatingId === expense.id || expense.level2_status === 'paid'}
                          className="flex items-center gap-1 rounded-lg bg-green-50 px-3 py-1.5 text-xs font-medium text-green-700 hover:bg-green-100 disabled:opacity-60 disabled:cursor-not-allowed"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Mark Paid
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Payout Modal */}
      {payoutModal.show && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
            <h3 className="mb-4 text-lg font-semibold text-slate-900">
              {payoutModal.status === 'paid' ? 'Mark as Paid' : 'Queue for Payout'}
            </h3>
            <p className="mb-4 text-sm text-slate-600">
              {payoutModal.status === 'paid'
                ? 'Mark this expense as paid and add any payout notes.'
                : 'Queue this expense for payout and add any notes.'}
            </p>
            <textarea
              value={payoutModal.notes}
              onChange={(e) => setPayoutModal({ ...payoutModal, notes: e.target.value })}
              placeholder="Add payout notes (optional)..."
              className="mb-4 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              rows={4}
            />
            <div className="flex items-center justify-end gap-3">
              <button
                onClick={() => setPayoutModal({ show: false, expenseId: null, status: null, notes: '' })}
                className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={() => {
                  if (payoutModal.expenseId && payoutModal.status) {
                    handlePayoutStatus(payoutModal.expenseId, payoutModal.status, payoutModal.notes);
                  }
                }}
                className={`rounded-lg px-4 py-2 text-sm font-medium text-white hover:opacity-90 ${payoutModal.status === 'paid' ? 'bg-green-600 hover:bg-green-700' : 'bg-blue-600 hover:bg-blue-700'
                  }`}
              >
                {payoutModal.status === 'paid' ? 'Mark Paid' : 'Queue'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

