import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  ShieldCheck,
  Users,
  CheckCircle2,
  Ban,
  Sparkles,
  Search,
  RefreshCw,
  ArrowLeft,
  LogOut,
  Loader2,
  Phone,
  MapPin,
  X,
  Trash2,
} from 'lucide-react';
import {
  fetchAllShops,
  updateShopSubscription,
  deleteShopAndUser,
} from '../services/adminService';
import { signOut } from '../services/authService';
import { SHOP_TYPE_META } from '../utils/formatters';

export default function AdminPanelPage({ user, onExit }) {
  const [shops, setShops] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // all | active | suspended | kiryana | medical | dairy
  const [busyId, setBusyId] = useState(null);

  // Block modal (custom message & support phone)
  const [blockTarget, setBlockTarget] = useState(null);
  const [blockMsg, setBlockMsg] = useState('');
  const [supportPhone, setSupportPhone] = useState('');

  // Permanent delete modal (requires typing shop name)
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');

  const loadShops = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const data = await fetchAllShops();
      setShops(data);
    } catch (err) {
      setError(
        err.message ||
          'Shops load nahi hui. Supabase mein supabase_admin_setup.sql run karke RLS policy enable karein.'
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShops();
  }, [loadShops]);

  const metrics = useMemo(() => {
    const sevenDaysAgo = Date.now() - 7 * 24 * 60 * 60 * 1000;
    let active = 0;
    let suspended = 0;
    let recent = 0;
    const byType = { kiryana: 0, medical: 0, dairy: 0 };

    for (const s of shops) {
      if (s.subscription_status === 'suspended') suspended += 1;
      else active += 1;

      if (s.created_at && new Date(s.created_at).getTime() >= sevenDaysAgo) {
        recent += 1;
      }
      if (byType[s.shop_type] !== undefined) byType[s.shop_type] += 1;
    }

    return { total: shops.length, active, suspended, recent, byType };
  }, [shops]);

  const filteredShops = useMemo(() => {
    const q = search.trim().toLowerCase();
    return shops.filter((s) => {
      if (filter === 'active' && s.subscription_status === 'suspended') return false;
      if (filter === 'suspended' && s.subscription_status !== 'suspended') return false;
      if (['kiryana', 'medical', 'dairy'].includes(filter) && s.shop_type !== filter) return false;
      if (!q) return true;
      return (
        s.shop_name?.toLowerCase().includes(q) ||
        s.phone?.toLowerCase().includes(q) ||
        s.address?.toLowerCase().includes(q) ||
        s.shop_type?.toLowerCase().includes(q)
      );
    });
  }, [shops, search, filter]);

  const openBlockModal = (shop) => {
    setBlockTarget(shop);
    setBlockMsg(
      shop.blocked_message ||
        'Aapka SarvKhata account temporarily block kar diya gaya hai. Kripya support team se sampark karein.'
    );
    setSupportPhone(shop.support_phone || '');
  };

  const confirmBlock = async (e) => {
    e.preventDefault();
    if (!blockTarget) return;
    setBusyId(blockTarget.id);
    try {
      const updated = await updateShopSubscription(blockTarget.id, {
        status: 'suspended',
        blocked_message: blockMsg,
        support_phone: supportPhone,
      });
      setShops((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
      setBlockTarget(null);
    } catch (err) {
      alert(err.message || 'Block karne mein error aaya.');
    } finally {
      setBusyId(null);
    }
  };

  const handleUnblock = async (shop) => {
    if (!window.confirm(`${shop.shop_name} ko Unblock (Active) karein?`)) return;
    setBusyId(shop.id);
    try {
      const updated = await updateShopSubscription(shop.id, {
        status: 'active',
        blocked_message: '',
      });
      setShops((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
    } catch (err) {
      alert(err.message || 'Unblock karne mein error aaya.');
    } finally {
      setBusyId(null);
    }
  };

  const openDeleteModal = (shop) => {
    setDeleteTarget(shop);
    setDeleteConfirmText('');
  };

  const confirmDelete = async (e) => {
    e.preventDefault();
    if (!deleteTarget) return;
    if (deleteConfirmText.trim() !== deleteTarget.shop_name.trim()) return;
    setBusyId(deleteTarget.id);
    try {
      await deleteShopAndUser(deleteTarget.id);
      setShops((prev) => prev.filter((s) => s.id !== deleteTarget.id));
      setDeleteTarget(null);
      setDeleteConfirmText('');
    } catch (err) {
      alert(
        err.message ||
          'Delete karne mein error aaya. Supabase SQL Editor mein supabase_admin_delete.sql run karein.'
      );
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="sticky top-0 z-20 bg-white border-b border-slate-200 px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="h-9 w-9 rounded-xl bg-slate-900 text-white flex items-center justify-center shrink-0">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <h1 className="font-bold text-sm sm:text-base truncate">
              SarvKhata Admin Control Panel
            </h1>
            <p className="text-[11px] text-slate-500 truncate">
              Admin: {user?.email}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {onExit && (
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Back to App</span>
            </button>
          )}
          <button
            type="button"
            onClick={loadShops}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => signOut()}
            className="p-2 rounded-xl text-red-600 hover:bg-red-50"
            title="Logout"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto p-4 sm:p-6 space-y-5">
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-700 rounded-2xl p-4 text-sm">
            {error}
          </div>
        )}

        {/* KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="h-9 w-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center mb-2">
              <Users className="h-5 w-5" />
            </div>
            <div className="text-xs text-slate-500 font-medium">Total Users / Shops</div>
            <div className="text-2xl font-extrabold mt-0.5">{metrics.total}</div>
            <div className="text-[11px] text-slate-500 mt-1">
              Kiryana: {metrics.byType.kiryana} · Medical: {metrics.byType.medical} · Dairy: {metrics.byType.dairy}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-2">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="text-xs text-slate-500 font-medium">Active Users</div>
            <div className="text-2xl font-extrabold text-emerald-600 mt-0.5">{metrics.active}</div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="h-9 w-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mb-2">
              <Ban className="h-5 w-5" />
            </div>
            <div className="text-xs text-slate-500 font-medium">Blocked Users</div>
            <div className="text-2xl font-extrabold text-red-600 mt-0.5">{metrics.suspended}</div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="h-9 w-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center mb-2">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="text-xs text-slate-500 font-medium">New Users (7 Days)</div>
            <div className="text-2xl font-extrabold text-sky-600 mt-0.5">{metrics.recent}</div>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search shop name, phone or address..."
              className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
            />
          </div>

          <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl">
            {[
              { id: 'all', label: 'All' },
              { id: 'active', label: 'Active' },
              { id: 'suspended', label: 'Blocked' },
              { id: 'kiryana', label: 'Kiryana' },
              { id: 'medical', label: 'Medical' },
              { id: 'dairy', label: 'Dairy' },
            ].map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                  filter === f.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {/* Users / Shops Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 font-semibold text-sm flex items-center justify-between">
            <span>All Users / Shops ({filteredShops.length})</span>
          </div>

          {loading ? (
            <div className="py-12 flex justify-center">
              <Loader2 className="h-7 w-7 text-orange-600 animate-spin" />
            </div>
          ) : filteredShops.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-500">
              Koi user/shop nahi mila.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[760px]">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-4">Shop Name</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Contact &amp; Address</th>
                    <th className="py-2.5 px-3">Joined</th>
                    <th className="py-2.5 px-3">Status</th>
                    <th className="py-2.5 px-4 text-right">Control</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {filteredShops.map((s) => {
                    const isBlocked = s.subscription_status === 'suspended';
                    const meta = SHOP_TYPE_META[s.shop_type] || SHOP_TYPE_META.kiryana;
                    const isBusy = busyId === s.id;
                    return (
                      <tr key={s.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-3 px-4">
                          <div className="font-bold text-slate-900">{s.shop_name}</div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            {s.id?.slice(0, 8)}
                          </div>
                        </td>
                        <td className="py-3 px-3">
                          <span className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold border ${meta.badgeClass}`}>
                            {meta.label}
                          </span>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-600">
                          <div className="flex items-center gap-1">
                            <Phone className="h-3 w-3 text-slate-400" />
                            <span>{s.phone || '-'}</span>
                          </div>
                          <div className="flex items-center gap-1 text-slate-400 mt-0.5 max-w-[220px] truncate">
                            <MapPin className="h-3 w-3 shrink-0" />
                            <span className="truncate">{s.address || '-'}</span>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs text-slate-500 whitespace-nowrap">
                          {s.created_at
                            ? new Date(s.created_at).toLocaleDateString('en-IN')
                            : '-'}
                        </td>
                        <td className="py-3 px-3">
                          {isBlocked ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-red-50 text-red-700 border border-red-200">
                              <Ban className="h-3 w-3" /> Blocked
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="h-3 w-3" /> Active
                            </span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            {isBlocked ? (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => handleUnblock(s)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold disabled:opacity-50"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>{isBusy ? '...' : 'Unblock'}</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => openBlockModal(s)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-bold disabled:opacity-50"
                              >
                                <Ban className="h-3.5 w-3.5" />
                                <span>{isBusy ? '...' : 'Block'}</span>
                              </button>
                            )}
                            <button
                              type="button"
                              disabled={isBusy || s.owner_id === user?.id}
                              onClick={() => openDeleteModal(s)}
                              title={
                                s.owner_id === user?.id
                                  ? 'Admin cannot delete own shop'
                                  : 'Permanently delete user & all shop data'
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-red-200 bg-white hover:bg-red-50 text-red-700 text-xs font-bold disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </main>

      {/* Block Confirmation Modal */}
      {blockTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900 flex items-center gap-2">
                <Ban className="h-5 w-5 text-red-600" />
                <span>Block {blockTarget.shop_name}?</span>
              </h3>
              <button
                type="button"
                onClick={() => setBlockTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={confirmBlock} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Message shown on blocked screen
                </label>
                <textarea
                  rows={3}
                  value={blockMsg}
                  onChange={(e) => setBlockMsg(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Support Phone (Optional)
                </label>
                <input
                  type="text"
                  value={supportPhone}
                  onChange={(e) => setSupportPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBlockTarget(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-semibold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busyId === blockTarget.id}
                  className="flex-1 py-2.5 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs disabled:opacity-60"
                >
                  {busyId === blockTarget.id ? 'Blocking...' : 'Confirm Block'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Permanent Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-red-700 flex items-center gap-2">
                <Trash2 className="h-5 w-5" />
                <span>Delete {deleteTarget.shop_name}?</span>
              </h3>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-800 leading-relaxed">
              <strong>Warning:</strong> Yeh action undo nahi ho sakta! Is shop ka saara
              backend data (bills, items, batches, parties, khata, vouchers, milk entries)
              aur user ka login account <strong>permanently delete</strong> ho jayega.
            </div>

            <form onSubmit={confirmDelete} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Confirm karne ke liye exact shop name type karein:{' '}
                  <strong className="text-slate-900">{deleteTarget.shop_name}</strong>
                </label>
                <input
                  type="text"
                  autoFocus
                  value={deleteConfirmText}
                  onChange={(e) => setDeleteConfirmText(e.target.value)}
                  placeholder={deleteTarget.shop_name}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-red-500"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-semibold text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    busyId === deleteTarget.id ||
                    deleteConfirmText.trim() !== deleteTarget.shop_name.trim()
                  }
                  className="flex-1 py-2.5 rounded-xl bg-red-700 hover:bg-red-800 text-white font-bold text-xs disabled:opacity-40"
                >
                  {busyId === deleteTarget.id ? 'Deleting...' : 'Delete Permanently'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

