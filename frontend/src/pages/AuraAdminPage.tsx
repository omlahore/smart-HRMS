import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthProvider';
import { Settings, Tag, ShoppingBag, DollarSign, Package, Plus, Edit2, Trash2, X, Save, Loader2, CheckCircle } from 'lucide-react';
import { API_URL } from '../lib/api';
import { showToast } from '../lib/toast';
import ConfirmDialog from '../components/ConfirmDialog';

type AuraReason = {
  id: string;
  name: string;
  points: number;
  roles: string[];
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
};

type ShopItem = {
  id: string;
  name: string;
  description: string | null;
  cost: number;
  effort_description: string | null;
  icon_name: string | null;
  image_url: string | null;
  stock_quantity: number | null;
  is_active: boolean;
  created_at?: string;
  updated_at?: string;
};

type MonthlyLimit = {
  role: string;
  limit_amount: number;
  updated_at?: string;
  updated_by?: string;
};

type Redemption = {
  id: string;
  user_id: string;
  shop_item_id: string;
  cost: number;
  status: 'pending' | 'fulfilled' | 'cancelled';
  fulfilled_at: string | null;
  fulfilled_by: string | null;
  notes: string | null;
  created_at: string;
  user?: {
    id: string;
    full_name: string;
    email: string;
    avatar_url: string | null;
  };
  shop_item?: {
    id: string;
    name: string;
    cost: number;
    icon_name: string | null;
  };
  fulfilled_by_user?: {
    id: string;
    full_name: string;
    email: string;
  };
};

type Tab = 'reasons' | 'shop' | 'budgets' | 'fulfillment';

export default function AuraAdminPage() {
  const { session } = useAuth();
  const token = session?.token || '';
  const [activeTab, setActiveTab] = useState<Tab>('reasons');
  const [loading, setLoading] = useState(true);

  // Reasons state
  const [reasons, setReasons] = useState<AuraReason[]>([]);
  const [editingReason, setEditingReason] = useState<AuraReason | null>(null);
  const [reasonForm, setReasonForm] = useState({ id: '', name: '', points: 10, roles: [] as string[], is_active: true });

  // Helper function to generate slug from name
  function generateSlug(name: string): string {
    return name
      .toLowerCase()
      .trim()
      .replace(/[^\w\s-]/g, '') // Remove special characters
      .replace(/\s+/g, '-') // Replace spaces with hyphens
      .replace(/-+/g, '-'); // Replace multiple hyphens with single hyphen
  }
  const [showReasonForm, setShowReasonForm] = useState(false);

  // Shop items state
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [editingShopItem, setEditingShopItem] = useState<ShopItem | null>(null);
  const [showShopItemForm, setShowShopItemForm] = useState(false);
  const [shopItemForm, setShopItemForm] = useState({
    name: '',
    description: '',
    cost: 100,
    effort_description: '',
    icon_name: '',
    image_url: '',
    stock_quantity: null as number | null,
    is_active: true,
  });

  // Budgets state
  const [monthlyLimits, setMonthlyLimits] = useState<MonthlyLimit[]>([]);
  const [editingLimit, setEditingLimit] = useState<string | null>(null);

  // Redemptions state
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [redemptionFilter, setRedemptionFilter] = useState<string>('all');
  const [fulfillmentNotes, setFulfillmentNotes] = useState<{ [key: string]: string }>({});

  // Confirmation dialogs state
  const [deleteReasonConfirm, setDeleteReasonConfirm] = useState<{ show: boolean; id: string | null }>({
    show: false,
    id: null,
  });
  const [deleteShopItemConfirm, setDeleteShopItemConfirm] = useState<{ show: boolean; id: string | null }>({
    show: false,
    id: null,
  });
  const [cancelRedemptionConfirm, setCancelRedemptionConfirm] = useState<{ show: boolean; id: string | null }>({
    show: false,
    id: null,
  });

  const availableRoles = ['employee', 'manager', 'hr', 'admin'];
  const iconOptions = ['Coffee', 'Film', 'Home', 'Gift', 'ShoppingBag', 'Award', 'Trophy', 'Star'];

  // Load data based on active tab
  useEffect(() => {
    if (!token) return;
    loadData();
  }, [token, activeTab]);

  async function loadData() {
    setLoading(true);
    try {
      if (activeTab === 'reasons') {
        await loadReasons();
      } else if (activeTab === 'shop') {
        await loadShopItems();
      } else if (activeTab === 'budgets') {
        await loadMonthlyLimits();
      } else if (activeTab === 'fulfillment') {
        await loadRedemptions();
      }
    } catch (error) {
      console.error('Error loading data:', error);
      showToast.error('Failed to load data');
    } finally {
      setLoading(false);
    }
  }

  async function loadReasons() {
    const res = await fetch(`${API_URL}/aura/admin/reasons`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setReasons(data);
    } else {
      showToast.error('Failed to load behavior tags');
    }
  }

  async function loadShopItems() {
    const res = await fetch(`${API_URL}/aura/admin/shop-items`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setShopItems(data);
    } else {
      showToast.error('Failed to load shop items');
    }
  }

  async function loadMonthlyLimits() {
    const res = await fetch(`${API_URL}/aura/admin/monthly-limits`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setMonthlyLimits(data);
    } else {
      showToast.error('Failed to load monthly limits');
    }
  }

  async function loadRedemptions() {
    const params = redemptionFilter !== 'all' ? `?status=${redemptionFilter}` : '';
    const res = await fetch(`${API_URL}/aura/admin/redemptions${params}`, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (res.ok) {
      const data = await res.json();
      setRedemptions(data);
    } else {
      showToast.error('Failed to load redemptions');
    }
  }

  // Reasons CRUD
  async function saveReason() {
    try {
      const method = editingReason ? 'PUT' : 'POST';
      const url = editingReason
        ? `${API_URL}/aura/admin/reasons/${editingReason.id}`
        : `${API_URL}/aura/admin/reasons`;

      // Generate slug from name if creating new reason
      const payload = editingReason 
        ? reasonForm 
        : { ...reasonForm, id: generateSlug(reasonForm.name) };

      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        showToast.success(editingReason ? 'Behavior tag updated' : 'Behavior tag created');
        setEditingReason(null);
        setReasonForm({ id: '', name: '', points: 10, roles: [], is_active: true });
        setShowReasonForm(false);
        await loadReasons();
      } else {
        const error = await res.json();
        showToast.error(error.error || 'Failed to save behavior tag');
      }
    } catch (error) {
      showToast.error('Network error');
    }
  }

  async function deleteReason(id: string) {
    try {
      const res = await fetch(`${API_URL}/aura/admin/reasons/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        showToast.success('Behavior tag deleted');
        await loadReasons();
      } else {
        const error = await res.json();
        showToast.error(error.error || 'Failed to delete behavior tag');
      }
    } catch (error) {
      showToast.error('Network error');
    } finally {
      setDeleteReasonConfirm({ show: false, id: null });
    }
  }

  function startEditReason(reason: AuraReason) {
    setEditingReason(reason);
    setShowReasonForm(true);
    setReasonForm({
      id: reason.id,
      name: reason.name,
      points: reason.points,
      roles: [...reason.roles],
      is_active: reason.is_active,
    });
  }

  // Shop Items CRUD
  async function saveShopItem() {
    try {
      const method = editingShopItem ? 'PUT' : 'POST';
      const url = editingShopItem
        ? `${API_URL}/aura/admin/shop-items/${editingShopItem.id}`
        : `${API_URL}/aura/admin/shop-items`;

      const res = await fetch(url, {
        method,
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          ...shopItemForm,
          stock_quantity: shopItemForm.stock_quantity || null,
        }),
      });

      if (res.ok) {
        showToast.success(editingShopItem ? 'Shop item updated' : 'Shop item created');
        setEditingShopItem(null);
        setShowShopItemForm(false);
        setShopItemForm({
          name: '',
          description: '',
          cost: 100,
          effort_description: '',
          icon_name: '',
          image_url: '',
          stock_quantity: null,
          is_active: true,
        });
        await loadShopItems();
      } else {
        const error = await res.json();
        showToast.error(error.error || 'Failed to save shop item');
      }
    } catch (error) {
      showToast.error('Network error');
    }
  }

  async function deleteShopItem(id: string) {
    try {
      const res = await fetch(`${API_URL}/aura/admin/shop-items/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });

      if (res.ok) {
        showToast.success('Shop item deleted');
        await loadShopItems();
      } else {
        const error = await res.json();
        showToast.error(error.error || 'Failed to delete shop item');
      }
    } catch (error) {
      showToast.error('Network error');
    } finally {
      setDeleteShopItemConfirm({ show: false, id: null });
    }
  }

  function startEditShopItem(item: ShopItem) {
    setEditingShopItem(item);
    setShowShopItemForm(true);
    setShopItemForm({
      name: item.name,
      description: item.description || '',
      cost: item.cost,
      effort_description: item.effort_description || '',
      icon_name: item.icon_name || '',
      image_url: item.image_url || '',
      stock_quantity: item.stock_quantity,
      is_active: item.is_active,
    });
  }

  // Budget Controls
  async function updateMonthlyLimit(role: string, limit: number) {
    try {
      const res = await fetch(`${API_URL}/aura/admin/monthly-limits/${role}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ limit_amount: limit }),
      });

      if (res.ok) {
        showToast.success('Monthly limit updated');
        setEditingLimit(null);
        await loadMonthlyLimits();
      } else {
        const error = await res.json();
        showToast.error(error.error || 'Failed to update monthly limit');
      }
    } catch (error) {
      showToast.error('Network error');
    }
  }

  // Fulfillment
  async function fulfillRedemption(id: string) {
    try {
      const res = await fetch(`${API_URL}/aura/admin/redemptions/${id}/fulfill`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ notes: fulfillmentNotes[id] || null }),
      });

      if (res.ok) {
        showToast.success('Redemption marked as fulfilled');
        setFulfillmentNotes({ ...fulfillmentNotes, [id]: '' });
        await loadRedemptions();
      } else {
        const error = await res.json();
        showToast.error(error.error || 'Failed to fulfill redemption');
      }
    } catch (error) {
      showToast.error('Network error');
    }
  }

  async function cancelRedemption(id: string) {
    try {
      const res = await fetch(`${API_URL}/aura/admin/redemptions/${id}/cancel`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ notes: fulfillmentNotes[id] || null }),
      });

      if (res.ok) {
        showToast.success('Redemption cancelled');
        setFulfillmentNotes({ ...fulfillmentNotes, [id]: '' });
        await loadRedemptions();
      } else {
        const error = await res.json();
        showToast.error(error.error || 'Failed to cancel redemption');
      }
    } catch (error) {
      showToast.error('Network error');
    } finally {
      setCancelRedemptionConfirm({ show: false, id: null });
    }
  }

  if (loading && activeTab === 'reasons' && reasons.length === 0) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-brand-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-2xl font-bold text-slate-900">
          Aura Admin Panel
        </h2>
        <p className="mt-1 text-sm text-slate-600">Manage behavior tags, shop items, budgets, and fulfillments</p>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 border-b border-slate-200">
        {[
          { id: 'reasons' as Tab, label: 'Behavior Tags', icon: Tag },
          { id: 'shop' as Tab, label: 'Shop CMS', icon: ShoppingBag },
          { id: 'budgets' as Tab, label: 'Budget Controls', icon: DollarSign },
          { id: 'fulfillment' as Tab, label: 'Fulfillment', icon: Package },
        ].map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`px-4 py-2 text-sm font-semibold transition-colors border-b-2 flex items-center gap-2 ${
              activeTab === tab.id
                ? 'border-brand-600 text-brand-700'
                : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
          >
            <tab.icon className="h-4 w-4" />
            {tab.label}
          </button>
        ))}
      </div>

      {/* Behavior Tags Tab */}
      {activeTab === 'reasons' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-slate-900">Behavior Tags</h2>
            <button
              onClick={() => {
                setEditingReason(null);
                setReasonForm({ id: '', name: '', points: 10, roles: [], is_active: true });
                setShowReasonForm(true);
              }}
              className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <Plus className="h-4 w-4" />
              Add Tag
            </button>
          </div>

          {/* Edit Form */}
          {(editingReason || showReasonForm) && (
            <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
              <h3 className="text-lg font-semibold text-slate-900 mb-4">
                {editingReason ? 'Edit Behavior Tag' : 'New Behavior Tag'}
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
                  <input
                    type="text"
                    value={reasonForm.name}
                    onChange={(e) => setReasonForm({ ...reasonForm, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                    placeholder="e.g., High Five"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Points</label>
                  <input
                    type="number"
                    value={reasonForm.points}
                    onChange={(e) => setReasonForm({ ...reasonForm, points: parseInt(e.target.value) || 0 })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                    min="1"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Allowed Roles</label>
                  <div className="flex flex-wrap gap-2">
                    {availableRoles.map((role) => (
                      <label key={role} className="flex items-center gap-2">
                        <input
                          type="checkbox"
                          checked={reasonForm.roles.includes(role)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setReasonForm({ ...reasonForm, roles: [...reasonForm.roles, role] });
                            } else {
                              setReasonForm({ ...reasonForm, roles: reasonForm.roles.filter((r) => r !== role) });
                            }
                          }}
                          className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                        />
                        <span className="text-sm text-slate-700 capitalize">{role}</span>
                      </label>
                    ))}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={reasonForm.is_active}
                    onChange={(e) => setReasonForm({ ...reasonForm, is_active: e.target.checked })}
                    className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <label className="text-sm text-slate-700">Active</label>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={saveReason}
                    className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                  >
                    <Save className="h-4 w-4" />
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setEditingReason(null);
                      setReasonForm({ id: '', name: '', points: 10, roles: [], is_active: true });
                      setShowReasonForm(false);
                    }}
                    className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <X className="h-4 w-4" />
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* List */}
          <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 overflow-hidden">
            <div className="divide-y divide-slate-200">
              {reasons.map((reason) => (
                <div key={reason.id} className="p-4 hover:bg-slate-50">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">{reason.name}</div>
                      <div className="text-sm text-slate-600 mt-1">
                        {reason.points} points • {reason.roles.join(', ')}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!reason.is_active && (
                        <span className="text-xs text-slate-400 bg-slate-100 px-2 py-1 rounded">Inactive</span>
                      )}
                      <button
                        onClick={() => startEditReason(reason)}
                        className="p-2 text-slate-600 hover:text-brand-600 hover:bg-brand-50 rounded-lg"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setDeleteReasonConfirm({ show: true, id: reason.id })}
                        className="p-2 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Shop CMS Tab */}
      {activeTab === 'shop' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-slate-900">Shop Items</h2>
            <button
              onClick={() => {
                setEditingShopItem(null);
                setShopItemForm({
                  name: '',
                  description: '',
                  cost: 100,
                  effort_description: '',
                  icon_name: '',
                  image_url: '',
                  stock_quantity: null,
                  is_active: true,
                });
                setShowShopItemForm(true);
              }}
              className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
            >
              <Plus className="h-4 w-4" />
              Add Item
            </button>
          </div>

          {/* Edit Form */}
          {(editingShopItem || showShopItemForm) && (
            <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-200">
              <h3 className="text-lg font-semibold text-slate-900 mb-4">
                {editingShopItem ? 'Edit Shop Item' : 'New Shop Item'}
              </h3>
              <div className="space-y-4">
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Name</label>
                  <input
                    type="text"
                    value={shopItemForm.name}
                    onChange={(e) => setShopItemForm({ ...shopItemForm, name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Description</label>
                  <textarea
                    value={shopItemForm.description}
                    onChange={(e) => setShopItemForm({ ...shopItemForm, description: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                    rows={2}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Cost (Aura)</label>
                    <input
                      type="number"
                      value={shopItemForm.cost}
                      onChange={(e) => setShopItemForm({ ...shopItemForm, cost: parseInt(e.target.value) || 0 })}
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                      min="1"
                    />
                  </div>
                  <div>
                    <label className="block text-sm font-medium text-slate-700 mb-1">Stock Quantity (optional)</label>
                    <input
                      type="number"
                      value={shopItemForm.stock_quantity || ''}
                      onChange={(e) =>
                        setShopItemForm({
                          ...shopItemForm,
                          stock_quantity: e.target.value ? parseInt(e.target.value) : null,
                        })
                      }
                      className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                      placeholder="Leave empty for unlimited"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Effort Description</label>
                  <input
                    type="text"
                    value={shopItemForm.effort_description}
                    onChange={(e) => setShopItemForm({ ...shopItemForm, effort_description: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                    placeholder="e.g., ~1 month of Peer High Fives"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Icon Name</label>
                  <select
                    value={shopItemForm.icon_name}
                    onChange={(e) => setShopItemForm({ ...shopItemForm, icon_name: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                  >
                    <option value="">Select icon...</option>
                    {iconOptions.map((icon) => (
                      <option key={icon} value={icon}>
                        {icon}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-slate-700 mb-1">Image URL (optional)</label>
                  <input
                    type="url"
                    value={shopItemForm.image_url}
                    onChange={(e) => setShopItemForm({ ...shopItemForm, image_url: e.target.value })}
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                    placeholder="https://..."
                  />
                  {shopItemForm.image_url && (
                    <div className="mt-3">
                      <p className="text-xs text-slate-600 mb-2">Image Preview:</p>
                      <div className="inline-flex items-center justify-center w-24 h-24 rounded-lg border-2 border-slate-200 bg-slate-50 overflow-hidden">
                        <img
                          src={shopItemForm.image_url}
                          alt="Shop item preview"
                          className="w-full h-full object-contain"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                            const parent = e.currentTarget.parentElement;
                            if (parent) {
                              parent.innerHTML = '<span class="text-xs text-slate-400">Invalid image URL</span>';
                            }
                          }}
                        />
                      </div>
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={shopItemForm.is_active}
                    onChange={(e) => setShopItemForm({ ...shopItemForm, is_active: e.target.checked })}
                    className="rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                  />
                  <label className="text-sm text-slate-700">Active</label>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={saveShopItem}
                    className="flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
                  >
                    <Save className="h-4 w-4" />
                    Save
                  </button>
                  <button
                    onClick={() => {
                      setEditingShopItem(null);
                      setShowShopItemForm(false);
                      setShopItemForm({
                        name: '',
                        description: '',
                        cost: 100,
                        effort_description: '',
                        icon_name: '',
                        image_url: '',
                        stock_quantity: null,
                        is_active: true,
                      });
                    }}
                    className="flex items-center gap-2 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <X className="h-4 w-4" />
                    Cancel
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* List */}
          <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 overflow-hidden">
            <div className="divide-y divide-slate-200">
              {shopItems.map((item) => (
                <div key={item.id} className="p-4 hover:bg-slate-50">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900">{item.name}</div>
                      <div className="text-sm text-slate-600 mt-1">
                        {item.cost} Aura • {item.stock_quantity !== null ? `${item.stock_quantity} in stock` : 'Unlimited'}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!item.is_active && (
                        <span className="text-xs text-slate-400 bg-slate-100 px-2 py-1 rounded">Inactive</span>
                      )}
                      <button
                        onClick={() => startEditShopItem(item)}
                        className="p-2 text-slate-600 hover:text-brand-600 hover:bg-brand-50 rounded-lg"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                      <button
                        onClick={() => setDeleteShopItemConfirm({ show: true, id: item.id })}
                        className="p-2 text-slate-600 hover:text-red-600 hover:bg-red-50 rounded-lg"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Budget Controls Tab */}
      {activeTab === 'budgets' && (
        <div className="space-y-4">
          <h2 className="text-xl font-semibold text-slate-900">Monthly Aura Limits</h2>
          <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 overflow-hidden">
            <div className="divide-y divide-slate-200">
              {monthlyLimits.map((limit) => (
                <div key={limit.role} className="p-4">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold text-slate-900 capitalize">{limit.role}</div>
                      <div className="text-sm text-slate-600 mt-1">
                        Current limit: <span className="font-semibold">{limit.limit_amount} Aura/month</span>
                      </div>
                    </div>
                    {editingLimit === limit.role ? (
                      <div className="flex items-center gap-2">
                        <input
                          type="number"
                          defaultValue={limit.limit_amount}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              const input = e.target as HTMLInputElement;
                              updateMonthlyLimit(limit.role, parseInt(input.value) || 0);
                            }
                          }}
                          className="w-32 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                          min="1"
                          autoFocus
                        />
                        <button
                          onClick={() => {
                            const input = document.querySelector(`input[defaultValue="${limit.limit_amount}"]`) as HTMLInputElement;
                            if (input) updateMonthlyLimit(limit.role, parseInt(input.value) || 0);
                          }}
                          className="p-2 text-brand-600 hover:bg-brand-50 rounded-lg"
                        >
                          <Save className="h-4 w-4" />
                        </button>
                        <button
                          onClick={() => setEditingLimit(null)}
                          className="p-2 text-slate-600 hover:bg-slate-50 rounded-lg"
                        >
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => setEditingLimit(limit.role)}
                        className="p-2 text-slate-600 hover:text-brand-600 hover:bg-brand-50 rounded-lg"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Fulfillment Tab */}
      {activeTab === 'fulfillment' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-semibold text-slate-900">Redemption Requests</h2>
            <select
              value={redemptionFilter}
              onChange={(e) => {
                setRedemptionFilter(e.target.value);
                loadRedemptions();
              }}
              className="rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
            >
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="fulfilled">Fulfilled</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </div>

          <div className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200 overflow-hidden">
            <div className="divide-y divide-slate-200">
              {redemptions.map((redemption) => (
                <div key={redemption.id} className="p-4 hover:bg-slate-50">
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="font-semibold text-slate-900">{redemption.shop_item?.name || 'Unknown Item'}</div>
                      <div className="text-sm text-slate-600 mt-1">
                        Requested by: {redemption.user?.full_name || 'Unknown'} ({redemption.user?.email || 'N/A'})
                      </div>
                      <div className="text-sm text-slate-600">
                        Cost: {redemption.cost} Aura • Status:{' '}
                        <span
                          className={`font-semibold ${
                            redemption.status === 'fulfilled'
                              ? 'text-green-600'
                              : redemption.status === 'cancelled'
                              ? 'text-red-600'
                              : 'text-amber-600'
                          }`}
                        >
                          {redemption.status.toUpperCase()}
                        </span>
                      </div>
                      <div className="text-xs text-slate-400 mt-1">
                        Requested: {new Date(redemption.created_at).toLocaleString()}
                      </div>
                      {redemption.fulfilled_at && (
                        <div className="text-xs text-slate-400">
                          Fulfilled: {new Date(redemption.fulfilled_at).toLocaleString()} by{' '}
                          {redemption.fulfilled_by_user?.full_name || 'Unknown'}
                        </div>
                      )}
                      {redemption.notes && (
                        <div className="text-xs text-slate-500 mt-1 italic">Notes: {redemption.notes}</div>
                      )}
                    </div>
                    {redemption.status === 'pending' && (
                      <div className="flex flex-col gap-2 ml-4">
                        <textarea
                          value={fulfillmentNotes[redemption.id] || ''}
                          onChange={(e) =>
                            setFulfillmentNotes({ ...fulfillmentNotes, [redemption.id]: e.target.value })
                          }
                          placeholder="Fulfillment notes..."
                          className="w-64 rounded-lg border border-slate-300 px-3 py-2 text-xs focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                          rows={2}
                        />
                        <div className="flex gap-2">
                          <button
                            onClick={() => fulfillRedemption(redemption.id)}
                            className="flex items-center gap-1 rounded-lg bg-green-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-green-700"
                          >
                            <CheckCircle className="h-3 w-3" />
                            Fulfill
                          </button>
                          <button
                            onClick={() => setCancelRedemptionConfirm({ show: true, id: redemption.id })}
                            className="flex items-center gap-1 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700"
                          >
                            <X className="h-3 w-3" />
                            Cancel
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              ))}
              {redemptions.length === 0 && (
                <div className="p-8 text-center text-sm text-slate-500">No redemptions found</div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Dialogs */}
      <ConfirmDialog
        isOpen={deleteReasonConfirm.show}
        onClose={() => setDeleteReasonConfirm({ show: false, id: null })}
        onConfirm={() => deleteReasonConfirm.id && deleteReason(deleteReasonConfirm.id)}
        title="Delete Behavior Tag?"
        message="Are you sure you want to delete this behavior tag? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        confirmVariant="danger"
      />

      <ConfirmDialog
        isOpen={deleteShopItemConfirm.show}
        onClose={() => setDeleteShopItemConfirm({ show: false, id: null })}
        onConfirm={() => deleteShopItemConfirm.id && deleteShopItem(deleteShopItemConfirm.id)}
        title="Delete Shop Item?"
        message="Are you sure you want to delete this shop item? This action cannot be undone."
        confirmText="Delete"
        cancelText="Cancel"
        confirmVariant="danger"
      />

      <ConfirmDialog
        isOpen={cancelRedemptionConfirm.show}
        onClose={() => setCancelRedemptionConfirm({ show: false, id: null })}
        onConfirm={() => cancelRedemptionConfirm.id && cancelRedemption(cancelRedemptionConfirm.id)}
        title="Cancel Redemption?"
        message="Are you sure you want to cancel this redemption?"
        confirmText="Cancel Redemption"
        cancelText="Keep"
        confirmVariant="danger"
      />
    </div>
  );
}

