import React, { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthProvider';
import { Sparkles, Trophy, TrendingUp, Award, ArrowUp, ArrowDown, ShoppingBag, Gift, X, User, Coffee, Film, Home, Loader2 } from 'lucide-react';
import { API_URL } from '../lib/api';
import { showToast } from '../lib/toast';

type AuraData = {
  spendable_aura: number;
  lifetime_xp: number;
  level: number;
};

type AuraReason = {
  id: string;
  name: string;
  points: number;
};

type Colleague = {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  role: string;
  department: string | null;
};

type AuraHistoryItem = {
  id: string;
  points: number;
  reason: string;
  note: string | null;
  created_at: string;
  type: 'received' | 'given';
  other_name: string;
  other_email: string;
  other_avatar: string | null;
};

type MonthlyLimit = {
  limit: number;
  used: number;
  remaining: number;
};

type TopEarner = {
  id: string;
  full_name: string;
  avatar_url: string | null;
  points: number;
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

export default function MyAuraPage() {
  const { session, profile } = useAuth();
  const token = session?.token || '';

  const [activeTab, setActiveTab] = useState<'aura' | 'shop' | 'leaderboard'>('aura');
  const [auraData, setAuraData] = useState<AuraData>({ spendable_aura: 0, lifetime_xp: 0, level: 1 });
  const [loading, setLoading] = useState(true);
  const [history, setHistory] = useState<AuraHistoryItem[]>([]);
  const [monthlyLimit, setMonthlyLimit] = useState<MonthlyLimit>({ limit: 0, used: 0, remaining: 0 });
  const [shopItems, setShopItems] = useState<ShopItem[]>([]);
  const [loadingShopItems, setLoadingShopItems] = useState(false);
  const [redeeming, setRedeeming] = useState<string | null>(null);
  const [redemptions, setRedemptions] = useState<Redemption[]>([]);
  const [loadingRedemptions, setLoadingRedemptions] = useState(false);
  const [topEarners, setTopEarners] = useState<TopEarner[]>([]);
  const [loadingTopEarners, setLoadingTopEarners] = useState(false);

  // Give Aura modal state
  const [giveModalOpen, setGiveModalOpen] = useState(false);
  const [colleagues, setColleagues] = useState<Colleague[]>([]);
  const [reasons, setReasons] = useState<AuraReason[]>([]);
  const [selectedColleague, setSelectedColleague] = useState<string>('');
  const [selectedReason, setSelectedReason] = useState<string>('');
  const [note, setNote] = useState('');
  const [giving, setGiving] = useState(false);
  const [loadingColleagues, setLoadingColleagues] = useState(false);
  const [loadingReasons, setLoadingReasons] = useState(false);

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

  async function loadAuraData() {
    if (!token) return;

    setLoading(true);
    try {
      const [pointsRes, historyRes, limitRes] = await Promise.all([
        fetch(`${API_URL}/aura/points`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/aura/history`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/aura/monthly-limit`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
        fetch(`${API_URL}/aura/top-earners`, {
          headers: { Authorization: `Bearer ${token}` },
        }),
      ]);

      if (pointsRes.ok) {
        const data = await pointsRes.json();
        setAuraData({
          spendable_aura: data.spendable_aura || 0,
          lifetime_xp: data.lifetime_xp || 0,
          level: data.level || 1,
        });
      }

      if (historyRes.ok) {
        const historyData = await historyRes.json();
        setHistory(Array.isArray(historyData) ? historyData : []);
      }

      if (limitRes.ok) {
        const limitData = await limitRes.json();
        setMonthlyLimit(limitData);
      }

      if (pointsRes.ok && pointsRes.status === 200) {
        // top-earners might be in the 4th position of Promise.all
      }

      const topEarnersRes = await fetch(`${API_URL}/aura/top-earners`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (topEarnersRes.ok) {
        const topEarnersData = await topEarnersRes.json();
        setTopEarners(topEarnersData);
      }
    } catch (error) {
      console.error('Error loading Aura data:', error);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadAuraData();
  }, [token, API_URL]);

  useEffect(() => {
    if (activeTab === 'shop' && token) {
      loadShopItems();
      loadRedemptions();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab, token]);

  async function loadColleagues() {
    if (!token) return;
    setLoadingColleagues(true);
    try {
      const url = `${API_URL}/aura/colleagues`;
      console.log('Loading colleagues from:', url);
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setColleagues(Array.isArray(data) ? data : []);
      } else {
        const errorData = await res.json().catch(() => ({ error: 'Failed to load colleagues' }));
        console.error('Error loading colleagues:', { url, status: res.status, error: errorData });
        showToast.error(errorData.error || 'Failed to load colleagues');
        setColleagues([]);
      }
    } catch (error) {
      console.error('Error loading colleagues:', error);
      showToast.error('Network error loading colleagues');
      setColleagues([]);
    } finally {
      setLoadingColleagues(false);
    }
  }

  async function loadReasons() {
    if (!token) return;
    setLoadingReasons(true);
    try {
      const url = `${API_URL}/aura/reasons`;
      console.log('Loading reasons from:', url);
      const res = await fetch(url, {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (res.ok) {
        const data = await res.json();
        setReasons(Array.isArray(data) ? data : []);
      } else {
        const errorData = await res.json().catch(() => ({ error: 'Failed to load reasons' }));
        console.error('Error loading reasons:', { url, status: res.status, error: errorData });
        showToast.error(errorData.error || 'Failed to load reasons');
        setReasons([]);
      }
    } catch (error) {
      console.error('Error loading reasons:', error);
      showToast.error('Network error loading reasons');
      setReasons([]);
    } finally {
      setLoadingReasons(false);
    }
  }

  useEffect(() => {
    if (giveModalOpen) {
      loadColleagues();
      loadReasons();
    }
  }, [giveModalOpen, token, API_URL]);

  useEffect(() => {
    if (activeTab === 'shop' && token) {
      loadShopItems();
    }
  }, [activeTab, token]);

  async function handleGiveAura() {
    if (!selectedColleague || !selectedReason) {
      showToast.error('Please select a colleague and reason');
      return;
    }

    setGiving(true);
    try {
      const res = await fetch(`${API_URL}/aura/give`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          receiver_id: selectedColleague,
          reason: selectedReason,
          note: note.trim() || null,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        showToast.error(data.error || 'Failed to give Aura');
        return;
      }

      showToast.success(`Successfully gave ${data.points} Aura!`);
      setGiveModalOpen(false);
      setSelectedColleague('');
      setSelectedReason('');
      setNote('');
      await loadAuraData();
      await loadColleagues();
    } catch (error) {
      showToast.error('Network error. Please try again.');
      console.error('Error giving Aura:', error);
    } finally {
      setGiving(false);
    }
  }

  const selectedReasonData = reasons.find(r => r.id === selectedReason);
  const selectedColleagueData = colleagues.find(c => c.id === selectedColleague);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <div className="mb-4 flex justify-center">
            <div className="h-16 w-16 animate-pulse rounded-full bg-gradient-to-br from-purple-100 to-pink-100" />
          </div>
          <p className="text-sm text-slate-600">Loading your Aura...</p>
        </div>
      </div>
    );
  }

  const balance = auraData.spendable_aura;

  async function handleRedeem(item: ShopItem) {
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

  return (
    <div className="space-y-6">
      {/* Page Heading */}
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-slate-900">My Aura</h2>
          <p className="mt-1 text-sm text-slate-600">Don't just work, build your legacy.</p>
        </div>

        {/* EARN, CLIMB, REDEEM - Mini cards aligned right */}
        <div className="flex gap-2 flex-shrink-0">
          <div className="w-[240px] rounded-lg bg-slate-50 p-2.5 border border-slate-200">
            <div className="text-[12px] font-bold text-brand-600 mb-1 uppercase tracking-wide text-center">EARN</div>
            <p className="text-[11px] text-slate-600 leading-snug text-center">
              Deliver excellence. Get spotted by Managers. Collect Aura.
            </p>
          </div>
          <div className="w-[240px] rounded-lg bg-slate-50 p-2.5 border border-slate-200">
            <div className="text-[12px] font-bold text-brand-600 mb-1 uppercase tracking-wide text-center">CLIMB</div>
            <p className="text-[11px] text-slate-600 leading-snug text-center">
              Accumulate Lifetime XP to level up your avatar and unlock exclusive status perks.
            </p>
          </div>
          <div className="w-[240px] rounded-lg bg-slate-50 p-2.5 border border-slate-200">
            <div className="text-[12px] font-bold text-brand-600 mb-1 uppercase tracking-wide text-center">REDEEM</div>
            <p className="text-[11px] text-slate-600 leading-snug text-center">
              Spend your Spendable Aura in the shop. (Spending does NOT lower your Rank/Level).
            </p>
          </div>
        </div>
      </div>

      {/* Tab Navigation */}
      <div className="flex gap-2 border-b border-slate-200">
        <button
          onClick={() => setActiveTab('aura')}
          className={`px-4 py-2 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'aura'
            ? 'border-brand-600 text-brand-700'
            : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
        >
          My Aura
        </button>
        <button
          onClick={() => setActiveTab('shop')}
          className={`px-4 py-2 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'shop'
            ? 'border-brand-600 text-brand-700'
            : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
        >
          <span className="flex items-center gap-2">
            <ShoppingBag className="h-4 w-4" />
            The Shop
          </span>
        </button>
        <button
          onClick={() => setActiveTab('leaderboard')}
          className={`px-4 py-2 text-sm font-semibold transition-colors border-b-2 ${activeTab === 'leaderboard'
            ? 'border-brand-600 text-brand-700'
            : 'border-transparent text-slate-500 hover:text-slate-700'
            }`}
        >
          <span className="flex items-center gap-2">
            <Trophy className="h-4 w-4" />
            Leaderboard
          </span>
        </button>
      </div>

      {/* Shop Tab Content */}
      {activeTab === 'shop' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                <ShoppingBag className="h-6 w-6 text-brand-600" />
                The Shop (Redemption)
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
            <div className="flex items-center justify-center py-12">
              <Loader2 className="h-6 w-6 animate-spin text-brand-500" />
            </div>
          ) : shopItems.length === 0 ? (
            <div className="rounded-xl bg-white p-8 text-center shadow-sm ring-1 ring-slate-200">
              <p className="text-sm text-slate-500">No shop items available at the moment.</p>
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
                          {item.effort_description || 'Redeem your Aura'}
                        </div>
                        {item.stock_quantity !== null && (
                          <div className="mt-1 text-xs text-slate-400">
                            {item.stock_quantity} in stock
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
                        className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors shadow-sm flex items-center gap-1 ${canRedeem && !isRedeeming
                          ? 'bg-brand-600 text-white hover:bg-brand-700'
                          : 'bg-slate-100 text-slate-400 cursor-not-allowed'
                          }`}
                      >
                        {isRedeeming ? (
                          <>
                            <Loader2 className="h-3 w-3 animate-spin" />
                            Redeeming...
                          </>
                        ) : item.stock_quantity === 0 ? (
                          'Out of Stock'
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
                    <div className={`ml-4 rounded-full px-3 py-1 text-xs font-semibold ${redemption.status === 'fulfilled'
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
      )}

      {/* Leaderboard Tab Content */}
      {activeTab === 'leaderboard' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
                <Trophy className="h-6 w-6 text-amber-500" />
                Aura Leaderboard
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                See who's leading the way this month.
              </p>
            </div>
            <div className="text-[12px] font-bold uppercase tracking-wider text-slate-400 bg-slate-50 px-3 py-1 rounded-full border border-slate-200">
              {new Date().toLocaleString('default', { month: 'long' })} {new Date().getFullYear()}
            </div>
          </div>

          <div className="rounded-2xl bg-white p-8 shadow-sm ring-1 ring-slate-100">
            {topEarners.length === 0 ? (
              <div className="py-12 text-center">
                <div className="mb-4 flex justify-center">
                  <Trophy className="h-12 w-12 text-slate-200" />
                </div>
                <p className="text-slate-500">No earners yet this month. Be the first to claim a spot!</p>
              </div>
            ) : (
              <div className="space-y-4">
                {topEarners.map((earner, index) => (
                  <div
                    key={earner.id}
                    className={`flex items-center justify-between p-4 rounded-xl transition-all duration-300 ${index === 0
                      ? 'bg-amber-50/80 ring-2 ring-amber-200 shadow-[0_0_20px_rgba(245,158,11,0.2)] scale-[1.02]'
                      : index === 1
                        ? 'bg-blue-50/50 ring-2 ring-blue-100 shadow-[0_0_15px_rgba(59,130,246,0.1)]'
                        : index === 2
                          ? 'bg-orange-50/80 ring-1 ring-orange-200 shadow-[0_0_15px_rgba(249,115,22,0.1)]'
                          : 'hover:bg-slate-50 border border-transparent hover:border-slate-100'
                      }`}
                  >
                    <div className="flex items-center gap-4">
                      <div className="relative">
                        <div className={`flex h-10 w-10 items-center justify-center rounded-full text-sm font-bold shadow-sm ${index === 0 ? 'bg-amber-100 text-amber-700 ring-2 ring-amber-200' :
                          index === 1 ? 'bg-blue-100 text-blue-700 ring-2 ring-blue-200' :
                            index === 2 ? 'bg-orange-100 text-orange-700 ring-2 ring-orange-200' :
                              'bg-slate-100 text-slate-500'
                          }`}>
                          {index + 1}
                        </div>
                        {index === 0 && (
                          <div className="absolute -top-1 -right-1 animate-bounce">
                            <Trophy className="h-4 w-4 text-amber-500 fill-amber-500" />
                          </div>
                        )}
                      </div>

                      <div className="relative">
                        {earner.avatar_url ? (
                          <img
                            src={earner.avatar_url}
                            alt={earner.full_name}
                            className={`h-14 w-14 rounded-full object-cover ring-2 shadow-md ${index === 0 ? 'ring-amber-400' :
                              index === 1 ? 'ring-blue-300' :
                                index === 2 ? 'ring-orange-300' :
                                  'ring-white'
                              }`}
                          />
                        ) : (
                          <div className={`h-14 w-14 rounded-full flex items-center justify-center ring-2 shadow-md ${index === 0 ? 'bg-amber-100 ring-amber-400' :
                            index === 1 ? 'bg-blue-50 ring-blue-300' :
                              index === 2 ? 'bg-orange-100 ring-orange-300' :
                                'bg-slate-100 ring-white'
                            }`}>
                            <User className={`h-7 w-7 ${index === 0 ? 'text-amber-500' :
                              index === 1 ? 'text-blue-500' :
                                index === 2 ? 'text-orange-500' :
                                  'text-slate-400'
                              }`} />
                          </div>
                        )}
                        {index < 3 && (
                          <div className={`absolute -bottom-1 -right-1 h-5 w-5 rounded-full flex items-center justify-center shadow-sm border-2 border-white ${index === 0 ? 'bg-amber-500' :
                            index === 1 ? 'bg-blue-500' :
                              'bg-orange-500'
                            }`}>
                            <Sparkles className="h-3 w-3 text-white" />
                          </div>
                        )}
                      </div>

                      <div>
                        <div className={`text-lg font-bold ${index === 0 ? 'text-amber-900' : index === 1 ? 'text-blue-900' : 'text-slate-900'
                          }`}>
                          {earner.full_name}
                        </div>
                      </div>
                    </div>

                    <div className="text-right">
                      <div className={`text-2xl font-black ${index === 0 ? 'text-amber-600 drop-shadow-sm' :
                        index === 1 ? 'text-blue-600' :
                          index === 2 ? 'text-orange-600' :
                            'text-slate-900'
                        }`}>
                        {earner.points.toLocaleString()}
                      </div>
                      <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest">Aura Points</div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Aura Tab Content */}
      {activeTab === 'aura' && (
        <>
          {/* Points Display with Give Aura Button */}
          <div className="space-y-4">
            <div className="flex items-stretch gap-4">
              <div className="flex-1 rounded-2xl bg-gradient-to-br from-purple-200 to-pink-200 p-5 text-purple-900 shadow-lg">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="mb-1.5 flex items-center gap-2 text-xs font-medium text-purple-700">
                      <Sparkles className="h-3.5 w-3.5" />
                      Total Aura Points (Lifetime XP)
                    </div>
                    <div className="text-3xl font-bold text-purple-900">{auraData.lifetime_xp.toLocaleString()}</div>
                    <div className="mt-1.5 text-xs text-purple-700">
                      Level {auraData.level} • {auraData.spendable_aura.toLocaleString()} spendable
                    </div>
                  </div>
                  <div className="rounded-full bg-purple-300/50 p-4">
                    <Trophy className="h-8 w-8 text-purple-700" />
                  </div>
                </div>
              </div>
              <button
                onClick={() => setGiveModalOpen(true)}
                className="group flex flex-col items-center justify-center gap-1.5 rounded-xl bg-gradient-to-br from-accent-600 to-accent-700 px-5 py-3 text-xs font-bold text-white shadow-lg shadow-accent-600/30 hover:shadow-xl hover:shadow-accent-600/40 hover:from-accent-500 hover:to-accent-600 transition-all duration-200 transform hover:scale-105 active:scale-100 whitespace-nowrap"
              >
                <Gift className="h-6 w-6 transition-transform duration-200 group-hover:scale-110 group-hover:rotate-12" />
                <span>Give Aura</span>
              </button>
            </div>
          </div>

          {/* Stats Cards */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-purple-100 p-3">
                  <Sparkles className="h-6 w-6 text-purple-600" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-slate-900">{auraData.spendable_aura.toLocaleString()}</div>
                  <div className="text-xs text-slate-500">Current Points (Spendable)</div>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-green-100 p-3">
                  <TrendingUp className="h-6 w-6 text-green-600" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-slate-900">{history.length}</div>
                  <div className="text-xs text-slate-500">Transactions</div>
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-white p-6 shadow-sm ring-1 ring-slate-100">
              <div className="flex items-center gap-3">
                <div className="rounded-lg bg-blue-100 p-3">
                  <Trophy className="h-6 w-6 text-blue-600" />
                </div>
                <div>
                  <div className="text-2xl font-bold text-slate-900">{auraData.level}</div>
                  <div className="text-xs text-slate-500">Level</div>
                </div>
              </div>
            </div>
          </div>

          {/* Monthly Limit Info */}
          {monthlyLimit.limit > 0 && (
            <div className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
              <div className="flex items-center justify-between">
                <div>
                  <div className="text-sm font-semibold text-slate-900">Monthly Aura Limit</div>
                  <div className="mt-1 text-xs text-slate-600">
                    {monthlyLimit.used.toLocaleString()} / {monthlyLimit.limit.toLocaleString()} used
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-lg font-bold text-brand-600">{monthlyLimit.remaining.toLocaleString()}</div>
                  <div className="text-xs text-slate-500">remaining</div>
                </div>
              </div>
              <div className="mt-2 h-2 w-full rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-brand-600 transition-all"
                  style={{ width: `${Math.min(100, (monthlyLimit.used / monthlyLimit.limit) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {/* History */}
          <div className="rounded-2xl bg-white shadow-sm ring-1 ring-slate-100">
            <div className="border-b border-slate-100 px-6 py-4">
              <h3 className="text-sm font-semibold text-slate-900">Points History</h3>
            </div>
            {history.length === 0 ? (
              <div className="px-6 py-8 text-center text-sm text-slate-500">
                No history yet. Receive Aura from colleagues to see transactions here!
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {history.map((item) => (
                  <div key={item.id} className="px-6 py-4">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3 flex-1 min-w-0">
                        {item.other_avatar ? (
                          <img
                            src={item.other_avatar}
                            alt={item.other_name}
                            className="h-10 w-10 rounded-full object-cover ring-1 ring-slate-200"
                          />
                        ) : (
                          <div className="h-10 w-10 rounded-full bg-slate-200 flex items-center justify-center ring-1 ring-slate-200">
                            <User className="h-5 w-5 text-slate-400" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {item.reason}
                          </div>
                          <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                            <span className="truncate">
                              {item.type === 'received' ? `from ${item.other_name}` : `to ${item.other_name}`}
                            </span>
                            {item.note && (
                              <span className="text-slate-400">•</span>
                            )}
                            {item.note && (
                              <span className="truncate italic">{item.note}</span>
                            )}
                          </div>
                          <div className="mt-1 text-xs text-slate-400">
                            {(() => {
                              const date = new Date(item.created_at);
                              const day = date.getDate();
                              const monthNames = [
                                'January', 'February', 'March', 'April', 'May', 'June',
                                'July', 'August', 'September', 'October', 'November', 'December'
                              ];
                              const month = monthNames[date.getMonth()];
                              const year = date.getFullYear();
                              return `${day} ${month} ${year}`;
                            })()}
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2 ml-4">
                        {item.type === 'received' ? (
                          <>
                            <ArrowDown className="h-4 w-4 text-green-500" />
                            <div className="text-sm font-semibold text-green-600">+{item.points}</div>
                          </>
                        ) : (
                          <>
                            <ArrowUp className="h-4 w-4 text-red-500" />
                            <div className="text-sm font-semibold text-red-600">-{item.points}</div>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Give Aura Modal */}
          {giveModalOpen && (
            <div
              role="dialog"
              aria-modal="true"
              onClick={(e) => {
                if (e.target === e.currentTarget) setGiveModalOpen(false);
              }}
              className="fixed inset-0 z-[60] flex items-center justify-center bg-black bg-opacity-30"
              style={{ top: 0, left: 0, right: 0, bottom: 0 }}
            >
              <div className="w-full max-w-2xl rounded-2xl bg-white p-6 shadow-lg ring-1 ring-slate-200 max-h-[90vh] overflow-y-auto">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="text-lg font-semibold text-slate-900">Give Aura</h3>
                  <button
                    onClick={() => setGiveModalOpen(false)}
                    className="p-1 hover:bg-slate-100 rounded-lg transition-colors"
                  >
                    <X className="h-5 w-5 text-slate-500" />
                  </button>
                </div>

                <div className="space-y-4">
                  {/* Select Colleague */}
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Select Colleague <span className="text-red-500">*</span>
                    </label>
                    {loadingColleagues ? (
                      <div className="rounded-xl border border-slate-200 p-4 text-center text-sm text-slate-500">
                        Loading colleagues...
                      </div>
                    ) : colleagues.length === 0 ? (
                      <div className="rounded-xl border border-slate-200 p-4 text-center text-sm text-slate-500">
                        No colleagues available
                      </div>
                    ) : (
                      <select
                        value={selectedColleague}
                        onChange={(e) => setSelectedColleague(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                      >
                        <option value="">Choose a colleague...</option>
                        {colleagues.map((colleague) => (
                          <option key={colleague.id} value={colleague.id}>
                            {colleague.full_name} ({colleague.email})
                            {colleague.department ? ` - ${colleague.department}` : ''}
                          </option>
                        ))}
                      </select>
                    )}
                    {selectedColleagueData && (
                      <div className="mt-2 flex items-center gap-2 rounded-lg bg-slate-50 p-2">
                        {selectedColleagueData.avatar_url ? (
                          <img
                            src={selectedColleagueData.avatar_url}
                            alt={selectedColleagueData.full_name}
                            className="h-8 w-8 rounded-full object-cover ring-1 ring-slate-200"
                          />
                        ) : (
                          <div className="h-8 w-8 rounded-full bg-slate-200 flex items-center justify-center ring-1 ring-slate-200">
                            <User className="h-4 w-4 text-slate-400" />
                          </div>
                        )}
                        <div className="flex-1 min-w-0">
                          <div className="text-sm font-medium text-slate-900 truncate">
                            {selectedColleagueData.full_name}
                          </div>
                          <div className="text-xs text-slate-500 truncate">{selectedColleagueData.email}</div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Select Reason */}
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Select Reason <span className="text-red-500">*</span>
                    </label>
                    {loadingReasons ? (
                      <div className="rounded-xl border border-slate-200 p-4 text-center text-sm text-slate-500">
                        Loading reasons...
                      </div>
                    ) : reasons.length === 0 ? (
                      <div className="rounded-xl border border-slate-200 p-4 text-center text-sm text-slate-500">
                        No reasons available
                      </div>
                    ) : (
                      <select
                        value={selectedReason}
                        onChange={(e) => setSelectedReason(e.target.value)}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                      >
                        <option value="">Choose a reason...</option>
                        {reasons.map((reason) => (
                          <option key={reason.id} value={reason.id}>
                            {reason.name} ({reason.points} Aura points)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>

                  {/* Optional Note */}
                  <div>
                    <label className="mb-2 block text-sm font-medium text-slate-700">
                      Note <span className="text-slate-400">(optional)</span>
                    </label>
                    <textarea
                      value={note}
                      onChange={(e) => setNote(e.target.value)}
                      placeholder="Add a personal message..."
                      rows={3}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100 resize-none"
                    />
                  </div>

                  {/* Summary */}
                  {selectedColleague && selectedReasonData && (
                    <div className="rounded-xl bg-brand-50 border border-brand-200 p-4">
                      <div className="text-sm font-semibold text-brand-900 mb-2">Summary</div>
                      <div className="space-y-1 text-xs text-brand-700">
                        <div>
                          <span className="font-medium">To:</span> {selectedColleagueData?.full_name}
                        </div>
                        <div>
                          <span className="font-medium">Reason:</span> {selectedReasonData.name}
                        </div>
                        <div>
                          <span className="font-medium">Points:</span> {selectedReasonData.points} Aura
                        </div>
                        {monthlyLimit.remaining < selectedReasonData.points && (
                          <div className="text-red-600 font-medium mt-2">
                            Warning: This will exceed your monthly limit!
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                <div className="mt-6 flex justify-end gap-2">
                  <button
                    onClick={() => {
                      setGiveModalOpen(false);
                      setSelectedColleague('');
                      setSelectedReason('');
                      setNote('');
                    }}
                    className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm text-slate-600 hover:bg-slate-50"
                  >
                    Cancel
                  </button>
                  <button
                    onClick={handleGiveAura}
                    disabled={!selectedColleague || !selectedReason || giving}
                    className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed"
                  >
                    {giving ? 'Giving...' : 'Give Aura'}
                  </button>
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
