import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Calendar, Table, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthProvider';
import LeavePage from './LeavePage';
import LeaveCalendarPage from './LeaveCalendarPage';
import LeaveSummaryPage from './LeaveSummaryPage';

export default function LeaveManagementPage() {
  const { profile } = useAuth();
  const userRole = profile?.role || 'employee';
  const isAdmin = userRole === 'admin';
  const isHRorAdmin = ['admin', 'hr'].includes(userRole);
  const isHRorManager = ['admin', 'hr', 'manager'].includes(userRole);
  const [searchParams, setSearchParams] = useSearchParams();
  
  // Get initial tab from URL params, default to 'approval' for admin/hr/manager, 'calendar' for others
  const getInitialTab = (): 'approval' | 'calendar' | 'summary' => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'approval' && isHRorManager) return 'approval';
    if (tabParam === 'calendar') return 'calendar';
    if (tabParam === 'summary' && isHRorAdmin) return 'summary';
    return isHRorManager ? 'approval' : 'calendar';
  };
  
  const [activeTab, setActiveTab] = useState<'approval' | 'calendar' | 'summary'>(getInitialTab);

  // Sync with URL params on mount or when searchParams change
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'approval' && isHRorManager) {
      setActiveTab('approval');
    } else if (tabParam === 'calendar') {
      setActiveTab('calendar');
    } else if (tabParam === 'summary' && isHRorAdmin) {
      setActiveTab('summary');
    } else if (!tabParam) {
      // If no tab param, set default and update URL
      const defaultTab = isHRorManager ? 'approval' : 'calendar';
      setActiveTab(defaultTab);
      setSearchParams({ tab: defaultTab }, { replace: true });
    }
  }, [searchParams, isHRorManager, isHRorAdmin, setSearchParams]);

  // Update URL when tab changes (but not on initial mount to avoid double update)
  const handleTabChange = (tab: 'approval' | 'calendar' | 'summary') => {
    setActiveTab(tab);
    setSearchParams({ tab }, { replace: true });
  };

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div>
        <h2 className="text-2xl font-bold text-slate-900">Leave Management</h2>
        <p className="mt-1 text-sm text-slate-600">Approve leave requests, view calendar, and manage leave summaries</p>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 border-b border-slate-200">
        {isHRorManager && (
          <button
            onClick={() => handleTabChange('approval')}
            className={`px-4 py-2 text-sm font-semibold transition-colors border-b-2 flex items-center gap-2 ${
              activeTab === 'approval'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            Leave Approval
          </button>
        )}
        <button
          onClick={() => handleTabChange('calendar')}
          className={`px-4 py-2 text-sm font-semibold transition-colors border-b-2 flex items-center gap-2 ${
            activeTab === 'calendar'
              ? 'border-brand-600 text-brand-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
          }`}
        >
          <Calendar className="h-4 w-4" />
          Calendar
        </button>
        {isHRorAdmin && (
          <button
            onClick={() => handleTabChange('summary')}
            className={`px-4 py-2 text-sm font-semibold transition-colors border-b-2 flex items-center gap-2 ${
              activeTab === 'summary'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <Table className="h-4 w-4" />
            Summary
          </button>
        )}
      </div>

      {/* Tab Content */}
      {activeTab === 'approval' && isHRorManager && <LeavePage managementMode={true} />}
      {activeTab === 'calendar' && <LeaveCalendarPage />}
      {activeTab === 'summary' && isHRorAdmin && <LeaveSummaryPage />}
    </div>
  );
}

