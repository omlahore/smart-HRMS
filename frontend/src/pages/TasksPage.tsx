import { useEffect, useState, useCallback } from 'react';
import { useAuth } from '../context/AuthProvider';
import {
  Plus,
  Search,
  Calendar,
  MessageSquare,
  CheckCircle2,
  AlertCircle,
  User,
  LayoutList,
  KanbanSquare,
  ChevronDown,
  ChevronRight,
  Edit2,
  Trash2,
  X,
  Send
} from 'lucide-react';
import { API_URL } from '../lib/api';
import { handleApiError, showToast } from '../lib/errorHandler';
import LoadingSpinner from '../components/LoadingSpinner';
import LoadingButton from '../components/LoadingButton';

type TaskStatus = 'pending' | 'in_progress' | 'completed' | 'cancelled';
type TaskPriority = 'low' | 'medium' | 'high' | 'urgent';
type ViewType = 'list' | 'board' | 'calendar';

type Profile = {
  full_name: string | null;
  avatar_url: string | null;
};

type Comment = {
  id: string;
  task_id: string;
  user_id: string;
  content: string;
  created_at: string;
  profiles: Profile | null;
};

type Collaborator = {
  id: string;
  user_id: string;
  created_at: string;
  profiles: {
    id: string;
    full_name: string | null;
    avatar_url: string | null;
    email: string;
  } | null;
};

type Task = {
  id: string;
  title: string;
  description?: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  due_date?: string | null;
  assigned_to?: string | null;
  created_by?: string | null;
  created_at: string;
  updated_at: string;
  assignee?: Profile | null;
  creator?: Profile | null;
};

type UserOption = {
  id: string;
  full_name: string | null;
  email: string;
};

type TaskCategory = 'recently_assigned' | 'do_today' | 'do_next_week' | 'do_later';

export default function TasksPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';
  const currentUserId = profile?.id || '';

  const [tasks, setTasks] = useState<Task[]>([]);
  const [users, setUsers] = useState<UserOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<TaskStatus | 'all'>('all');
  const [view, setView] = useState<ViewType>('list');
  const [expandedSections, setExpandedSections] = useState<Record<TaskCategory, boolean>>({
    recently_assigned: true,
    do_today: true,
    do_next_week: true,
    do_later: true,
  });

  // Modal state
  const [showAssignModal, setShowAssignModal] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingTask, setEditingTask] = useState<Task | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [taskToDelete, setTaskToDelete] = useState<string | null>(null);
  const [showCompleted, setShowCompleted] = useState(false);
  const [selectedTask, setSelectedTask] = useState<Task | null>(null);
  const [isEditingDetail, setIsEditingDetail] = useState(false);

  // Form state
  const [newTaskTitle, setNewTaskTitle] = useState('');
  const [newTaskDescription, setNewTaskDescription] = useState('');
  const [newTaskAssignedTo, setNewTaskAssignedTo] = useState('');
  const [newTaskDueDate, setNewTaskDueDate] = useState('');
  const [newTaskPriority, setNewTaskPriority] = useState<TaskPriority>('medium');

  // Comments state
  const [comments, setComments] = useState<{ [key: string]: Comment[] }>({});
  const [loadingComments, setLoadingComments] = useState<{ [key: string]: boolean }>({});
  const [newComment, setNewComment] = useState('');

  // Collaborators state
  const [collaborators, setCollaborators] = useState<{ [key: string]: Collaborator[] }>({});
  const [loadingCollaborators, setLoadingCollaborators] = useState<{ [key: string]: boolean }>({});
  const [showAddCollaborator, setShowAddCollaborator] = useState(false);
  const [currentDate, setCurrentDate] = useState(new Date());

  const nextMonth = () => {
    setCurrentDate(prev => {
      const next = new Date(prev);
      next.setMonth(prev.getMonth() + 1);
      return next;
    });
  };

  const prevMonth = () => {
    setCurrentDate(prev => {
      const prevDate = new Date(prev);
      prevDate.setMonth(prev.getMonth() - 1);
      return prevDate;
    });
  };

  const loadTasks = useCallback(async () => {
    if (!token) return;
    setLoading(true);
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
      setLoading(false);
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
      } else {
        console.error('Failed to load users:', res.status);
      }
    } catch (error) {
      console.error('Error loading users:', error);
    }
  }, [token]);

  useEffect(() => {
    loadTasks();
    loadUsers();
  }, [loadTasks, loadUsers]);



  const handleAssignTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTaskTitle.trim() || !newTaskAssignedTo) {
      showToast.error('Title and Assignee are required');
      return;
    }

    setSubmitting(true);
    try {
      const projectsRes = await fetch(`${API_URL}/projects`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const projects = await projectsRes.json();
      const defaultProjectId = projects.length > 0 ? projects[0].id : null;

      if (!defaultProjectId) {
        showToast.error('No projects found. Please create a project first.');
        setSubmitting(false);
        return;
      }

      const url = editingTask ? `${API_URL}/tasks/${editingTask.id}` : `${API_URL}/tasks`;
      const method = editingTask ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: newTaskTitle.trim(),
          description: newTaskDescription.trim(),
          assigned_to: newTaskAssignedTo,
          due_date: newTaskDueDate || null,
          priority: newTaskPriority,
          project_id: defaultProjectId,
        }),
      });

      if (res.ok) {
        showToast.success(editingTask ? 'Task updated' : 'Task assigned successfully');
        setShowAssignModal(false);
        setEditingTask(null);
        setNewTaskTitle('');
        setNewTaskDescription('');
        setNewTaskAssignedTo('');
        setNewTaskDueDate('');
        setNewTaskPriority('medium');
        loadTasks();
      } else {
        await handleApiError(res, editingTask ? 'Failed to update task' : 'Failed to assign task');
      }
    } catch (error) {
      console.error('Error saving task:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteTask = (taskId: string) => {
    setTaskToDelete(taskId);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!taskToDelete) return;

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/tasks/${taskToDelete}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        setTasks(prev => prev.filter(t => t.id !== taskToDelete));
        showToast.success('Task deleted');
        setShowDeleteModal(false);
        setTaskToDelete(null);
      } else {
        await handleApiError(res, 'Failed to delete task');
      }
    } catch (error) {
      console.error('Error deleting task:', error);
    } finally {
      setSubmitting(false);
    }
  };

  const openEditModal = (task: Task) => {
    setEditingTask(task);
    setNewTaskTitle(task.title);
    setNewTaskDescription(task.description || '');
    setNewTaskAssignedTo(task.assigned_to || '');
    setNewTaskDueDate(task.due_date ? task.due_date.split('T')[0] : '');
    setNewTaskPriority(task.priority);

    if (selectedTask && selectedTask.id === task.id) {
      setIsEditingDetail(true);
    } else {
      setShowAssignModal(true);
    }
  };

  const handleSaveDetail = async () => {
    if (!selectedTask) return;
    if (!newTaskTitle.trim() || !newTaskAssignedTo) {
      showToast.error('Title and Assignee are required');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/tasks/${selectedTask.id}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          title: newTaskTitle.trim(),
          description: newTaskDescription.trim(),
          assigned_to: newTaskAssignedTo,
          due_date: newTaskDueDate || null,
          priority: newTaskPriority,
        }),
      });

      if (res.ok) {
        const updatedTask = await res.json();
        setTasks(prev => prev.map(t => t.id === selectedTask.id ? updatedTask : t));
        setSelectedTask(updatedTask);
        setIsEditingDetail(false);
        showToast.success('Task updated');
      } else {
        await handleApiError(res, 'Failed to update task');
      }
    } catch (error) {
      console.error('Error updating task:', error);
    } finally {
      setSubmitting(true); // Wait, this should be false
      setSubmitting(false);
    }
  };

  const updateTaskStatus = async (taskId: string, status: TaskStatus) => {
    try {
      const res = await fetch(`${API_URL}/tasks/${taskId}`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ status }),
      });

      if (res.ok) {
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, status } : t));
        showToast.success('Status updated');
      } else {
        await handleApiError(res, 'Failed to update status');
      }
    } catch (error) {
      console.error('Error updating status:', error);
    }
  };

  const loadComments = async (taskId: string) => {
    if (comments[taskId]) return;

    setLoadingComments(prev => ({ ...prev, [taskId]: true }));
    try {
      const res = await fetch(`${API_URL}/tasks/${taskId}/comments`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setComments(prev => ({ ...prev, [taskId]: data }));
      }
    } catch (error) {
      console.error('Error loading comments:', error);
    } finally {
      setLoadingComments(prev => ({ ...prev, [taskId]: false }));
    }
  };

  const handleAddComment = async (taskId: string) => {
    if (!newComment.trim()) return;

    try {
      const res = await fetch(`${API_URL}/tasks/${taskId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ content: newComment.trim() }),
      });

      if (res.ok) {
        const data = await res.json();
        setComments(prev => ({
          ...prev,
          [taskId]: [...(prev[taskId] || []), data]
        }));
        setNewComment('');
      } else {
        await handleApiError(res, 'Failed to add comment');
      }
    } catch (error) {
      console.error('Error adding comment:', error);
    }
  };



  const loadCollaborators = async (taskId: string) => {
    if (collaborators[taskId]) return;

    setLoadingCollaborators(prev => ({ ...prev, [taskId]: true }));
    try {
      const res = await fetch(`${API_URL}/tasks/${taskId}/collaborators`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setCollaborators(prev => ({ ...prev, [taskId]: data }));
      }
    } catch (error) {
      console.error('Error loading collaborators:', error);
    } finally {
      setLoadingCollaborators(prev => ({ ...prev, [taskId]: false }));
    }
  };

  const handleAddCollaborator = async (taskId: string, userId: string) => {
    try {
      const res = await fetch(`${API_URL}/tasks/${taskId}/collaborators`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ user_id: userId }),
      });

      if (res.ok) {
        const data = await res.json();
        setCollaborators(prev => ({
          ...prev,
          [taskId]: [...(prev[taskId] || []), data]
        }));
        setShowAddCollaborator(false);
        showToast.success('Collaborator added');
      } else if (res.status === 409) {
        showToast.error('User is already a collaborator');
      } else {
        await handleApiError(res, 'Failed to add collaborator');
      }
    } catch (error) {
      console.error('Error adding collaborator:', error);
    }
  };

  const handleRemoveCollaborator = async (taskId: string, userId: string) => {
    try {
      const res = await fetch(`${API_URL}/tasks/${taskId}/collaborators/${userId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        setCollaborators(prev => ({
          ...prev,
          [taskId]: (prev[taskId] || []).filter(c => c.user_id !== userId)
        }));
        showToast.success('Collaborator removed');
      } else {
        await handleApiError(res, 'Failed to remove collaborator');
      }
    } catch (error) {
      console.error('Error removing collaborator:', error);
    }
  };

  const filteredTasks = tasks.filter(task => {
    const matchesSearch = task.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (task.description || '').toLowerCase().includes(searchQuery.toLowerCase());

    let matchesStatus = false;
    if (statusFilter === 'all') {
      matchesStatus = showCompleted || task.status !== 'completed';
    } else {
      matchesStatus = task.status === statusFilter;
    }

    return matchesSearch && matchesStatus;
  });

  const getPriorityColor = (priority: TaskPriority) => {
    switch (priority) {
      case 'urgent': return 'text-red-600 bg-red-50 border-red-100';
      case 'high': return 'text-orange-600 bg-orange-50 border-orange-100';
      case 'medium': return 'text-blue-600 bg-blue-50 border-blue-100';
      case 'low': return 'text-slate-600 bg-slate-50 border-slate-100';
      default: return 'text-slate-600 bg-slate-50 border-slate-100';
    }
  };

  const categorizeTasks = (tasksToCategorize: Task[]) => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);
    const nextWeek = new Date(today);
    nextWeek.setDate(today.getDate() + 7);

    const categorized: Record<TaskCategory, Task[]> = {
      recently_assigned: [],
      do_today: [],
      do_next_week: [],
      do_later: [],
    };

    tasksToCategorize.forEach(task => {
      if (!task.due_date) {
        categorized.recently_assigned.push(task);
        return;
      }

      // Parse due_date as local date (YYYY-MM-DD)
      const [year, month, day] = task.due_date.split('T')[0].split('-').map(Number);
      const dueDate = new Date(year, month - 1, day);
      dueDate.setHours(0, 0, 0, 0);

      if (dueDate.getTime() <= today.getTime()) {
        // Due today or past -> Do today
        categorized.do_today.push(task);
      } else if (dueDate.getTime() === tomorrow.getTime()) {
        // Due tomorrow -> Recently assigned
        categorized.recently_assigned.push(task);
      } else if (dueDate.getTime() <= nextWeek.getTime()) {
        categorized.do_next_week.push(task);
      } else {
        categorized.do_later.push(task);
      }
    });

    return categorized;
  };

  const toggleSection = (section: TaskCategory) => {
    setExpandedSections(prev => ({
      ...prev,
      [section]: !prev[section]
    }));
  };

  const categorizedTasks = categorizeTasks(filteredTasks);

  const sections: { id: TaskCategory; label: string }[] = [
    { id: 'recently_assigned', label: 'Recently assigned' },
    { id: 'do_today', label: 'Do today' },
    { id: 'do_next_week', label: 'Do next week' },
    { id: 'do_later', label: 'Do later' },
  ];

  return (
    <div className="p-6 max-w-7xl mx-auto min-h-screen overflow-y-auto">
      {/* Header */}
      <div className="flex flex-col gap-4 mb-8">
        {/* Title */}
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tasks</h1>
          <p className="text-slate-500">
            Manage and assign tasks across the team
          </p>
        </div>

        {/* Assign Task — JUST ABOVE TABS */}
        <div className="flex justify-start">
          <button
            onClick={() => {
              setEditingTask(null);
              setNewTaskTitle('');
              setNewTaskDescription('');
              setNewTaskAssignedTo('');
              setNewTaskDueDate('');
              setNewTaskPriority('medium');
              setShowAssignModal(true);
            }}
            className="flex items-center gap-2 px-4 py-2 bg-brand-600 text-white rounded-lg hover:bg-brand-700 transition-colors shadow-sm"
          >
            <Plus className="h-5 w-5" />
            Assign Task
          </button>
        </div>

        {/* View Switcher */}
        <div className="flex items-center gap-1 border-b border-slate-200">
          <button
            onClick={() => setView('list')}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${view === 'list'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
          >
            <LayoutList className="h-4 w-4" />
            List
          </button>

          <button
            onClick={() => setView('board')}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${view === 'board'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
          >
            <KanbanSquare className="h-4 w-4" />
            Board
          </button>

          <button
            onClick={() => setView('calendar')}
            className={`flex items-center gap-2 px-4 py-2 text-sm font-medium border-b-2 transition-colors ${view === 'calendar'
              ? 'border-brand-600 text-brand-600'
              : 'border-transparent text-slate-500 hover:text-slate-700 hover:border-slate-300'
              }`}
          >
            <Calendar className="h-4 w-4" />
            Calendar
          </button>
        </div>
      </div>



      {/* Filters */}
      <div className="flex flex-col md:flex-row gap-4 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-5 w-5 text-slate-400" />
          <input
            type="text"
            placeholder="Search tasks..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-10 pr-4 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as any)}
          className="px-3 py-1.5 text-sm border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 bg-white"
        >
          <option value="all">All Statuses</option>
          <option value="pending">In Progress</option>
          <option value="completed">Done</option>
        </select>
        <div className="flex items-center gap-2 px-3 py-1.5 border border-slate-200 rounded-lg bg-white">
          <input
            type="checkbox"
            id="showCompleted"
            checked={showCompleted}
            onChange={(e) => setShowCompleted(e.target.checked)}
            className="h-4 w-4 text-brand-600 focus:ring-brand-500 border-slate-300 rounded"
          />
          <label htmlFor="showCompleted" className="text-sm font-medium text-slate-700 cursor-pointer">
            Show completed
          </label>
        </div>
      </div>

      {/* Task Views */}
      {loading ? (
        <div className="flex justify-center py-12">
          <LoadingSpinner size="lg" />
        </div>
      ) : filteredTasks.length === 0 ? (
        <div className="text-center py-12 bg-slate-50 rounded-xl border-2 border-dashed border-slate-200">
          <CheckCircle2 className="h-12 w-12 text-slate-300 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-slate-900">No tasks found</h3>
          <p className="text-slate-500">Try adjusting your filters or create a new task</p>
        </div>
      ) : (
        <>
          {/* List View */}
          {view === 'list' && (
            <div className="space-y-6">
              {sections.map(section => {
                const sectionTasks = categorizedTasks[section.id];
                if (sectionTasks.length === 0) return null;

                return (
                  <div key={section.id} className="space-y-2">
                    <button
                      onClick={() => toggleSection(section.id)}
                      className="flex items-center gap-2 text-sm font-semibold text-slate-900 hover:text-slate-700"
                    >
                      {expandedSections[section.id] ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                      {section.label}
                      <span className="text-slate-400 font-normal ml-1">{sectionTasks.length}</span>
                    </button>

                    {expandedSections[section.id] && (
                      <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-500 uppercase tracking-wider">
                              <th className="px-6 py-4 w-12">
                                <span className="sr-only">Status</span>
                              </th>
                              <th className="px-6 py-4 w-full">Name</th>
                              <th className="px-6 py-4 w-[200px]">Assignee</th>
                              <th className="px-6 py-4 w-[150px]">Due Date</th>
                              <th className="px-6 py-4 w-[100px]">Priority</th>
                              <th className="px-6 py-4 w-[100px] text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {sectionTasks.map((task) => (
                              <tr
                                key={task.id}
                                onClick={() => {
                                  setSelectedTask(task);
                                  loadComments(task.id);
                                  loadCollaborators(task.id);
                                }}
                                className="hover:bg-slate-50 transition-colors cursor-pointer group"
                              >
                                <td className="px-6 py-4">
                                  <button
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      updateTaskStatus(task.id, task.status === 'completed' ? 'pending' : 'completed');
                                    }}
                                    className={`flex items-center justify-center h-5 w-5 rounded-full border transition-all ${task.status === 'completed'
                                      ? 'bg-emerald-500 border-emerald-500 text-white'
                                      : 'border-slate-300 text-transparent hover:border-brand-500'
                                      }`}
                                  >
                                    <CheckCircle2 className="h-3.5 w-3.5" />
                                  </button>
                                </td>
                                <td className="px-6 py-4">
                                  <div className="flex items-center gap-3">
                                    <span className={`font-medium text-sm truncate max-w-[200px] md:max-w-[300px] ${task.status === 'completed' ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
                                      {task.title}
                                    </span>
                                    {task.description && (
                                      <span className="text-xs text-slate-400 truncate max-w-[150px] hidden md:inline-block">
                                        {task.description}
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="flex items-center gap-2">
                                    {task.assigned_to ? (
                                      <>
                                        <div className="h-6 w-6 rounded-full bg-brand-100 flex items-center justify-center text-xs font-medium text-brand-700 ring-2 ring-white shrink-0">
                                          {users.find(u => u.id === task.assigned_to)?.full_name?.[0] || 'U'}
                                        </div>
                                        <span className="text-sm text-slate-600 truncate max-w-[120px]">
                                          {users.find(u => u.id === task.assigned_to)?.full_name || 'Unknown'}
                                        </span>
                                      </>
                                    ) : (
                                      <span className="text-sm text-slate-400 italic">Unassigned</span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <div className="flex items-center gap-2 text-sm text-slate-600">
                                    {task.due_date ? (
                                      <>
                                        <Calendar className="h-4 w-4 text-slate-400 shrink-0" />
                                        <span className={new Date(task.due_date) < new Date() && task.status !== 'completed' ? 'text-red-600 font-medium' : ''}>
                                          {new Date(task.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                                        </span>
                                      </>
                                    ) : (
                                      <span className="text-slate-400">—</span>
                                    )}
                                  </div>
                                </td>
                                <td className="px-6 py-4 whitespace-nowrap">
                                  <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${getPriorityColor(task.priority)} capitalize`}>
                                    {task.priority}
                                  </span>
                                </td>
                                <td className="px-6 py-4 text-right">
                                  <div className="flex items-center justify-end gap-2 transition-opacity">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        openEditModal(task);
                                      }}
                                      className="p-1.5 text-slate-400 hover:text-brand-600 hover:bg-brand-50 rounded-lg transition-colors"
                                      title="Edit"
                                    >
                                      <Edit2 className="h-4 w-4" />
                                    </button>
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        handleDeleteTask(task.id);
                                      }}
                                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                      title="Delete"
                                    >
                                      <Trash2 className="h-4 w-4" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Board View */}
          {view === 'board' && (
            <div className="w-full">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6 pb-4">
                {sections.map(section => {
                  const sectionTasks = categorizedTasks[section.id];
                  return (
                    <div key={section.id} className="min-w-0">
                      <div className="flex items-center justify-between mb-4">
                        <h3 className="font-semibold text-slate-900">{section.label}</h3>
                        <span className="text-sm text-slate-500">{sectionTasks.length}</span>
                      </div>
                      <div className="space-y-3">
                        {sectionTasks.map(task => (
                          <div
                            key={task.id}
                            onClick={() => {
                              setSelectedTask(task);
                              loadComments(task.id);
                              loadCollaborators(task.id);
                            }}
                            className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow cursor-pointer"
                          >
                            <div className="flex items-start justify-between gap-2 mb-2">
                              <h4 className={`font-medium text-sm ${task.status === 'completed' ? 'text-slate-500 line-through' : 'text-slate-900'}`}>
                                {task.title}
                              </h4>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  updateTaskStatus(task.id, task.status === 'completed' ? 'pending' : 'completed');
                                }}
                                className={`flex-shrink-0 flex items-center justify-center h-5 w-5 rounded-full border transition-all ${task.status === 'completed'
                                  ? 'bg-emerald-500 border-emerald-500 text-white'
                                  : 'border-slate-300 text-transparent hover:border-brand-500'
                                  }`}
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                              </button>
                            </div>

                            {task.description && (
                              <p className="text-xs text-slate-500 line-clamp-2 mb-3">{task.description}</p>
                            )}

                            <div className="flex items-center justify-between mt-3">
                              <div className="flex items-center gap-2">
                                {task.assigned_to && (
                                  <div className="h-6 w-6 rounded-full bg-brand-100 flex items-center justify-center text-xs font-medium text-brand-700 ring-2 ring-white" title={users.find(u => u.id === task.assigned_to)?.full_name || 'Unknown'}>
                                    {users.find(u => u.id === task.assigned_to)?.full_name?.[0] || 'U'}
                                  </div>
                                )}
                                {task.due_date && (
                                  <div className={`flex items-center gap-1 text-xs ${new Date(task.due_date) < new Date() && task.status !== 'completed' ? 'text-red-600 font-medium' : 'text-slate-500'}`}>
                                    <Calendar className="h-3 w-3" />
                                    <span>{new Date(task.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}</span>
                                  </div>
                                )}
                              </div>
                              <span className={`px-2 py-0.5 rounded-full text-[10px] font-medium border ${getPriorityColor(task.priority)} capitalize`}>
                                {task.priority}
                              </span>
                            </div>
                          </div>
                        ))}
                        <button
                          onClick={() => {
                            setEditingTask(null);
                            setNewTaskTitle('');
                            setNewTaskDescription('');
                            setNewTaskAssignedTo('');
                            setNewTaskDueDate('');
                            setNewTaskPriority('medium');
                            setShowAssignModal(true);
                          }}
                          className="w-full py-2 flex items-center justify-center gap-2 text-sm text-slate-500 hover:text-slate-700 hover:bg-slate-50 rounded-lg border border-dashed border-slate-200 transition-colors"
                        >
                          <Plus className="h-4 w-4" />
                          Add task
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Calendar View */}
          {view === 'calendar' && (
            <div className="space-y-4">
              <div className="flex items-center justify-between bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <button
                  onClick={prevMonth}
                  className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
                >
                  <ChevronDown className="h-5 w-5 rotate-90" />
                </button>
                <h2 className="text-lg font-semibold text-slate-900">
                  {currentDate.toLocaleString('default', { month: 'long', year: 'numeric' })}
                </h2>
                <button
                  onClick={nextMonth}
                  className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors"
                >
                  <ChevronDown className="h-5 w-5 -rotate-90" />
                </button>
              </div>

              <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
                  {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map(day => (
                    <div key={day} className="px-4 py-3 text-xs font-semibold text-slate-500 uppercase text-center">
                      {day}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 auto-rows-fr">
                  {(() => {
                    const startOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
                    const endOfMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0);
                    const startDay = startOfMonth.getDay();
                    const daysInMonth = endOfMonth.getDate();

                    const days = [];
                    // Empty cells for previous month
                    for (let i = 0; i < startDay; i++) {
                      days.push(<div key={`empty-${i}`} className="min-h-[120px] border-b border-r border-slate-100 bg-slate-50/30" />);
                    }

                    // Days of current month
                    for (let i = 1; i <= daysInMonth; i++) {
                      const date = new Date(currentDate.getFullYear(), currentDate.getMonth(), i);
                      // Format date as YYYY-MM-DD in local timezone
                      const dateStr = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
                      const dayTasks = filteredTasks.filter(t => t.due_date && t.due_date.startsWith(dateStr));
                      const isToday = i === new Date().getDate() && currentDate.getMonth() === new Date().getMonth() && currentDate.getFullYear() === new Date().getFullYear();

                      days.push(
                        <div key={i} className={`min-h-[120px] p-2 border-b border-r border-slate-100 ${isToday ? 'bg-brand-50/30' : ''}`}>
                          <div className={`text-sm font-medium mb-2 ${isToday ? 'text-brand-600' : 'text-slate-700'}`}>
                            {i}
                          </div>
                          <div className="space-y-1">
                            {dayTasks.map(task => (
                              <div
                                key={task.id}
                                onClick={() => {
                                  setSelectedTask(task);
                                  loadComments(task.id);
                                  loadCollaborators(task.id);
                                }}
                                className={`text-xs p-1.5 rounded border truncate cursor-pointer ${task.status === 'completed'
                                  ? 'bg-slate-50 text-slate-500 border-slate-200 line-through'
                                  : 'bg-white text-slate-700 border-slate-200 hover:border-brand-300 shadow-sm'
                                  }`}
                                title={task.title}
                              >
                                {task.title}
                              </div>
                            ))}
                            <button
                              onClick={() => {
                                setEditingTask(null);
                                setNewTaskTitle('');
                                setNewTaskDescription('');
                                setNewTaskAssignedTo('');
                                setNewTaskDueDate(dateStr);
                                setNewTaskPriority('medium');
                                setShowAssignModal(true);
                              }}
                              className="w-full py-1 text-[10px] text-slate-400 hover:text-brand-600 hover:bg-slate-50 rounded opacity-0 hover:opacity-100 transition-opacity"
                            >
                              + Add
                            </button>
                          </div>
                        </div>
                      );
                    }

                    return days;
                  })()}
                </div>
              </div>
            </div>
          )}
        </>
      )}

      {/* Assign Task Modal */}
      {showAssignModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="flex items-center justify-between p-4 border-b border-slate-100">
              <h2 className="text-lg font-bold text-slate-900">
                {editingTask ? 'Edit Task' : 'Assign New Task'}
              </h2>
              <button
                onClick={() => {
                  setShowAssignModal(false);
                  setEditingTask(null);
                }}
                className="p-1 hover:bg-slate-100 rounded-full"
              >
                <X className="h-5 w-5 text-slate-400" />
              </button>
            </div>

            <form onSubmit={handleAssignTask} className="p-6 space-y-4">
              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Task Title</label>
                <input
                  type="text"
                  required
                  value={newTaskTitle}
                  onChange={(e) => setNewTaskTitle(e.target.value)}
                  placeholder="What needs to be done?"
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Description (Optional)</label>
                <textarea
                  value={newTaskDescription}
                  onChange={(e) => setNewTaskDescription(e.target.value)}
                  placeholder="Add more details..."
                  rows={3}
                  className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Assignee</label>
                  <select
                    required
                    value={newTaskAssignedTo}
                    onChange={(e) => setNewTaskAssignedTo(e.target.value)}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 bg-white"
                  >
                    <option value="">Select user</option>
                    {users.map(user => (
                      <option key={user.id} value={user.id}>
                        {user.full_name || user.email}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Due Date</label>
                  <input
                    type="date"
                    value={newTaskDueDate}
                    onChange={(e) => setNewTaskDueDate(e.target.value)}
                    className="w-full px-4 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-slate-700 mb-1">Priority</label>
                <div className="flex gap-2">
                  {(['low', 'medium', 'high', 'urgent'] as TaskPriority[]).map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setNewTaskPriority(p)}
                      className={`flex-1 py-2 text-xs font-medium rounded-lg border transition-all ${newTaskPriority === p
                        ? 'bg-brand-50 border-brand-500 text-brand-700 shadow-sm'
                        : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        } capitalize`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-4">
                <LoadingButton
                  type="submit"
                  loading={submitting}
                  className="w-full py-2.5 bg-brand-600 text-white rounded-lg font-semibold hover:bg-brand-700 transition-colors shadow-md"
                >
                  {editingTask ? 'Update Task' : 'Create Task'}
                </LoadingButton>
              </div>
            </form>
          </div>
        </div>
      )}
      {/* Task Detail Modal */}
      {selectedTask && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-2xl max-h-[90vh] overflow-hidden flex flex-col animate-in fade-in zoom-in duration-200">
            {/* Modal Header */}
            <div className="flex items-center justify-between p-4 border-b border-slate-100">
              <div className="flex items-center gap-3">
                {!isEditingDetail ? (
                  <button
                    onClick={() => updateTaskStatus(selectedTask.id, selectedTask.status === 'completed' ? 'pending' : 'completed')}
                    className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold border transition-all ${selectedTask.status === 'completed'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                  >
                    <CheckCircle2 className={`h-4 w-4 ${selectedTask.status === 'completed' ? 'text-emerald-500' : 'text-slate-400'}`} />
                    <span>{selectedTask.status === 'completed' ? 'Completed' : 'Mark Complete'}</span>
                  </button>
                ) : (
                  <div className="flex items-center gap-2">
                    <LoadingButton
                      onClick={handleSaveDetail}
                      loading={submitting}
                      className="px-4 py-1.5 bg-brand-600 text-white rounded-lg text-sm font-semibold hover:bg-brand-700 transition-colors shadow-sm"
                    >
                      Save
                    </LoadingButton>
                    <button
                      onClick={() => setIsEditingDetail(false)}
                      className="px-4 py-1.5 border border-slate-200 text-slate-600 rounded-lg text-sm font-semibold hover:bg-slate-50 transition-colors"
                    >
                      Cancel
                    </button>
                  </div>
                )}
              </div>
              <div className="flex items-center gap-2">
                {!isEditingDetail && (
                  <button
                    onClick={() => openEditModal(selectedTask)}
                    className="p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
                    title="Edit Task"
                  >
                    <Edit2 className="h-5 w-5" />
                  </button>
                )}
                <button
                  onClick={() => {
                    setSelectedTask(null);
                    setIsEditingDetail(false);
                  }}
                  className="p-2 hover:bg-slate-100 rounded-full text-slate-400 hover:text-slate-600 transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Modal Content */}
            <div className="flex-1 overflow-y-auto p-6">
              <div className="space-y-6">
                <div>
                  {isEditingDetail ? (
                    <input
                      type="text"
                      value={newTaskTitle}
                      onChange={(e) => setNewTaskTitle(e.target.value)}
                      className="text-2xl font-bold text-slate-900 mb-2 w-full px-2 py-1 border border-brand-500/20 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                      placeholder="Task Title"
                    />
                  ) : (
                    <h2 className="text-2xl font-bold text-slate-900 mb-2">{selectedTask.title}</h2>
                  )}
                  <div className="flex flex-wrap gap-4 text-sm">
                    <div className="flex items-center gap-2 text-slate-500">
                      <span className="w-24 font-medium">Assignee</span>
                      {isEditingDetail ? (
                        <select
                          value={newTaskAssignedTo}
                          onChange={(e) => setNewTaskAssignedTo(e.target.value)}
                          className="text-slate-900 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                        >
                          <option value="">Select user</option>
                          {users.map(user => (
                            <option key={user.id} value={user.id}>
                              {user.full_name || user.email}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <div className="flex items-center gap-2 text-slate-900 bg-slate-50 px-2 py-1 rounded-lg">
                          <User className="h-4 w-4 text-slate-400" />
                          <span>{users.find(u => u.id === selectedTask.assigned_to)?.full_name || 'Unassigned'}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-slate-500">
                      <span className="w-24 font-medium">Due Date</span>
                      {isEditingDetail ? (
                        <input
                          type="date"
                          value={newTaskDueDate}
                          onChange={(e) => setNewTaskDueDate(e.target.value)}
                          className="text-slate-900 bg-slate-50 px-2 py-1 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500"
                        />
                      ) : (
                        <div className="flex items-center gap-2 text-slate-900 bg-slate-50 px-2 py-1 rounded-lg">
                          <Calendar className="h-4 w-4 text-slate-400" />
                          <span>{selectedTask.due_date ? new Date(selectedTask.due_date).toLocaleDateString() : 'No due date'}</span>
                        </div>
                      )}
                    </div>
                    <div className="flex items-center gap-2 text-slate-500">
                      <span className="w-24 font-medium">Priority</span>
                      {isEditingDetail ? (
                        <div className="flex gap-1">
                          {(['low', 'medium', 'high', 'urgent'] as TaskPriority[]).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setNewTaskPriority(p)}
                              className={`px-2 py-1 text-[10px] font-medium rounded-lg border transition-all ${newTaskPriority === p
                                ? 'bg-brand-50 border-brand-500 text-brand-700 shadow-sm'
                                : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                } capitalize`}
                            >
                              {p}
                            </button>
                          ))}
                        </div>
                      ) : (
                        <span className={`px-2 py-1 rounded-lg text-xs font-semibold border ${getPriorityColor(selectedTask.priority)} capitalize`}>
                          {selectedTask.priority}
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-6">
                  <h3 className="text-sm font-semibold text-slate-900 mb-2">Description</h3>
                  {isEditingDetail ? (
                    <textarea
                      value={newTaskDescription}
                      onChange={(e) => setNewTaskDescription(e.target.value)}
                      className="w-full px-3 py-2 text-sm text-slate-600 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 bg-white resize-none"
                      rows={4}
                      placeholder="Add more details..."
                    />
                  ) : (
                    <p className="text-slate-600 whitespace-pre-wrap">
                      {selectedTask.description || 'No description provided.'}
                    </p>
                  )}
                </div>

                {/* Collaborators Section */}
                <div className="border-t border-slate-100 pt-6">
                  <h3 className="text-sm font-semibold text-slate-900 mb-3">Collaborators</h3>
                  <div className="flex items-center gap-2 flex-wrap">
                    {loadingCollaborators[selectedTask.id] ? (
                      <LoadingSpinner size="sm" />
                    ) : (
                      <>
                        {collaborators[selectedTask.id]?.map((collab) => (
                          <div
                            key={collab.id}
                            className="group relative"
                            title={collab.profiles?.full_name || collab.profiles?.email || 'User'}
                          >
                            <img
                              src={collab.profiles?.avatar_url || '/user.png'}
                              alt={collab.profiles?.full_name || 'User'}
                              className="h-8 w-8 rounded-full object-cover border-2 border-white shadow-sm"
                            />
                            {!isEditingDetail && (collab.user_id === currentUserId || selectedTask.created_by === currentUserId || selectedTask.assigned_to === currentUserId) && (
                              <button
                                onClick={() => handleRemoveCollaborator(selectedTask.id, collab.user_id)}
                                className="absolute -top-1 -right-1 h-4 w-4 bg-red-500 text-white rounded-full opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[10px] shadow-sm"
                                title="Remove collaborator"
                              >
                                ×
                              </button>
                            )}
                          </div>
                        ))}
                        {!isEditingDetail && (
                          <div className="relative">
                            <button
                              onClick={() => setShowAddCollaborator(!showAddCollaborator)}
                              className="h-8 w-8 rounded-full border-2 border-dashed border-slate-300 flex items-center justify-center text-slate-400 hover:border-brand-500 hover:text-brand-500 transition-colors"
                              title="Add collaborator"
                            >
                              <Plus className="h-4 w-4" />
                            </button>
                            {showAddCollaborator && (
                              <div className="absolute top-10 left-0 z-10 bg-white border border-slate-200 rounded-lg shadow-lg p-2 w-64 max-h-48 overflow-y-auto">
                                <div className="text-xs font-semibold text-slate-700 mb-2 px-2">Add Collaborator</div>
                                {users
                                  .filter(u =>
                                    u.id !== selectedTask.assigned_to &&
                                    u.id !== selectedTask.created_by &&
                                    !collaborators[selectedTask.id]?.some(c => c.user_id === u.id)
                                  )
                                  .map(user => (
                                    <button
                                      key={user.id}
                                      onClick={() => handleAddCollaborator(selectedTask.id, user.id)}
                                      className="w-full flex items-center gap-2 px-2 py-1.5 text-sm text-slate-700 hover:bg-slate-50 rounded transition-colors text-left"
                                    >
                                      <img
                                        src="/user.png"
                                        alt=""
                                        className="h-6 w-6 rounded-full object-cover"
                                      />
                                      <span className="flex-1 truncate">{user.full_name || user.email}</span>
                                    </button>
                                  ))}
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {/* Comments Section */}
                <div className="border-t border-slate-100 pt-6">
                  <h3 className="text-sm font-semibold text-slate-900 mb-4 flex items-center gap-2">
                    <MessageSquare className="h-4 w-4" />
                    Comments
                  </h3>

                  <div className="space-y-4 mb-6">
                    {loadingComments[selectedTask.id] ? (
                      <div className="flex justify-center py-4">
                        <LoadingSpinner size="sm" />
                      </div>
                    ) : comments[selectedTask.id]?.length === 0 ? (
                      <p className="text-sm text-slate-400 italic">No comments yet. Start the conversation!</p>
                    ) : (
                      comments[selectedTask.id]?.map((comment) => (
                        <div key={comment.id} className="flex gap-3">
                          <img
                            src={comment.profiles?.avatar_url || '/user.png'}
                            alt=""
                            className="h-8 w-8 rounded-full object-cover border border-slate-100"
                          />
                          <div className="flex-1 bg-slate-50 rounded-2xl px-4 py-2">
                            <div className="flex items-baseline justify-between gap-2 mb-1">
                              <span className="text-sm font-bold text-slate-900">
                                {comment.profiles?.full_name || 'User'}
                              </span>
                              <span className="text-[10px] text-slate-400">
                                {new Date(comment.created_at).toLocaleString()}
                              </span>
                            </div>
                            <p className="text-sm text-slate-600">{comment.content}</p>
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="flex gap-2 items-end">
                    <div className="flex-1">
                      <textarea
                        placeholder="Ask a question or post an update..."
                        value={newComment}
                        onChange={(e) => setNewComment(e.target.value)}
                        className="w-full px-4 py-2 text-sm border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 bg-white resize-none"
                        rows={2}
                      />
                    </div>
                    <button
                      onClick={() => handleAddComment(selectedTask.id)}
                      disabled={!newComment.trim()}
                      className="p-2.5 bg-brand-600 text-white rounded-xl hover:bg-brand-700 disabled:opacity-50 transition-colors shadow-sm"
                    >
                      <Send className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {showDeleteModal && (
        <div className="fixed inset-0 z-[110] flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden animate-in fade-in zoom-in duration-200">
            <div className="p-6 text-center">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-red-100">
                <AlertCircle className="h-6 w-6 text-red-600" />
              </div>
              <h3 className="text-lg font-bold text-slate-900">Delete Task</h3>
              <p className="mt-2 text-sm text-slate-500">
                Are you sure you want to delete this task? This action cannot be undone.
              </p>
            </div>
            <div className="flex border-t border-slate-100">
              <button
                onClick={() => {
                  setShowDeleteModal(false);
                  setTaskToDelete(null);
                }}
                className="flex-1 px-4 py-3 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors border-r border-slate-100"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={submitting}
                className="flex-1 px-4 py-3 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors disabled:opacity-50"
              >
                {submitting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
