import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthProvider';
import { Bug, X, CheckCircle, Clock, AlertCircle, Filter, MessageSquare } from 'lucide-react';
import { API_URL } from '../lib/api';
import { handleApiError, extractErrorMessage, showToast } from '../lib/errorHandler';
import LoadingSpinner from '../components/LoadingSpinner';
import LoadingButton from '../components/LoadingButton';

type BugReport = {
  id: string;
  title: string;
  description: string;
  steps_to_replicate: string | null;
  how_encountered: string | null;
  severity: 'low' | 'medium' | 'high' | 'critical';
  status: 'open' | 'in_progress' | 'resolved' | 'closed';
  image_url: string | null;
  browser_info: string | null;
  device_info: string | null;
  page_url: string | null;
  created_at: string;
  updated_at: string;
  resolved_at: string | null;
  admin_notes: string | null;
  reporter?: {
    id: string;
    full_name: string;
    email: string;
    avatar_url: string | null;
  };
  resolver?: {
    id: string;
    full_name: string;
    email: string;
  };
};

export default function BugReportsPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';

  const [reports, setReports] = useState<BugReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [selectedReport, setSelectedReport] = useState<BugReport | null>(null);
  const [updating, setUpdating] = useState(false);
  const [adminNotes, setAdminNotes] = useState('');
  const [statusUpdate, setStatusUpdate] = useState<string>('');

  const loadReports = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/bug-reports`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to load bug reports');
      }

      const json = await res.json();
      setReports(json);
    } catch (e: any) {
      console.error('Error loading bug reports:', e);
      setError(e?.message || 'Failed to load bug reports');
    } finally {
      setLoading(false);
    }
  }, [API_URL, token]);

  useEffect(() => {
    if (token && profile?.role === 'admin') {
      loadReports();
    }
  }, [loadReports, profile?.role, token]);

  async function updateReportStatus(reportId: string, status: string, notes?: string) {
    setUpdating(true);
    try {
      const res = await fetch(`${API_URL}/bug-reports/${reportId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          status,
          admin_notes: notes || undefined,
        }),
      });

      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to update report');
      }

      await loadReports();
      if (selectedReport?.id === reportId) {
        const updated = await res.json();
        setSelectedReport({ ...selectedReport, ...updated });
        showToast.success('Report updated successfully');
      }
    } catch (e: any) {
      const message = extractErrorMessage(e, 'Failed to update report');
      showToast.error(message);
    } finally {
      setUpdating(false);
    }
  }

  const filteredReports = reports.filter((r) => statusFilter === 'all' || r.status === statusFilter);

  const getSeverityColor = (severity: string) => {
    switch (severity) {
      case 'critical':
        return 'bg-red-100 text-red-700 border-red-200';
      case 'high':
        return 'bg-orange-100 text-orange-700 border-orange-200';
      case 'medium':
        return 'bg-yellow-100 text-yellow-700 border-yellow-200';
      default:
        return 'bg-blue-100 text-blue-700 border-blue-200';
    }
  };

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'resolved':
      case 'closed':
        return 'bg-green-100 text-green-700';
      case 'in_progress':
        return 'bg-blue-100 text-blue-700';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'resolved':
      case 'closed':
        return <CheckCircle className="h-4 w-4" />;
      case 'in_progress':
        return <Clock className="h-4 w-4" />;
      default:
        return <AlertCircle className="h-4 w-4" />;
    }
  };

  function formatDate(dateString: string) {
    return new Date(dateString).toLocaleString();
  }

  if (profile?.role !== 'admin') {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-center">
          <AlertCircle className="h-12 w-12 text-red-500 mx-auto mb-4" />
          <p className="text-lg font-semibold text-slate-900">Access Denied</p>
          <p className="text-sm text-slate-600 mt-2">Only administrators can view bug reports.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Bug Reports</h1>
          <p className="text-sm text-slate-600 mt-1">Manage and track bug reports from users</p>
        </div>
        <div className="flex items-center gap-3">
          <div className="flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2">
            <Filter className="h-4 w-4 text-slate-500" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="text-sm font-medium text-slate-700 outline-none border-none"
            >
              <option value="all">All Status</option>
              <option value="open">Open</option>
              <option value="in_progress">In Progress</option>
              <option value="resolved">Resolved</option>
              <option value="closed">Closed</option>
            </select>
          </div>
        </div>
      </div>

      {error && (
        <div className="rounded-lg bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12">
          <LoadingSpinner size="md" text="Loading bug reports..." />
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="text-center py-12 rounded-lg bg-slate-50 border border-slate-200">
          <Bug className="h-12 w-12 text-slate-400 mx-auto mb-4" />
          <p className="text-sm font-medium text-slate-900">No bug reports found</p>
          <p className="text-xs text-slate-600 mt-1">
            {statusFilter === 'all' ? 'No reports have been submitted yet.' : `No ${statusFilter.replace('_', ' ')} reports.`}
          </p>
        </div>
      ) : (
        <div className="grid gap-4">
          {filteredReports.map((report) => (
            <div
              key={report.id}
              className="rounded-xl border border-slate-200 bg-white p-5 hover:shadow-md transition-shadow cursor-pointer"
              onClick={() => setSelectedReport(report)}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-2">
                    <h3 className="text-base font-semibold text-slate-900 truncate">{report.title}</h3>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold border ${getSeverityColor(
                        report.severity
                      )}`}
                    >
                      {report.severity}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-semibold flex items-center gap-1 ${getStatusColor(
                        report.status
                      )}`}
                    >
                      {getStatusIcon(report.status)}
                      {report.status.replace('_', ' ')}
                    </span>
                  </div>
                  <p className="text-sm text-slate-600 line-clamp-2 mb-3">{report.description}</p>
                  <div className="flex items-center gap-4 text-xs text-slate-500">
                    <span>By: {report.reporter?.full_name || report.reporter?.email || 'Unknown'}</span>
                    <span>•</span>
                    <span>{formatDate(report.created_at)}</span>
                    {report.page_url && (
                      <>
                        <span>•</span>
                        <a
                          href={report.page_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-brand-600 hover:underline truncate max-w-xs"
                          onClick={(e) => e.stopPropagation()}
                        >
                          View page
                        </a>
                      </>
                    )}
                  </div>
                </div>
                {report.image_url && (
                  <img
                    src={report.image_url}
                    alt="Screenshot"
                    className="h-20 w-20 rounded-lg object-cover border border-slate-200 shrink-0"
                    onClick={(e) => {
                      e.stopPropagation();
                      window.open(report.image_url || '', '_blank');
                    }}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      {selectedReport && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
          style={{ top: 0, left: 0, right: 0, bottom: 0 }}
          onClick={() => setSelectedReport(null)}
        >
          <div
            className="relative w-full max-w-3xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
              <h2 className="text-xl font-bold text-slate-900">{selectedReport.title}</h2>
              <button
                onClick={() => setSelectedReport(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-6 space-y-6">
              {/* Status and Severity */}
              <div className="flex items-center gap-3">
                <span
                  className={`rounded-full px-3 py-1 text-sm font-semibold border ${getSeverityColor(
                    selectedReport.severity
                  )}`}
                >
                  {selectedReport.severity}
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-sm font-semibold flex items-center gap-1 ${getStatusColor(
                    selectedReport.status
                  )}`}
                >
                  {getStatusIcon(selectedReport.status)}
                  {selectedReport.status.replace('_', ' ')}
                </span>
              </div>

              {/* Description */}
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-2">Description</h3>
                <p className="text-sm text-slate-900 whitespace-pre-wrap">{selectedReport.description}</p>
              </div>

              {/* Steps to Replicate */}
              {selectedReport.steps_to_replicate && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-700 mb-2">Steps to Replicate</h3>
                  <p className="text-sm text-slate-900 whitespace-pre-wrap">
                    {selectedReport.steps_to_replicate}
                  </p>
                </div>
              )}

              {/* How Encountered */}
              {selectedReport.how_encountered && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-700 mb-2">How Encountered</h3>
                  <p className="text-sm text-slate-900 whitespace-pre-wrap">
                    {selectedReport.how_encountered}
                  </p>
                </div>
              )}

              {/* Image */}
              {selectedReport.image_url && (
                <div>
                  <h3 className="text-sm font-semibold text-slate-700 mb-2">Screenshot</h3>
                  <img
                    src={selectedReport.image_url}
                    alt="Bug screenshot"
                    className="rounded-lg border border-slate-200 max-w-full"
                  />
                </div>
              )}

              {/* Technical Info */}
              <div className="grid grid-cols-2 gap-4 text-xs">
                {selectedReport.browser_info && (
                  <div>
                    <span className="font-semibold text-slate-700">Browser:</span>
                    <p className="text-slate-600 mt-1">{selectedReport.browser_info}</p>
                  </div>
                )}
                {selectedReport.device_info && (
                  <div>
                    <span className="font-semibold text-slate-700">Device:</span>
                    <p className="text-slate-600 mt-1">{selectedReport.device_info}</p>
                  </div>
                )}
                {selectedReport.page_url && (
                  <div className="col-span-2">
                    <span className="font-semibold text-slate-700">Page URL:</span>
                    <a
                      href={selectedReport.page_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="text-brand-600 hover:underline block mt-1 truncate"
                    >
                      {selectedReport.page_url}
                    </a>
                  </div>
                )}
              </div>

              {/* Reporter Info */}
              <div className="border-t border-slate-200 pt-4">
                <div className="text-xs text-slate-600">
                  <p>
                    <span className="font-semibold">Reported by:</span> {selectedReport.reporter?.full_name || selectedReport.reporter?.email || 'Unknown'}
                  </p>
                  <p className="mt-1">
                    <span className="font-semibold">Date:</span> {formatDate(selectedReport.created_at)}
                  </p>
                  {selectedReport.resolved_at && (
                    <p className="mt-1">
                      <span className="font-semibold">Resolved:</span> {formatDate(selectedReport.resolved_at)}
                      {selectedReport.resolver && ` by ${selectedReport.resolver.full_name}`}
                    </p>
                  )}
                </div>
              </div>

              {/* Admin Notes */}
              <div>
                <h3 className="text-sm font-semibold text-slate-700 mb-2 flex items-center gap-2">
                  <MessageSquare className="h-4 w-4" />
                  Admin Notes
                </h3>
                <textarea
                  value={adminNotes || selectedReport.admin_notes || ''}
                  onChange={(e) => setAdminNotes(e.target.value)}
                  placeholder="Add internal notes about this bug..."
                  rows={3}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-100"
                />
              </div>

              {/* Actions */}
              <div className="border-t border-slate-200 pt-4 flex items-center justify-between gap-3">
                <select
                  value={statusUpdate || selectedReport.status}
                  onChange={(e) => setStatusUpdate(e.target.value)}
                  className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-brand-500"
                >
                  <option value="open">Open</option>
                  <option value="in_progress">In Progress</option>
                  <option value="resolved">Resolved</option>
                  <option value="closed">Closed</option>
                </select>
                <button
                  onClick={() => {
                    updateReportStatus(
                      selectedReport.id,
                      statusUpdate || selectedReport.status,
                      adminNotes || selectedReport.admin_notes || undefined
                    );
                    setStatusUpdate('');
                    setAdminNotes('');
                  }}
                  disabled={updating}
                  className="rounded-xl bg-brand-600 px-5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
                >
                  {updating ? 'Updating...' : 'Update Status'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

