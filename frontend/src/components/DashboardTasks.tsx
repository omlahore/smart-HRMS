import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthProvider';
import { API_URL } from '../lib/api';

type Task = {
  id: string;
  title: string;
  status: 'pending' | 'in_progress' | 'completed' | 'cancelled';
  priority: 'low' | 'medium' | 'high' | 'urgent';
  due_date?: string | null;
  assigned_to?: string | null;
};

export default function DashboardTasks() {
  const { session, profile } = useAuth();
  const token = session?.token || '';
  const currentUserId = profile?.id || '';

  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!token || !currentUserId) return;

    const fetchTasks = async () => {
      try {
        const res = await fetch(`${API_URL}/tasks`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) {
            // Filter for tasks assigned to current user and not completed
            const pendingTasks = data
              .filter((t: Task) => t.assigned_to === currentUserId && t.status !== 'completed')
              .slice(0, 3); // Show max 3 tasks
            setTasks(pendingTasks);
          }
        }
      } catch (error) {
        console.error('Error loading dashboard tasks:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchTasks();
  }, [token, currentUserId]);

  const getPriorityColor = (priority: string) => {
    switch (priority) {
      case 'urgent': return 'bg-red-100 text-red-700';
      case 'high': return 'bg-orange-100 text-orange-700';
      case 'medium': return 'bg-blue-100 text-blue-700';
      case 'low': return 'bg-slate-100 text-slate-700';
      default: return 'bg-slate-100 text-slate-700';
    }
  };

  return (
    <div
      className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-100 hover:shadow-md transition-all duration-300 flex flex-col h-full"
      style={{
        animation: 'fadeInUp 0.6s ease-out 0.4s both',
      }}
    >
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-slate-700 flex items-center gap-2">
          <CheckCircle2 className="h-4 w-4 text-brand-600" />
          My Tasks
        </h3>
        <Link to="/tasks" className="text-xs text-brand-700 hover:text-brand-600 font-medium hover:underline transition-colors flex items-center gap-0.5">
          View All <ArrowRight className="h-3 w-3" />
        </Link>
      </div>

      {loading ? (
        <div className="space-y-3 flex-1">
          <div className="h-12 w-full animate-pulse rounded-lg bg-slate-50" />
          <div className="h-12 w-full animate-pulse rounded-lg bg-slate-50" />
        </div>
      ) : tasks.length > 0 ? (
        <div className="space-y-2 flex-1">
          {tasks.map((task) => (
            <Link
              key={task.id}
              to="/tasks"
              className="block p-2.5 rounded-xl bg-slate-50 hover:bg-brand-50/50 border border-slate-100 hover:border-brand-100 transition-all group"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <div className="font-medium text-sm text-slate-900 truncate group-hover:text-brand-700 transition-colors">
                    {task.title}
                  </div>
                  <div className="flex items-center gap-2 mt-1">
                    {task.due_date && (
                      <div className="flex items-center gap-1 text-[10px] text-slate-500">
                        <Clock className="h-3 w-3" />
                        {new Date(task.due_date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })}
                      </div>
                    )}
                    <span className={`text-[10px] px-1.5 py-0.5 rounded font-medium ${getPriorityColor(task.priority)} capitalize`}>
                      {task.priority}
                    </span>
                  </div>
                </div>
                <div className={`h-2 w-2 rounded-full mt-1.5 ${task.status === 'in_progress' ? 'bg-blue-500' : 'bg-slate-300'
                  }`} />
              </div>
            </Link>
          ))}
        </div>
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center text-center py-4 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          <CheckCircle2 className="h-8 w-8 text-slate-300 mb-2" />
          <p className="text-xs text-slate-500 font-medium">All caught up!</p>
          <p className="text-[10px] text-slate-400">No pending tasks assigned to you.</p>
        </div>
      )}
    </div>
  );
}
