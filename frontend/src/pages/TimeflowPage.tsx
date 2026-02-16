import { useEffect, useState, useCallback, useRef } from 'react';
import { useAuth } from '../context/AuthProvider';
import { Plus, X, MoreVertical, DollarSign, Calendar, Search } from 'lucide-react';
import ClockTimePicker from '../components/ClockTimePicker';
import { API_URL } from '../lib/api';
import { handleApiError, validateRequired, showToast } from '../lib/errorHandler';
import ConfirmDialog from '../components/ConfirmDialog';
import LoadingSpinner from '../components/LoadingSpinner';
import LoadingButton from '../components/LoadingButton';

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

type Task = {
  id: string;
  title: string;
  description?: string | null;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  due_date?: string | null;
  project_id?: string | null;
  created_by?: string | null;
  assigned_to?: string | null;
  assigned_by?: string | null;
  user_id?: string | null;
  created_at: string;
  updated_at: string;
};

type UserOption = {
  id: string;
  full_name: string | null;
  email: string;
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
  reason?: string | null;
  project_id?: string | null;
  task_id?: string | null;
  created_at: string;
  projects?: Project | null;
  entry_color?: string | null; // Custom color for entry
  paused?: boolean; // Whether this entry is paused
};

// Timer functionality removed - using manual time entry

// Deduplicate entries by ID
function deduplicateEntries(entriesList: TimeflowEntry[]): TimeflowEntry[] {
  const seen = new Set<string>();
  const result: TimeflowEntry[] = [];

  for (const entry of entriesList) {
    if (!seen.has(entry.id)) {
      seen.add(entry.id);
      result.push(entry);
    }
  }

  return result;
}

export default function TimeflowPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';
  const currentUserId = profile?.id || '';

  const [entries, setEntriesRaw] = useState<TimeflowEntry[]>([]);
  const entriesRef = useRef<TimeflowEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [projects, setProjects] = useState<Project[]>([]);
  const [clients, setClients] = useState<Array<{ id: string; company_name: string }>>([]);
  const [showCreateProjectModal, setShowCreateProjectModal] = useState(false);
  const [deleteConfirm, setDeleteConfirm] = useState<{ show: boolean; id: string | null }>({ show: false, id: null });
  const [newProjectName, setNewProjectName] = useState('');
  const [newProjectClientId, setNewProjectClientId] = useState<string>('');
  const [creatingProject, setCreatingProject] = useState(false);

  // Wrapper that ALWAYS deduplicates
  const setEntries = useCallback((updater: TimeflowEntry[] | ((prev: TimeflowEntry[]) => TimeflowEntry[])) => {
    setEntriesRaw((prev) => {
      const newEntries = typeof updater === 'function' ? updater(prev) : updater;
      const deduplicated = deduplicateEntries(newEntries);
      entriesRef.current = deduplicated;
      return deduplicated;
    });
  }, []);

  const operationInProgress = useRef(false);

  // New entry form (top bar) - manual time entry with time range
  const [newDescription, setNewDescription] = useState('');
  const [newProjectId, setNewProjectId] = useState('');
  const [newBillable, setNewBillable] = useState(false);
  const [newExtraBillingReason, setNewExtraBillingReason] = useState('');
  const [newStartTime, setNewStartTime] = useState('');
  const [newEndTime, setNewEndTime] = useState('');
  const [showProjectDropdown, setShowProjectDropdown] = useState(false);

  // Entry editing
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [editDescription, setEditDescription] = useState('');
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [editingTimeRangeId, setEditingTimeRangeId] = useState<string | null>(null);
  const [editStartTime, setEditStartTime] = useState('');
  const [editEndTime, setEditEndTime] = useState('');
  const [editingBillingReasonId, setEditingBillingReasonId] = useState<string | null>(null);
  const [editBillingReason, setEditBillingReason] = useState('');
  const [colorModalEntryId, setColorModalEntryId] = useState<string | null>(null);
  const [menuOpenId, setMenuOpenId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedProjectFilter, setSelectedProjectFilter] = useState<string>('');

  // Task management state
  const [_tasks, setTasks] = useState<Task[]>([]);
  const [_users, setUsers] = useState<UserOption[]>([]);
  const [_loadingTasks, setLoadingTasks] = useState(false);
  const [_taskFilter, _setTaskFilter] = useState<'all' | 'assigned_to_me' | 'created_by_me'>('all');
  const [_showTaskModal, _setShowTaskModal] = useState(false);
  const [_editingTask, _setEditingTask] = useState<Task | null>(null);
  const [_newTaskTitle, _setNewTaskTitle] = useState('');
  const [_newTaskDescription, _setNewTaskDescription] = useState('');
  const [_newTaskPriority, _setNewTaskPriority] = useState<'low' | 'medium' | 'high' | 'urgent'>('medium');
  const [_newTaskDueDate, _setNewTaskDueDate] = useState('');
  const [_newTaskProjectId, _setNewTaskProjectId] = useState('');
  const [_newTaskAssignedTo, _setNewTaskAssignedTo] = useState<string>('');


  const loadEntries = useCallback(async () => {
    if (!token || !currentUserId || operationInProgress.current) return;

    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/time-logs/timeflow/today`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        const entriesList = Array.isArray(data) ? data : [];
        console.log('Loaded entries from API:', entriesList.length, entriesList);

        // Parse entry_color from notes if stored as JSON
        const parsedEntries = entriesList.map((entry: any) => {
          let entry_color: string | null = null;
          if (entry.notes) {
            try {
              const parsed = JSON.parse(entry.notes);
              if (parsed.entry_color) {
                entry_color = parsed.entry_color;
              }
            } catch {
              // If notes is not JSON, treat as regular notes
            }
          }
          return { ...entry, entry_color };
        });

        const uniqueEntries = deduplicateEntries(parsedEntries);
        console.log('Setting entries:', uniqueEntries.length);
        entriesRef.current = uniqueEntries;
        setEntries(uniqueEntries);
      } else {
        console.error('Failed to load entries:', res.status);
      }
    } catch (error) {
      console.error('Error loading timeflow entries:', error);
    } finally {
      setLoading(false);
    }
  }, [token, currentUserId, setEntries]);

  const loadProjects = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/projects`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setProjects(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error('Error loading projects:', error);
    }
  }, [token]);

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
  }, [token]);

  const loadTasks = useCallback(async () => {
    if (!token) return;
    setLoadingTasks(true);
    try {
      const res = await fetch(`${API_URL}/tasks`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setTasks(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error('Error loading tasks:', error);
    } finally {
      setLoadingTasks(false);
    }
  }, [token]);

  const loadUsers = useCallback(async () => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/people/list`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setUsers(Array.isArray(data) ? data : []);
      }
    } catch (error) {
      console.error('Error loading users:', error);
    }
  }, [token]);

  useEffect(() => {
    if (token && currentUserId) {
      loadEntries();
      loadProjects();
      loadClients();
      loadTasks();
      loadUsers();
    }
  }, [token, currentUserId, loadEntries, loadProjects, loadClients, loadTasks, loadUsers]);

  const _formatTime = (seconds: number) => {
    const hours = Math.floor(seconds / 3600);
    const mins = Math.floor((seconds % 3600) / 60);
    const secs = seconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
  };

  // Format duration in hours as explicit duration (e.g., "5h 30m" or "2h" or "45m")
  const formatHours = (hours: number) => {
    if (!hours || hours === 0) return '0h';

    const h = Math.floor(hours);
    const m = Math.round((hours - h) * 60);

    // Handle edge case where rounding minutes gives us 60
    const finalHours = m === 60 ? h + 1 : h;
    const finalMinutes = m === 60 ? 0 : m;

    if (finalHours === 0) {
      return `${finalMinutes}m`;
    } else if (finalMinutes === 0) {
      return `${finalHours}h`;
    } else {
      return `${finalHours}h ${finalMinutes}m`;
    }
  };

  // Helper functions for time range conversion
  // Convert time string (HH:MM) to Date object for today
  const timeStringToDate = (timeStr: string, date: Date = new Date()): Date => {
    const [hours, minutes] = timeStr.split(':').map(Number);
    const result = new Date(date);
    result.setHours(hours, minutes, 0, 0);
    return result;
  };

  // Convert Date to time string (HH:MM)
  const dateToTimeString = (date: Date): string => {
    return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`;
  };

  // Format time for display (12-hour format with am/pm)
  const formatTime12Hour = (timeStr: string): string => {
    const [hours, minutes] = timeStr.split(':').map(Number);
    const period = hours >= 12 ? 'pm' : 'am';
    const displayHours = hours === 0 ? 12 : hours > 12 ? hours - 12 : hours;
    return `${displayHours}:${String(minutes).padStart(2, '0')}${period}`;
  };

  // Calculate duration in decimal hours from start and end time strings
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

  const formatTimeRange = (clockIn: string, clockOut: string | null | undefined) => {
    const start = new Date(clockIn);
    const end = clockOut ? new Date(clockOut) : new Date();
    const startTime = dateToTimeString(start);
    const endTime = clockOut ? dateToTimeString(end) : '...';
    return `${formatTime12Hour(startTime)} - ${endTime === '...' ? '...' : formatTime12Hour(endTime)}`;
  };

  const formatDateHeader = (date: Date) => {
    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return `${days[date.getDay()]}, ${months[date.getMonth()]} ${date.getDate()}`;
  };

  // Filter entries based on search query and project filter
  const filteredEntries = (() => {
    let filtered = entries;

    // Filter by project if selected
    if (selectedProjectFilter) {
      filtered = filtered.filter(entry => entry.project_id === selectedProjectFilter);
    }

    // Filter by search query if provided
    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase().trim();
      filtered = filtered.filter(entry => {
        const description = (entry.plan_today || '').toLowerCase();
        const projectName = (entry.projects?.name || '').toLowerCase();
        const clientName = (entry.projects?.clients?.company_name || '').toLowerCase();

        return description.includes(query) ||
          projectName.includes(query) ||
          clientName.includes(query);
      });
    }

    return filtered;
  })();

  // Group entries by date only (flat list, no subtasks)
  const groupedEntries = (() => {
    const groups: { [key: string]: TimeflowEntry[] } = {};
    filteredEntries.forEach(entry => {
      const date = new Date(entry.clock_in);
      const dateKey = date.toISOString().split('T')[0];
      if (!groups[dateKey]) {
        groups[dateKey] = [];
      }
      groups[dateKey].push(entry);
    });

    // Sort each date group by clock_in (newest first)
    Object.keys(groups).forEach(dateKey => {
      groups[dateKey].sort((a, b) => new Date(b.clock_in).getTime() - new Date(a.clock_in).getTime());
    });

    return groups;
  })();

  const getDailyTotal = (dateKey: string) => {
    return (groupedEntries[dateKey] || [])
      .filter(e => e.total_hours)
      .reduce((sum, e) => sum + (e.total_hours || 0), 0);
  };


  const sortedDateKeys = Object.keys(groupedEntries).sort((a, b) => b.localeCompare(a));

  const createProject = async () => {
    if (!validateRequired(newProjectName, 'Project name')) {
      return;
    }

    setCreatingProject(true);
    try {
      const payload: { name: string; client_id?: string | null } = {
        name: newProjectName.trim(),
      };

      if (newProjectClientId) {
        payload.client_id = newProjectClientId;
      }

      const res = await fetch(`${API_URL}/projects`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        await handleApiError(res, 'Failed to create project');
        return;
      }

      const newProject = await res.json();

      // Reload projects to get the full data with client info
      await loadProjects();

      // Select the newly created project
      setNewProjectId(newProject.id);

      // Reset form
      setNewProjectName('');
      setNewProjectClientId('');
      setShowCreateProjectModal(false);

      showToast.success('Project created successfully');
    } catch (error) {
      // Error already handled by handleApiError or network error
      console.error('Error creating project:', error);
    } finally {
      setCreatingProject(false);
    }
  };

  const addManualEntry = async () => {
    if (operationInProgress.current) {
      showToast.error('Please wait for the current operation to complete');
      return;
    }

    if (!validateRequired(newDescription, 'Description')) {
      return;
    }

    if (!newStartTime || !newEndTime) {
      showToast.error('Please select both start and end times');
      return;
    }

    if (newBillable && !newExtraBillingReason.trim()) {
      showToast.error('Reason for Extra Billing is required when Billables is enabled');
      return;
    }

    // Validate time format (HH:MM)
    const timeRegex = /^([0-1]?[0-9]|2[0-3]):[0-5][0-9]$/;
    if (!timeRegex.test(newStartTime) || !timeRegex.test(newEndTime)) {
      showToast.error('Please enter valid times in HH:MM format');
      return;
    }

    const totalHours = calculateDuration(newStartTime, newEndTime);

    if (totalHours <= 0) {
      showToast.error('End time must be after start time');
      return;
    }

    operationInProgress.current = true;

    const today = new Date();
    const clockIn = timeStringToDate(newStartTime, today);
    const clockOut = timeStringToDate(newEndTime, today);
    // Handle case where end time is next day
    if (clockOut < clockIn) {
      clockOut.setDate(clockOut.getDate() + 1);
    }

    const tempId = `temp-${Date.now()}-${Math.random()}`;

    // Store values before clearing form
    const descriptionToSave = newDescription;
    const projectIdToSave = newProjectId;
    const billableToSave = newBillable;

    const optimisticEntry: TimeflowEntry = {
      id: tempId,
      user_id: currentUserId,
      clock_in: clockIn.toISOString(),
      clock_out: clockOut.toISOString(),
      total_hours: totalHours,
      notes: null,
      plan_today: descriptionToSave,
      billable: billableToSave,
      extra: false,
      project_id: projectIdToSave || null,
      task_id: null,
      created_at: today.toISOString(),
      projects: projectIdToSave ? projects.find((p) => p.id === projectIdToSave) || null : null,
    };

    setEntries((prev) => {
      const cleaned = prev.filter((e) => !e.id.startsWith('temp-'));
      return deduplicateEntries([optimisticEntry, ...cleaned]);
    });

    // Clear form after storing values
    setNewDescription('');
    setNewProjectId('');
    setNewBillable(false);
    setNewExtraBillingReason('');
    setNewStartTime('');
    setNewEndTime('');

    try {
      const res = await fetch(`${API_URL}/time-logs/timeflow`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clock_in: clockIn.toISOString(),
          clock_out: clockOut.toISOString(),
          total_hours: totalHours,
          notes: null,
          project_id: projectIdToSave || null,
          billable: billableToSave,
          extra: false,
          description: descriptionToSave,
          extra_billing_reason: billableToSave ? newExtraBillingReason.trim() : null,
          reason: null,
        }),
      });

      if (res.ok) {
        const created = await res.json();
        console.log('Entry created successfully:', created);
        setEntries((prev) => {
          let cleaned = prev.filter((e) => e.id !== tempId);
          const existingIndex = cleaned.findIndex((e) => e.id === created.id);
          if (existingIndex >= 0) {
            cleaned[existingIndex] = { ...created };
            const result = deduplicateEntries(cleaned);
            console.log('Updated entries (existing):', result.length);
            return result;
          }
          // Add the created entry with proper project data if available
          const createdWithProject = {
            ...created,
            projects: created.project_id ? projects.find((p) => p.id === created.project_id) || null : null,
          };
          const result = deduplicateEntries([createdWithProject, ...cleaned]);
          console.log('Updated entries (new):', result.length, result);
          return result;
        });
        // Don't call loadEntries() here - we already have the created entry
        // This prevents the entry from disappearing due to backend timing issues
      } else {
        setEntries((prev) => prev.filter((e) => e.id !== tempId));
        await handleApiError(res, 'Failed to add time entry');
      }
    } catch (error) {
      console.error('Error adding time entry:', error);
      setEntries((prev) => prev.filter((e) => e.id !== tempId));
      // Error already handled by handleApiError or network error
    } finally {
      operationInProgress.current = false;
    }
  };

  const updateEntryTimeRange = async (entryId: string, startTime: string, endTime: string) => {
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

    try {
      const entry = entries.find(e => e.id === entryId);
      if (!entry) return;

      // Use the date from the original clock_in
      const originalDate = new Date(entry.clock_in);
      const clockIn = timeStringToDate(startTime, originalDate);
      const clockOut = timeStringToDate(endTime, originalDate);
      // Handle case where end time is next day
      if (clockOut < clockIn) {
        clockOut.setDate(clockOut.getDate() + 1);
      }

      const res = await fetch(`${API_URL}/time-logs/timeflow/${entryId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          clock_in: clockIn.toISOString(),
          clock_out: clockOut.toISOString(),
          total_hours: totalHours,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setEntries((prev) => {
          const entry = prev.find((e) => e.id === entryId);
          const entry_color = entry?.entry_color || null;
          return deduplicateEntries(prev.map((e) => (e.id === entryId ? { ...updated, entry_color } : e)));
        });
        setEditingTimeRangeId(null);
        showToast.success('Time range updated successfully');
      } else {
        await handleApiError(res, 'Failed to update time range');
      }
    } catch (error) {
      console.error('Error updating time range:', error);
      // Error already handled by handleApiError or network error
    }
  };



  const updateEntryDescription = async (entryId: string, description: string) => {
    try {
      const res = await fetch(`${API_URL}/time-logs/timeflow/${entryId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          description,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setEntries((prev) => {
          const entry = prev.find((e) => e.id === entryId);
          const entry_color = entry?.entry_color || null;
          return deduplicateEntries(prev.map((e) => (e.id === entryId ? { ...updated, entry_color } : e)));
        });
      }
    } catch (error) {
      console.error('Error updating description:', error);
    }
  };

  const updateEntryProject = async (entryId: string, projectId: string | null) => {
    try {
      const res = await fetch(`${API_URL}/time-logs/timeflow/${entryId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          project_id: projectId,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setEntries((prev) => {
          const entry = prev.find(e => e.id === entryId);
          return deduplicateEntries(prev.map((e) => (e.id === entryId ? { ...updated, entry_color: entry?.entry_color } : e)));
        });
        loadEntries(); // Reload to get project data
      }
    } catch (error) {
      console.error('Error updating project:', error);
    }
  };

  const updateBillingReason = async (entryId: string, reason: string, shouldToggleBillable: boolean = false) => {
    try {
      const res = await fetch(`${API_URL}/time-logs/timeflow/${entryId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          extra_billing_reason: reason.trim() || null,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setEntries((prev) => {
          const entry = prev.find(e => e.id === entryId);
          return deduplicateEntries(prev.map((e) => (e.id === entryId ? { ...updated, entry_color: entry?.entry_color } : e)));
        });
        setEditingBillingReasonId(null);
        setEditBillingReason('');
        showToast.success('Billing reason updated');

        // If we should toggle billable after saving reason, do it now
        if (shouldToggleBillable) {
          // Small delay to ensure state is updated
          setTimeout(() => {
            toggleBillable(entryId, false);
          }, 100);
        }
      } else {
        const errorData = await res.json().catch(() => ({}));
        showToast.error(errorData.error || 'Failed to update billing reason');
      }
    } catch (error) {
      console.error('Error updating billing reason:', error);
      showToast.error('Failed to update billing reason');
    }
  };

  const toggleBillable = async (entryId: string, currentBillable: boolean) => {
    // If toggling to true, check if reason exists
    if (!currentBillable) {
      const entry = entries.find(e => e.id === entryId);
      if (!entry?.extra_billing_reason || !entry.extra_billing_reason.trim()) {
        // Open inline editor for billing reason instead of showing error
        setEditingBillingReasonId(entryId);
        setEditBillingReason('');
        showToast.info('Please add a reason for billing');
        return;
      }
    }

    try {
      const res = await fetch(`${API_URL}/time-logs/timeflow/${entryId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          billable: !currentBillable,
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setEntries((prev) => {
          const entry = prev.find(e => e.id === entryId);
          return deduplicateEntries(prev.map((e) => (e.id === entryId ? { ...updated, entry_color: entry?.entry_color } : e)));
        });
      } else {
        const errorData = await res.json().catch(() => ({}));
        showToast.error(errorData.error || 'Failed to toggle billable status');
      }
    } catch (error) {
      console.error('Error toggling billable:', error);
      showToast.error('Failed to toggle billable status');
    }
  };

  const updateEntryColor = async (entryId: string, color: string | null) => {
    // Store color in notes as JSON
    const entry = entries.find(e => e.id === entryId);
    if (!entry) return;

    const notesData = { entry_color: color };
    try {
      const res = await fetch(`${API_URL}/time-logs/timeflow/${entryId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          notes: JSON.stringify(notesData),
        }),
      });

      if (res.ok) {
        const updated = await res.json();
        setEntries((prev) => {
          return deduplicateEntries(prev.map((e) => (e.id === entryId ? { ...updated, entry_color: color } : e)));
        });
      }
    } catch (error) {
      console.error('Error updating color:', error);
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
      const res = await fetch(`${API_URL}/time-logs/timeflow/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (!res.ok) {
        loadEntries();
        await handleApiError(res, 'Failed to delete entry');
      } else {
        showToast.success('Entry deleted successfully');
      }
    } catch (error) {
      console.error('Error deleting entry:', error);
      loadEntries();
      // Error already handled by handleApiError or network error
    }
  };

  // Color palette for entry colors (lighter, muted tones)
  const colorPalette = [
    '#A8D5BA', '#B8E6D1', '#F5D5A3', '#F5B7B1', '#D4C5F0',
    '#F5B8D9', '#B3E5FC', '#C5E1A5', '#FFCCBC', '#C5CAE9',
  ];

  // Helper function to convert hex to rgba with opacity
  const hexToRgba = (hex: string, opacity: number) => {
    const r = parseInt(hex.slice(1, 3), 16);
    const g = parseInt(hex.slice(3, 5), 16);
    const b = parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${opacity})`;
  };


  return (
    <div className="space-y-6">
      {/* Top Bar - New Entry Form */}
      <div className="rounded-lg bg-white p-4 shadow-sm ring-1 ring-slate-100">
        <div className="flex items-center gap-3">
          <input
            type="text"
            value={newDescription}
            onChange={(e) => setNewDescription(e.target.value)}
            placeholder="What are you working on?"
            className="flex-1 rounded-lg border border-slate-200 bg-transparent px-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-brand-400 focus:ring-1 focus:ring-brand-100"
            onKeyDown={(e) => {
              if (e.key === 'Enter' && newDescription.trim() && newStartTime && newEndTime) {
                addManualEntry();
              }
            }}
          />
          <div className="relative">
            <button
              onClick={() => setShowProjectDropdown(!showProjectDropdown)}
              className="flex items-center gap-1 rounded-full bg-brand-50 px-3 py-2 text-sm font-medium text-brand-600 hover:bg-brand-100"
            >
              <Plus className="h-4 w-4" />
              {newProjectId ? projects.find(p => p.id === newProjectId)?.name || 'Project' : 'Project'}
            </button>
            {showProjectDropdown && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setShowProjectDropdown(false)} />
                <div className="absolute right-0 top-full z-20 mt-1 w-64 rounded-lg border border-slate-200 bg-white shadow-lg">
                  <div className="max-h-60 overflow-y-auto p-1">
                    <button
                      onClick={() => {
                        setShowProjectDropdown(false);
                        setShowCreateProjectModal(true);
                      }}
                      className="w-full rounded px-3 py-2 text-left text-sm font-medium text-brand-600 hover:bg-brand-50 flex items-center gap-2 mb-1"
                    >
                      <Plus className="h-4 w-4" />
                      Create Project
                    </button>
                    <div className="border-t border-slate-200 mb-1"></div>
                    {projects.map((p) => (
                      <button
                        key={p.id}
                        onClick={() => {
                          setNewProjectId(p.id);
                          setShowProjectDropdown(false);
                        }}
                        className="w-full rounded px-3 py-2 text-left text-sm hover:bg-slate-50"
                      >
                        {p.name}
                        {p.clients && ` - ${p.clients.company_name}`}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
          <div className="flex items-center gap-2">
            <ClockTimePicker
              value={newStartTime}
              onChange={setNewStartTime}
              label="Start Time"
            />
            <span className="text-slate-500 text-sm font-medium">to</span>
            <ClockTimePicker
              value={newEndTime}
              onChange={setNewEndTime}
              label="End Time"
            />
          </div>
          <div className="flex items-center gap-2 border-l border-slate-200 pl-2">
            <button
              onClick={() => {
                setNewBillable(!newBillable);
                if (newBillable) {
                  setNewExtraBillingReason('');
                }
              }}
              className={`p-1.5 rounded transition-colors ${newBillable
                  ? 'bg-green-100 text-green-700 hover:bg-green-200'
                  : 'text-slate-400 hover:text-green-600 hover:bg-green-50'
                }`}
              title="Billable"
            >
              <DollarSign className="h-4 w-4" />
            </button>
          </div>
          {newBillable && (
            <div className="flex-1">
              <input
                type="text"
                value={newExtraBillingReason}
                onChange={(e) => setNewExtraBillingReason(e.target.value)}
                placeholder="Extra Billing Reason"
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                required
              />
            </div>
          )}
          <button
            onClick={addManualEntry}
            disabled={!newDescription.trim() || !newStartTime || !newEndTime || (newBillable && !newExtraBillingReason.trim()) || operationInProgress.current}
            className="rounded-lg bg-brand-600 px-6 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
          >
            ADD
          </button>
        </div>

        {/* Search and Filter Bar */}
        <div className="mt-4 pt-4 border-t border-slate-200">
          <div className="flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search tasks by description, project, or client..."
                className="w-full rounded-lg border border-slate-200 bg-transparent pl-10 pr-3 py-2 text-sm outline-none placeholder:text-slate-400 focus:border-brand-400 focus:ring-1 focus:ring-brand-100"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  title="Clear search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            <div className="flex items-center gap-2 border-l border-slate-200 pl-3">
              <select
                value={selectedProjectFilter}
                onChange={(e) => setSelectedProjectFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-100 min-w-[180px]"
              >
                <option value="">All Projects</option>
                {projects.map((project) => (
                  <option key={project.id} value={project.id}>
                    {project.name}
                    {project.clients && ` - ${project.clients.company_name}`}
                  </option>
                ))}
              </select>
              {selectedProjectFilter && (
                <button
                  onClick={() => setSelectedProjectFilter('')}
                  className="p-1.5 text-slate-400 hover:text-slate-600 rounded hover:bg-slate-50"
                  title="Clear project filter"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Entries List - Grouped by Date (Image 1) */}
      {loading ? (
        <div className="rounded-lg bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <LoadingSpinner size="md" text="Loading timeflow entries..." />
        </div>
      ) : entries.length === 0 ? (
        <div className="rounded-lg bg-white p-8 text-center text-sm text-slate-500 shadow-sm ring-1 ring-slate-100">No entries yet. Add a time entry to begin tracking!</div>
      ) : (
        <div className="space-y-4">
          {sortedDateKeys.map((dateKey) => {
            const dateEntries = groupedEntries[dateKey];
            const date = new Date(dateKey);
            const dailyTotal = getDailyTotal(dateKey);

            return (
              <div key={dateKey} className="rounded-lg bg-white shadow-sm ring-1 ring-slate-100">
                {/* Date Header */}
                <div className="flex items-center justify-between border-b border-slate-100 bg-slate-50 px-4 py-3">
                  <div className="text-sm text-slate-600">{formatDateHeader(date)}</div>
                  <div className="text-sm font-bold text-slate-900">
                    Total: {formatHours(dailyTotal)}
                  </div>
                </div>

                {/* Entries for this date */}
                <div className="divide-y divide-slate-100">
                  {dateEntries.map((entry, idx) => {
                    const entryColor = entry.entry_color || entry.projects?.color || '#A8D5BA';
                    const backgroundColor = hexToRgba(entryColor, 0.1);
                    const borderColor = hexToRgba(entryColor, 0.3);

                    return (
                      <div
                        key={entry.id}
                        className="flex items-center gap-3 px-4 py-3 rounded transition-colors"
                        style={{
                          backgroundColor,
                          borderLeft: `4px solid ${borderColor}`,
                        }}
                      >
                        {/* Description Input */}
                        {editingEntryId === entry.id ? (
                          <input
                            type="text"
                            value={editDescription}
                            onChange={(e) => setEditDescription(e.target.value)}
                            onBlur={() => {
                              if (editDescription !== entry.plan_today) {
                                updateEntryDescription(entry.id, editDescription);
                              }
                              setEditingEntryId(null);
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                setEditingEntryId(null);
                                if (editDescription !== entry.plan_today) {
                                  updateEntryDescription(entry.id, editDescription);
                                }
                              }
                              if (e.key === 'Escape') {
                                setEditingEntryId(null);
                                setEditDescription(entry.plan_today || '');
                              }
                            }}
                            className="flex-1 rounded border border-slate-200 bg-white px-2 py-1 text-sm outline-none focus:border-brand-400"
                            autoFocus
                          />
                        ) : (
                          <div className="flex-1">
                            <input
                              type="text"
                              value={entry.plan_today || ''}
                              placeholder="Add description"
                              onChange={() => { }}
                              onClick={() => {
                                setEditingEntryId(entry.id);
                                setEditDescription(entry.plan_today || '');
                              }}
                              className="w-full rounded border-transparent bg-transparent px-2 py-1 text-sm outline-none hover:border-slate-200 focus:border-brand-400"
                            />
                            {entry.reason && (
                              <div className="px-2 text-xs text-slate-500 mt-0.5">
                                Reason: {entry.reason}
                              </div>
                            )}
                          </div>
                        )}

                        {/* Project Button */}
                        <div className="relative">
                          <button
                            onClick={() => setEditingProjectId(editingProjectId === entry.id ? null : entry.id)}
                            className="flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-medium text-brand-600 hover:bg-brand-100"
                          >
                            <Plus className="h-3 w-3" />
                            {entry.projects ? entry.projects.name : 'No Project'}
                          </button>
                          {editingProjectId === entry.id && (
                            <>
                              <div className="fixed inset-0 z-10" onClick={() => setEditingProjectId(null)} />
                              <div className="absolute right-0 top-full z-20 mt-1 w-64 rounded-lg border border-slate-200 bg-white shadow-lg">
                                <div className="max-h-60 overflow-y-auto p-1">
                                  <button
                                    onClick={() => {
                                      setEditingProjectId(null);
                                      setShowCreateProjectModal(true);
                                    }}
                                    className="w-full rounded px-3 py-2 text-left text-sm font-medium text-brand-600 hover:bg-brand-50 flex items-center gap-2 mb-1"
                                  >
                                    <Plus className="h-4 w-4" />
                                    Create Project
                                  </button>
                                  <div className="border-t border-slate-200 mb-1"></div>
                                  <button
                                    onClick={() => {
                                      updateEntryProject(entry.id, null);
                                      setEditingProjectId(null);
                                    }}
                                    className="w-full rounded px-3 py-2 text-left text-sm text-slate-500 hover:bg-slate-50"
                                  >
                                    No Project
                                  </button>
                                  {projects.map((p) => (
                                    <button
                                      key={p.id}
                                      onClick={() => {
                                        updateEntryProject(entry.id, p.id);
                                        setEditingProjectId(null);
                                      }}
                                      className="w-full rounded px-3 py-2 text-left text-sm hover:bg-slate-50"
                                    >
                                      {p.name}
                                      {p.clients && ` - ${p.clients.company_name}`}
                                    </button>
                                  ))}
                                </div>
                              </div>
                            </>
                          )}
                        </div>

                        {/* Billing Reason - Editable */}
                        {(entry.billable || editingBillingReasonId === entry.id) && (
                          <div className="flex items-center gap-2">
                            {editingBillingReasonId === entry.id ? (
                              <div className="flex items-center gap-2">
                                <input
                                  type="text"
                                  value={editBillingReason}
                                  onChange={(e) => setEditBillingReason(e.target.value)}
                                  placeholder="Reason for billing..."
                                  className="flex-1 rounded border border-slate-300 px-2 py-1 text-xs outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-100"
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      if (editBillingReason.trim()) {
                                        const wasNotBillable = !entry.billable;
                                        updateBillingReason(entry.id, editBillingReason, wasNotBillable);
                                      }
                                    } else if (e.key === 'Escape') {
                                      setEditingBillingReasonId(null);
                                      setEditBillingReason('');
                                    }
                                  }}
                                  autoFocus
                                />
                                <button
                                  onClick={() => {
                                    if (editBillingReason.trim()) {
                                      const wasNotBillable = !entry.billable;
                                      updateBillingReason(entry.id, editBillingReason, wasNotBillable);
                                    }
                                  }}
                                  className="rounded bg-brand-600 px-2 py-1 text-xs font-medium text-white hover:bg-brand-700"
                                >
                                  Save
                                </button>
                                <button
                                  onClick={() => {
                                    setEditingBillingReasonId(null);
                                    setEditBillingReason('');
                                  }}
                                  className="rounded bg-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-300"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <div
                                className="flex items-center gap-1 text-xs text-slate-600 cursor-pointer hover:text-brand-600"
                                onClick={() => {
                                  setEditingBillingReasonId(entry.id);
                                  setEditBillingReason(entry.extra_billing_reason || '');
                                }}
                                title="Click to edit billing reason"
                              >
                                <span className="font-medium">Billing:</span>
                                <span className={entry.extra_billing_reason ? '' : 'text-slate-400 italic'}>
                                  {entry.extra_billing_reason || 'No reason added'}
                                </span>
                              </div>
                            )}
                          </div>
                        )}

                        {/* Icons */}
                        <div className="flex items-center gap-2 border-l border-dotted border-slate-300 pl-2">
                          <button
                            onClick={() => toggleBillable(entry.id, entry.billable)}
                            className={`p-1 rounded transition-colors ${entry.billable
                                ? 'bg-green-100 text-green-700 hover:bg-green-200'
                                : 'text-slate-400 hover:text-green-600 hover:bg-green-50'
                              }`}
                            title={entry.billable ? 'Mark as non-billable' : 'Mark as billable'}
                          >
                            <DollarSign className="h-4 w-4" />
                          </button>
                          <button
                            onClick={() => setColorModalEntryId(entry.id)}
                            className="p-1 text-slate-400 hover:text-slate-600"
                            title="Change color"
                          >
                            <Calendar className="h-4 w-4" />
                          </button>
                        </div>

                        {/* Time Range - Editable */}
                        {editingTimeRangeId === entry.id ? (
                          <div className="flex items-center gap-2">
                            <ClockTimePicker
                              value={editStartTime}
                              onChange={setEditStartTime}
                              label="Start Time"
                            />
                            <span className="text-slate-500 text-xs font-medium">to</span>
                            <ClockTimePicker
                              value={editEndTime}
                              onChange={setEditEndTime}
                              label="End Time"
                            />
                            <button
                              onClick={() => {
                                updateEntryTimeRange(entry.id, editStartTime, editEndTime);
                              }}
                              className="ml-2 rounded bg-brand-600 px-2 py-1 text-xs font-medium text-white hover:bg-brand-700"
                            >
                              Save
                            </button>
                            <button
                              onClick={() => {
                                setEditingTimeRangeId(null);
                                setEditStartTime('');
                                setEditEndTime('');
                              }}
                              className="ml-1 rounded bg-slate-200 px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-300"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div
                              className="text-sm text-slate-600 cursor-pointer hover:text-brand-600"
                              onClick={() => {
                                setEditingTimeRangeId(entry.id);
                                const start = new Date(entry.clock_in);
                                const end = entry.clock_out ? new Date(entry.clock_out) : new Date();
                                setEditStartTime(dateToTimeString(start));
                                setEditEndTime(dateToTimeString(end));
                              }}
                              title="Click to edit time range"
                            >
                              {formatTimeRange(entry.clock_in, entry.clock_out)}
                            </div>
                            <div className="text-sm font-bold text-slate-900">
                              {entry.total_hours ? formatHours(entry.total_hours) : '0h'}
                            </div>
                          </div>
                        )}

                        {/* More Options */}
                        <div className="relative">
                          <button
                            onClick={() => setMenuOpenId(menuOpenId === entry.id ? null : entry.id)}
                            className="p-2 text-slate-400 hover:text-slate-600"
                          >
                            <MoreVertical className="h-4 w-4" />
                          </button>
                          {menuOpenId === entry.id && (
                            <>
                              <div className="fixed inset-0 z-10" onClick={() => setMenuOpenId(null)} />
                              <div className="absolute right-0 top-full z-20 mt-1 w-40 rounded-lg border border-slate-200 bg-white shadow-lg">
                                <div className="py-1">
                                  <button
                                    onClick={() => {
                                      openDeleteConfirm(entry.id);
                                      setMenuOpenId(null);
                                    }}
                                    className="w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-slate-50"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Color Modal */}
      {colorModalEntryId && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/30 p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Choose Color</h3>
              <button
                onClick={() => setColorModalEntryId(null)}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="space-y-4">
              <div className="grid grid-cols-5 gap-3">
                {colorPalette.map((color) => (
                  <button
                    key={color}
                    onClick={() => {
                      updateEntryColor(colorModalEntryId, color);
                      setColorModalEntryId(null);
                    }}
                    className="h-12 w-12 rounded-lg border-2 border-slate-200 hover:border-slate-400"
                    style={{ backgroundColor: color }}
                  />
                ))}
              </div>
              <button
                onClick={() => {
                  updateEntryColor(colorModalEntryId, null);
                  setColorModalEntryId(null);
                }}
                className="w-full rounded-lg border border-slate-200 px-4 py-2 text-sm hover:bg-slate-50"
              >
                Use Project Color
              </button>
            </div>
          </div>
        </div>
      )}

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
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">
                    Client (Optional)
                  </label>
                  <select
                    value={newProjectClientId}
                    onChange={(e) => setNewProjectClientId(e.target.value)}
                    className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-100"
                  >
                    <option value="">No client</option>
                    {clients.map((client) => (
                      <option key={client.id} value={client.id}>
                        {client.company_name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="border-t border-slate-200 px-6 py-4 flex justify-end gap-3">
                <button
                  onClick={() => {
                    setShowCreateProjectModal(false);
                    setNewProjectName('');
                    setNewProjectClientId('');
                  }}
                  className="rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  disabled={creatingProject}
                >
                  Cancel
                </button>
                <LoadingButton
                  onClick={createProject}
                  loading={creatingProject}
                  loadingText="Creating..."
                  variant="primary"
                  disabled={!newProjectName.trim()}
                >
                  Create Project
                </LoadingButton>
              </div>
            </div>
          </div>
        </>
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
    </div>
  );
}
