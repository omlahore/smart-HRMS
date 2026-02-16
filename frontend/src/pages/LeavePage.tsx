import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, Clock } from 'lucide-react';
import { useAuth } from '../context/AuthProvider';
import AdvancedLeaveRequest from '../components/AdvancedLeaveRequest';
import { showToast } from '../lib/toast';
import toast from 'react-hot-toast';
import { API_URL } from '../lib/api';
import { TableSkeleton } from '../components/Skeleton';
import DatePicker from '../components/DatePicker';

type Status = 'pending' | 'approved' | 'rejected';
type LeaveType = 'sick' | 'vacation' | 'personal' | 'maternity' | 'paternity' | 'emergency' | 'paid_leave';
type LeaveDurationType = 'full_day' | 'half_day' | 'work_from_home';

type LeaveItem = {
  id: string;
  user_id: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  total_days: number;
  leave_duration_type?: LeaveDurationType | null;
  reason?: string | null;
  status: Status;
  approved_by?: string | null;
  approved_at?: string | null;
  rejection_reason?: string | null;
  created_at: string;
  requester?: { id: string; full_name: string; department?: string | null; avatar_url?: string | null; role?: string } | null;
  approver?: { full_name: string } | null;
};

type LeaveSummary = {
  total_leaves_taken: number;
  paid_leaves_remaining: number;
  unpaid_leaves: number;
  paid_leaves_limit: number;
  year: number;
  late_login_count?: number;
  late_login_days?: number;
};

type LeavePageProps = {
  managementMode?: boolean; // When true, shows approval functionality for HR/Manager
};

export default function LeavePage({ managementMode = false }: LeavePageProps = {}) {
  const { session, profile } = useAuth();
  const token = session?.token || '';
  const userRole = profile?.role || 'employee';
  const isStaff = ['admin', 'hr', 'manager'].includes(userRole);
  const canRequestLeave = ['employee', 'hr', 'manager'].includes(userRole); // Admin cannot request

  // In management mode, show approval functionality. Otherwise, hide it for general users
  const showApprovalActions = managementMode && isStaff;

  const [search, setSearch] = useSearchParams();

  // Filters read from URL (persist on refresh)
  const status = (search.get('status') || '') as '' | Status;
  const type = (search.get('type') || '') as '' | LeaveType;
  const start = search.get('start') || '';
  const end = search.get('end') || '';

  const [items, setItems] = useState<LeaveItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [summary, setSummary] = useState<LeaveSummary | null>(null);
  const [loadingSummary, setLoadingSummary] = useState(true);

  const [showRejectModal, setShowRejectModal] = useState(false);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [showAdvancedRequest, setShowAdvancedRequest] = useState(false);

  const [showWithdrawModal, setShowWithdrawModal] = useState(false);
  const [withdrawId, setWithdrawId] = useState<string | null>(null);

  function setParam(key: string, value: string) {
    const next = new URLSearchParams(search);
    if (value) next.set(key, value);
    else next.delete(key);
    setSearch(next, { replace: true });
  }

  function clearFilters() {
    const next = new URLSearchParams(search);
    ['status', 'type', 'start', 'end'].forEach((k) => next.delete(k));
    setSearch(next, { replace: true });
  }

  const queryString = useMemo(() => {
    const qs = new URLSearchParams();
    if (status) qs.set('status', status);
    if (type) qs.set('type', type);
    if (start) qs.set('start', start);
    if (end) qs.set('end', end);
    qs.set('limit', '200');
    return qs.toString();
  }, [status, type, start, end]);

  async function load() {
    if (!token) return;
    setLoading(true);
    setErr(null);
    try {
      const res = await fetch(`${API_URL}/leave?${queryString}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json?.error || 'Failed to load');

      // In non-management mode, filter to show only user's own requests
      // In management mode, show all requests that staff can see
      let filteredItems = Array.isArray(json) ? json : [];
      if (!managementMode && profile?.id) {
        filteredItems = filteredItems.filter((item: LeaveItem) => item.user_id === profile.id);
      }

      setItems(filteredItems);
    } catch (e: any) {
      setErr(e?.message || 'Failed to load');
      setItems([]);
    } finally {
      setLoading(false);
    }
  }

  async function loadSummary() {
    if (!token || !canRequestLeave) {
      setLoadingSummary(false);
      return; // Summary only for users who can request leaves (employee, hr, manager - not admin)
    }
    try {
      const res = await fetch(`${API_URL}/leave/summary`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const json = await res.json();
        setSummary(json);
      }
    } catch (e) {
      console.error('Failed to load summary', e);
    } finally {
      setLoadingSummary(false);
    }
  }

  useEffect(() => {
    load();
    loadSummary();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, queryString]);

  // Check if current user can approve a specific leave request based on new rules:
  // - Admin: can approve all requests (employee, manager, HR)
  // - HR: can approve employee and manager requests (NOT HR requests)
  // - Manager: can approve employee requests
  function canApproveRequest(leave: LeaveItem): boolean {
    if (!isStaff) return false;
    if (leave.status !== 'pending') return false;

    // Prevent self-approval
    if (leave.user_id === profile?.id) return false;

    const requesterRole = leave.requester?.role || 'employee';

    // Admin can approve all requests
    if (userRole === 'admin') return true;

    // HR can approve employee and manager requests (NOT HR requests)
    if (userRole === 'hr' && (requesterRole === 'employee' || requesterRole === 'manager')) return true;

    // Manager can approve employee requests
    if (userRole === 'manager' && requesterRole === 'employee') return true;

    return false;
  }

  async function approve(id: string) {
    if (!isStaff) return;
    const toastId = showToast.loading('Approving leave request...');
    try {
      const res = await fetch(`${API_URL}/leave/${id}/approve`, {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const json = await res.json();
        toast.dismiss(toastId);
        showToast.error(json?.error || 'Failed to approve leave request');
        return;
      }
      toast.dismiss(toastId);
      showToast.success('Leave request approved');
      setItems((prev) => prev.map((it) => (it.id === id ? { ...it, status: 'approved', rejection_reason: null } : it)));
      if (canRequestLeave) loadSummary(); // Refresh summary after approval
      await load(); // Reload to get updated data
    } catch (e) {
      toast.dismiss(toastId);
      showToast.error('Failed to approve leave request');
    }
  }

  async function reject(id: string) {
    if (!isStaff) return;
    const leave = items.find(l => l.id === id);
    if (!leave || !canApproveRequest(leave)) {
      showToast.error('You cannot reject this request');
      return;
    }
    setRejectId(id);
    setRejectReason('');
    setShowRejectModal(true);
  }

  async function handleRejectSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isStaff || !rejectId) return;
    setShowRejectModal(false);
    const res = await fetch(`${API_URL}/leave/${rejectId}/reject`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ reason: rejectReason || null }),
    });
    if (!res.ok) {
      showToast.error('Failed to reject leave request');
      return;
    }
    showToast.success('Leave request rejected');
    setItems((prev) =>
      prev.map((it) =>
        it.id === rejectId ? { ...it, status: 'rejected', rejection_reason: rejectReason || null } : it
      )
    );
    setRejectId(null);
    setRejectReason('');
  }

  async function withdraw(id: string) {
    setWithdrawId(id);
    setShowWithdrawModal(true);
  }

  async function confirmWithdraw() {
    if (!withdrawId) return;

    const toastId = showToast.loading('Withdrawing request...');
    try {
      const res = await fetch(`${API_URL}/leave/${withdrawId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const json = await res.json();
        toast.dismiss(toastId);
        showToast.error(json?.error || 'Failed to withdraw request');
        return;
      }

      toast.dismiss(toastId);
      showToast.success('Leave request withdrawn');
      setItems((prev) => prev.filter((it) => it.id !== withdrawId));
      if (canRequestLeave) loadSummary(); // Refresh summary (restores balance)
    } catch (e) {
      toast.dismiss(toastId);
      showToast.error('Failed to withdraw request');
    } finally {
      setShowWithdrawModal(false);
      setWithdrawId(null);
    }
  }


  function formatDurationType(durationType?: string | null): string {
    if (!durationType) return '';
    if (durationType === 'half_day') return 'Half Day';
    if (durationType === 'work_from_home') return 'WFH';
    return 'Full Day';
  }

  function formatDate(dateStr: string): string {
    const date = new Date(dateStr);
    const day = date.getDate();
    const monthNames = [
      'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
      'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'
    ];
    const month = monthNames[date.getMonth()];
    const year = date.getFullYear();
    return `${day} ${month} ${year}`;
  }

  function isPendingOver5Days(leave: LeaveItem): boolean {
    if (leave.status !== 'pending') return false;
    const createdDate = new Date(leave.created_at);
    const now = new Date();
    const diffTime = now.getTime() - createdDate.getTime();
    const diffDays = diffTime / (1000 * 60 * 60 * 24);
    return diffDays > 5;
  }

  return (
    <div className="space-y-4">
      {/* Leave Summary (only shown in non-management mode for employees, hr, and managers - not admin) */}
      {!managementMode && canRequestLeave && (
        <div className="rounded-2xl p-5 shadow-sm ring-1 ring-brand-200" style={{ backgroundColor: '#F2FBE3' }}>
          <h3 className="mb-4 text-sm font-semibold text-brand-900">Leave Summary ({summary?.year || new Date().getFullYear()})</h3>
          {loadingSummary ? (
            <div className="grid grid-cols-3 gap-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="animate-pulse rounded-lg bg-white/50 p-3">
                  <div className="h-3 w-20 rounded bg-brand-200" />
                  <div className="mt-2 h-6 w-12 rounded bg-brand-200" />
                </div>
              ))}
            </div>
          ) : summary ? (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-lg bg-white/80 p-3 ring-1 ring-brand-200">
                <div className="text-xs font-medium text-brand-700">Total Leaves Taken</div>
                <div className="mt-1 text-2xl font-bold text-brand-900">{summary.total_leaves_taken.toFixed(1)}</div>
                <div className="mt-2 border-t border-slate-200 pt-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs text-slate-500">Late Login:</span>
                    <span className="text-xs font-medium text-slate-700">
                      {summary.late_login_count || 0} ({summary.late_login_days?.toFixed(1) || '0.0'} PL)
                    </span>
                  </div>
                </div>
              </div>
              <div className="rounded-lg bg-white/80 p-3 ring-1 ring-brand-200">
                <div className="text-xs font-medium text-brand-700">Paid Leaves Remaining</div>
                <div className="mt-1 text-2xl font-bold text-green-700">{summary.paid_leaves_remaining.toFixed(1)}</div>
                <div className="mt-1 text-xs text-brand-600">Out of {summary.paid_leaves_limit}</div>
              </div>
              <div className="rounded-lg bg-white/80 p-3 ring-1 ring-brand-200">
                <div className="text-xs font-medium text-brand-700">Unpaid Leaves</div>
                <div className={`mt-1 text-2xl font-bold ${summary.unpaid_leaves > 0 ? 'text-red-700' : 'text-brand-700'}`}>
                  {summary.unpaid_leaves.toFixed(1)}
                </div>
              </div>
            </div>
          ) : (
            <div className="text-sm text-brand-600">Unable to load summary</div>
          )}
        </div>
      )}

      {/* Request Leave Button (only for employees, hr, and managers in non-management mode - not admin) */}
      {!managementMode && canRequestLeave && (
        <button
          type="button"
          onClick={() => setShowAdvancedRequest(true)}
          className="w-full rounded-2xl p-5 shadow-sm ring-1 ring-brand-200 transition-colors hover:opacity-90"
          style={{ backgroundColor: '#F2FBE3' }}
        >
          <div className="flex items-center justify-center gap-2">
            <Calendar className="h-5 w-5 text-brand-700" />
            <span className="text-base font-semibold text-brand-700">Request Leave</span>
          </div>
        </button>
      )}

      {/* Filters — Below Request Form */}
      <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
        <div className="mb-2 grid grid-cols-1 gap-3 sm:grid-cols-5">
          <div className="sm:col-span-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">Status</label>
            <select
              value={status}
              onChange={(e) => setParam('status', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            >
              {[
                { value: '', label: 'All statuses' },
                { value: 'pending', label: 'Pending' },
                { value: 'approved', label: 'Approved' },
                { value: 'rejected', label: 'Rejected' },
              ].map((o) => (
                <option key={o.value || 'all'} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-1">
            <label className="mb-1 block text-xs font-medium text-slate-600">Type</label>
            <select
              value={type}
              onChange={(e) => setParam('type', e.target.value)}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            >
              {[
                { value: '', label: 'All types' },
                { value: 'vacation', label: 'Vacation' },
                { value: 'sick', label: 'Sick' },
                { value: 'personal', label: 'Personal' },
                { value: 'maternity', label: 'Maternity' },
                { value: 'paternity', label: 'Paternity' },
                { value: 'emergency', label: 'Emergency' },
              ].map((o) => (
                <option key={o.value || 'all'} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>

          <div className="sm:col-span-1">
            <DatePicker
              value={start}
              onChange={(date) => setParam('start', date)}
              label="Start"
            />
          </div>

          <div className="sm:col-span-1">
            <DatePicker
              value={end}
              onChange={(date) => setParam('end', date)}
              label="End"
            />
          </div>

          <div className="sm:col-span-1 flex items-end">
            <button
              onClick={clearFilters}
              className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm hover:bg-slate-50"
            >
              Clear
            </button>
          </div>
        </div>
      </div>

      {/* List */}
      {err && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
          {err}
        </div>
      )}

      {showRejectModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowRejectModal(false);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-30"
          style={{ top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <form
            onSubmit={handleRejectSubmit}
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-lg ring-1 ring-slate-200"
          >
            <div className="mb-3 text-lg font-semibold text-slate-800">Reject Leave Request</div>
            <label className="mb-2 block text-sm font-medium text-slate-700">
              Reason for rejection <span className="text-slate-400">(optional)</span>
            </label>
            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              className="mb-4 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-red-400 focus:ring-2 focus:ring-red-100"
              placeholder="Enter reason..."
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowRejectModal(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Reject
              </button>
            </div>
          </form>
        </div>
      )}

      {showWithdrawModal && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowWithdrawModal(false);
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-30"
          style={{ top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <div className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-lg ring-1 ring-slate-200">
            <div className="mb-2 text-lg font-semibold text-slate-800">Withdraw Leave Request</div>
            <p className="mb-6 text-sm text-slate-600">
              Are you sure you want to withdraw this leave request? This action cannot be undone.
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowWithdrawModal(false)}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmWithdraw}
                className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700"
              >
                Withdraw
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Advanced Leave Request Modal */}
      {showAdvancedRequest && (
        <AdvancedLeaveRequest
          token={token}
          API_URL={API_URL}
          summary={summary}
          onSuccess={async () => {
            await load();
            await loadSummary();
          }}
          onClose={() => setShowAdvancedRequest(false)}
        />
      )}

      <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
        <div className="grid grid-cols-12 border-b border-slate-100 bg-slate-50 px-6 py-3 text-xs font-semibold uppercase tracking-wide text-slate-500">
          {showApprovalActions ? <div className="col-span-4">Employee</div> : <div className="col-span-4">Request</div>}
          <div className="col-span-1">Type</div>
          <div className="col-span-2">Date & Days</div>
          <div className="col-span-1">Duration</div>
          <div className="col-span-2">Requested Date</div>
          <div className="col-span-1">Status</div>
          {showApprovalActions && <div className="col-span-1 text-right">Actions</div>}
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : items.length === 0 ? (
          <div className="px-4 py-6 text-sm text-slate-500">No leave found for the selected filters.</div>
        ) : (
          <div className="divide-y divide-slate-100">
            {items.map((l) => {
              const isOverdue = isPendingOver5Days(l);
              return (
                <div
                  key={l.id}
                  className={`grid grid-cols-12 items-center px-6 py-4 ${isOverdue ? 'bg-red-50/50 border-l-4 border-red-400' : ''
                    }`}
                >
                  <div className="col-span-4 flex items-center gap-3">
                    {showApprovalActions ? (
                      <>
                        <img
                          src={l.requester?.avatar_url || '/user.png'}
                          alt=""
                          className="h-9 w-9 shrink-0 rounded-full object-cover ring-1 ring-slate-200"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-medium text-slate-900">{l.requester?.full_name || '—'}</div>
                          <div className="text-xs text-slate-500">{l.requester?.department || '—'}</div>
                        </div>
                      </>
                    ) : (
                      <>
                        <div className="text-sm font-medium text-slate-900 capitalize">{l.leave_type}</div>
                        <div className="text-xs text-slate-500">{l.total_days} day(s)</div>
                      </>
                    )}
                  </div>

                  <div className="col-span-1 text-sm">
                    {l.leave_type === 'vacation' && l.reason && l.reason.toLowerCase().includes('late login') ? (
                      <span className="inline-flex items-center gap-1 rounded-md bg-orange-50 px-2 py-0.5 text-xs font-medium text-orange-700 ring-1 ring-orange-200">
                        <Clock className="h-3 w-3" />
                        Late Login
                      </span>
                    ) : (
                      <span className="capitalize">{l.leave_type}</span>
                    )}
                  </div>

                  <div className="col-span-2 text-sm space-y-0.5">
                    <div className="font-medium text-slate-900">{formatDate(l.start_date)}</div>
                    {l.start_date !== l.end_date && (
                      <div className="text-xs text-slate-500">to {formatDate(l.end_date)}</div>
                    )}
                    <div className="text-xs text-slate-500">{l.total_days} day(s)</div>
                  </div>

                  <div className="col-span-1 text-sm text-slate-600">
                    {formatDurationType(l.leave_duration_type)}
                  </div>

                  <div className="col-span-2 text-sm text-slate-600">
                    {formatDate(l.created_at)}
                  </div>

                  <div className="col-span-1 flex items-center">
                    <span
                      className={[
                        'inline-flex items-center rounded-md px-2 py-1 text-xs font-medium ring-1 capitalize whitespace-nowrap',
                        l.status === 'approved'
                          ? 'bg-green-50 text-green-700 ring-green-100'
                          : l.status === 'rejected'
                            ? 'bg-red-50 text-red-700 ring-red-100'
                            : 'bg-yellow-50 text-yellow-900 ring-yellow-100',
                      ].join(' ')}
                    >
                      {l.status}
                    </span>
                  </div>

                  {showApprovalActions && (
                    <div className="col-span-1 flex flex-col items-end gap-1.5 shrink-0">
                      {l.status === 'pending' && canApproveRequest(l) ? (
                        <>
                          <button
                            onClick={() => approve(l.id)}
                            className="w-20 rounded-md bg-green-600 px-1.5 py-1 text-[11px] font-semibold text-white hover:bg-green-700 transition-colors"
                          >
                            Approve
                          </button>
                          <button
                            onClick={() => reject(l.id)}
                            className="w-20 rounded-md bg-red-600 px-1.5 py-1 text-[11px] font-semibold text-white hover:bg-red-700 transition-colors"
                          >
                            Reject
                          </button>
                        </>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </div>
                  )}

                  {!showApprovalActions && !managementMode && l.status === 'pending' && (
                    <div className="col-span-1 flex justify-end">
                      <button
                        onClick={() => withdraw(l.id)}
                        className="rounded-md border border-red-200 bg-red-50 px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-100 hover:text-red-700 transition-colors"
                      >
                        Withdraw
                      </button>
                    </div>
                  )}

                  {l.reason && (
                    <div className="col-span-12 pt-2 text-xs text-slate-500">
                      <div className="rounded-xl bg-slate-50 px-3 py-2 ring-1 ring-slate-100">
                        <span className="font-medium text-slate-600">Reason:</span> {l.reason}
                      </div>
                    </div>
                  )}
                  {l.status === 'rejected' && l.rejection_reason && (
                    <div className="col-span-12 pt-2 text-xs text-red-700">
                      <div className="rounded-xl bg-red-50 px-3 py-2 ring-1 ring-red-100">
                        <span className="font-medium">Rejection reason:</span> {l.rejection_reason}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
