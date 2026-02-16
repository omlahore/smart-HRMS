import { useEffect, useState, useMemo } from 'react';
import { useAuth } from '../context/AuthProvider';
import { Download, Maximize2, Minimize2, X } from 'lucide-react';
import { API_URL } from '../lib/api';

type LeaveItem = {
  id: string;
  user_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  total_days: number;
  leave_duration_type?: string | null;
  reason?: string | null;
  status: 'pending' | 'approved' | 'rejected';
  approved_by?: string | null;
  approved_at?: string | null;
  rejection_reason?: string | null;
  created_at: string;
  requester?: {
    id: string;
    full_name: string;
    department?: string | null;
    avatar_url?: string | null;
    role?: string;
  } | null;
  approver?: {
    full_name: string;
  } | null;
};

type EmployeeLeaveSummary = {
  user_id: string;
  employee_name: string;
  department: string | null;
  role: string | null;
  total_leaves: number;
  total_days: number;
  approved_leaves: number;
  approved_days: number;
  pending_leaves: number;
  pending_days: number;
  rejected_leaves: number;
  rejected_days: number;
};

export default function LeaveSummaryPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';
  const userRole = profile?.role || 'employee';
  const isHRorAdmin = ['admin', 'hr'].includes(userRole);

  const [leaves, setLeaves] = useState<LeaveItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filterYear, setFilterYear] = useState(new Date().getFullYear());
  const [filterMonth, setFilterMonth] = useState<number | null>(null); // null means all months
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    if (!isHRorAdmin || !token) {
      setLoading(false);
      return;
    }

    async function loadLeaves() {
      try {
        setLoading(true);
        setError(null);

        const currentYear = filterYear;
        let yearStart: string;
        let yearEnd: string;

        if (filterMonth !== null) {
          // Filter by specific month
          const monthStr = String(filterMonth + 1).padStart(2, '0');
          yearStart = `${currentYear}-${monthStr}-01`;
          // Get last day of the month
          const lastDay = new Date(currentYear, filterMonth + 1, 0).getDate();
          yearEnd = `${currentYear}-${monthStr}-${String(lastDay).padStart(2, '0')}`;
        } else {
          // Filter by entire year
          yearStart = `${currentYear}-01-01`;
          yearEnd = `${currentYear}-12-31`;
        }

        // Fetch all leaves (all statuses) for the year/month
        const url = `${API_URL}/leave?start=${yearStart}&end=${yearEnd}&limit=1000`;

        const res = await fetch(url, {
          headers: { Authorization: `Bearer ${token}` },
        });

        if (!res.ok) {
          const json = await res.json();
          throw new Error(json?.error || 'Failed to load leaves');
        }

        const data = await res.json();
        setLeaves(Array.isArray(data) ? data : []);
      } catch (e: any) {
        console.error('Failed to load leaves:', e);
        setError(e.message || 'Failed to load leaves');
      } finally {
        setLoading(false);
      }
    }

    loadLeaves();
  }, [token, isHRorAdmin, filterYear, filterMonth, API_URL]);

  // Aggregate leaves by employee
  const employeeSummaries = useMemo<EmployeeLeaveSummary[]>(() => {
    const employeeMap = new Map<string, EmployeeLeaveSummary>();

    leaves.forEach((leave) => {
      const userId = leave.user_id;
      const employeeName = leave.requester?.full_name || 'Unknown';
      const department = leave.requester?.department || null;
      const role = leave.requester?.role || null;
      const days = leave.total_days || 0;

      if (!employeeMap.has(userId)) {
        employeeMap.set(userId, {
          user_id: userId,
          employee_name: employeeName,
          department,
          role,
          total_leaves: 0,
          total_days: 0,
          approved_leaves: 0,
          approved_days: 0,
          pending_leaves: 0,
          pending_days: 0,
          rejected_leaves: 0,
          rejected_days: 0,
        });
      }

      const summary = employeeMap.get(userId)!;
      summary.total_leaves += 1;
      summary.total_days += days;

      if (leave.status === 'approved') {
        summary.approved_leaves += 1;
        summary.approved_days += days;
      } else if (leave.status === 'pending') {
        summary.pending_leaves += 1;
        summary.pending_days += days;
      } else if (leave.status === 'rejected') {
        summary.rejected_leaves += 1;
        summary.rejected_days += days;
      }
    });

    // Convert map to array and sort by employee name
    return Array.from(employeeMap.values()).sort((a, b) =>
      a.employee_name.localeCompare(b.employee_name)
    );
  }, [leaves]);

  function exportToCSV() {
    const headers = [
      'Employee',
      'Department',
      'Role',
      'Total Leaves',
      'Total Days',
      'Approved Leaves',
      'Approved Days',
      'Pending Leaves',
      'Pending Days',
      'Rejected Leaves',
      'Rejected Days',
    ];
    const rows = employeeSummaries.map((summary) => [
      summary.employee_name,
      summary.department || '—',
      summary.role || '—',
      summary.total_leaves.toString(),
      summary.total_days.toFixed(1),
      summary.approved_leaves.toString(),
      summary.approved_days.toFixed(1),
      summary.pending_leaves.toString(),
      summary.pending_days.toFixed(1),
      summary.rejected_leaves.toString(),
      summary.rejected_days.toFixed(1),
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')),
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    const monthLabel = filterMonth !== null ? `-${String(filterMonth + 1).padStart(2, '0')}` : '';
    link.setAttribute('download', `leave-summary-${filterYear}${monthLabel}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }

  if (!isHRorAdmin) {
    return (
      <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <div className="text-center text-slate-600">Access denied. Only HR and Admin can view this page.</div>
      </div>
    );
  }

  const renderTable = () => {
    if (loading) {
      return <div className="p-8 text-center text-slate-600">Loading leaves...</div>;
    }
    if (error) {
      return <div className="p-8 text-center text-red-600">{error}</div>;
    }
    if (employeeSummaries.length === 0) {
      return (
        <div className="p-8 text-center text-slate-600">
          No leaves found for {filterMonth !== null 
            ? `${['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'][filterMonth] || 'Unknown'} ${filterYear}`
            : `the year ${filterYear}`}.
        </div>
      );
    }

    return (
      <div className={isFullscreen ? "overflow-x-auto" : ""}>
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50">
              <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Employee</th>
              {isFullscreen && (
                <>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Department</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold uppercase tracking-wider text-slate-700">Role</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-700">Total Leaves</th>
                </>
              )}
              <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-700">Total Days</th>
              {isFullscreen && (
                <>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-700">Approved</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-700">Approved Days</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-700">Pending</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-700">Pending Days</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-700">Rejected</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-700">Rejected Days</th>
                </>
              )}
              {!isFullscreen && (
                <>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-700">Approved Days</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-700">Pending Days</th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-wider text-slate-700">Rejected Days</th>
                </>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {employeeSummaries.map((summary) => (
              <tr key={summary.user_id} className="hover:bg-slate-50 transition-colors">
                <td className="px-4 py-3 text-sm font-medium text-slate-900">{summary.employee_name}</td>
                {isFullscreen && (
                  <>
                    <td className="px-4 py-3 text-sm text-slate-600">{summary.department || '—'}</td>
                    <td className="px-4 py-3 text-sm text-slate-600 capitalize">{summary.role || '—'}</td>
                    <td className="px-4 py-3 text-sm text-right font-semibold text-slate-900">{summary.total_leaves}</td>
                  </>
                )}
                <td className="px-4 py-3 text-sm text-right font-medium text-slate-900">{summary.total_days.toFixed(1)}</td>
                {isFullscreen && (
                  <>
                    <td className="px-4 py-3 text-sm text-right text-green-700 font-medium">{summary.approved_leaves}</td>
                    <td className="px-4 py-3 text-sm text-right text-green-600">{summary.approved_days.toFixed(1)}</td>
                    <td className="px-4 py-3 text-sm text-right text-amber-700 font-medium">{summary.pending_leaves}</td>
                    <td className="px-4 py-3 text-sm text-right text-amber-600">{summary.pending_days.toFixed(1)}</td>
                    <td className="px-4 py-3 text-sm text-right text-red-700 font-medium">{summary.rejected_leaves}</td>
                    <td className="px-4 py-3 text-sm text-right text-red-600">{summary.rejected_days.toFixed(1)}</td>
                  </>
                )}
                {!isFullscreen && (
                  <>
                    <td className="px-4 py-3 text-sm text-right text-green-600">{summary.approved_days.toFixed(1)}</td>
                    <td className="px-4 py-3 text-sm text-right text-amber-600">{summary.pending_days.toFixed(1)}</td>
                    <td className="px-4 py-3 text-sm text-right text-red-600">{summary.rejected_days.toFixed(1)}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  };

  return (
    <>
      <div className="space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Leave Summary</h1>
            <p className="mt-1 text-sm text-slate-600">View aggregated leave statistics per employee</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setIsFullscreen(true)}
              className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
            >
              <Maximize2 className="h-4 w-4" />
              Full Screen
            </button>
            <button
              onClick={exportToCSV}
              disabled={loading || employeeSummaries.length === 0}
              className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
          </div>
        </div>

        {/* Filters */}
        <div className="flex flex-wrap items-center gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-slate-700">Year:</label>
            <select
              value={filterYear}
              onChange={(e) => {
                setFilterYear(parseInt(e.target.value));
                setFilterMonth(null); // Reset month when year changes
              }}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map((year) => (
                <option key={year} value={year}>
                  {year}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-center gap-2">
            <label className="text-sm font-medium text-slate-700">Month:</label>
            <select
              value={filterMonth === null ? '' : String(filterMonth)}
              onChange={(e) => setFilterMonth(e.target.value === '' ? null : parseInt(e.target.value))}
              className="rounded-lg border border-slate-300 px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
            >
              <option value="">All Months</option>
              {[
                'January', 'February', 'March', 'April', 'May', 'June',
                'July', 'August', 'September', 'October', 'November', 'December'
              ].map((month, index) => (
                <option key={index} value={index}>
                  {month}
                </option>
              ))}
            </select>
          </div>
          <div className="ml-auto text-sm text-slate-600">
            Employees: <span className="font-semibold text-slate-900">{employeeSummaries.length}</span>
          </div>
        </div>

        {/* Table - Condensed view when not fullscreen */}
        <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
          {renderTable()}
        </div>
      </div>

      {/* Fullscreen Modal */}
      {isFullscreen && (
        <div className="fixed inset-0 z-[60] flex flex-col bg-white" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          {/* Fullscreen Header */}
          <div className="flex items-center justify-between border-b border-slate-200 bg-white px-12 pt-6 pb-4 shadow-sm">
            <div>
              <h1 className="text-2xl font-bold text-slate-900">Leave Summary</h1>
              <p className="mt-1 text-sm text-slate-600">View aggregated leave statistics per employee</p>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={exportToCSV}
                disabled={loading || employeeSummaries.length === 0}
                className="flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </button>
              <button
                onClick={() => setIsFullscreen(false)}
                className="flex items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
              >
                <Minimize2 className="h-4 w-4" />
                Exit Fullscreen
              </button>
            </div>
          </div>

          {/* Fullscreen Filters */}
          <div className="flex flex-wrap items-center gap-4 border-b border-slate-200 bg-slate-50 px-12 pt-6 pb-4">
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-slate-700">Year:</label>
              <select
                value={filterYear}
                onChange={(e) => {
                  setFilterYear(parseInt(e.target.value));
                  setFilterMonth(null);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                {Array.from({ length: 5 }, (_, i) => new Date().getFullYear() - i).map((year) => (
                  <option key={year} value={year}>
                    {year}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <label className="text-sm font-medium text-slate-700">Month:</label>
              <select
                value={filterMonth === null ? '' : String(filterMonth)}
                onChange={(e) => setFilterMonth(e.target.value === '' ? null : parseInt(e.target.value))}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
              >
                <option value="">All Months</option>
                {[
                  'January', 'February', 'March', 'April', 'May', 'June',
                  'July', 'August', 'September', 'October', 'November', 'December'
                ].map((month, index) => (
                  <option key={index} value={index}>
                    {month}
                  </option>
                ))}
              </select>
            </div>
            <div className="ml-auto text-sm text-slate-600">
              Employees: <span className="font-semibold text-slate-900">{employeeSummaries.length}</span>
            </div>
          </div>

          {/* Fullscreen Table */}
          <div className="flex-1 overflow-auto">
            <div className="h-full overflow-auto px-12 pt-8 pb-6">
              {renderTable()}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

