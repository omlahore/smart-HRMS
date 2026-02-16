import { useEffect, useMemo, useState, useRef } from "react";
import { useAuth } from "../context/AuthProvider";
import { TableSkeleton } from "../components/Skeleton";
import { Link, useSearchParams } from "react-router-dom";
import { API_URL } from "../lib/api";
import { handleApiError, showToast } from "../lib/errorHandler";
import OnboardingPage from "./OnboardingPage";
import { Download, Upload } from "lucide-react";
type Person = {
  id: string;
  email: string;
  full_name: string;
  role?: "admin" | "hr" | "manager" | "employee" | null;
  department?: string | null;
  is_active?: boolean | null;
  avatar_url?: string | null;
  invite_accepted?: boolean | null;
  email_confirmed_at?: string | null;
};

export default function PeoplePage() {
  const { session, profile } = useAuth();
  const token = session?.token || "";
  const [searchParams, setSearchParams] = useSearchParams();

  // Get initial tab from URL or default to 'people'
  const initialTab = searchParams.get('tab') === 'onboarding' ? 'onboarding' : 'people';
  const [activeTab, setActiveTab] = useState<'people' | 'onboarding'>(initialTab);

  const isManager = ["admin", "hr", "manager"].includes(profile?.role || "");

  // Sync tab state with URL params
  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam === 'onboarding' && activeTab !== 'onboarding') {
      setActiveTab('onboarding');
    } else if (tabParam !== 'onboarding' && activeTab !== 'people') {
      setActiveTab('people');
    }
  }, [searchParams, activeTab]);

  // Update URL when tab changes
  useEffect(() => {
    if (activeTab === 'onboarding') {
      setSearchParams({ tab: 'onboarding' }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }, [activeTab, setSearchParams]);

  const [items, setItems] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState("");
  const [pendingRequestCounts, setPendingRequestCounts] = useState<Record<string, number>>({});

  // Delete confirmation modal
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<Person | null>(null);
  const [deleting, setDeleting] = useState(false);

  // CSV Import/Export
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importing, setImporting] = useState(false);
  const [importFile, setImportFile] = useState<File | null>(null);

  // Menu state for each row
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const menuButtonRefs = useRef<Map<string, HTMLButtonElement>>(new Map());
  const [menuPosition, setMenuPosition] = useState<Map<string, { top: number; right: number }>>(new Map());

  async function load() {
    setLoading(true);
    const res = await fetch(`${API_URL}/people`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    const json = await res.json();
    setItems(res.ok ? (json as Person[]) : []);
    setLoading(false);
  }

  async function loadPendingRequestCounts() {
    if (!isManager) return;
    try {
      const res = await fetch(`${API_URL}/people/pending-change-requests/counts`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const counts = await res.json();
        setPendingRequestCounts(counts || {});
      }
    } catch (error) {
      console.error('Error loading pending request counts:', error);
    }
  }

  useEffect(() => {
    if (token) {
      load();
      loadPendingRequestCounts();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return items;
    return items.filter(
      (p) =>
        (p.full_name || "").toLowerCase().includes(t) ||
        (p.email || "").toLowerCase().includes(t) ||
        (p.department || "").toLowerCase().includes(t)
    );
  }, [items, q]);

  function openDelete(p: Person) {
    setDeleteTarget(p);
    setDeleteOpen(true);
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(`${API_URL}/people/${deleteTarget.id}`, {
        method: "DELETE",
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!res.ok) {
        await handleApiError(res, "Failed to delete person");
        return;
      }

      setDeleteOpen(false);
      setDeleteTarget(null);
      load();
    } catch (error) {
      // Error already handled by handleApiError or network error
      console.error("Delete error:", error);
    } finally {
      setDeleting(false);
    }
  }

  // CSV Export
  function exportToCSV() {
    const headers = ['Email', 'Full Name', 'Department', 'Role', 'Active', 'Status'];
    const rows = filtered.map(p => [
      p.email || '',
      p.full_name || '',
      p.department || '',
      p.role || '',
      p.is_active ? 'Yes' : 'No',
      !p.is_active ? 'Inactive' : p.invite_accepted ? 'Accepted' : 'Pending'
    ]);

    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.map(cell => {
        // Escape commas and quotes in cell values
        const cellStr = String(cell);
        if (cellStr.includes(',') || cellStr.includes('"') || cellStr.includes('\n')) {
          return `"${cellStr.replace(/"/g, '""')}"`;
        }
        return cellStr;
      }).join(','))
    ].join('\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `people_export_${new Date().toISOString().split('T')[0]}.csv`);
    link.style.visibility = 'hidden';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    showToast.success('CSV exported successfully');
  }

  // CSV Import - Parse CSV with proper quote handling
  function parseCSVLine(line: string): string[] {
    const values: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let j = 0; j < line.length; j++) {
      const char = line[j];
      if (char === '"') {
        if (inQuotes && line[j + 1] === '"') {
          current += '"';
          j++;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (char === ',' && !inQuotes) {
        values.push(current.trim().replace(/^"|"$/g, ''));
        current = '';
      } else {
        current += char;
      }
    }
    values.push(current.trim().replace(/^"|"$/g, ''));
    return values;
  }

  function parseCSV(text: string): Array<Record<string, string>> {
    const lines = text.split('\n').filter(line => line.trim());
    if (lines.length === 0) return [];

    // Parse header and normalize header names
    const headerValues = parseCSVLine(lines[0]);
    const headerMap: Record<string, string> = {
      'email': 'email',
      'e-mail': 'email',
      'full_name': 'full_name',
      'full name': 'full_name',
      'fullname': 'full_name',
      'name': 'full_name',
      'department': 'department',
      'dept': 'department',
      'role': 'role',
      'user_role': 'role',
      'user role': 'role'
    };

    const headers = headerValues.map(h => {
      const normalized = h.trim().toLowerCase().replace(/\s+/g, ' ');
      return headerMap[normalized] || normalized.replace(/\s+/g, '_');
    });

    const rows: Array<Record<string, string>> = [];

    for (let i = 1; i < lines.length; i++) {
      const line = lines[i];
      if (!line.trim()) continue;

      const values = parseCSVLine(line);

      if (values.length === headers.length) {
        const row: Record<string, string> = {};
        headers.forEach((header, idx) => {
          row[header] = values[idx] || '';
        });
        rows.push(row);
      }
    }

    return rows;
  }

  async function handleCSVImport() {
    if (!importFile) {
      showToast.error('Please select a CSV file');
      return;
    }

    setImporting(true);
    try {
      const text = await importFile.text();
      const rows = parseCSV(text);

      if (rows.length === 0) {
        showToast.error('CSV file is empty or invalid');
        return;
      }

      // Validate required fields (email is required)
      const invalidRows: number[] = [];
      rows.forEach((row, idx) => {
        if (!row.email || !row.email.trim()) {
          invalidRows.push(idx + 2); // +2 because 1-indexed and header row
        }
      });

      if (invalidRows.length > 0) {
        showToast.error(`Invalid CSV: Missing email in rows ${invalidRows.join(', ')}`);
        return;
      }

      // Send to backend for bulk import
      const res = await fetch(`${API_URL}/people/import`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ rows }),
      });

      if (!res.ok) {
        await handleApiError(res, 'Failed to import CSV');
        return;
      }

      const result = await res.json();
      showToast.success(`Successfully imported ${result.success || 0} people. ${result.errors?.length || 0} errors.`);
      setImportModalOpen(false);
      setImportFile(null);
      load();
    } catch (error) {
      console.error('CSV import error:', error);
      showToast.error('Failed to import CSV');
    } finally {
      setImporting(false);
    }
  }

  // People tab content component
  function PeopleTabContent() {
    return (
      <>
        <div className="mb-3 flex gap-2">
          <input
            placeholder="Search name, email or department…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="flex-1 rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
          />
          {isManager && (
            <>
              <button
                onClick={exportToCSV}
                className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <Download className="h-4 w-4" />
                Export CSV
              </button>
              {['admin', 'hr'].includes(profile?.role || '') && (
                <button
                  onClick={() => setImportModalOpen(true)}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
                >
                  <Upload className="h-4 w-4" />
                  Import CSV
                </button>
              )}
            </>
          )}
        </div>

        {loading ? (
          <TableSkeleton rows={6} cols={6} />
        ) : (
          <div className="overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
            <table className="w-full border-collapse text-sm">
              <thead className="bg-slate-50 text-slate-600">
                <tr>
                  <th className="px-3 py-2 text-left font-medium">Name</th>
                  <th className="px-3 py-2 text-left font-medium">Email</th>
                  <th className="px-3 py-2 text-left font-medium">Department</th>
                  <th className="px-3 py-2 text-left font-medium">Role</th>
                  <th className="px-3 py-2 text-left font-medium">Status</th>
                  <th className="px-3 py-2 text-left font-medium">Active</th>
                  {isManager && (
                    <th className="px-3 py-2 text-left font-medium">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody>
                {filtered.map((p) => (
                  <tr key={p.id} className="border-t border-slate-100">
                    <td className="px-3 py-2">
                      <div className="flex items-center gap-2">
                        <img
                          src={p.avatar_url || "/logo.png"}
                          alt=""
                          className="h-7 w-7 rounded-full ring-1 ring-slate-200 object-cover"
                        />
                        <Link
                          to={`/people/${p.id}`}
                          className="font-medium text-slate-800 hover:text-brand-600 flex items-center gap-1.5"
                        >
                          {p.full_name || "—"}
                          {isManager && pendingRequestCounts[p.id] > 0 && (
                            <span className="relative">
                              <span className="absolute -top-1 -right-1 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-white"></span>
                            </span>
                          )}
                        </Link>
                      </div>
                    </td>
                    <td className="px-3 py-2">{p.email}</td>
                    <td className="px-3 py-2">{p.department || "—"}</td>
                    <td className="px-3 py-2 uppercase text-xs">
                      {p.role || "—"}
                    </td>
                    <td className="px-3 py-2">
                      {!p.is_active ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-red-800">
                          <svg
                            className="h-3 w-3"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                            xmlns="http://www.w3.org/2000/svg"
                          >
                            <path
                              fillRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                              clipRule="evenodd"
                            />
                          </svg>
                          Inactive
                        </span>
                      ) : p.invite_accepted ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">
                          <svg
                            className="h-3 w-3"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                            xmlns="http://www.w3.org/2000/svg"
                          >
                            <path
                              fillRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z"
                              clipRule="evenodd"
                            />
                          </svg>
                          Accepted
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-yellow-100 px-2 py-0.5 text-xs font-medium text-yellow-800">
                          <svg
                            className="h-3 w-3"
                            fill="currentColor"
                            viewBox="0 0 20 20"
                            xmlns="http://www.w3.org/2000/svg"
                          >
                            <path
                              fillRule="evenodd"
                              d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z"
                              clipRule="evenodd"
                            />
                          </svg>
                          Pending
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2">{p.is_active ? "Yes" : "No"}</td>
                    {isManager && (
                      <td className="px-3 py-2">
                        <div className="relative">
                          <button
                            ref={(el) => {
                              if (el) {
                                menuButtonRefs.current.set(p.id, el);
                              } else {
                                menuButtonRefs.current.delete(p.id);
                              }
                            }}
                            onClick={() => {
                              if (openMenuId === p.id) {
                                setOpenMenuId(null);
                              } else {
                                // Calculate position using fixed coordinates
                                const button = menuButtonRefs.current.get(p.id);
                                if (button) {
                                  const rect = button.getBoundingClientRect();
                                  const menuHeight = 120; // Approximate menu height
                                  const spaceBelow = window.innerHeight - rect.bottom;
                                  const spaceAbove = rect.top;

                                  // Calculate position - prefer below, but use above if not enough space
                                  let top: number;
                                  if (spaceBelow >= menuHeight || spaceBelow > spaceAbove) {
                                    // Position below
                                    top = rect.bottom + window.scrollY + 4;
                                  } else {
                                    // Position above
                                    top = rect.top + window.scrollY - menuHeight - 4;
                                  }

                                  const right = window.innerWidth - rect.right;

                                  setMenuPosition(prev => {
                                    const next = new Map(prev);
                                    next.set(p.id, { top, right });
                                    return next;
                                  });
                                }
                                setOpenMenuId(p.id);
                              }
                            }}
                            className="rounded-lg border border-slate-200 p-1.5 hover:bg-slate-50"
                            aria-label="Actions menu"
                          >
                            <svg
                              className="h-4 w-4 text-slate-600"
                              fill="none"
                              stroke="currentColor"
                              viewBox="0 0 24 24"
                              xmlns="http://www.w3.org/2000/svg"
                            >
                              <path
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                strokeWidth={2}
                                d="M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z"
                              />
                            </svg>
                          </button>
                          {openMenuId === p.id && (() => {
                            const pos = menuPosition.get(p.id);
                            return (
                              <>
                                <div
                                  className="fixed inset-0 z-10"
                                  onClick={() => setOpenMenuId(null)}
                                />
                                <div
                                  className="fixed z-20 w-40 rounded-lg border border-slate-200 bg-white shadow-lg"
                                  style={pos ? {
                                    top: `${pos.top}px`,
                                    right: `${pos.right}px`
                                  } : undefined}
                                >
                                  <div className="py-1">
                                    {["admin", "hr"].includes(profile?.role || "") && (
                                      <button
                                        onClick={() => {
                                          setOpenMenuId(null);
                                          openDelete(p);
                                        }}
                                        className="block w-full px-4 py-2 text-left text-sm text-red-600 hover:bg-red-50"
                                      >
                                        Remove
                                      </button>
                                    )}
                                  </div>
                                </div>
                              </>
                            );
                          })()}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
                {!filtered.length && (
                  <tr>
                    <td
                      colSpan={isManager ? 7 : 6}
                      className="px-3 py-6 text-center text-slate-500"
                    >
                      No people match.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </>
    );
  }

  return (
    <div>
      {/* Page Heading */}
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-900">People</h2>
        <p className="mt-1 text-sm text-slate-600">Manage employees, roles, and organizational structure</p>
      </div>

      {/* Tab Navigation */}
      <div className="mb-6 flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('people')}
          className={`px-4 py-2 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'people'
              ? 'border-brand-600 text-brand-700'
              : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
        >
          People
        </button>
        {['admin', 'hr'].includes(profile?.role || '') && (
          <button
            onClick={() => setActiveTab('onboarding')}
            className={`px-4 py-2 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'onboarding'
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
              }`}
          >
            Onboarding
          </button>
        )}
      </div>

      {/* Tab Content */}
      {activeTab === 'people' ? <PeopleTabContent /> : <OnboardingPage />}


      {/* Delete Confirmation Modal */}
      {deleteOpen && deleteTarget && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/30 p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
            <h3 className="text-base font-semibold text-slate-900">
              Remove User
            </h3>
            <div className="mt-3 text-sm text-slate-600">
              <p>
                Are you sure you want to remove <strong>{deleteTarget.full_name}</strong> (
                {deleteTarget.email})? This will deactivate their account.
              </p>
              <p className="mt-2 text-xs text-slate-500">
                The user will be marked as inactive and will no longer be able to access the system.
              </p>
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  setDeleteOpen(false);
                  setDeleteTarget(null);
                }}
                disabled={deleting}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={confirmDelete}
                disabled={deleting}
                className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? "Removing..." : "Remove"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* CSV Import Modal */}
      {importModalOpen && (
        <div className="fixed inset-0 z-[60] grid place-items-center bg-black/30 p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
          <div className="w-full max-w-md rounded-2xl bg-white p-5 shadow-soft ring-1 ring-slate-100">
            <h3 className="text-base font-semibold text-slate-900">
              Import People from CSV
            </h3>
            <div className="mt-3 text-sm text-slate-600">
              <p className="mb-2">
                Upload a CSV file with the following columns:
              </p>
              <ul className="list-disc list-inside space-y-1 text-xs text-slate-500">
                <li><strong>email</strong> (required)</li>
                <li><strong>full_name</strong> or <strong>full name</strong> (optional)</li>
                <li><strong>department</strong> (optional)</li>
                <li><strong>role</strong> (optional: admin, hr, manager, employee)</li>
              </ul>
              <p className="mt-3 text-xs text-slate-500">
                The CSV should have a header row. Users will be created with default password "1234".
              </p>
            </div>
            <div className="mt-4">
              <input
                type="file"
                accept=".csv"
                onChange={(e) => setImportFile(e.target.files?.[0] || null)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              {importFile && (
                <p className="mt-2 text-xs text-slate-500">
                  Selected: {importFile.name}
                </p>
              )}
            </div>
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => {
                  setImportModalOpen(false);
                  setImportFile(null);
                }}
                disabled={importing}
                className="rounded-lg border border-slate-200 px-3 py-2 text-sm hover:bg-slate-50 disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                onClick={handleCSVImport}
                disabled={importing || !importFile}
                className="rounded-lg bg-brand-600 px-3 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {importing ? "Importing..." : "Import"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
