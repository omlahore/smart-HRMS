import { useState, useEffect } from 'react';
import ExpenseApprovalPage from './ExpenseApprovalPage';
import ExpensePayoutQueuePage from './ExpensePayoutQueuePage';
import { useAuth } from '../context/AuthProvider';
import { CheckCircle2, DollarSign } from 'lucide-react';

export default function ExpenseManagementPage() {
  const { profile } = useAuth();
  const [activeTab, setActiveTab] = useState<'approval' | 'payout'>('approval');

  const isManager = profile?.role === 'manager';
  const isAdmin = profile?.role === 'admin';
  const isHR = profile?.role === 'hr';

  const canApprove = isManager || isAdmin;
  const canPayout = isAdmin || isHR;

  // Set default tab based on permissions
  useEffect(() => {
    if (activeTab === 'approval' && !canApprove && canPayout) {
      setActiveTab('payout');
    } else if (activeTab === 'payout' && !canPayout && canApprove) {
      setActiveTab('approval');
    } else if (!canApprove && !canPayout) {
      // If user can't access either, default to approval (will show access denied)
      setActiveTab('approval');
    }
  }, [activeTab, canApprove, canPayout]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Expense Management</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review and manage expense claims
        </p>
      </div>

      {/* Tabs - Only show if user can access both tabs */}
      {(canApprove && canPayout) && (
        <div className="border-b border-slate-200">
          <nav className="-mb-px flex space-x-8">
            <button
              onClick={() => setActiveTab('approval')}
              className={`flex items-center gap-2 border-b-2 px-1 py-4 text-sm font-medium transition-colors ${
                activeTab === 'approval'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
              }`}
            >
              <CheckCircle2 className="h-4 w-4" />
              Approval
            </button>
            <button
              onClick={() => setActiveTab('payout')}
              className={`flex items-center gap-2 border-b-2 px-1 py-4 text-sm font-medium transition-colors ${
                activeTab === 'payout'
                  ? 'border-brand-600 text-brand-600'
                  : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-700'
              }`}
            >
              <DollarSign className="h-4 w-4" />
              Payout Queue
            </button>
          </nav>
        </div>
      )}

      {/* Tab Content */}
      <div>
        {activeTab === 'approval' && canApprove && <ExpenseApprovalPage />}
        {activeTab === 'payout' && canPayout && <ExpensePayoutQueuePage />}
      </div>
    </div>
  );
}

