import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthProvider';
import { API_URL } from '../lib/api';
import { showToast } from '../lib/toast';
import { ShoppingBag, Coffee, Film, Home, Gift, Loader2, Award, Trophy, Sparkles } from 'lucide-react';

type AuraData = {
  spendable_aura: number;
  lifetime_xp: number;
  level: number;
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
};

type Redemption = {
  id: string;
  shop_item_id: string;
  cost: number;
  status: 'pending' | 'fulfilled' | 'cancelled';
  fulfilled_at: string | null;
  notes: string | null;
  created_at: string;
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

// Icon mapping
const iconMap: { [key: string]: React.ReactElement } = {
  Coffee: <Coffee className="h-8 w-8 text-amber-500" />,
  Film: <Film className="h-8 w-8 text-purple-500" />,
  Home: <Home className="h-8 w-8 text-sky-500" />,
  Gift: <Gift className="h-8 w-8 text-emerald-500" />,
  ShoppingBag: <ShoppingBag className="h-8 w-8 text-slate-500" />,
  Award: <Award className="h-8 w-8 text-yellow-500" />,
  Trophy: <Trophy className="h-8 w-8 text-amber-500" />,
  Star: <Sparkles className="h-8 w-8 text-yellow-500" />,
};

function ShopItemIcon({ item }: { item: ShopItem }) {
  const [imageError, setImageError] = React.useState(false);

  if (item.image_url && !imageError) {
    return (
      <img
        src={item.image_url}
        alt={item.name}
        className="h-8 w-8 object-contain"
        onError={() => setImageError(true)}
      />
    );
  }

  if (item.icon_name && iconMap[item.icon_name]) {
    return iconMap[item.icon_name];
  }
  return <Gift className="h-8 w-8 text-slate-400" />;
}

function getIconForItem(item: ShopItem): React.ReactElement {
  return <ShopItemIcon item={item} />;
}

export default function AuraShopPage() {
  const { session } = useAuth();
  const token = session?.token || '';

  const [auraData, setAuraData] = useState<AuraData | null>(null);
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingShopItems, setLoadingShopItems] = useState(false);
  const [redeeming, setRedeeming] = useState<string | null>(null);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [loadingRedemptions, setLoadingRedemptions] = useState(false);

  useEffect(() => {
    if (!token) return;

    (async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API_URL}/aura/points`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setAuraData({
            spendable_aura: data.spendable_aura || 0,
            lifetime_xp: data.lifetime_xp || 0,
            level: data.level || 1,
          });
        } else {
          const error = await res.json().catch(() => ({ error: 'Failed to load Aura balance' }));
          showToast.error(error.error || 'Failed to load Aura balance');
        }
      } catch (e) {
        console.error('Error loading Aura balance:', e);
        showToast.error('Network error loading Aura balance');
      } finally {
        setLoading(false);
      }
    })();
  }, [token]);

  useEffect(() => {
    if (token) {
      loadShopItems();
      loadRedemptions();
    }
  }, [token]);

  async function loadRedemptions() {
    if (!token) return;
    setLoadingRedemptions(true);
    try {
      const res = await fetch(`${API_URL}/aura/my-redemptions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setRedemptions(data || []);
      }
    } catch (error) {
      console.error('Error loading redemptions:', error);
    } finally {
      setLoadingRedemptions(false);
    }
  }

  async function loadShopItems() {
    if (!token) return;
    setLoadingShopItems(true);
    try {
      const res = await fetch(`${API_URL}/aura/shop-items`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setShopItems(data);
      } else {
        showToast.error('Failed to load shop items');
      }
    } catch (error) {
      console.error('Error loading shop items:', error);
      showToast.error('Network error loading shop items');
    } finally {
      setLoadingShopItems(false);
    }
  }

  async function loadAuraData() {
    if (!token) return;
    try {
      const res = await fetch(`${API_URL}/aura/points`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setAuraData({
          spendable_aura: data.spendable_aura || 0,
          lifetime_xp: data.lifetime_xp || 0,
          level: data.level || 1,
        });
      }
    } catch (e) {
      console.error('Error loading Aura balance:', e);
    }
  }

  const balance = auraData?.spendable_aura ?? 0;

  async function handleRedeem(item: ShopItem) {
    if (!auraData) return;

    const canRedeem = balance >= item.cost;
    if (!canRedeem) {
      showToast.error('Not enough Aura to redeem this reward yet.');
      return;
    }

    if (item.stock_quantity !== null && item.stock_quantity <= 0) {
      showToast.error('This item is out of stock.');
      return;
    }

    setRedeeming(item.id);
    try {
      const res = await fetch(`${API_URL}/aura/redeem`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ shop_item_id: item.id }),
      });

      const data = await res.json();

      if (res.ok) {
        showToast.success(`Successfully redeemed ${item.name}! Your request is pending fulfillment.`);
        await loadAuraData();
        await loadShopItems();
        await loadRedemptions();
      } else {
        showToast.error(data.error || 'Failed to redeem item');
      }
    } catch (error) {
      console.error('Error redeeming item:', error);
      showToast.error('Network error. Please try again.');
    } finally {
      setRedeeming(null);
    }
  }

  if (loading || !auraData) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-600">
          <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
          <span>Loading your Aura Shop...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <ShoppingBag className="h-6 w-6 text-brand-600" />
            The Shop
          </h2>
          <p className="mt-1 text-sm text-slate-600">
            Redeem your Aura for real-world perks. Spendable Aura only — your level and lifetime XP stay intact.
          </p>
        </div>
        <div className="rounded-xl bg-slate-900 text-white px-4 py-2 text-sm font-medium shadow-sm">
          Balance: <span className="font-bold">{balance.toLocaleString()}</span> Aura
        </div>
      </div>

      {/* Grid of reward cards */}
      {loadingShopItems ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="flex items-center gap-3 text-sm text-slate-600">
            <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
            <span>Loading shop items...</span>
          </div>
        </div>
      ) : shopItems.length === 0 ? (
        <div className="flex min-h-[40vh] items-center justify-center">
          <div className="text-center">
            <ShoppingBag className="h-12 w-12 text-slate-300 mx-auto mb-3" />
            <p className="text-sm text-slate-500">No shop items available at the moment.</p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {shopItems.map((item) => {
            const canRedeem = balance >= item.cost && (item.stock_quantity === null || item.stock_quantity > 0);
            const isRedeeming = redeeming === item.id;
            return (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl bg-white p-5 shadow-sm ring-1 ring-slate-100 hover:shadow-md transition-shadow"
              >
                <div className="flex items-start gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-slate-50 ring-1 ring-slate-200">
                    {getIconForItem(item)}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold text-slate-900 truncate">{item.name}</div>
                    <div className="mt-1 text-xs text-slate-500">
                      {item.effort_description || item.description || 'Redeem your Aura'}
                    </div>
                    {item.stock_quantity !== null && (
                      <div className="mt-1 text-xs text-slate-400">
                        {item.stock_quantity > 0 ? `${item.stock_quantity} in stock` : 'Out of stock'}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between text-sm">
                  <div>
                    <div className="text-xs uppercase tracking-wide text-slate-400">Cost</div>
                    <div className="text-base font-bold text-slate-900">{item.cost.toLocaleString()} Aura</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRedeem(item)}
                    disabled={!canRedeem || isRedeeming}
                    className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors shadow-sm ${
                      canRedeem && !isRedeeming
                        ? 'bg-brand-600 text-white hover:bg-brand-700'
                        : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {isRedeeming ? (
                      <span className="flex items-center gap-1">
                        <Loader2 className="h-3 w-3 animate-spin" />
                        Redeeming...
                      </span>
                    ) : canRedeem ? (
                      'Redeem'
                    ) : (
                      'Keep Earning'
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Fulfillment History */}
      <div className="mt-8 rounded-2xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
        <h3 className="mb-4 text-lg font-semibold text-slate-900">Fulfillment History</h3>
        {loadingRedemptions ? (
          <div className="flex items-center justify-center py-8">
            <Loader2 className="h-5 w-5 animate-spin text-brand-500" />
          </div>
        ) : redemptions.length > 0 ? (
          <div className="space-y-3">
            {redemptions.map((redemption) => (
              <div
                key={redemption.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-4 hover:bg-slate-50 transition-colors"
              >
                <div className="flex-1">
                  <div className="font-medium text-slate-900">
                    {redemption.shop_item?.name || 'Unknown Item'}
                  </div>
                  <div className="mt-1 text-sm text-slate-600">
                    {redemption.cost} Aura • {new Date(redemption.created_at).toLocaleDateString()}
                  </div>
                  {redemption.fulfilled_at && (
                    <div className="mt-1 text-xs text-green-600">
                      ✓ Fulfilled {new Date(redemption.fulfilled_at).toLocaleDateString()}
                      {redemption.fulfilled_by_user && ` by ${redemption.fulfilled_by_user.full_name}`}
                      {redemption.notes && ` • ${redemption.notes}`}
                    </div>
                  )}
                  {redemption.status === 'pending' && (
                    <div className="mt-1 text-xs text-amber-600">⏳ Pending fulfillment</div>
                  )}
                  {redemption.status === 'cancelled' && (
                    <div className="mt-1 text-xs text-red-600">✗ Cancelled</div>
                  )}
                </div>
                <div className={`ml-4 rounded-full px-3 py-1 text-xs font-semibold ${
                  redemption.status === 'fulfilled'
                    ? 'bg-green-100 text-green-700'
                    : redemption.status === 'cancelled'
                    ? 'bg-red-100 text-red-700'
                    : 'bg-amber-100 text-amber-700'
                }`}>
                  {redemption.status.toUpperCase()}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="py-8 text-center text-sm text-slate-500">
            No redemption history yet.
          </div>
        )}
      </div>
    </div>
  );
}
