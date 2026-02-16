import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthProvider';
import { showToast } from '../lib/toast';
import { Clock, RotateCcw, User, Calendar, AlertCircle } from 'lucide-react';
import { API_URL } from '../lib/api';

type LateLoginDeduction = {
  id: string;
  user_id: string;
  employee_name: string;
  employee_email: string;
  employee_department: string | null;
  employee_avatar: string | null;
  date: string;
  deduction_amount: number;
  reason: string;
  created_at: string;
};

export default function LeaveRegularizationPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';

  const [deductions, setDeductions] = useState<LateLoginDeduction[]>([]);
  const [loading, setLoading] = useState(true);
  const [regularizing, setRegularizing] = useState<string | null>(null);
  const [confirmModal, setConfirmModal] = useState<{
    show: boolean;
    deductionId: string;
    employeeName: string;
    date: string;
  }>({ show: false, deductionId: '', employeeName: '', date: '' });

  async function loadDeductions() {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/leave/late-login-deductions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      if (res.status === 404) {
        showToast.error('Leave regularization endpoint not found. Please ensure the backend server has been restarted.');
        console.error('404 Not Found - Backend route may not be available');
        return;
      }
      
      const json = await res.json();
      if (res.ok) {
        setDeductions(json);
      } else {
        showToast.error(json?.error || 'Failed to load late login deductions');
        console.error('Error loading deductions:', json);
      }
    } catch (e) {
      showToast.error('Failed to load late login deductions. Please check your connection.');
      console.error('Network error:', e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (token) {
      loadDeductions();
    }
  }, [token]);

  function openConfirmModal(deductionId: string, employeeName: string, date: string) {
    setConfirmModal({ show: true, deductionId, employeeName, date });
  }

  function closeConfirmModal() {
    setConfirmModal({ show: false, deductionId: '', employeeName: '', date: '' });
  }

  async function regularizeLeave() {
    const { deductionId, employeeName } = confirmModal;
    closeConfirmModal();

    setRegularizing(deductionId);
    try {
      const res = await fetch(`${API_URL}/leave/regularize/${deductionId}`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (res.ok) {
        showToast.success(`Leave regularized successfully for ${employeeName}`);
        await loadDeductions(); // Reload the list
      } else {
        showToast.error(json?.error || 'Failed to regularize leave');
      }
    } catch (e) {
      showToast.error('Failed to regularize leave');
      console.error(e);
    } finally {
      setRegularizing(null);
    }
  }

  function formatDate(dateString: string) {
    const date = new Date(dateString + 'T00:00:00');
    const day = date.getDate();
    const monthNames = [
      'January', 'February', 'March', 'April', 'May', 'June',
      'July', 'August', 'September', 'October', 'November', 'December'
    ];
    const month = monthNames[date.getMonth()];
    const year = date.getFullYear();
    return `${day} ${month} ${year}`;
  }

  if (loading) {
    return (
      <div className="rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-100">
        <div className="text-center text-slate-500">Loading late login deductions...</div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Leave Regularization</h1>
        <p className="mt-1 text-sm text-slate-600">
          View and regularize late login deductions (0.5 Paid Leave) for employees
        </p>
      </div>

      {deductions.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <div className="text-center">
            <Clock className="h-12 w-12 text-slate-300 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">No late login deductions</h3>
            <p className="text-sm text-slate-600">
              There are no pending late login deductions to regularize.
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-100 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="bg-slate-50 border-b border-slate-200">
                <tr>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-700">
                    Employee
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-700">
                    Date
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-700">
                    Department
                  </th>
                  <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-700">
                    Deduction
                  </th>
                  <th className="px-6 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-700">
                    Action
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200">
                {deductions.map((deduction) => (
                  <tr key={deduction.id} className="hover:bg-slate-50">
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-3">
                        <img
                          src={deduction.employee_avatar || '/user.png'}
                          alt={deduction.employee_name}
                          className="h-10 w-10 rounded-full object-cover ring-2 ring-slate-200"
                        />
                        <div>
                          <div className="text-sm font-medium text-slate-900">
                            {deduction.employee_name}
                          </div>
                          <div className="text-xs text-slate-500">{deduction.employee_email}</div>
                        </div>
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <div className="flex items-center gap-2 text-sm text-slate-900">
                        <Calendar className="h-4 w-4 text-slate-400" />
                        {formatDate(deduction.date)}
                      </div>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-slate-600">
                      {deduction.employee_department || '—'}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700">
                        <Clock className="h-3 w-3" />
                        {deduction.deduction_amount} PL
                      </span>
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-right">
                      <button
                        onClick={() => openConfirmModal(deduction.id, deduction.employee_name, deduction.date)}
                        disabled={regularizing === deduction.id}
                        className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                      >
                        {regularizing === deduction.id ? (
                          <>
                            <div className="h-4 w-4 animate-spin rounded-full border-2 border-white border-t-transparent" />
                            Regularizing...
                          </>
                        ) : (
                          <>
                            <RotateCcw className="h-4 w-4" />
                            Regularize
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Confirmation Modal */}
      {confirmModal.show && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) closeConfirmModal();
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          style={{ top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
            {/* Icon and Title */}
            <div className="flex items-start gap-4 mb-4">
              <div className="flex-shrink-0">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-amber-100">
                  <AlertCircle className="h-6 w-6 text-amber-600" />
                </div>
              </div>
              <div className="flex-1">
                <h3 className="text-lg font-semibold text-slate-900 mb-1">
                  Regularize Leave Deduction?
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Are you sure you want to regularize the <span className="font-semibold text-slate-900">0.5 Paid Leave</span> deduction for{' '}
                  <span className="font-semibold text-slate-900">{confirmModal.employeeName}</span> on{' '}
                  <span className="font-semibold text-slate-900">{formatDate(confirmModal.date)}</span>? 
                  This will restore the deducted leave to the employee's balance.
                </p>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end gap-3 mt-6">
              <button
                type="button"
                onClick={closeConfirmModal}
                className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-slate-200"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={regularizeLeave}
                className="rounded-xl bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 transition-colors focus:outline-none focus:ring-2 focus:ring-brand-200 shadow-sm"
              >
                Yes, Regularize
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
