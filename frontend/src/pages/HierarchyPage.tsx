import React, { useEffect, useState, useRef } from 'react';
import { useAuth } from '../context/AuthProvider';
import { showToast } from '../lib/toast';
import { Users, X, Edit2, Search, ChevronDown, ChevronUp } from 'lucide-react';
import { API_URL } from '../lib/api';
import { handleApiError } from '../lib/errorHandler';
import ConfirmDialog from '../components/ConfirmDialog';

type Person = {
  id: string;
  email: string;
  full_name: string;
  role: 'admin' | 'hr' | 'manager' | 'employee' | null;
  department: string | null;
  is_active: boolean | null;
  avatar_url: string | null;
  reporting_manager_id?: string | null;
  leave_approver_id?: string | null;
  leave_regularisation_approver_id?: string | null;
};

type ApprovalRouting = {
  leave: boolean;
  leave_regularisation: boolean;
};


export default function HierarchyPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';
  
  // Check if user can manage hierarchy (admin, hr, or manager only)
  const canManageHierarchy = profile?.role && ['admin', 'hr', 'manager'].includes(profile.role);

  const [employees, setEmployees] = useState<Person[]>([]);
  const [allPeople, setAllPeople] = useState<Person[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [managerRoleUpgradeConfirm, setManagerRoleUpgradeConfirm] = useState<{ show: boolean; managerCandidateId: string | null }>({ show: false, managerCandidateId: null });

  // Edit employee modal
  const [editModalOpen, setEditModalOpen] = useState(false);
  const [selectedPerson, setSelectedPerson] = useState<Person | null>(null);
  const [assignManagerId, setAssignManagerId] = useState<string>('');
  const [saving, setSaving] = useState(false);
  const [managerSearchQuery, setManagerSearchQuery] = useState('');
  const [managerDropdownOpen, setManagerDropdownOpen] = useState(false);
  
  // Approval routing checklist
  const [approvalRouting, setApprovalRouting] = useState<ApprovalRouting>({
    leave: false,
    leave_regularisation: false,
  });

  async function loadEmployees() {
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/people?active=true&limit=1000`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      
      if (!res.ok) {
        let errorMessage = 'Failed to load employees';
        try {
          const contentType = res.headers.get('content-type');
          if (contentType && contentType.includes('application/json')) {
            const json = await res.json();
            errorMessage = json?.error || `Server error: ${res.status}`;
          } else {
            errorMessage = `Server error: ${res.status} ${res.statusText}`;
          }
        } catch (parseError) {
          errorMessage = `Server error: ${res.status} ${res.statusText}`;
        }
        showToast.error(errorMessage);
        return;
      }
      
      const contentType = res.headers.get('content-type');
      if (contentType && contentType.includes('application/json')) {
        const json = await res.json();
        setEmployees(Array.isArray(json) ? json : []);
        // Also set allPeople for dropdowns
        setAllPeople(Array.isArray(json) ? json : []);
      } else {
        showToast.error('Invalid response format from server');
        console.error('Expected JSON but got:', contentType);
      }
    } catch (e) {
      showToast.error('Failed to load employees');
      console.error('Error loading employees:', e);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (token) {
      loadEmployees();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);

  // Check for cycles in reporting structure
  function wouldCreateCycle(personId: string, newManagerId: string | null): boolean {
    if (!newManagerId) return false; // No cycle if removing manager
    
    // Build a map of all people for quick lookup
    const peopleMap = new Map<string, Person>();
    allPeople.forEach(p => peopleMap.set(p.id, p));
    
    // Check if newManagerId is in the chain of people reporting to personId
    let currentId: string | null = newManagerId;
    const visited = new Set<string>();
    
    while (currentId) {
      if (currentId === personId) {
        return true; // Cycle detected
      }
      if (visited.has(currentId)) {
        break; // Already checked this path
      }
      visited.add(currentId);
      
      const currentPerson = peopleMap.get(currentId);
      if (!currentPerson) break;
      currentId = currentPerson.reporting_manager_id || null;
    }
    
    return false;
  }

  const managerDropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (managerDropdownRef.current && !managerDropdownRef.current.contains(event.target as Node)) {
        setManagerDropdownOpen(false);
      }
    };

    if (managerDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
      return () => document.removeEventListener('mousedown', handleClickOutside);
    }
  }, [managerDropdownOpen]);

  function openEditModal(person: Person, e?: React.MouseEvent) {
    if (e) {
      e.stopPropagation();
    }
    setSelectedPerson(person);
    
    // Set reporting manager
    setAssignManagerId(person.reporting_manager_id || '');
    setManagerSearchQuery('');
    setManagerDropdownOpen(false);
    
    // Set approval routing based on approver IDs
    // If leave_approver_id matches reporting_manager_id, route leave to manager
    // If leave_regularisation_approver_id matches reporting_manager_id, route leave regularisation to manager
    const managerId = person.reporting_manager_id || '';
    setApprovalRouting({
      leave: !!managerId && person.leave_approver_id === managerId,
      leave_regularisation: !!managerId && person.leave_regularisation_approver_id === managerId,
    });
    
    setEditModalOpen(true);
  }

  function openManagerRoleUpgradeConfirm(managerCandidateId: string) {
    setManagerRoleUpgradeConfirm({ show: true, managerCandidateId });
  }

  function closeManagerRoleUpgradeConfirm(clearSelection: boolean = false) {
    const candidateId = managerRoleUpgradeConfirm.managerCandidateId;
    setManagerRoleUpgradeConfirm({ show: false, managerCandidateId: null });
    // Clear manager selection so user can choose a different one
    if (clearSelection && candidateId === assignManagerId) {
      setAssignManagerId('');
    }
  }

  async function saveEmployee() {
    if (!selectedPerson) return;
    
    // Validation: prevent self-reporting
    if (assignManagerId && assignManagerId === selectedPerson.id) {
      showToast.error('An employee cannot report to themselves');
      return;
    }
    
    // Validation: prevent cycles
    if (assignManagerId && wouldCreateCycle(selectedPerson.id, assignManagerId)) {
      showToast.error('This would create a circular reporting structure. Please select a different manager.');
      return;
    }
    
    // Check if selected manager candidate is an employee (needs role upgrade)
    if (assignManagerId) {
      const managerCandidate = allPeople.find(p => p.id === assignManagerId);
      if (managerCandidate && managerCandidate.role === 'employee') {
        // Show confirmation to upgrade the manager candidate
        openManagerRoleUpgradeConfirm(assignManagerId);
        return;
      }
    }
    
    await performSave();
  }

  async function performSave() {
    if (!selectedPerson) return;
    
    const managerId = assignManagerId;
    const needsManagerUpgrade = managerRoleUpgradeConfirm.managerCandidateId === managerId;
    
    setSaving(true);
    try {
      // If manager candidate needs role upgrade, upgrade them first
      if (needsManagerUpgrade && managerId) {
        const upgradeRes = await fetch(`${API_URL}/people/${managerId}`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            role: 'manager',
          }),
        });

        if (!upgradeRes.ok) {
          await handleApiError(upgradeRes, 'Failed to upgrade manager candidate to Manager role');
          return;
        }
      }

      // Update reporting manager for the employee
      const res = await fetch(`${API_URL}/people/${selectedPerson.id}/manager`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          reporting_manager_id: managerId || null,
        }),
      });

      if (!res.ok) {
        await handleApiError(res, 'Failed to update reporting manager');
        return;
      }

      closeManagerRoleUpgradeConfirm();
      
      // Update approval routing based on checklist
      // If checkbox is checked, set approver to manager; if unchecked, set to null
      const approverUpdates: any = {};
      if (managerId) {
        approverUpdates.leave_approver_id = approvalRouting.leave ? managerId : null;
        approverUpdates.leave_regularisation_approver_id = approvalRouting.leave_regularisation ? managerId : null;
      } else {
        // If no manager, clear approvers
        approverUpdates.leave_approver_id = null;
        approverUpdates.leave_regularisation_approver_id = null;
      }
      
      // Update approvers
      try {
        const approverRes = await fetch(`${API_URL}/people/${selectedPerson.id}/approvers`, {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(approverUpdates),
        });
        
        if (!approverRes.ok) {
          const errorData = await approverRes.json().catch(() => ({}));
          console.error('Failed to update approvers:', errorData);
          // Don't fail the whole operation if approver update fails
          showToast.error('Reporting manager updated, but failed to update approval routing');
        }
      } catch (approverError) {
        console.error('Error updating approvers:', approverError);
        // Don't fail the whole operation
      }
      
      showToast.success(needsManagerUpgrade 
        ? 'Manager candidate upgraded to Manager role and employee updated successfully!'
        : 'Employee updated successfully!'
      );
      setEditModalOpen(false);
      setManagerDropdownOpen(false);
      await loadEmployees();
    } catch (e) {
      console.error(e);
      // Error already handled by handleApiError
    } finally {
      setSaving(false);
    }
  }

  function getRoleColor(role: string | null): string {
    switch (role) {
      case 'admin':
        return 'bg-purple-100 text-purple-700 ring-purple-200';
      case 'hr':
        return 'bg-blue-100 text-blue-700 ring-blue-200';
      case 'manager':
        return 'bg-green-100 text-green-700 ring-green-200';
      default:
        return 'bg-slate-100 text-slate-700 ring-slate-200';
    }
  }

  // Get manager name for display
  function getManagerName(managerId: string | null | undefined): string {
    if (!managerId) return 'No Manager';
    const manager = allPeople.find(p => p.id === managerId);
    return manager ? manager.full_name || manager.email : 'Unknown Manager';
  }

  // Filter employees by search query
  const rolesList= ['admin', 'manager', 'hr', 'employee']

  const filteredEmployees = employees.filter(emp => {
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    const isRoleSearch = rolesList.some(role => role.startsWith(query));
    if(isRoleSearch) {
    return (emp.role || '').toLowerCase().startsWith(query);
    }
    const nameMatch = (emp.full_name || '').toLowerCase().includes(query);
    const emailMatch = (emp.email || '').toLowerCase().includes(query);
    const departmentMatch = (emp.department || '').toLowerCase().includes(query);
    const managerMatch = getManagerName(emp.reporting_manager_id).toLowerCase().includes(query);
    // const roleMatch = (emp.role || '').toLowerCase().includes(query);  
    return nameMatch || emailMatch || departmentMatch || managerMatch;
  });

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">Employees</h2>
          <p className="mt-1 text-sm text-slate-600">
              {canManageHierarchy ? 'Manage reporting relationships and approval routing' : 'View employees'}
          </p>
        </div>
      </div>

      {/* Search */}
      {canManageHierarchy && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm ring-1 ring-slate-100">
          <div className="flex items-center gap-2">
            <Search className="h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by name, email, department, or manager..."
              className="flex-1 border-none bg-transparent text-sm outline-none placeholder:text-slate-400"
            />
          </div>
        </div>
      )}

      {loading ? (
        <div className="rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <div className="text-center text-slate-500">Loading employees...</div>
        </div>
      ) : filteredEmployees.length === 0 ? (
        <div className="rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-100">
          <div className="text-center">
            <Users className="h-12 w-12 text-slate-300 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-slate-900 mb-2">No employees found</h3>
            <p className="text-sm text-slate-600">
              {searchQuery ? 'Try adjusting your search' : 'No employees to display'}
            </p>
          </div>
        </div>
      ) : (
        <div className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-100 overflow-hidden">
          <div className="divide-y divide-slate-100">
            {filteredEmployees.map((employee) => (
              <div
                key={employee.id}
                className="flex items-center gap-4 px-6 py-4 hover:bg-slate-50 transition-colors"
              >
                <img
                  src={employee.avatar_url || '/user.png'}
                  alt={employee.full_name || ''}
                  className="h-10 w-10 rounded-full object-cover ring-2 ring-slate-200"
                />
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium text-slate-900 truncate">
                      {employee.full_name || 'Unknown'}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium ring-1 ${getRoleColor(employee.role)} shrink-0`}
                    >
                      {employee.role || 'employee'}
                    </span>
                  </div>
                  <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                    {employee.email && (
                      <span className="truncate">{employee.email}</span>
                    )}
                    {employee.department && (
                      <span className="truncate">• {employee.department}</span>
                    )}
                    {employee.reporting_manager_id && (
                      <span className="truncate">• Reports to {getManagerName(employee.reporting_manager_id)}</span>
                    )}
                  </div>
                </div>
                {canManageHierarchy && (
                  <button
                    onClick={(e) => openEditModal(employee, e)}
                    className="p-2 hover:bg-slate-100 rounded-lg text-slate-600 transition-colors shrink-0"
                    title="Edit Employee"
                  >
                    <Edit2 className="h-4 w-4" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Edit Employee Modal */}
      {editModalOpen && selectedPerson && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setEditModalOpen(false);
              setManagerDropdownOpen(false);
            }
          }}
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-30"
          style={{ top: 0, left: 0, right: 0, bottom: 0 }}
        >
          <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-lg ring-1 ring-slate-200">
            <div className="mb-4 flex items-center justify-between">
              <h3 className="text-lg font-semibold text-slate-900">Edit Employee</h3>
              <button
                onClick={() => {
                  setEditModalOpen(false);
                  setManagerDropdownOpen(false);
                }}
                className="p-1 hover:bg-slate-100 rounded-lg transition-colors"
              >
                <X className="h-5 w-5 text-slate-500" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* Reporting Manager */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Reporting Manager
                </label>
                
                {/* Collapsed searchable dropdown */}
                <div className="relative" ref={managerDropdownRef}>
                  <button
                    type="button"
                    onClick={() => setManagerDropdownOpen(!managerDropdownOpen)}
                    className="flex w-full items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm transition-colors hover:border-brand-300 focus:outline-none focus:ring-2 focus:ring-brand-100"
                  >
                    <div className="flex min-w-0 flex-1 items-center gap-2">
                      <Search className="h-4 w-4 shrink-0 text-slate-400" />
                      <span className={`truncate ${assignManagerId ? 'text-slate-900' : 'text-slate-400'}`}>
                        {assignManagerId ? getManagerName(assignManagerId) : 'Select manager...'}
                      </span>
                    </div>
                    {managerDropdownOpen ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-slate-400" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" />
                    )}
                  </button>
                  
                  {managerDropdownOpen && (
                    <div className="absolute z-10 mt-1 w-full max-h-60 overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
                      <div className="p-2">
                        <input
                          type="text"
                          value={managerSearchQuery}
                          onChange={(e) => setManagerSearchQuery(e.target.value)}
                          placeholder="Search by name, email, or role..."
                          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm outline-none focus:border-brand-400 focus:ring-1 focus:ring-brand-100"
                          autoFocus
                        />
                      </div>
                      
                      <div className="max-h-48 overflow-y-auto">
                        <button
                          type="button"
                          onClick={() => {
                            setAssignManagerId('');
                            setManagerSearchQuery('');
                            setManagerDropdownOpen(false);
                          }}
                          className={`w-full px-3 py-2 text-left text-sm hover:bg-slate-50 ${
                            assignManagerId === '' ? 'bg-brand-50 text-brand-700' : 'text-slate-700'
                          }`}
                        >
                          <span className="font-medium">No Manager</span>
                          <span className="ml-2 text-xs text-slate-500">(Top-level)</span>
                        </button>
                        
                        {(allPeople || [])
                          .filter(p => {
                            // Filter out self
                            if (p.id === selectedPerson.id) return false;
                            
                            // Filter by search query
                            if (managerSearchQuery) {
                              const query = managerSearchQuery.toLowerCase();
                              const nameMatch = (p.full_name || '').toLowerCase().includes(query);
                              const emailMatch = (p.email || '').toLowerCase().includes(query);
                              const roleMatch = (p.role || '').toLowerCase().includes(query);

                              if (!nameMatch && !emailMatch && !roleMatch) return false;
                            }
                            
                            // Only show active people
                            if (!p.is_active) return false;
                            
                            return true;
                          })
                          .sort((a, b) => {
                            // Sort by role priority, then name
                            const roleOrder: Record<string, number> = { admin: 1, hr: 2, manager: 3, employee: 4 };
                            const aRole = roleOrder[a.role || 'employee'] || 5;
                            const bRole = roleOrder[b.role || 'employee'] || 5;
                            if (aRole !== bRole) return aRole - bRole;
                            return (a.full_name || '').localeCompare(b.full_name || '');
                          })
                          .map((person) => {
                            const isSelected = assignManagerId === person.id;
                            const wouldCycle = assignManagerId !== person.id && wouldCreateCycle(selectedPerson.id, person.id);
                            const isEmployee = person.role === 'employee';
                            const isValidManager = ['admin', 'hr', 'manager'].includes(person.role || '');
                            
                            return (
                              <button
                                key={person.id}
                                type="button"
                                onClick={() => {
                                  if (wouldCycle) {
                                    showToast.error('This would create a circular reporting structure');
                                    return;
                                  }
                                  setAssignManagerId(person.id);
                                  setManagerSearchQuery('');
                                  setManagerDropdownOpen(false);
                                }}
                                disabled={wouldCycle}
                                className={`w-full px-3 py-2 text-left text-sm transition-colors ${
                                  wouldCycle
                                    ? 'cursor-not-allowed bg-red-50 text-red-400 opacity-50'
                                    : isSelected
                                    ? 'bg-brand-50 text-brand-700'
                                    : 'hover:bg-slate-50 text-slate-700'
                                }`}
                              >
                                <div className="flex items-center justify-between">
                                  <div className="flex-1 min-w-0">
                                    <div className="font-medium truncate">{person.full_name || 'Unknown'}</div>
                                    <div className="text-xs text-slate-500 truncate">{person.email}</div>
                                  </div>
                                  <span className={`ml-2 shrink-0 rounded-md px-2 py-0.5 text-xs font-medium ring-1 ${getRoleColor(person.role)}`}>
                                    {person.role || 'employee'}
                                  </span>
                                </div>
                                {wouldCycle && (
                                  <div className="mt-1 text-xs text-red-600">Would create cycle</div>
                                )}
                                {isEmployee && !wouldCycle && (
                                  <div className="mt-1 text-xs text-amber-600">Will need role upgrade</div>
                                )}
                              </button>
                            );
                          })}
                        
                        {(allPeople || []).filter(p => {
                          if (p.id === selectedPerson.id) return false;
                          if (managerSearchQuery) {
                            const query = managerSearchQuery.toLowerCase();
                            const nameMatch = (p.full_name || '').toLowerCase().includes(query);
                            const emailMatch = (p.email || '').toLowerCase().includes(query);
                            const roleMatch = (p.role || '').toLowerCase().includes(query);
                            if (!nameMatch && !emailMatch && !roleMatch) return false;
                          }
                          return p.is_active;
                        }).length === 0 && (
                          <div className="px-3 py-4 text-center text-sm text-slate-500">
                            No matching people found
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Approval Routing */}
              <div>
                <label className="mb-2 block text-sm font-medium text-slate-700">
                  Approval Routing
                </label>
                <div className={`rounded-lg border p-3 ${
                  assignManagerId 
                    ? 'border-slate-200 bg-white' 
                    : 'border-slate-200 bg-slate-50 opacity-60'
                }`}>
                  <p className="mb-3 text-xs text-slate-500">
                    Route these requests to reporting manager
                  </p>
                  
                  <div className="flex flex-wrap gap-3">
                    <label className={`flex items-center gap-2 rounded-lg border px-3 py-2 transition-colors ${
                      assignManagerId 
                        ? 'border-slate-200 hover:bg-slate-50 cursor-pointer' 
                        : 'border-slate-200 cursor-not-allowed'
                    }`}>
                      <input
                        type="checkbox"
                        checked={approvalRouting.leave}
                        onChange={(e) => setApprovalRouting({ ...approvalRouting, leave: e.target.checked })}
                        disabled={!assignManagerId}
                        className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 disabled:cursor-not-allowed"
                      />
                      <span className="text-sm font-medium text-slate-700">Leave</span>
                    </label>
                    
                    <label className={`flex items-center gap-2 rounded-lg border px-3 py-2 transition-colors ${
                      assignManagerId 
                        ? 'border-slate-200 hover:bg-slate-50 cursor-pointer' 
                        : 'border-slate-200 cursor-not-allowed'
                    }`}>
                      <input
                        type="checkbox"
                        checked={approvalRouting.leave_regularisation}
                        onChange={(e) => setApprovalRouting({ ...approvalRouting, leave_regularisation: e.target.checked })}
                        disabled={!assignManagerId}
                        className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500 disabled:cursor-not-allowed"
                      />
                      <span className="text-sm font-medium text-slate-700">Leave Regularisation</span>
                    </label>
                  </div>
                  
                  {!assignManagerId && (
                    <p className="mt-2 text-xs text-amber-600">
                      Select a reporting manager to enable routing
                    </p>
                  )}
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-2 border-t border-slate-200 pt-4">
              <button
                onClick={() => {
                  setEditModalOpen(false);
                  setManagerDropdownOpen(false);
                }}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                onClick={saveEmployee}
                disabled={saving}
                className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
              >
                {saving ? 'Saving...' : 'Save'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Manager Role Upgrade Confirmation Dialog */}
      {managerRoleUpgradeConfirm.show && managerRoleUpgradeConfirm.managerCandidateId && selectedPerson && (() => {
        const managerCandidate = allPeople.find(p => p.id === managerRoleUpgradeConfirm.managerCandidateId);
        if (!managerCandidate) return null;
        
        return (
          <ConfirmDialog
            isOpen={managerRoleUpgradeConfirm.show}
            onClose={() => closeManagerRoleUpgradeConfirm(true)}
            onConfirm={performSave}
            title="Upgrade Manager Candidate to Manager Role?"
            message={`Only Managers can be assigned as reporting managers. The person you selected (${managerCandidate.full_name}) is currently an Employee. To assign them as the reporting manager for ${selectedPerson.full_name}, ${managerCandidate.full_name}'s role needs to be upgraded from Employee to Manager. Do you want to upgrade ${managerCandidate.full_name} to Manager role and assign them as the reporting manager?`}
            confirmText="Upgrade Selected Person to Manager & Assign"
            cancelText="Cancel and Choose Different Manager"
            confirmVariant="primary"
          />
        );
      })()}
    </div>
  );
}
