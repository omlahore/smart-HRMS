import { useEffect, useMemo, useRef, useState } from 'react';
import { Download, Upload, Plus, Search, Filter, Mail, Phone, Globe, FileText, X, Link as LinkIcon, Palette, Archive, ArchiveRestore, Eye, ExternalLink, Calendar, Building2, DollarSign, FileCheck, Users, Briefcase, MapPin, Clock } from 'lucide-react';
import toast from 'react-hot-toast';
import { uploadFile } from '../lib/storage';
import { useAuth } from '../context/AuthProvider';
import { API_URL } from '../lib/api';
import LoadingButton from '../components/LoadingButton';
import ConfirmDialog from '../components/ConfirmDialog';
import ClientOnboardingForm from '../components/ClientOnboardingForm';

type Status = 'active' | 'lapsed' | 'prospect';

type BrandAsset = {
  label: string;
  url: string;
  type: 'file' | 'link';
};

type BrandKit = {
  colors: string[];
  fonts: string[];
  assets: BrandAsset[];
};

type ClientSummary = {
  id: string;
  company_name: string;
  primary_poc_name: string | null;
  primary_poc_email: string | null;
  primary_poc_phone: string | null;
  company_domain: string | null;
  logo_url: string | null;
  status: Status;
  notes: string | null;
  is_archived?: boolean;
  created_at: string;
};

type DayToDayPOC = {
  name: string;
  email: string;
  phone: string;
  whatsapp: string;
  designation: string;
};

type DecisionMaker = {
  name: string;
  email: string;
  phone: string;
  designation: string;
};

type ClientDetail = ClientSummary & {
  brand_kit: BrandKit;
  is_archived?: boolean;
  contract_type?: string | null;
  client_metadata?: {
    day_to_day_poc?: DayToDayPOC[] | DayToDayPOC;
    decision_maker?: DecisionMaker[] | DecisionMaker;
    contract_type?: string | null;
    [key: string]: any;
  };
  notes_history: Array<{
    id: string;
    content: string;
    created_at: string;
    author?: {
      id: string;
      full_name?: string;
      email?: string;
    } | null;
  }>;
};

type ClientFormState = {
  company_name: string;
  primary_poc_name: string;
  primary_poc_email: string;
  primary_poc_phone: string;
  company_domain: string;
  logo_url: string;
  status: Status;
  notes: string;
  brand_kit: BrandKit;
};

const STATUS_META: Record<
  Status,
  {
    label: string;
    badge: string;
    dot: string;
  }
> = {
  active: {
    label: 'Active',
    badge: 'bg-emerald-50 text-emerald-700 border border-emerald-100',
    dot: 'bg-emerald-500',
  },
  prospect: {
    label: 'Prospect',
    badge: 'bg-blue-50 text-blue-700 border border-blue-100',
    dot: 'bg-blue-500',
  },
  lapsed: {
    label: 'Lapsed',
    badge: 'bg-amber-50 text-amber-700 border border-amber-100',
    dot: 'bg-amber-500',
  },
};

const INITIAL_BRAND_KIT: BrandKit = {
  colors: [],
  fonts: [],
  assets: [],
};

const STATUS_FILTERS: Array<{ value: 'all' | Status; label: string }> = [
  { value: 'all', label: 'All statuses' },
  { value: 'active', label: 'Active' },
  { value: 'prospect', label: 'Prospect' },
  { value: 'lapsed', label: 'Lapsed' },
];

export default function ClientDirectoryPage() {
  const { session } = useAuth();
  const token = session?.token || '';

  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchInput, setSearchInput] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | Status>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [selectedClientId, setSelectedClientId] = useState<string | null>(null);
  const [selectedClient, setSelectedClient] = useState<ClientDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [formMode, setFormMode] = useState<'create' | 'edit'>('create');
  const [editingClient, setEditingClient] = useState<ClientDetail | null>(null);
  const [importing, setImporting] = useState(false);
  const importInputRef = useRef<HTMLInputElement>(null);
  const [archiveConfirm, setArchiveConfirm] = useState<{ open: boolean; clientId: string | null }>({
    open: false,
    clientId: null,
  });
  const [editingStatusId, setEditingStatusId] = useState<string | null>(null);
  const [viewingClient, setViewingClient] = useState<ClientDetail | null>(null);

  useEffect(() => {
    const handler = setTimeout(() => setSearchTerm(searchInput.trim()), 300);
    return () => clearTimeout(handler);
  }, [searchInput]);

  const fetchClients = async () => {
    if (!token) return;
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (searchTerm) params.append('search', searchTerm);
      if (statusFilter !== 'all') params.append('status', statusFilter);
      if (showArchived) params.append('archived', 'true');
      const res = await fetch(`${API_URL}/clients?${params.toString()}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        const errorMessage = errorData.error || `Failed to load clients (${res.status})`;
        console.error('Client fetch error:', errorMessage, errorData);
        throw new Error(errorMessage);
      }
      const data = await res.json();
      setClients(data);
    } catch (error) {
      console.error('Error fetching clients:', error);
      const errorMessage = error instanceof Error ? error.message : 'Unable to load client directory';
      toast.error(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchClients();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, searchTerm, statusFilter, showArchived]);

  const loadClientDetail = async (id: string) => {
    setDetailLoading(true);
    try {
      const res = await fetch(`${API_URL}/clients/${id}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.error || `Failed to load client (${res.status})`);
      }
      const data = await res.json();
      setSelectedClient(data);
    } catch (error) {
      console.error('Error loading client detail:', error);
      const errorMessage = error instanceof Error ? error.message : 'Could not load client profile';
      toast.error(errorMessage);
      // Clear selected client on error
      setSelectedClient(null);
      setSelectedClientId(null);
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSelectClient = (clientId: string) => {
    setSelectedClientId(clientId);
    loadClientDetail(clientId);
  };

  const defaultFormState: ClientFormState = useMemo(
    () => ({
      company_name: editingClient?.company_name || '',
      primary_poc_name: editingClient?.primary_poc_name || '',
      primary_poc_email: editingClient?.primary_poc_email || '',
      primary_poc_phone: editingClient?.primary_poc_phone || '',
      company_domain: editingClient?.company_domain || '',
      logo_url: editingClient?.logo_url || '',
      status: editingClient?.status || 'prospect',
      notes: editingClient?.notes || '',
      brand_kit: editingClient?.brand_kit || { ...INITIAL_BRAND_KIT },
    }),
    [editingClient]
  );

  const handleUploadToBucket = async (file: File) => {
    const safeName = file.name.replace(/[^a-zA-Z0-9.]/g, '_');
    const path = `clients/${Date.now()}_${safeName}`;
    const { url } = await uploadFile('client-assets', path, file, token);
    return url;
  };

  const handleSaveClient = async (formState: ClientFormState) => {
    const payload = {
      ...formState,
      brand_kit: formState.brand_kit,
    };
    try {
      const res = await fetch(
        `${API_URL}/clients${formMode === 'edit' && editingClient ? `/${editingClient.id}` : ''}`,
        {
          method: formMode === 'edit' ? 'PATCH' : 'POST',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(payload),
        }
      );

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save client');
      toast.success(`Client ${formMode === 'edit' ? 'updated' : 'added'}`);
      setShowForm(false);
      setEditingClient(null);
      fetchClients();
      if (formMode === 'edit' && editingClient) {
        loadClientDetail(editingClient.id);
      }
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || 'Unable to save client');
    }
  };

  const handleAddNote = async (clientId: string, content: string) => {
    if (!content.trim()) return;
    try {
      const res = await fetch(`${API_URL}/clients/${clientId}/notes`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ content }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to add note');
      setSelectedClient((prev) => (prev ? { ...prev, notes_history: data } : prev));
      toast.success('Note added');
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || 'Failed to add note');
    }
  };

  const handleUpdateStatus = async (clientId: string, newStatus: Status) => {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/clients/${clientId}`, {
        method: 'PATCH',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: newStatus }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to update status');

      toast.success(`Status updated to ${STATUS_META[newStatus].label}`);
      setEditingStatusId(null);

      // Refresh client list and detail
      fetchClients();
      if (selectedClientId === clientId) {
        loadClientDetail(clientId);
      }
    } catch (error: any) {
      console.error('Error updating status:', error);
      toast.error(error.message || 'Failed to update status');
    }
  };

  const handleArchive = async (clientId: string) => {
    setArchiveConfirm({ open: true, clientId });
  };

  const performArchive = async () => {
    if (!archiveConfirm.clientId) return;
    try {
      const res = await fetch(`${API_URL}/clients/${archiveConfirm.clientId}/archive`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to archive client');
      toast.success('Client archived');
      fetchClients();
      if (selectedClientId === archiveConfirm.clientId) {
        setSelectedClient(null);
        setSelectedClientId(null);
      }
      setArchiveConfirm({ open: false, clientId: null });
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || 'Failed to archive client');
      setArchiveConfirm({ open: false, clientId: null });
    }
  };

  const handleUnarchive = async (clientId: string) => {
    try {
      const res = await fetch(`${API_URL}/clients/${clientId}/unarchive`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to unarchive client');
      toast.success('Client unarchived');
      fetchClients();
      if (selectedClientId === clientId) {
        loadClientDetail(clientId);
      }
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || 'Failed to unarchive client');
    }
  };

  const handleExport = async () => {
    try {
      const res = await fetch(`${API_URL}/clients/export/csv`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Failed to export CSV');
      const blob = await res.blob();
      const url = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'client-directory.csv';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      console.error(error);
      toast.error('Unable to export CSV');
    }
  };

  const handleImport = async (file: File) => {
    setImporting(true);
    try {
      const text = await file.text();
      const res = await fetch(`${API_URL}/clients/import`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ csv: text }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to import');
      toast.success(`Imported ${data.imported} clients, skipped ${data.skipped}`);
      fetchClients();
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || 'Import failed');
    } finally {
      setImporting(false);
      if (importInputRef.current) importInputRef.current.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Client Directory</h1>
          <p className="text-sm text-slate-600">
            Keep every client relationship organized. Search, filter, and document every touchpoint.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            <Download className="h-4 w-4" />
            Export CSV
          </button>
          <button
            type="button"
            onClick={() => importInputRef.current?.click()}
            disabled={importing}
            className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            <Upload className="h-4 w-4" />
            {importing ? 'Importing...' : 'Import CSV'}
          </button>
          <input
            ref={importInputRef}
            type="file"
            accept=".csv"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) handleImport(file);
            }}
          />
          <button
            type="button"
            onClick={() => {
              setFormMode('create');
              setEditingClient(null);
              setShowForm(true);
            }}
            className="inline-flex items-center gap-2 rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
          >
            <Plus className="h-4 w-4" />
            Add Client
          </button>
        </div>
      </div>

      <div className="flex flex-wrap gap-4 rounded-2xl bg-white p-4 shadow-sm ring-1 ring-slate-200">
        <div className="flex flex-1 items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
          <Search className="h-4 w-4 text-slate-400" />
          <input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search by company, POC, email or domain"
            className="w-full border-none text-sm outline-none"
          />
        </div>
        <div className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2">
          <Filter className="h-4 w-4 text-slate-400" />
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | Status)}
            className="border-none bg-transparent text-sm outline-none"
          >
            {STATUS_FILTERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => setShowArchived(!showArchived)}
          className={`inline-flex items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors ${showArchived
              ? 'border-brand-300 bg-brand-50 text-brand-700'
              : 'border-slate-200 text-slate-700 hover:bg-slate-50'
            }`}
        >
          {showArchived ? (
            <>
              <ArchiveRestore className="h-4 w-4" />
              Show Active
            </>
          ) : (
            <>
              <Archive className="h-4 w-4" />
              Show Archived
            </>
          )}
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2 lg:items-stretch">
        <div className="space-y-3">
          {loading ? (
            <div className="flex items-center justify-center h-full min-h-[200px] rounded-2xl bg-white p-6 text-center text-slate-500 ring-1 ring-slate-200">
              Loading clients...
            </div>
          ) : clients.length === 0 ? (
            <div className="flex items-center justify-center h-full min-h-[200px] rounded-2xl bg-white p-6 text-center text-slate-500 ring-1 ring-slate-200">
              No clients found. Try adjusting filters or add your first client.
            </div>
          ) : (
            clients.map((client) => {
              const meta = STATUS_META[client.status];
              return (
                <button
                  key={client.id}
                  onClick={() => handleSelectClient(client.id)}
                  className={`w-full rounded-2xl border px-4 py-4 text-left transition hover:border-brand-200 ${selectedClientId === client.id ? 'border-brand-500 bg-brand-50/40' : 'border-slate-200 bg-white'
                    }`}
                >
                  <div className="flex items-start gap-4">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-lg font-semibold text-slate-600">
                      {client.logo_url ? (
                        <img
                          src={client.logo_url}
                          alt={client.company_name}
                          className="h-full w-full rounded-xl object-cover"
                        />
                      ) : (
                        client.company_name
                          .split(' ')
                          .slice(0, 2)
                          .map((word) => word[0])
                          .join('')
                      )}
                    </div>
                    <div className="flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <h3 className="text-lg font-semibold text-slate-900">{client.company_name}</h3>
                          {client.company_domain && (
                            <div className="mt-1 flex items-center gap-1 text-xs text-slate-500">
                              <Globe className="h-3.5 w-3.5" />
                              {client.company_domain}
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-2">
                          <span className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${meta.badge}`}>
                            <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
                            {meta.label}
                          </span>
                          {client.is_archived && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">
                              <Archive className="h-3 w-3" />
                              Archived
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="mt-3 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
                        {client.primary_poc_name && (
                          <div className="flex items-center gap-2">
                            <FileText className="h-4 w-4 text-slate-400" />
                            <span>{client.primary_poc_name}</span>
                          </div>
                        )}
                        {client.primary_poc_email && (
                          <div className="flex items-center gap-2">
                            <Mail className="h-4 w-4 text-slate-400" />
                            <span>{client.primary_poc_email}</span>
                          </div>
                        )}
                        {client.primary_poc_phone && (
                          <div className="flex items-center gap-2">
                            <Phone className="h-4 w-4 text-slate-400" />
                            <span>{client.primary_poc_phone}</span>
                          </div>
                        )}
                      </div>
                      {client.notes && (
                        <p className="mt-2 truncate text-sm text-slate-500">&ldquo;{client.notes}&rdquo;</p>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        <div className="flex flex-col rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-200 min-h-[200px]">
          {selectedClientId && detailLoading && (
            <div className="flex items-center justify-center h-full text-center text-slate-500">Loading client details...</div>
          )}

          {!selectedClientId && (
            <div className="flex items-center justify-center h-full text-center text-slate-500">
              Select a client to view their profile.
            </div>
          )}

          {selectedClient && !detailLoading && (
            <div className="space-y-6">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  {selectedClient.logo_url && (
                    <img
                      src={selectedClient.logo_url}
                      alt={selectedClient.company_name}
                      className="h-12 w-12 rounded-xl object-cover ring-1 ring-slate-200"
                    />
                  )}
                  <div>
                    <div className="flex items-center gap-2">
                      <h2 className="text-xl font-semibold text-slate-900">{selectedClient.company_name}</h2>
                      {selectedClient.is_archived && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-600">
                          <Archive className="h-3 w-3" />
                          Archived
                        </span>
                      )}
                    </div>
                    {selectedClient.company_domain && (
                      <div className="text-sm text-slate-500">{selectedClient.company_domain}</div>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewingClient(selectedClient)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    <Eye className="h-4 w-4" />
                    View
                  </button>
                  {selectedClient.is_archived ? (
                    <button
                      type="button"
                      onClick={() => handleUnarchive(selectedClient.id)}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <ArchiveRestore className="h-4 w-4" />
                      Unarchive
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => handleArchive(selectedClient.id)}
                      className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                    >
                      <Archive className="h-4 w-4" />
                      Archive
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setFormMode('edit');
                      setEditingClient(selectedClient);
                      setShowForm(true);
                    }}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Edit
                  </button>
                </div>
              </div>

              <div className="grid gap-4 rounded-xl border border-slate-100 p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Primary Contact</p>
                  <p className="mt-1 text-sm font-medium text-slate-900">
                    {selectedClient.primary_poc_name || '—'}
                  </p>
                  <div className="mt-2 space-y-1 text-sm text-slate-500">
                    {selectedClient.primary_poc_email && (
                      <div className="flex items-center gap-2">
                        <Mail className="h-4 w-4 text-slate-400" />
                        {selectedClient.primary_poc_email}
                      </div>
                    )}
                    {selectedClient.primary_poc_phone && (
                      <div className="flex items-center gap-2">
                        <Phone className="h-4 w-4 text-slate-400" />
                        {selectedClient.primary_poc_phone}
                      </div>
                    )}
                  </div>
                </div>
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status</p>
                  {editingStatusId === selectedClient.id ? (
                    <div className="mt-2 flex items-center gap-2">
                      <select
                        value={selectedClient.status}
                        onChange={(e) => {
                          const newStatus = e.target.value as Status;
                          handleUpdateStatus(selectedClient.id, newStatus);
                        }}
                        onBlur={() => setEditingStatusId(null)}
                        className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                        autoFocus
                      >
                        <option value="prospect">Prospect</option>
                        <option value="active">Active</option>
                        <option value="lapsed">Lapsed</option>
                      </select>
                      <button
                        onClick={() => setEditingStatusId(null)}
                        className="rounded-lg p-1 text-slate-400 hover:text-slate-600"
                        title="Cancel"
                      >
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  ) : (
                    <button
                      onClick={() => setEditingStatusId(selectedClient.id)}
                      className={`mt-2 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold transition-colors hover:opacity-80 ${STATUS_META[selectedClient.status].badge}`}
                      title="Click to edit status"
                    >
                      <span className={`h-2 w-2 rounded-full ${STATUS_META[selectedClient.status].dot}`} />
                      {STATUS_META[selectedClient.status].label}
                    </button>
                  )}
                  {selectedClient.notes && (
                    <p className="mt-3 text-sm text-slate-600">
                      <strong>Notes:</strong> {selectedClient.notes}
                    </p>
                  )}
                </div>

                {/* Day-to-Day POCs */}
                {(() => {
                  const pocs = selectedClient.client_metadata?.day_to_day_poc;
                  const pocArray = Array.isArray(pocs) ? pocs : (pocs ? [pocs] : []);

                  if (pocArray.length > 0) {
                    return (
                      <div className="col-span-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Day-to-Day POCs</p>
                        <div className="space-y-3">
                          {pocArray.map((poc: DayToDayPOC, index: number) => (
                            <div key={index} className="rounded-lg border border-slate-200 p-3">
                              <div className="flex items-center justify-between mb-2">
                                <p className="text-sm font-medium text-slate-900">
                                  {poc.name || `POC ${index + 1}`}
                                </p>
                                {poc.designation && (
                                  <span className="text-xs font-medium text-brand-600 bg-brand-50 px-2 py-0.5 rounded-full">
                                    {poc.designation}
                                  </span>
                                )}
                              </div>
                              <div className="grid gap-2 sm:grid-cols-2 text-sm text-slate-600">
                                {poc.email && (
                                  <div className="flex items-center gap-2">
                                    <Mail className="h-4 w-4 text-slate-400" />
                                    {poc.email}
                                  </div>
                                )}
                                {poc.phone && (
                                  <div className="flex items-center gap-2">
                                    <Phone className="h-4 w-4 text-slate-400" />
                                    {poc.phone}
                                  </div>
                                )}
                                {poc.whatsapp && (
                                  <div className="flex items-center gap-2">
                                    <Phone className="h-4 w-4 text-slate-400" />
                                    WhatsApp: {poc.whatsapp}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}

                {/* Decision Makers */}
                {(() => {
                  const dms = selectedClient.client_metadata?.decision_maker;
                  const dmArray = Array.isArray(dms) ? dms : (dms ? [dms] : []);

                  if (dmArray.length > 0) {
                    return (
                      <div className="col-span-2">
                        <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Decision Makers</p>
                        <div className="space-y-3">
                          {dmArray.map((dm: DecisionMaker, index: number) => (
                            <div key={index} className="rounded-lg border border-slate-200 p-3">
                              <div className="flex items-center justify-between mb-2">
                                <p className="text-sm font-medium text-slate-900">
                                  {dm.name || `Decision Maker ${index + 1}`}
                                </p>
                                {dm.designation && (
                                  <span className="text-xs font-medium text-brand-600 bg-brand-50 px-2 py-0.5 rounded-full">
                                    {dm.designation}
                                  </span>
                                )}
                              </div>
                              <div className="grid gap-2 sm:grid-cols-2 text-sm text-slate-600">
                                {dm.email && (
                                  <div className="flex items-center gap-2">
                                    <Mail className="h-4 w-4 text-slate-400" />
                                    {dm.email}
                                  </div>
                                )}
                                {dm.phone && (
                                  <div className="flex items-center gap-2">
                                    <Phone className="h-4 w-4 text-slate-400" />
                                    {dm.phone}
                                  </div>
                                )}
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    );
                  }
                  return null;
                })()}
              </div>

              <BrandKitSection client={selectedClient} />

              <NotesPanel client={selectedClient} onAddNote={handleAddNote} />
            </div>
          )}
        </div>
      </div>

      {showForm && (
        <ClientOnboardingForm
          mode={formMode}
          initialData={editingClient}
          onClose={() => {
            setShowForm(false);
            setEditingClient(null);
          }}
          onSuccess={() => {
            fetchClients();
            if (formMode === 'edit' && editingClient) {
              loadClientDetail(editingClient.id);
            }
          }}
        />
      )}

      <ConfirmDialog
        isOpen={archiveConfirm.open}
        onClose={() => setArchiveConfirm({ open: false, clientId: null })}
        onConfirm={performArchive}
        title="Archive Client"
        message="Are you sure you want to archive this client? Archived clients will be hidden from the main directory but can be viewed by toggling 'Show Archived'."
        confirmText="Archive"
        confirmVariant="danger"
      />

      {/* Client View Modal */}
      {viewingClient && (
        <ClientViewModal client={viewingClient} onClose={() => setViewingClient(null)} />
      )}
    </div>
  );
}

function ClientViewModal({ client, onClose }: { client: ClientDetail; onClose: () => void }) {
  const metadata = client.client_metadata || {};
  
  const handleDownloadFile = async (url: string, filename: string) => {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Failed to download file');
      const blob = await response.blob();
      const downloadUrl = window.URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = downloadUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.URL.revokeObjectURL(downloadUrl);
      toast.success('File downloaded successfully');
    } catch (error) {
      console.error('Download error:', error);
      toast.error('Failed to download file');
    }
  };

  const handleViewFile = (url: string) => {
    window.open(url, '_blank');
  };

  const getFileName = (url: string) => {
    try {
      const urlObj = new URL(url);
      const pathParts = urlObj.pathname.split('/');
      return pathParts[pathParts.length - 1] || 'document';
    } catch {
      return 'document';
    }
  };

  const formatDate = (dateString: string | null) => {
    if (!dateString) return '—';
    try {
      return new Date(dateString).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      });
    } catch {
      return dateString;
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="relative w-full max-w-5xl max-h-[90vh] overflow-hidden rounded-2xl bg-white shadow-2xl flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-6 py-4">
          <div className="flex items-center gap-4">
            {client.logo_url && (
              <img src={client.logo_url} alt={client.company_name} className="h-12 w-12 rounded-lg object-contain" />
            )}
            <div>
              <h2 className="text-2xl font-bold text-slate-900">{client.company_name}</h2>
              {metadata.brand_name && metadata.brand_name !== client.company_name && (
                <p className="text-sm text-slate-500">Brand: {metadata.brand_name}</p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          <div className="space-y-6">
            {/* Basic Information */}
            <section>
              <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                <Building2 className="h-5 w-5" />
                Basic Information
              </h3>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Company Name</p>
                  <p className="mt-1 text-sm text-slate-900">{client.company_name}</p>
                </div>
                {metadata.brand_name && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Brand Name</p>
                    <p className="mt-1 text-sm text-slate-900">{metadata.brand_name}</p>
                  </div>
                )}
                {client.company_domain && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Domain</p>
                    <p className="mt-1 text-sm text-slate-900">{client.company_domain}</p>
                  </div>
                )}
                {metadata.industry_niche && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Industry/Niche</p>
                    <p className="mt-1 text-sm text-slate-900">{metadata.industry_niche}</p>
                  </div>
                )}
                {metadata.location_timezone && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Location/Timezone</p>
                    <p className="mt-1 text-sm text-slate-900 flex items-center gap-2">
                      <MapPin className="h-4 w-4 text-slate-400" />
                      {metadata.location_timezone}
                    </p>
                  </div>
                )}
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Status</p>
                  <span className={`mt-1 inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-semibold ${STATUS_META[client.status].badge}`}>
                    <span className={`h-2 w-2 rounded-full ${STATUS_META[client.status].dot}`} />
                    {STATUS_META[client.status].label}
                  </span>
                </div>
                {client.contract_type && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Contract Type</p>
                    <p className="mt-1 text-sm text-slate-900 capitalize">{client.contract_type.replace('-', ' ')}</p>
                  </div>
                )}
              </div>
            </section>

            {/* Primary Contact */}
            {(client.primary_poc_name || client.primary_poc_email || client.primary_poc_phone) && (
              <section>
                <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <Users className="h-5 w-5" />
                  Primary Contact
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  {client.primary_poc_name && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Name</p>
                      <p className="mt-1 text-sm text-slate-900">{client.primary_poc_name}</p>
                    </div>
                  )}
                  {client.primary_poc_email && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Email</p>
                      <a href={`mailto:${client.primary_poc_email}`} className="mt-1 text-sm text-brand-600 hover:text-brand-700 flex items-center gap-2">
                        <Mail className="h-4 w-4" />
                        {client.primary_poc_email}
                      </a>
                    </div>
                  )}
                  {client.primary_poc_phone && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Phone</p>
                      <a href={`tel:${client.primary_poc_phone}`} className="mt-1 text-sm text-brand-600 hover:text-brand-700 flex items-center gap-2">
                        <Phone className="h-4 w-4" />
                        {client.primary_poc_phone}
                      </a>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Day-to-Day POCs */}
            {(() => {
              const pocs = metadata.day_to_day_poc;
              const pocArray = Array.isArray(pocs) ? pocs : (pocs ? [pocs] : []);
              if (pocArray.length > 0) {
                return (
                  <section>
                    <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                      <Users className="h-5 w-5" />
                      Day-to-Day POCs
                    </h3>
                    <div className="space-y-3">
                      {pocArray.map((poc: DayToDayPOC, index: number) => (
                        <div key={index} className="rounded-lg border border-slate-200 p-4">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-sm font-medium text-slate-900">{poc.name || `POC ${index + 1}`}</p>
                            {poc.designation && (
                              <span className="text-xs font-medium text-brand-600 bg-brand-50 px-2 py-0.5 rounded-full">
                                {poc.designation}
                              </span>
                            )}
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2 text-sm text-slate-600">
                            {poc.email && (
                              <div className="flex items-center gap-2">
                                <Mail className="h-4 w-4 text-slate-400" />
                                <a href={`mailto:${poc.email}`} className="hover:text-brand-600">{poc.email}</a>
                              </div>
                            )}
                            {poc.phone && (
                              <div className="flex items-center gap-2">
                                <Phone className="h-4 w-4 text-slate-400" />
                                <a href={`tel:${poc.phone}`} className="hover:text-brand-600">{poc.phone}</a>
                              </div>
                            )}
                            {poc.whatsapp && (
                              <div className="flex items-center gap-2">
                                <Phone className="h-4 w-4 text-slate-400" />
                                <span>WhatsApp: {poc.whatsapp}</span>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              }
              return null;
            })()}

            {/* Decision Makers */}
            {(() => {
              const dms = metadata.decision_maker;
              const dmArray = Array.isArray(dms) ? dms : (dms ? [dms] : []);
              if (dmArray.length > 0) {
                return (
                  <section>
                    <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                      <Briefcase className="h-5 w-5" />
                      Decision Makers
                    </h3>
                    <div className="space-y-3">
                      {dmArray.map((dm: DecisionMaker, index: number) => (
                        <div key={index} className="rounded-lg border border-slate-200 p-4">
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-sm font-medium text-slate-900">{dm.name || `Decision Maker ${index + 1}`}</p>
                            {dm.designation && (
                              <span className="text-xs font-medium text-brand-600 bg-brand-50 px-2 py-0.5 rounded-full">
                                {dm.designation}
                              </span>
                            )}
                          </div>
                          <div className="grid gap-2 sm:grid-cols-2 text-sm text-slate-600">
                            {dm.email && (
                              <div className="flex items-center gap-2">
                                <Mail className="h-4 w-4 text-slate-400" />
                                <a href={`mailto:${dm.email}`} className="hover:text-brand-600">{dm.email}</a>
                              </div>
                            )}
                            {dm.phone && (
                              <div className="flex items-center gap-2">
                                <Phone className="h-4 w-4 text-slate-400" />
                                <a href={`tel:${dm.phone}`} className="hover:text-brand-600">{dm.phone}</a>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>
                );
              }
              return null;
            })()}

            {/* Contract & Financial Information */}
            {(client.contract_type || metadata.contract_type || metadata.service_mix || metadata.retainer_amount || metadata.payment_terms || metadata.billing_cycle || metadata.gst_tax_id || metadata.contract_start_date || metadata.contract_end_date) && (
              <section>
                <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <DollarSign className="h-5 w-5" />
                  Contract & Financial Information
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  {(client.contract_type || metadata.contract_type) && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Contract Type</p>
                      <p className="mt-1 text-sm text-slate-900 capitalize">{(client.contract_type || metadata.contract_type || '').replace('-', ' ')}</p>
                    </div>
                  )}
                  {metadata.service_mix && Array.isArray(metadata.service_mix) && metadata.service_mix.length > 0 && (
                    <div className="sm:col-span-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Service Mix</p>
                      <div className="mt-2 flex flex-wrap gap-2">
                        {metadata.service_mix.map((service: string, idx: number) => (
                          <span key={idx} className="inline-flex items-center rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                            {service}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {metadata.retainer_amount && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Retainer Amount</p>
                      <p className="mt-1 text-sm text-slate-900">{metadata.retainer_amount}</p>
                    </div>
                  )}
                  {metadata.payment_terms && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Payment Terms</p>
                      <p className="mt-1 text-sm text-slate-900">{metadata.payment_terms}</p>
                    </div>
                  )}
                  {metadata.billing_cycle && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Billing Cycle</p>
                      <p className="mt-1 text-sm text-slate-900">{metadata.billing_cycle}</p>
                    </div>
                  )}
                  {metadata.gst_tax_id && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">GST/Tax ID</p>
                      <p className="mt-1 text-sm text-slate-900">{metadata.gst_tax_id}</p>
                    </div>
                  )}
                  {metadata.contract_start_date && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Contract Start Date</p>
                      <p className="mt-1 text-sm text-slate-900 flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-slate-400" />
                        {formatDate(metadata.contract_start_date)}
                      </p>
                    </div>
                  )}
                  {metadata.contract_end_date && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Contract End Date</p>
                      <p className="mt-1 text-sm text-slate-900 flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-slate-400" />
                        {formatDate(metadata.contract_end_date)}
                      </p>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Documents */}
            {(metadata.brand_guidelines_file || (metadata.contract_file && Array.isArray(metadata.contract_file) && metadata.contract_file.length > 0) || (client.brand_kit?.assets && client.brand_kit.assets.length > 0)) && (
              <section>
                <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <FileText className="h-5 w-5" />
                  Documents & Assets
                </h3>
                <div className="space-y-3">
                  {metadata.brand_guidelines_file && (
                    <div className="flex items-center justify-between rounded-lg border border-slate-200 p-4">
                      <div className="flex items-center gap-3">
                        <FileText className="h-5 w-5 text-slate-400" />
                        <div>
                          <p className="text-sm font-medium text-slate-900">Brand Guidelines</p>
                          <p className="text-xs text-slate-500">{getFileName(metadata.brand_guidelines_file)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleViewFile(metadata.brand_guidelines_file)}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <ExternalLink className="h-4 w-4" />
                          View
                        </button>
                        <button
                          onClick={() => handleDownloadFile(metadata.brand_guidelines_file, `brand-guidelines-${client.company_name}.pdf`)}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-4 w-4" />
                          Download
                        </button>
                      </div>
                    </div>
                  )}
                  {metadata.contract_file && Array.isArray(metadata.contract_file) && metadata.contract_file.map((fileUrl: string, index: number) => (
                    <div key={index} className="flex items-center justify-between rounded-lg border border-slate-200 p-4">
                      <div className="flex items-center gap-3">
                        <FileCheck className="h-5 w-5 text-slate-400" />
                        <div>
                          <p className="text-sm font-medium text-slate-900">Contract File {index + 1}</p>
                          <p className="text-xs text-slate-500">{getFileName(fileUrl)}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => handleViewFile(fileUrl)}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <ExternalLink className="h-4 w-4" />
                          View
                        </button>
                        <button
                          onClick={() => handleDownloadFile(fileUrl, `contract-${client.company_name}-${index + 1}.pdf`)}
                          className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                        >
                          <Download className="h-4 w-4" />
                          Download
                        </button>
                      </div>
                    </div>
                  ))}
                  {client.brand_kit?.assets && client.brand_kit.assets.map((asset: BrandAsset, index: number) => (
                    <div key={index} className="flex items-center justify-between rounded-lg border border-slate-200 p-4">
                      <div className="flex items-center gap-3">
                        {asset.type === 'file' ? (
                          <FileText className="h-5 w-5 text-slate-400" />
                        ) : (
                          <LinkIcon className="h-5 w-5 text-slate-400" />
                        )}
                        <div>
                          <p className="text-sm font-medium text-slate-900">{asset.label}</p>
                          <p className="text-xs text-slate-500">{asset.type === 'file' ? getFileName(asset.url) : 'External Link'}</p>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {asset.type === 'file' ? (
                          <>
                            <button
                              onClick={() => handleViewFile(asset.url)}
                              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <ExternalLink className="h-4 w-4" />
                              View
                            </button>
                            <button
                              onClick={() => handleDownloadFile(asset.url, asset.label || `asset-${index + 1}`)}
                              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                            >
                              <Download className="h-4 w-4" />
                              Download
                            </button>
                          </>
                        ) : (
                          <a
                            href={asset.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
                          >
                            <ExternalLink className="h-4 w-4" />
                            Open Link
                          </a>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            )}

            {/* Brand Kit */}
            {client.brand_kit && (client.brand_kit.colors.length > 0 || client.brand_kit.fonts.length > 0) && (
              <section>
                <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <Palette className="h-5 w-5" />
                  Brand Kit
                </h3>
                {client.brand_kit.colors.length > 0 && (
                  <div className="mb-4">
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Colors</p>
                    <div className="flex flex-wrap gap-2">
                      {client.brand_kit.colors.map((color: string, idx: number) => (
                        <div key={idx} className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2">
                          <div className="h-6 w-6 rounded border border-slate-200" style={{ backgroundColor: color }} />
                          <span className="text-sm text-slate-700">{color}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
                {client.brand_kit.fonts.length > 0 && (
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Fonts</p>
                    <div className="flex flex-wrap gap-2">
                      {client.brand_kit.fonts.map((font: string, idx: number) => (
                        <span key={idx} className="inline-flex items-center rounded-lg bg-slate-100 px-3 py-1.5 text-sm font-medium text-slate-700">
                          {font}
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            )}

            {/* Additional Information */}
            {(metadata.escalation_matrix || metadata.existing_assets_link || metadata.project_folder_link || metadata.communication_channel || metadata.reporting_frequency || metadata.kickoff_meeting_date || metadata.social_media_handles || metadata.access_status) && (
              <section>
                <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  Additional Information
                </h3>
                <div className="grid gap-4 sm:grid-cols-2">
                  {metadata.escalation_matrix && (
                    <div className="sm:col-span-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Escalation Matrix</p>
                      <p className="mt-1 text-sm text-slate-900 whitespace-pre-wrap">{metadata.escalation_matrix}</p>
                    </div>
                  )}
                  {metadata.existing_assets_link && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Existing Assets Link</p>
                      <a href={metadata.existing_assets_link} target="_blank" rel="noopener noreferrer" className="mt-1 text-sm text-brand-600 hover:text-brand-700 flex items-center gap-2">
                        <ExternalLink className="h-4 w-4" />
                        Open Link
                      </a>
                    </div>
                  )}
                  {metadata.project_folder_link && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Project Folder Link</p>
                      <a href={metadata.project_folder_link} target="_blank" rel="noopener noreferrer" className="mt-1 text-sm text-brand-600 hover:text-brand-700 flex items-center gap-2">
                        <ExternalLink className="h-4 w-4" />
                        Open Link
                      </a>
                    </div>
                  )}
                  {metadata.communication_channel && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Communication Channel</p>
                      <p className="mt-1 text-sm text-slate-900">{metadata.communication_channel}</p>
                    </div>
                  )}
                  {metadata.reporting_frequency && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Reporting Frequency</p>
                      <p className="mt-1 text-sm text-slate-900">{metadata.reporting_frequency}</p>
                    </div>
                  )}
                  {metadata.kickoff_meeting_date && (
                    <div>
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Kickoff Meeting Date</p>
                      <p className="mt-1 text-sm text-slate-900 flex items-center gap-2">
                        <Calendar className="h-4 w-4 text-slate-400" />
                        {formatDate(metadata.kickoff_meeting_date)}
                      </p>
                    </div>
                  )}
                  {metadata.social_media_handles && typeof metadata.social_media_handles === 'object' && Object.keys(metadata.social_media_handles).length > 0 && (
                    <div className="sm:col-span-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Social Media Handles</p>
                      <div className="flex flex-wrap gap-3">
                        {Object.entries(metadata.social_media_handles).map(([platform, handle]: [string, any]) => (
                          handle && (
                            <a
                              key={platform}
                              href={`https://${platform}.com/${handle}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50"
                            >
                              <Globe className="h-4 w-4" />
                              {platform.charAt(0).toUpperCase() + platform.slice(1)}: {handle}
                            </a>
                          )
                        ))}
                      </div>
                    </div>
                  )}
                  {metadata.access_status && typeof metadata.access_status === 'object' && Object.keys(metadata.access_status).length > 0 && (
                    <div className="sm:col-span-2">
                      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500 mb-2">Access Status</p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {Object.entries(metadata.access_status).map(([service, hasAccess]: [string, any]) => (
                          <div key={service} className="flex items-center gap-2">
                            {hasAccess ? (
                              <span className="inline-flex items-center gap-2 text-sm text-emerald-700">
                                <span className="h-2 w-2 rounded-full bg-emerald-500" />
                                {service.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-2 text-sm text-slate-400">
                                <span className="h-2 w-2 rounded-full bg-slate-300" />
                                {service.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase())}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </section>
            )}

            {/* Notes */}
            {client.notes && (
              <section>
                <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <FileText className="h-5 w-5" />
                  Notes
                </h3>
                <div className="rounded-lg border border-slate-200 p-4">
                  <p className="text-sm text-slate-700 whitespace-pre-wrap">{client.notes}</p>
                </div>
              </section>
            )}

            {/* Notes History */}
            {client.notes_history && client.notes_history.length > 0 && (
              <section>
                <h3 className="text-lg font-semibold text-slate-900 mb-4 flex items-center gap-2">
                  <Clock className="h-5 w-5" />
                  Notes History
                </h3>
                <div className="space-y-3">
                  {client.notes_history.map((note) => (
                    <div key={note.id} className="rounded-lg border border-slate-200 p-4">
                      <div className="flex items-center justify-between mb-2">
                        <p className="text-xs text-slate-500">
                          {note.author?.full_name || note.author?.email || 'Unknown'} • {formatDate(note.created_at)}
                        </p>
                      </div>
                      <p className="text-sm text-slate-700 whitespace-pre-wrap">{note.content}</p>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-end gap-3 border-t border-slate-200 px-6 py-4">
          <button
            onClick={onClose}
            className="rounded-xl border border-slate-200 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}

function BrandKitSection({ client }: { client: ClientDetail }) {
  const brandKit = client.brand_kit || INITIAL_BRAND_KIT;
  const hasContent = brandKit.colors.length || brandKit.fonts.length || brandKit.assets.length;
  if (!hasContent) {
    return (
      <div className="rounded-xl border border-dashed border-slate-200 p-4 text-sm text-slate-500">
        No brand kit uploaded yet.
      </div>
    );
  }

  return (
    <div className="space-y-4 rounded-xl border border-slate-100 p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
        <Palette className="h-4 w-4 text-slate-500" />
        Brand Kit
      </div>
      {brandKit.colors.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Colors</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {brandKit.colors.map((color) => (
              <span
                key={color}
                className="flex items-center gap-2 rounded-full border border-slate-200 px-3 py-1 text-sm text-slate-700"
              >
                <span className="h-4 w-4 rounded-full border" style={{ backgroundColor: color }} />
                {color}
              </span>
            ))}
          </div>
        </div>
      )}
      {brandKit.fonts.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Fonts</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {brandKit.fonts.map((font) => (
              <span key={font} className="rounded-full border border-slate-200 px-3 py-1 text-sm text-slate-700">
                {font}
              </span>
            ))}
          </div>
        </div>
      )}
      {brandKit.assets.length > 0 && (
        <div>
          <p className="text-xs uppercase tracking-wide text-slate-500">Assets</p>
          <div className="mt-2 space-y-2">
            {brandKit.assets.map((asset) => (
              <a
                key={`${asset.label}-${asset.url}`}
                href={asset.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm text-slate-700 hover:border-brand-200 hover:text-brand-600"
              >
                <LinkIcon className="h-4 w-4 text-slate-400" />
                <span>{asset.label}</span>
                <span className="text-xs uppercase text-slate-400">{asset.type}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function NotesPanel({
  client,
  onAddNote,
}: {
  client: ClientDetail;
  onAddNote: (clientId: string, content: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState('');

  return (
    <div className="space-y-4 rounded-xl border border-slate-100 p-4">
      <p className="text-sm font-semibold text-slate-700">Notes & History</p>
      <div className="space-y-3 max-h-64 overflow-y-auto pr-2">
        {client.notes_history?.length ? (
          client.notes_history.map((note) => (
            <div key={note.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
              <p className="text-sm text-slate-700">{note.content}</p>
              <div className="mt-2 text-xs text-slate-500">
                {note.author?.full_name || 'Someone'} · {new Date(note.created_at).toLocaleString()}
              </div>
            </div>
          ))
        ) : (
          <div className="rounded-xl border border-dashed border-slate-200 p-3 text-sm text-slate-500">
            No notes yet. Add the first update below.
          </div>
        )}
      </div>
      <div className="space-y-2">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          rows={3}
          placeholder="Log a touchpoint, reminder, or insight..."
          className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
        />
        <button
          type="button"
          onClick={() => {
            onAddNote(client.id, draft);
            setDraft('');
          }}
          disabled={!draft.trim()}
          className="w-full rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50"
        >
          Add Note
        </button>
      </div>
    </div>
  );
}

function ClientFormModal({
  mode,
  initialState,
  onClose,
  onSave,
  onUpload,
}: {
  mode: 'create' | 'edit';
  initialState: ClientFormState;
  onClose: () => void;
  onSave: (state: ClientFormState) => Promise<void>;
  onUpload: (file: File) => Promise<string>;
}) {
  const [formState, setFormState] = useState<ClientFormState>(initialState);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [assetUploading, setAssetUploading] = useState(false);

  const updateBrandKit = (updater: (kit: BrandKit) => BrandKit) => {
    setFormState((prev) => ({ ...prev, brand_kit: updater(prev.brand_kit || INITIAL_BRAND_KIT) }));
  };

  const addPill = (type: 'colors' | 'fonts', value: string) => {
    if (!value.trim()) return;
    updateBrandKit((kit) => ({
      ...kit,
      [type]: Array.from(new Set([...(kit[type] || []), value.trim()])),
    }));
  };

  const removePill = (type: 'colors' | 'fonts', value: string) => {
    updateBrandKit((kit) => ({
      ...kit,
      [type]: (kit[type] || []).filter((item) => item !== value),
    }));
  };

  const addAssetLink = () => {
    const label = window.prompt('Label for this asset/link?');
    const url = window.prompt('Paste the URL');
    if (!label || !url) return;
    updateBrandKit((kit) => ({
      ...kit,
      assets: [...(kit.assets || []), { label, url, type: 'link' }],
    }));
  };

  const uploadAssetFile = async (file: File) => {
    try {
      setAssetUploading(true);
      const url = await onUpload(file);
      updateBrandKit((kit) => ({
        ...kit,
        assets: [
          ...(kit.assets || []),
          { label: file.name.replace(/\.[^/.]+$/, ''), url, type: 'file' as const },
        ],
      }));
      toast.success('Asset uploaded');
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || 'Upload failed');
    } finally {
      setAssetUploading(false);
    }
  };

  const handleLogoUpload = async (file: File) => {
    try {
      setUploadingLogo(true);
      const url = await onUpload(file);
      setFormState((prev) => ({ ...prev, logo_url: url }));
    } catch (error: any) {
      console.error(error);
      toast.error(error.message || 'Logo upload failed');
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSubmit = async () => {
    setSaving(true);
    await onSave(formState);
    setSaving(false);
  };

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-slate-900/40 p-4" style={{ top: 0, left: 0, right: 0, bottom: 0 }}>
      <div className="relative max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-3xl bg-white p-6 shadow-xl">
        <button
          type="button"
          onClick={onClose}
          className="absolute right-4 top-4 rounded-full bg-slate-100 p-1 text-slate-500 hover:text-slate-700"
        >
          <X className="h-5 w-5" />
        </button>
        <div className="mb-6">
          <h2
            className="text-2xl font-extrabold text-slate-900"
            style={{
              fontFamily: '"Unbounded", ui-sans-serif, system-ui',
            }}
          >
            {mode === 'edit' ? 'Edit Client' : 'Add New Client'}
          </h2>
          <p className="text-sm text-slate-500">Capture everything you need to nurture the relationship.</p>
        </div>

        <div className="space-y-6">
          <div className="grid gap-4 md:grid-cols-2">
            <Input
              label="Company Name"
              required
              value={formState.company_name}
              onChange={(value) => setFormState((prev) => ({ ...prev, company_name: value }))}
            />
            <Input
              label="Company Domain"
              placeholder="example.com"
              value={formState.company_domain}
              onChange={(value) => setFormState((prev) => ({ ...prev, company_domain: value }))}
            />
            <Input
              label="Primary Contact"
              value={formState.primary_poc_name}
              onChange={(value) => setFormState((prev) => ({ ...prev, primary_poc_name: value }))}
            />
            <Input
              label="Contact Email"
              type="email"
              value={formState.primary_poc_email}
              onChange={(value) => setFormState((prev) => ({ ...prev, primary_poc_email: value }))}
            />
            <Input
              label="Contact Phone"
              value={formState.primary_poc_phone}
              onChange={(value) => setFormState((prev) => ({ ...prev, primary_poc_phone: value }))}
            />
            <div className="flex flex-col">
              <label className="mb-1 text-sm font-medium text-slate-700">Status</label>
              <select
                value={formState.status}
                onChange={(e) => setFormState((prev) => ({ ...prev, status: e.target.value as Status }))}
                className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              >
                <option value="prospect">Prospect</option>
                <option value="active">Active</option>
                <option value="lapsed">Lapsed</option>
              </select>
            </div>
          </div>

          <div className="space-y-2">
            <label className="text-sm font-medium text-slate-700">Company Logo</label>
            <div className="flex items-center gap-3">
              {formState.logo_url ? (
                <img src={formState.logo_url} alt="logo" className="h-12 w-12 rounded-xl object-cover ring-1 ring-slate-200" />
              ) : (
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-100 text-slate-400">Logo</div>
              )}
              <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                <Upload className="h-4 w-4" />
                {uploadingLogo ? 'Uploading...' : 'Upload'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) handleLogoUpload(file);
                  }}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="text-sm font-medium text-slate-700">Notes / History</label>
            <textarea
              value={formState.notes}
              onChange={(e) => setFormState((prev) => ({ ...prev, notes: e.target.value }))}
              rows={3}
              className="mt-1 w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
              placeholder="Key context, ongoing conversations, preferences..."
            />
          </div>

          <div className="space-y-4 rounded-2xl border border-slate-100 p-4">
            <div className="text-sm font-semibold text-slate-700">Brand Kit</div>
            <PillInput
              label="Colors"
              pills={formState.brand_kit.colors}
              placeholder="#82C341"
              onAdd={(value) => addPill('colors', value)}
              onRemove={(value) => removePill('colors', value)}
            />
            <PillInput
              label="Fonts"
              pills={formState.brand_kit.fonts}
              placeholder="Inter, Helvetica"
              onAdd={(value) => addPill('fonts', value)}
              onRemove={(value) => removePill('fonts', value)}
            />
            <div className="space-y-2">
              <label className="text-sm font-medium text-slate-700">Assets</label>
              <div className="space-y-2">
                {(formState.brand_kit.assets || []).map((asset) => (
                  <div key={`${asset.label}-${asset.url}`} className="flex items-center justify-between rounded-xl border border-slate-200 px-3 py-2 text-sm">
                    <div>
                      <p className="font-medium text-slate-800">{asset.label}</p>
                      <a href={asset.url} target="_blank" rel="noopener noreferrer" className="text-xs text-brand-600 hover:underline">
                        {asset.type === 'file' ? 'Download asset' : asset.url}
                      </a>
                    </div>
                    <button
                      type="button"
                      className="text-xs text-red-500"
                      onClick={() =>
                        updateBrandKit((kit) => ({
                          ...kit,
                          assets: (kit.assets || []).filter((item) => item !== asset),
                        }))
                      }
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={addAssetLink}
                  className="inline-flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  <LinkIcon className="h-3.5 w-3.5" />
                  Add Link
                </button>
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50">
                  <Upload className="h-3.5 w-3.5" />
                  {assetUploading ? 'Uploading...' : 'Upload File'}
                  <input
                    type="file"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) uploadAssetFile(file);
                    }}
                  />
                </label>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-6 flex justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <LoadingButton
            type="button"
            loading={saving}
            loadingText="Saving..."
            variant="primary"
            disabled={!formState.company_name.trim()}
            onClick={handleSubmit}
          >
            {mode === 'edit' ? 'Save Changes' : 'Create Client'}
          </LoadingButton>
        </div>
      </div>
    </div>
  );
}

function Input({
  label,
  value,
  onChange,
  required,
  placeholder,
  type = 'text',
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  placeholder?: string;
  type?: string;
}) {
  return (
    <div className="flex flex-col">
      <label className="mb-1 text-sm font-medium text-slate-700">
        {label} {required && <span className="text-red-500">*</span>}
      </label>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
      />
    </div>
  );
}

function PillInput({
  label,
  pills,
  onAdd,
  onRemove,
  placeholder,
}: {
  label: string;
  pills: string[];
  onAdd: (value: string) => void;
  onRemove: (value: string) => void;
  placeholder?: string;
}) {
  const [value, setValue] = useState('');
  return (
    <div className="space-y-2">
      {label && <label className="text-sm font-medium text-slate-700">{label}</label>}
      <div className="flex flex-wrap gap-2">
        {pills.map((pill) => (
          <span key={pill} className="inline-flex items-center gap-1 rounded-full border border-slate-200 px-3 py-1 text-sm text-slate-700">
            {pill}
            <button type="button" className="text-xs text-slate-400" onClick={() => onRemove(pill)}>
              ×
            </button>
          </span>
        ))}
      </div>
      <input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            onAdd(value);
            setValue('');
          }
        }}
        placeholder={placeholder}
        className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
      />
    </div>
  );
}

