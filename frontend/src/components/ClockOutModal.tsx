import { useState, useEffect, useRef } from 'react';
import { X, Plus, Edit2, Trash2, Clock, Building2, FolderKanban } from 'lucide-react';
import { handleApiError, validateRequiredFields, extractErrorMessage, showToast } from '../lib/errorHandler';
import ConfirmDialog from './ConfirmDialog';
import ClockTimePicker from './ClockTimePicker';

type Project = {
  id: string;
  name: string;
  color?: string | null;
  client_id?: string | null;
  clients?: {
    id: string;
    company_name: string;
  } | null;
};

type TimeflowEntry = {
  id: string;
  user_id: string;
  clock_in: string;
  clock_out?: string | null;
  total_hours?: number | null;
  notes?: string | null;
  plan_today?: string | null;
  billable: boolean;
  extra: boolean;
  extra_billing_reason?: string | null;
  project_id?: string | null;
  task_id?: string | null;
  created_at: string;
  projects?: Project | null;
};

type ClockOutModalProps = {
  isOpen: boolean;
  onClose: () => void;
  timeLogId: string;
  token: string;
  apiUrl: string;
  onSuccess: () => void;
};

export default function ClockOutModal({
  isOpen,
  onClose,
  timeLogId,
  token,
  apiUrl,
  onSuccess,
}: ClockOutModalProps) {
  const [entries, setEntries] = useState<TimeflowEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Attendance questions (removed plan and asana)
  const [showTimesheetPrompt, setShowTimesheetPrompt] = useState(false);
  const [showTimesheetConfirm, setShowTimesheetConfirm] = useState(false);

  // New entry form
  const [description, setDescription] = useState('');
  const [selectedProject, setSelectedProject] = useState<string>('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [billable, setBillable] = useState(false);
  const [extraBillingReason, setExtraBillingReason] = useState('');

  const [projects, setProjects] = useState<Project[]>([]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [hasMetTarget, setHasMetTarget] = useState(false);
  
  // Delete confirmation dialog
  const [deleteConfirm, setDeleteConfirm] = useState<{ show: boolean; id: string | null }>({ show: false, id: null });

  // Create project state
  const [showCreateProjectModal, setShowCreateProjectModal] = useState(false);
  const [newProjectName, setNewProjectName] = useState('');
  const [creatingProject, setCreatingProject] = useState(false);

  const hasLoadedRef = useRef(false);

  useEffect(() => {
    if (!isOpen) {
      hasLoadedRef.current= false
      return
    }
    if(hasLoadedRef.current) return
    hasLoadedRef.current=true
    if (!timeLogId) {
      console.error('ClockOutModal opened without timeLogId!');
      showToast.error('Error: Missing time log ID. Please close and try again.');
      onClose();
      return;
    }
    loadEntries();
    loadProjects();
    }, [isOpen]);

  // Check total hours vs 9h target when entries are loaded/changed
  useEffect(() => {
    if (isOpen && !loading) {
      const total = entries.reduce((sum, e) => sum + (e.total_hours || 0), 0);
      if (entries.length === 0 || total < 9) {
        setShowTimesheetPrompt(true);
        setHasMetTarget(false);
      } else {
        // Hide warning and mark target as met
        setShowTimesheetPrompt(false);
        setHasMetTarget(true);
      }
    }
  }, [isOpen, loading, entries]);

  const loadEntries = async () => {
    if (loading) return
    setLoading(true);
    try {
      const res = await fetch(`${apiUrl}/time-logs/timeflow/today`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        // Filter out attendance logs (entries without project_id) as a safety net
        const timeflowOnly = Array.isArray(data)
          ? data.filter((e: TimeflowEntry) => e.project_id !== null && e.project_id !== undefined)
          : [];
        setEntries(timeflowOnly);
      }
    } catch (error) {
      console.error('Error loading entries:', error);
    } finally {
      setLoading(false);
    }
  };

  const loadProjects = async () => {
    try {
      const res = await fetch(`${apiUrl}/projects`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setProjects(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error('Error loading projects:', error);
    }
  };

  const createProject = async () => {
    if (!validateRequiredFields([{ value: newProjectName, name: 'Project name' }])) {
      return;
    }

    setCreatingProject(true);
    try {
      const res = await fetch(`${apiUrl}/projects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          name: newProjectName.trim(),
        }),
      });

      if (!res.ok) {
        await handleApiError(res, 'Failed to create project');
        return;
      }

      const newProject = await res.json();
      
      // Reload projects to get the full data
      await loadProjects();
      
      // Select the newly created project
      setSelectedProject(newProject.id);
      
      // Reset form
      setNewProjectName('');
      setShowCreateProjectModal(false);
      
      showToast.success('Project created successfully');
    } catch (error) {
      console.error('Error creating project:', error);
    } finally {
      setCreatingProject(false);
    }
  };

  // Helper functions for time conversion
  const timeStringToDate = (timeStr: string, date: Date = new Date()): Date => {
    const [hours, minutes] = timeStr.split(':').map(Number);
    const result = new Date(date);
    result.setHours(hours, minutes, 0, 0);
    return result;
  };

  const calculateDuration = (startTime: string, endTime: string): number => {
    const start = timeStringToDate(startTime);
    const end = timeStringToDate(endTime);
    // Handle case where end time is next day (e.g., 11pm to 1am)
    if (end < start) {
      end.setDate(end.getDate() + 1);
    }
    const diffMs = end.getTime() - start.getTime();
    return diffMs / (1000 * 60 * 60); // Convert to hours
  };

  const addEntry = async () => {
    if (!validateRequiredFields([
      { value: description, name: 'Description' },
      { value: selectedProject, name: 'Project' },
    ])) {
      return;
    }

    if (!startTime || !endTime) {
      showToast.error('Please select both start and end times');
      return;
    }

    // Validate time format (HH:MM)
    const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
    if (!timeRegex.test(startTime) || !timeRegex.test(endTime)) {
      showToast.error('Please enter valid times in HH:MM format');
      return;
    }

    const totalHours = calculateDuration(startTime, endTime);
    
    if (totalHours <= 0) {
      showToast.error('End time must be after start time');
      return;
    }

    const today = new Date();
    const clockIn = timeStringToDate(startTime, today);
    const clockOut = timeStringToDate(endTime, today);
    // Handle case where end time is next day
    if (clockOut < clockIn) {
      clockOut.setDate(clockOut.getDate() + 1);
    }

    // Optimistically add
    const tempId = `temp-${Date.now()}`;
    const optimisticEntry: TimeflowEntry = {
      id: tempId,
      user_id: '',
      clock_in: clockIn.toISOString(),
      clock_out: clockOut.toISOString(),
      total_hours: totalHours,
      notes: null,
      plan_today: description,
      billable,
      extra: false,
      project_id: selectedProject,
      task_id: null,
      created_at: today.toISOString(),
      projects: projects.find((p) => p.id === selectedProject) || null,
    };

    setEntries((prev) => [optimisticEntry, ...prev]);
    setDescription('');
    setSelectedProject('');
    setStartTime('');
    setEndTime('');
    setBillable(false);

    try {
      const res = await fetch(`${apiUrl}/time-logs/timeflow`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clock_in: clockIn.toISOString(),
          clock_out: clockOut.toISOString(),
          notes: null,
          project_id: selectedProject,
          billable,
          extra: false,
          description,
          extra_billing_reason: billable ? extraBillingReason.trim() : null,
        }),
      });

      if (res.ok) {
        const created = await res.json();
        setEntries((prev) => prev.map((e) => (e.id === tempId ? created : e)));
        showToast.success('Entry added successfully');
      } else {
        setEntries((prev) => prev.filter((e) => e.id !== tempId));
        await handleApiError(res, 'Failed to add entry');
      }
    } catch (error) {
      console.error('Error adding entry:', error);
      setEntries((prev) => prev.filter((e) => e.id !== tempId));
      // Error already handled by handleApiError
    }
  };

  function openDeleteConfirm(id: string) {
    setDeleteConfirm({ show: true, id });
  }

  function closeDeleteConfirm() {
    setDeleteConfirm({ show: false, id: null });
  }

  async function deleteEntry() {
    const id = deleteConfirm.id;
    if (!id) return;

    setEntries((prev) => prev.filter((e) => e.id !== id));

    try {
      const res = await fetch(`${apiUrl}/time-logs/timeflow/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        loadEntries();
        await handleApiError(res, 'Failed to delete entry');
      } else {
        closeDeleteConfirm();
        showToast.success('Entry deleted successfully');
      }
    } catch (error) {
      console.error('Error deleting entry:', error);
      loadEntries();
      // Error already handled by handleApiError
    }
  }

  const handleSubmit = async () => {
    console.log('handleSubmit called, timeLogId:', timeLogId, 'entries:', entries.length);
    
    if (!timeLogId) {
      showToast.error('Error: Missing time log ID. Please close and try again.');
      return;
    }

    // Check if hours are less than 9 before submitting
    const total = entries.reduce((sum, e) => sum + (e.total_hours || 0), 0);
    if (total < 9) {
      // Show custom confirmation modal
      console.log('Total hours < 9, showing confirmation modal');
      setShowTimesheetConfirm(true);
      return;
    }

    // Proceed with clock out directly if 9+ hours
    console.log('Total hours >= 9, proceeding with clock-out');
    await performClockOut();
  };

  const performClockOut = async () => {
    if (submitting) return; // Prevent double submission
    
    if (!timeLogId) {
      showToast.error('Error: No time log ID found. Please refresh the page and try again.');
      return;
    }
    
    setSubmitting(true);
    try {
      const clockOutData = {
        time_log_id: timeLogId,
        clock_out: new Date().toISOString(),
        plan_today: null,
        asana_updated: null,
        blockers: null,
        notes: null,
        timeflow_entries: entries.map((e) => ({
          id: e.id,
          clock_in: e.clock_in,
          clock_out: e.clock_out,
          notes: e.notes,
          project_id: e.project_id,
          task_id: e.task_id,
          billable: e.billable,
          extra: e.extra,
          description: e.plan_today,
          extra_billing_reason: e.billable ? (e.extra_billing_reason || null) : null,
        })),
      };

      console.log('Attempting clock-out with data:', { time_log_id: timeLogId, entries_count: entries.length });

      const res = await fetch(`${apiUrl}/time-logs/clockout-complete`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(clockOutData),
      });

      if (!res.ok) {
        let errorMessage = 'Failed to clock out';
        try {
          const errorData = await res.json();
          errorMessage = errorData.error || errorMessage;
        } catch {
          errorMessage = `Failed to clock out (${res.status} ${res.statusText})`;
        }
        throw new Error(errorMessage);
      }

      const result = await res.json();
      console.log('Clock-out successful:', result);

      // Success - close modal and refresh
      showToast.success('Clocked out successfully');
      onSuccess();
      onClose();
    } catch (error: any) {
      console.error('Error clocking out:', error);
      const errorMsg = extractErrorMessage(error, 'Failed to clock out. Please try again.');
      showToast.error(errorMsg);
      // Don't close modal on error so user can try again
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteTimesheet = () => {
    // User wants to complete timesheet - close confirmation and let them add entries
    setShowTimesheetConfirm(false);
  };

  const handleSkipTimesheet = async () => {
    // User wants to skip - proceed with clock out
    console.log('User skipped timesheet, proceeding with clock-out');
    setShowTimesheetConfirm(false);
    // Small delay to ensure modal closes before starting clock-out
    setTimeout(async () => {
      await performClockOut();
    }, 200);
  };

  const totalHours = entries.reduce((sum, e) => sum + (e.total_hours || 0), 0);
  const formatHours = (h: number) => {
    const hours = Math.floor(h);
    const mins = Math.floor((h - hours) * 60);
    return `${hours}h ${mins}m`;
  };

  if (!isOpen) {
    console.log('ClockOutModal: isOpen is false, not rendering');
    return null;
  }

  console.log('ClockOutModal: Rendering modal, timeLogId:', timeLogId, 'submitting:', submitting);

  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-black/50 p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }} onClick={(e) => {
      // Don't close on backdrop click - force user to use buttons
      if (e.target === e.currentTarget && !submitting) {
        // Optional: allow closing on backdrop click only if not submitting
        // onClose();
      }
    }}>
      <div className="w-full max-w-4xl max-h-[90vh] overflow-y-auto rounded-2xl bg-white shadow-xl">
        <div className="sticky top-0 flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
          <h3 className="text-lg font-semibold text-slate-900">Ready to wrap up your day?</h3>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* Timeflow section */}
          <div>
            <h4 className="mb-3 text-sm font-semibold text-slate-900">Today's Timeflow</h4>
            <div className="mb-3 rounded-xl bg-slate-50 px-4 py-3">
              <div className="flex items-center justify-between">
                <span className="text-sm text-slate-600">Total hours logged:</span>
                <span className="text-lg font-bold text-slate-900">{formatHours(totalHours)}</span>
              </div>
              <div className="mt-1 text-xs text-slate-500">{entries.length} entries</div>
            </div>

            {loading ? (
              <div className="py-4 text-center text-sm text-slate-500">Loading entries...</div>
            ) : entries.length === 0 ? (
              <div className="py-4 text-center text-sm text-slate-500">No entries yet</div>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {entries.map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between rounded-lg border border-slate-200 px-4 py-3"
                  >
                    <div className="flex-1">
                      <div className="text-sm font-medium text-slate-900">
                        {entry.plan_today || 'No description'}
                      </div>
                      <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                        {entry.projects && (
                          <span className="flex items-center gap-1">
                            <FolderKanban className="h-3 w-3" />
                            {entry.projects.name}
                            {entry.projects.clients && ` - ${entry.projects.clients.company_name}`}
                          </span>
                        )}
                        <span className="flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {entry.total_hours ? formatHours(entry.total_hours) : 'Running...'}
                        </span>
                        {entry.billable && (
                          <span className="rounded bg-green-100 px-2 py-0.5 text-green-700">Billable</span>
                        )}
                        {entry.extra && (
                          <span className="rounded bg-blue-100 px-2 py-0.5 text-blue-700">Extra</span>
                        )}
                      </div>
                    </div>
                    <button
                      onClick={() => openDeleteConfirm(entry.id)}
                      className="ml-3 rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add new entry */}
            <div className="mt-4 rounded-lg border border-slate-200 p-4">
              <h5 className="mb-3 text-xs font-semibold text-slate-700">Add Entry</h5>
              <div className="space-y-3">
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Description"
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400"
                />
                <div className="relative">
                  <select
                    value={selectedProject}
                    onChange={(e) => setSelectedProject(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400"
                  >
                    <option value="">No project</option>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                        {p.clients ? ` - ${p.clients.company_name}` : ''}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowCreateProjectModal(true)}
                    className="mt-2 flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Create Project
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <ClockTimePicker
                    value={startTime}
                    onChange={setStartTime}
                    label="Start Time"
                  />
                  <span className="text-slate-500 text-sm font-medium">to</span>
                  <ClockTimePicker
                    value={endTime}
                    onChange={setEndTime}
                    label="End Time"
                  />
                </div>
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-4">
                    <label className="flex items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={billable}
                        onChange={(e) => {
                          setBillable(e.target.checked);
                          if (!e.target.checked) {
                            setExtraBillingReason('');
                          }
                        }}
                        className="rounded border-slate-300 text-brand-600"
                      />
                      <span className={billable ? 'text-green-700 font-semibold' : ''}>Billable</span>
                    </label>
                    <button
                      onClick={addEntry}
                      className="ml-auto flex items-center gap-2 rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                    >
                      <Plus className="h-4 w-4" />
                      Add
                    </button>
                  </div>
                  {billable && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600 mb-1">
                        Reason <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={extraBillingReason}
                        onChange={(e) => setExtraBillingReason(e.target.value)}
                        placeholder="Reason"
                        className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                        required
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Timesheet Completion Prompt / Success Banner */}
          {showTimesheetPrompt && (
            <div className="rounded-lg border-2 border-amber-200 bg-amber-50 p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h5 className="mb-1 text-sm font-semibold text-amber-900">
                    Incomplete Timesheet
                  </h5>
                  <p className="text-sm text-amber-800">
                    You've logged {totalHours.toFixed(1)} hours out of 9. Would you like to complete your timesheet for today?
                  </p>
                </div>
                <button
                  onClick={() => setShowTimesheetPrompt(false)}
                  className="ml-3 text-amber-600 hover:text-amber-800"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>
          )}

          {hasMetTarget && (
            <div className="mt-3 rounded-lg border-2 border-emerald-200 bg-emerald-50 p-4">
              <div className="flex items-start justify-between">
                <div className="flex-1">
                  <h5 className="mb-1 text-sm font-semibold text-emerald-900">
                    Great job!
                  </h5>
                  <p className="text-sm text-emerald-800">
                    You've completed {totalHours.toFixed(1)} hours today.
                  </p>
                </div>
              </div>
            </div>
          )}

        </div>

        <div className="sticky bottom-0 flex justify-end gap-3 border-t border-slate-200 bg-white px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-lg border border-slate-200 px-4 py-2 text-sm hover:bg-slate-50"
            disabled={submitting}
            type="button"
          >
            Cancel
          </button>
          <button
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              console.log('Clock Out button clicked, timeLogId:', timeLogId, 'submitting:', submitting);
              if (submitting) {
                console.log('Already submitting, ignoring click');
                return;
              }
              if (!timeLogId) {
                showToast.error('Error: Missing time log ID. Please close the modal and try again.');
                return;
              }
              handleSubmit();
            }}
            disabled={submitting}
            className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed"
            type="button"
          >
            {submitting ? 'Submitting...' : 'Clock Out'}
          </button>
        </div>
      </div>

      {/* Timesheet Completion Confirmation Modal */}
      {showTimesheetConfirm && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center bg-black/50 backdrop-blur-sm p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl ring-1 ring-slate-200">
            <div className="mb-6">
              <p className="text-base text-slate-900 leading-relaxed">
                Only {totalHours.toFixed(1)} hours completed from 9 hours.
                <br />
                Would you like to complete your timesheet for today?
              </p>
            </div>
            <div className="flex justify-end gap-3">
              <button
                onClick={handleSkipTimesheet}
                className="rounded-lg border border-slate-200 bg-white px-6 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors"
              >
                No thanks
              </button>
              <button
                onClick={handleCompleteTimesheet}
                className="rounded-lg bg-brand-600 px-6 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 transition-colors"
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Entry Confirmation Dialog */}
      <ConfirmDialog
        isOpen={deleteConfirm.show}
        onClose={closeDeleteConfirm}
        onConfirm={deleteEntry}
        title="Delete Entry?"
        message="Are you sure you want to delete this time entry? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        confirmVariant="danger"
      />

      {/* Create Project Modal */}
      {showCreateProjectModal && (
        <>
          <div className="fixed inset-0 z-[60] bg-black/50" style={{ top: 0, left: 0, right: 0, bottom: 0 }} onClick={() => setShowCreateProjectModal(false)} />
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
            <div
              className="w-full max-w-md rounded-xl bg-white shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="border-b border-slate-200 px-6 py-4">
                <h2 className="text-lg font-semibold text-slate-900">Create New Project</h2>
                <p className="mt-1 text-sm text-slate-600">Add a new project to track your work</p>
              </div>
              <div className="px-6 py-4 space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Project Name <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={newProjectName}
                    onChange={(e) => setNewProjectName(e.target.value)}
                    placeholder="Enter project name"
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-100"
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && newProjectName.trim()) {
                        createProject();
                      }
                    }}
                    autoFocus
                  />
                </div>
              </div>
              <div className="border-t border-slate-200 px-6 py-4 flex justify-end gap-3">
                <button
                  onClick={() => {
                    setShowCreateProjectModal(false);
                    setNewProjectName('');
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  disabled={creatingProject}
                >
                  Cancel
                </button>
                <button
                  onClick={createProject}
                  disabled={creatingProject || !newProjectName.trim()}
                  className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {creatingProject ? 'Creating...' : 'Create Project'}
                </button>
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

