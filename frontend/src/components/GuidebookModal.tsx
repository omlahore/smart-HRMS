import { useState } from 'react';
import { X, Sparkles, Clock, Hourglass, Receipt, Shield, ChevronRight, BookOpen, CheckSquare } from 'lucide-react';

type Props = {
  onClose: () => void;
};

type Section = 'getting-started' | 'aura' | 'attendance' | 'expenses' | 'policies' | 'tasks';

export default function GuidebookModal({ onClose }: Props) {
  const [activeSection, setActiveSection] = useState<Section>('getting-started');

  const sections = [
    { id: 'getting-started', label: 'Getting Started', icon: BookOpen },
    { id: 'aura', label: 'My Aura', icon: Sparkles },
    { id: 'attendance', label: 'Attendance & Time', icon: Clock },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare },
    { id: 'expenses', label: 'Expenses', icon: Receipt },
    { id: 'policies', label: 'Policies', icon: Shield },
  ];

  const renderContent = () => {
    switch (activeSection) {
      case 'getting-started':
        return (
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900">Welcome to Mojito People</h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Mojito People is your central hub for managing work, tracking time, and engaging with your team. This guidebook will help you navigate the platform's core features.
            </p>
            <div className="grid gap-3">
              <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
                <h4 className="font-semibold text-slate-800 text-sm mb-1">Dashboard</h4>
                <p className="text-xs text-slate-500">Quick overview of your stats, announcements, and pending tasks.</p>
              </div>
              <div className="rounded-xl bg-slate-50 p-4 border border-slate-100">
                <h4 className="font-semibold text-slate-800 text-sm mb-1">Profile</h4>
                <p className="text-xs text-slate-500">Keep your personal and bank details up to date for payroll and HR.</p>
              </div>
            </div>
          </div>
        );
      case 'aura':
        return (
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Sparkles className="h-5 w-5 text-amber-500" />
              Understanding My Aura
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Aura is our internal recognition system. You earn Aura points for great work, helping others, and being a core part of the culture.
            </p>
            <ul className="space-y-2">
              <li className="flex items-start gap-2 text-sm text-slate-600">
                <ChevronRight className="h-4 w-4 text-brand-500 mt-0.5 shrink-0" />
                <span><strong>Earning:</strong> Managers and peers can give you Aura points with a custom message.</span>
              </li>
              <li className="flex items-start gap-2 text-sm text-slate-600">
                <ChevronRight className="h-4 w-4 text-brand-500 mt-0.5 shrink-0" />
                <span><strong>Leaderboard:</strong> See who's leading the pack in the Leaderboard tab.</span>
              </li>
              <li className="flex items-start gap-2 text-sm text-slate-600">
                <ChevronRight className="h-4 w-4 text-brand-500 mt-0.5 shrink-0" />
                <span><strong>Shop:</strong> Spend your hard-earned Aura on exclusive rewards in the Shop.</span>
              </li>
            </ul>
          </div>
        );
      case 'attendance':
        return (
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Clock className="h-5 w-5 text-blue-500" />
              Attendance & Timeflow
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tracking your time accurately ensures smooth operations and timely payroll.
            </p>
            <div className="space-y-3">
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center gap-2 font-semibold text-slate-800 text-sm mb-1">
                  <Clock className="h-4 w-4" /> Attendance
                </div>
                <p className="text-xs text-slate-500">Check-in when you start work and check-out when you're done. Don't forget to log your breaks!</p>
              </div>
              <div className="rounded-xl border border-slate-200 p-3">
                <div className="flex items-center gap-2 font-semibold text-slate-800 text-sm mb-1">
                  <Hourglass className="h-4 w-4" /> Timeflow
                </div>
                <p className="text-xs text-slate-500">Log your daily tasks and hours spent on each project to keep everyone in the loop.</p>
              </div>
            </div>
          </div>
        );
      case 'expenses':
        return (
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Receipt className="h-5 w-5 text-green-500" />
              Claiming Expenses
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Reimbursements are easy with our claim system.
            </p>
            <ol className="space-y-3">
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">1</span>
                <p className="text-sm text-slate-600">Go to <strong>Claim Expense</strong> and click "New Claim".</p>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">2</span>
                <p className="text-sm text-slate-600">Upload your receipt and fill in the amount and category.</p>
              </li>
              <li className="flex gap-3">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">3</span>
                <p className="text-sm text-slate-600">Submit for approval. You can track the status in your dashboard.</p>
              </li>
            </ol>
          </div>
        );
      case 'policies':
        return (
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <Shield className="h-5 w-5 text-purple-500" />
              Company Policies
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Stay informed about our company guidelines, leave policies, and code of conduct.
            </p>
            <div className="rounded-xl bg-amber-50 p-4 border border-amber-100 text-amber-800 text-sm">
              All official documents are available in the <strong>Policies</strong> section for your reference at any time.
            </div>
          </div>
        );
      case 'tasks':
        return (
          <div className="space-y-4">
            <h3 className="text-lg font-bold text-slate-900 flex items-center gap-2">
              <CheckSquare className="h-5 w-5 text-blue-600" />
              Managing Tasks
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Stay organized and track your work with our powerful task management system.
            </p>
            <ul className="space-y-2">
              <li className="flex items-start gap-2 text-sm text-slate-600">
                <ChevronRight className="h-4 w-4 text-brand-500 mt-0.5 shrink-0" />
                <span><strong>Create & Organize:</strong> Create tasks, set priorities, and add due dates.</span>
              </li>
              <li className="flex items-start gap-2 text-sm text-slate-600">
                <ChevronRight className="h-4 w-4 text-brand-500 mt-0.5 shrink-0" />
                <span><strong>Collaborate:</strong> Assign tasks to team members and add collaborators to keep everyone in the loop.</span>
              </li>
              <li className="flex items-start gap-2 text-sm text-slate-600">
                <ChevronRight className="h-4 w-4 text-brand-500 mt-0.5 shrink-0" />
                <span><strong>Track Progress:</strong> Move tasks through stages (To Do, In Progress, Completed) to visualize progress.</span>
              </li>
            </ul>
          </div>
        );
      default:
        return null;
    }
  };

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
      style={{ top: 0, left: 0, right: 0, bottom: 0 }}
      onClick={onClose}
    >
      <div
        className="relative flex w-full max-w-4xl max-h-[85vh] overflow-hidden rounded-2xl bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Absolute Close Button */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 z-10 rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 transition-colors"
        >
          <X className="h-6 w-6" />
        </button>

        {/* Sidebar */}
        <div className="w-64 shrink-0 border-r border-slate-200 bg-slate-50 flex flex-col">
          <nav className="flex-1 overflow-y-auto p-4 space-y-1">
            {sections.map((section) => {
              const Icon = section.icon;
              return (
                <button
                  key={section.id}
                  onClick={() => setActiveSection(section.id as Section)}
                  className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all ${activeSection === section.id
                    ? 'bg-white text-brand-600 shadow-sm ring-1 ring-slate-200'
                    : 'text-slate-600 hover:bg-slate-100'
                    }`}
                >
                  <Icon className={`h-5 w-5 ${activeSection === section.id ? 'text-brand-600' : 'text-slate-400'}`} />
                  {section.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Content Area */}
        <div className="flex-1 flex flex-col bg-white">
          <div className="flex-1 overflow-y-auto p-8">
            <div className="max-w-2xl mx-auto">
              {renderContent()}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
