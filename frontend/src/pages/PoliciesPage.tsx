import { useState, useEffect } from 'react';
import { FileText, ExternalLink } from 'lucide-react';

type PolicyFile = {
  name: string;
  path: string;
  displayName: string;
};

export default function PoliciesPage() {
  const [policies, setPolicies] = useState<PolicyFile[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // List of policy files from the Policies folder (now PDFs)
    const policyFiles: PolicyFile[] = [
      {
        name: 'Company Data Protection Policy.pdf',
        path: '/Policies/Company Data Protection Policy.pdf',
        displayName: 'Company Data Protection Policy',
      },
      {
        name: 'Company Sick Leave Policy.pdf',
        path: '/Policies/Company Sick Leave Policy.pdf',
        displayName: 'Company Sick Leave Policy',
      },
      {
        name: 'Conflict Of Interest Policy.pdf',
        path: '/Policies/Conflict Of Interest Policy.pdf',
        displayName: 'Conflict Of Interest Policy',
      },
      {
        name: 'Disciplinary-action-company-policy.pdf',
        path: '/Policies/Disciplinary-action-company-policy.pdf',
        displayName: 'Disciplinary Action Company Policy',
      },
      {
        name: 'Employee Handbook.pdf',
        path: '/Policies/Employee Handbook.pdf',
        displayName: 'Employee Handbook',
      },
      {
        name: 'Holiday Policy.pdf',
        path: '/Policies/Holiday Policy.pdf',
        displayName: 'Holiday Policy',
      },
      {
        name: 'Late Coming Policy.pdf',
        path: '/Policies/Late Coming Policy.pdf',
        displayName: 'Late Coming Policy',
      },
      {
        name: 'Probation Policy.pdf',
        path: '/Policies/Probation Policy.pdf',
        displayName: 'Probation Policy',
      },
      {
        name: 'Social Media Policy.pdf',
        path: '/Policies/Social Media Policy.pdf',
        displayName: 'Social Media Policy',
      },
    ];

    // Verify files exist (optional - could check via API or just show them)
    setPolicies(policyFiles);
    setLoading(false);
  }, []);

  const handleView = (policy: PolicyFile) => {
    // Get the full URL for the PDF
    const baseUrl = window.location.origin;
    const pdfUrl = `${baseUrl}${policy.path}`;
    
    // Open PDF directly - modern browsers will display it inline if server sends correct Content-Type
    // Add #toolbar=0 to hide download button in browser's PDF viewer
    window.open(`${pdfUrl}#toolbar=0`, '_blank');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Policies</h1>
        <p className="mt-1 text-sm text-slate-600">
          View company policies and documents
        </p>
      </div>

      {loading ? (
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <div className="text-center text-slate-500">Loading policies...</div>
        </div>
      ) : policies.length === 0 ? (
        <div className="rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
          <div className="text-center text-slate-500">No policies available.</div>
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {policies.map((policy, index) => (
            <div
              key={index}
              className="group flex flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100 transition-shadow hover:shadow-md"
            >
              <div className="flex items-start gap-4">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <FileText className="h-6 w-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="text-base font-semibold text-slate-900 line-clamp-2">
                    {policy.displayName}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">PDF Document</p>
                </div>
              </div>
              <div className="mt-auto pt-4">
                <button
                  onClick={() => handleView(policy)}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-brand-600 px-3 py-2 text-sm font-semibold text-white transition-colors hover:bg-brand-700"
                >
                  <ExternalLink className="h-4 w-4" />
                  View
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

