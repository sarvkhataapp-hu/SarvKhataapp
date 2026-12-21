import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  LayoutDashboard,
  Milk,
  Calculator,
  Users,
  ShoppingCart,
  FileBarChart2,
  Settings,
  RefreshCw,
  LogOut,
  Wifi,
  WifiOff,
  Menu,
  X,
  Plus,
  Pencil,
  Trash2,
  Printer,
  Download,
  Lock,
  Search,
  MessageCircle,
  Loader2,
  Save,
} from 'lucide-react';
import { signOut } from '../services/authService';
import { updateShop } from '../services/shopService';
import { getShopParties, saveParty } from '../services/partyService';
import { getPendingSyncCount, syncOfflineQueue } from '../services/syncService';
import {
  getMilkCollections,
  addMilkCollection,
  updateMilkCollection,
  deleteMilkCollection,
  getDairyConfig,
  saveDairyConfig,
  calculateRateFromRules,
  getCycleDates,
  isCycleLockedForFarmer,
  getFarmerOutstandingBalance,
  exportRowsToCsv,
} from '../services/milkService';
import { formatINR } from '../utils/formatters';
import MilkBillPrintModal from '../components/MilkBillPrintModal';
import MilkHardwarePanel from '../components/MilkHardwarePanel';
import { useLanguage } from '../i18n/LanguageContext';

// Exact themes from ui_utils.py of Milk-Dairy-SystemWCS-ISHWAR-002-main
const THEMES = {
  Professional: {
    name: 'Professional',
    bg: '#263238',
    sidebar: '#1C252B',
    header: '#1C252B',
    card: '#37474F',
    text: '#FFFFFF',
    textMuted: '#CFD8DC',
    accent: '#26A69A',
    accentHover: '#2ECC71',
    inputBg: '#455A64',
    inputFg: '#FFFFFF',
    border: '#546E7A',
    tableOdd: '#334147',
    tableEven: '#3D4E56',
    tableHeader: '#212C31',
    isDark: true,
  },
  Dark: {
    name: 'Dark',
    bg: '#212121',
    sidebar: '#121212',
    header: '#121212',
    card: '#333333',
    text: '#FFFFFF',
    textMuted: '#B0BEC5',
    accent: '#66BB6A',
    accentHover: '#4CAF50',
    inputBg: '#424242',
    inputFg: '#FFFFFF',
    border: '#616161',
    tableOdd: '#2E2E2E',
    tableEven: '#3A3A3A',
    tableHeader: '#1E1E1E',
    isDark: true,
  },
  Light: {
    name: 'Light',
    bg: '#F8FAFC',
    sidebar: '#FFFFFF',
    header: '#FFFFFF',
    card: '#FFFFFF',
    text: '#0F172A',
    textMuted: '#64748B',
    accent: '#EA580C',
    accentHover: '#C2410C',
    inputBg: '#FFFFFF',
    inputFg: '#0F172A',
    border: '#E2E8F0',
    tableOdd: '#FFFFFF',
    tableEven: '#F8FAFC',
    tableHeader: '#F1F5F9',
    isDark: false,
  },
};

const NAV_ITEMS = [
  { key: 'dashboard', label: 'Dashboard (Alt+D)', shortLabel: 'Dashboard', icon: LayoutDashboard },
  { key: 'collection', label: 'Milk Collection (Ctrl+N)', shortLabel: 'Collection', icon: Milk },
  { key: 'snf_rates', label: 'Rate List', shortLabel: 'Rates', icon: Calculator },
  { key: 'farmers', label: 'Farmers List', shortLabel: 'Farmers', icon: Users },
  { key: 'sales', label: 'Sales', shortLabel: 'Sales', icon: ShoppingCart },
  { key: 'reports', label: 'Reports (Ctrl+R)', shortLabel: 'Reports', icon: FileBarChart2 },
  { key: 'settings', label: 'Settings', shortLabel: 'Settings', icon: Settings },
];

export default function DairyAppShell({ shop, onShopUpdated }) {
  const { lang, setLang, t: tr } = useLanguage();
  const [page, setPage] = useState('dashboard');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [shopState, setShopState] = useState(shop);
  const [farmers, setFarmers] = useState([]);
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingSync, setPendingSync] = useState(0);

  // Shared modals
  const [printModal, setPrintModal] = useState(null); // { mode, data }
  const [pinPrompt, setPinPrompt] = useState(null); // { title, message, onSuccess }
  const [pinInput, setPinInput] = useState('');

  // Serial state (shared so Hardware tab live feed populates Collection form!)
  const [serialReading, setSerialReading] = useState(null);

  const dairyConfig = useMemo(() => getDairyConfig(shopState), [shopState]);
  const themeName = dairyConfig.app_theme || 'Light';
  const t = THEMES[themeName] || THEMES.Light;

  const getFarmerCode = useCallback(
    (farmerId) => dairyConfig.farmer_codes?.[farmerId] || '',
    [dairyConfig.farmer_codes]
  );

  const syncShopState = (updated) => {
    setShopState(updated);
    onShopUpdated?.(updated);
  };

  const updateDairyConfig = async (patch) => {
    const next = { ...dairyConfig, ...patch };
    const updated = await saveDairyConfig(shopState, next);
    syncShopState(updated);
    return next;
  };

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [partiesData, milkData, pCount] = await Promise.all([
        getShopParties(shop.id),
        getMilkCollections(shop.id),
        getPendingSyncCount(shop.id),
      ]);
      setFarmers(partiesData.filter((p) => p.party_type === 'farmer'));
      setCollections(milkData);
      setPendingSync(pCount);
    } finally {
      setLoading(false);
    }
  }, [shop.id]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // Online / Offline sync listener
  useEffect(() => {
    const onOnline = async () => {
      setIsOnline(true);
      await syncOfflineQueue(shop.id);
      setPendingSync(await getPendingSyncCount(shop.id));
    };
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
  return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, [shop.id]);

  // Exact Global Keyboard Shortcuts from main.py
  useEffect(() => {
    const handleKey = (e) => {
      if (e.altKey && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setPage('dashboard');
      } else if (e.ctrlKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setPage('collection');
      } else if (e.ctrlKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        setPage('reports');
      } else if (e.key === 'F5') {
        e.preventDefault();
        loadAll();
      }
    };
    window.addEventListener('keydown', handleKey);
  return () => window.removeEventListener('keydown', handleKey);
  }, [loadAll]);

  const requirePinThen = (title, message, onSuccess) => {
    if (!dairyConfig.cycle_pin) {
      onSuccess();
      return;
    }
    setPinInput('');
    setPinPrompt({ title, message, onSuccess });
  };

  const handlePinSubmit = (e) => {
    e.preventDefault();
    if (pinInput === dairyConfig.cycle_pin) {
      const cb = pinPrompt.onSuccess;
      setPinPrompt(null);
      setPinInput('');
      cb();
    } else {
      alert('Galat Admin PIN! Dobara koshish karein.');
      setPinInput('');
    }
  };

  const inputStyle = {
    backgroundColor: t.inputBg,
    color: t.inputFg,
    borderColor: t.border,
  };
  const cardStyle = {
    backgroundColor: t.card,
    borderColor: t.border,
    color: t.text,
  };

  const navLabelMap = {
    dashboard: tr('dairyNavDashboard'),
    collection: tr('dairyNavCollection'),
    snf_rates: tr('dairyNavRates'),
    farmers: tr('dairyNavFarmers'),
    sales: tr('dairyNavSales'),
    reports: tr('dairyNavReports'),
    settings: tr('dairyNavSettings'),
  };

  return (
    <div
      className="min-h-screen flex transition-colors duration-200"
      style={{ backgroundColor: t.bg, color: t.text }}
    >
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/50 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Left Sidebar (exact ui_components.py Sidebar) */}
      <aside
        className={`fixed lg:static inset-y-0 left-0 z-40 w-[220px] shrink-0 flex flex-col border-r transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
        style={{ backgroundColor: t.sidebar, borderColor: t.border }}
      >
        <div className="px-5 pt-5 pb-3 flex items-center justify-between">
          <div>
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: t.textMuted }}>
              {tr('dairyMainMenu')}
            </div>
            <div className="text-xs font-bold mt-0.5 truncate max-w-[140px]" style={{ color: t.accent }}>
              🐄 {shopState?.shop_name || 'Dairy Manager'}
            </div>
          </div>
          <button
            className="lg:hidden p-1 rounded"
            onClick={() => setSidebarOpen(false)}
            style={{ color: t.textMuted }}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <nav className="flex-1 px-2.5 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = page === item.key;
  return (
              <button
                key={item.key}
                type="button"
                onClick={() => {
                  setPage(item.key);
                  setSidebarOpen(false);
                }}
                className="w-full flex items-center gap-2.5 px-3 py-2.5 rounded-lg text-[13px] text-left transition"
                style={{
                  backgroundColor: active ? t.accent : 'transparent',
                  color: active ? '#FFFFFF' : t.text,
                  fontWeight: active ? 700 : 400,
                }}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{navLabelMap[item.key] || item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-2.5 space-y-2 border-t" style={{ borderColor: t.border }}>
          <button
            type="button"
            onClick={loadAll}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-bold border"
            style={{
              backgroundColor: t.isDark ? '#78909C' : '#F1F5F9',
              color: t.isDark ? '#FFFFFF' : '#334155',
              borderColor: t.border,
            }}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{tr('dairyRefresh')}</span>
          </button>
          <button
            type="button"
            onClick={() => signOut()}
            className="w-full flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold hover:opacity-90"
            style={{ backgroundColor: 'rgba(231, 76, 60, 0.15)', color: '#E74C3C' }}
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>{tr('logout')}</span>
          </button>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Header (exact ui_components.py Header) */}
        <header
          className="h-[52px] shrink-0 px-4 flex items-center justify-between border-b"
          style={{ backgroundColor: t.header, borderColor: t.border }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-1.5 rounded"
              style={{ color: t.text }}
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="font-bold text-sm uppercase tracking-wide truncate">
              {tr('dairySystemTitle')} — {shopState?.shop_name || 'MY DAIRY'}
            </span>
          </div>

          <div className="flex items-center gap-3 text-xs shrink-0">
            {pendingSync > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold">
                {pendingSync} Pending
              </span>
            )}
            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold ${
                isOnline
                  ? t.isDark ? 'bg-emerald-500/15 text-emerald-400' : 'bg-emerald-50 text-emerald-700'
                  : t.isDark ? 'bg-amber-500/15 text-amber-400' : 'bg-amber-50 text-amber-700'
              }`}
            >
              {isOnline ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              <span className="hidden sm:inline">{isOnline ? tr('online') : tr('offline')}</span>
            </span>
            <span className="hidden sm:inline" style={{ color: t.textMuted }}>
              {tr('dairyUserAdmin')}
            </span>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-5 overflow-y-auto">
          {loading ? (
            <div className="py-20 flex flex-col items-center gap-3">
              <Loader2 className="h-8 w-8 animate-spin" style={{ color: t.accent }} />
              <span className="text-sm" style={{ color: t.textMuted }}>
                Dairy data load ho raha hai...
              </span>
            </div>
          ) : page === 'dashboard' ? (
            <DairyDashboardView
              shop={shopState}
              collections={collections}
              farmers={farmers}
              dairyConfig={dairyConfig}
              tr={tr}
              t={t}
              cardStyle={cardStyle}
              inputStyle={inputStyle}
            />
          ) : page === 'collection' ? (
            <DairyCollectionView
              shop={shopState}
              farmers={farmers}
              collections={collections}
              setCollections={setCollections}
              dairyConfig={dairyConfig}
              updateDairyConfig={updateDairyConfig}
              getFarmerCode={getFarmerCode}
              requirePinThen={requirePinThen}
              setPrintModal={setPrintModal}
              serialReading={serialReading}
              clearSerialReading={() => setSerialReading(null)}
              tr={tr}
              t={t}
              cardStyle={cardStyle}
              inputStyle={inputStyle}
            />
          ) : page === 'snf_rates' ? (
            <DairyRateListView
              rules={dairyConfig.rate_rules}
              onSaveRules={(nextRules) => updateDairyConfig({ rate_rules: nextRules })}
              t={t}
              cardStyle={cardStyle}
              inputStyle={inputStyle}
            />
          ) : page === 'farmers' ? (
            <DairyFarmersView
              shop={shopState}
              farmers={farmers}
              setFarmers={setFarmers}
              dairyConfig={dairyConfig}
              updateDairyConfig={updateDairyConfig}
              getFarmerCode={getFarmerCode}
              t={t}
              cardStyle={cardStyle}
              inputStyle={inputStyle}
            />
          ) : page === 'sales' ? (
            <DairySalesView
              farmers={farmers}
              dairyConfig={dairyConfig}
              updateDairyConfig={updateDairyConfig}
              getFarmerCode={getFarmerCode}
              setPrintModal={setPrintModal}
              t={t}
              cardStyle={cardStyle}
              inputStyle={inputStyle}
            />
          ) : page === 'reports' ? (
            <DairyReportsView
              shop={shopState}
              farmers={farmers}
              collections={collections}
              dairyConfig={dairyConfig}
              updateDairyConfig={updateDairyConfig}
              getFarmerCode={getFarmerCode}
              setPrintModal={setPrintModal}
              t={t}
              cardStyle={cardStyle}
              inputStyle={inputStyle}
            />
          ) : (
            <DairySettingsView
              shop={shopState}
              dairyConfig={dairyConfig}
              themeName={themeName}
              lang={lang}
              setLang={setLang}
              tr={tr}
              pendingSync={pendingSync}
              setPendingSync={setPendingSync}
              updateDairyConfig={updateDairyConfig}
              syncShopState={syncShopState}
              onSerialReading={setSerialReading}
              onOpenTestSlip={() => setPrintModal({ mode: 'test', data: {} })}
              t={t}
              cardStyle={cardStyle}
              inputStyle={inputStyle}
            />
          )}
        </main>
      </div>

      {/* Admin PIN Modal */}
      {pinPrompt && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="rounded-2xl w-full max-w-xs p-5 space-y-3 border shadow-2xl" style={cardStyle}>
            <h3 className="font-bold text-sm flex items-center gap-1.5 text-red-400">
              <Lock className="h-4 w-4" /> {pinPrompt.title}
            </h3>
            <p className="text-xs" style={{ color: t.textMuted }}>
              {pinPrompt.message}
            </p>
            <form onSubmit={handlePinSubmit} className="space-y-3">
              <input
                type="password"
                autoFocus
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Admin PIN"
                className="w-full px-3 py-2 rounded-lg border text-sm"
                style={inputStyle}
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPinPrompt(null)}
                  className="flex-1 py-2 rounded-lg text-xs font-semibold border"
                  style={{ borderColor: t.border, color: t.textMuted }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-lg text-xs font-bold text-white"
                  style={{ backgroundColor: t.accent }}
                >
                  Unlock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Print / Passbook PDF Modal */}
      {printModal && (
        <MilkBillPrintModal
          mode={printModal.mode}
          data={printModal.data}
          shop={shopState}
          paperSize={dairyConfig.hardware.paper_size}
          onClose={() => setPrintModal(null)}
        />
      )}
    </div>
  );
}

/* ============================================================
   1. DASHBOARD (matches dashboard.py)
   ============================================================ */
function DairyDashboardView({ shop, collections, farmers, dairyConfig, tr, t, cardStyle, inputStyle }) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [filter, setFilter] = useState('Today'); // 'Today' | 'This Month' | 'This Year' | 'Custom'
  const [customStart, setCustomStart] = useState(`${todayStr.slice(0, 7)}-01`);
  const [customEnd, setCustomEnd] = useState(todayStr);

  const range = useMemo(() => {
    if (filter === 'Today') return [todayStr, todayStr];
    if (filter === 'This Month') return [`${todayStr.slice(0, 7)}-01`, todayStr];
    if (filter === 'This Year') return [`${todayStr.slice(0, 4)}-01-01`, todayStr];
    return [customStart, customEnd];
  }, [filter, todayStr, customStart, customEnd]);

  const stats = useMemo(() => {
    const [s, e] = range;
    const filtered = collections.filter((c) => c.collection_date >= s && c.collection_date <= e);
    const totalMilk = filtered.reduce((sum, c) => sum + Number(c.qty_litres || 0), 0);
    const milkRev = filtered.reduce((sum, c) => sum + Number(c.total_amount || 0), 0);
    const salesRev = dairyConfig.deductions
      .filter((d) => d.date >= s && d.date <= e)
      .reduce((sum, d) => sum + Number(d.amount || 0), 0);
    const activeFarmers = new Set(filtered.map((c) => c.farmer_id)).size || farmers.length;

    const byDate = {};
    for (const c of filtered) {
      byDate[c.collection_date] = (byDate[c.collection_date] || 0) + Number(c.qty_litres || 0);
    }
    const dates = Object.keys(byDate).sort();
    const quantities = dates.map((d) => byDate[d]);
    return { totalMilk, totalRev: milkRev + salesRev, activeFarmers, dates, quantities };
  }, [range, collections, dairyConfig.deductions, farmers.length]);

  const maxQty = Math.max(1, ...stats.quantities);

  return (
    <div className="space-y-4">
      {/* Header + Filter Buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">{tr('dairyDashboardTitle')} - {shop?.shop_name || 'My Dairy'}</h1>
          <p className={`text-xs font-semibold ${t.isDark ? 'text-amber-400' : 'text-orange-600'}`}>
            {tr('dairyActiveFarmers')}: {farmers.length} · {tr('dairyCollectionsCount')}: {collections.length}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {['Today', 'This Month', 'This Year', 'Custom'].map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className="px-3.5 py-1.5 rounded-lg text-xs font-bold transition border"
              style={{
                backgroundColor: filter === f ? t.accent : t.isDark ? '#455A64' : '#F1F5F9',
                color: filter === f ? '#FFFFFF' : t.text,
                borderColor: filter === f ? t.accent : t.border,
              }}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      {filter === 'Custom' && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="date"
            value={customStart}
            onChange={(e) => setCustomStart(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border"
            style={inputStyle}
          />
          <span style={{ color: t.textMuted }}>to</span>
          <input
            type="date"
            value={customEnd}
            onChange={(e) => setCustomEnd(e.target.value)}
            className="px-2.5 py-1.5 rounded-lg border"
            style={inputStyle}
          />
        </div>
      )}

      {/* Row 1: 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="rounded-2xl border p-5 text-center shadow-sm" style={cardStyle}>
          <div className="text-3xl mb-1">🥛</div>
          <div className="text-2xl font-extrabold">{stats.totalMilk.toFixed(1)} L</div>
          <div className="text-xs mt-1" style={{ color: t.textMuted }}>
            {tr('dairyTotalMilk')} ({filter})
          </div>
        </div>
        <div className="rounded-2xl border p-5 text-center shadow-sm" style={cardStyle}>
          <div className="text-3xl mb-1">💰</div>
          <div className="text-2xl font-extrabold">{formatINR(stats.totalRev)}</div>
          <div className="text-xs mt-1" style={{ color: t.textMuted }}>
            {tr('dairyRevenue')}
          </div>
        </div>
        <div className="rounded-2xl border p-5 text-center shadow-sm" style={cardStyle}>
          <div className="text-3xl mb-1">👨‍🌾</div>
          <div className="text-2xl font-extrabold">{stats.activeFarmers}</div>
          <div className="text-xs mt-1" style={{ color: t.textMuted }}>
            {tr('dairyActiveFarmersCard')}
          </div>
        </div>
      </div>

      {/* Row 2: Milk Production Trend SVG Line Chart */}
      <div className="rounded-2xl border p-4" style={cardStyle}>
        <div className="text-sm font-bold text-center mb-3">
          {tr('dairyTrendTitle')} ({filter})
        </div>
        {stats.dates.length === 0 ? (
          <div className="py-12 text-center text-xs" style={{ color: t.textMuted }}>
            {tr('dairyNoData')}
          </div>
        ) : (
          <div className="w-full overflow-x-auto">
            <svg viewBox="0 0 700 200" className="w-full h-48 min-w-[400px]">
              {/* Grid lines */}
              {[0.25, 0.5, 0.75, 1].map((g) => (
                <line
                  key={g}
                  x1="40"
                  x2="680"
                  y1={170 - g * 140}
                  y2={170 - g * 140}
                  stroke={t.border}
                  strokeOpacity="0.4"
                  strokeDasharray="4"
                />
              ))}
              {/* Area fill */}
              {stats.dates.length > 1 && (
                <polygon
                  fill="#2ECC71"
                  fillOpacity="0.18"
                  points={[
                    '40,170',
                    ...stats.quantities.map((q, i) => {
                      const x = 40 + (i / Math.max(1, stats.dates.length - 1)) * 640;
                      const y = 170 - (q / maxQty) * 140;
                      return `${x},${y}`;
                    }),
                    '680,170',
                  ].join(' ')}
                />
              )}
              {/* Line */}
              <polyline
                fill="none"
                stroke="#2ECC71"
                strokeWidth="2.5"
                points={stats.quantities
                  .map((q, i) => {
                    const x =
                      stats.dates.length === 1
                        ? 360
                        : 40 + (i / (stats.dates.length - 1)) * 640;
                    const y = 170 - (q / maxQty) * 140;
                    return `${x},${y}`;
                  })
                  .join(' ')}
              />
              {/* Points & labels */}
              {stats.quantities.map((q, i) => {
                const x =
                  stats.dates.length === 1
                    ? 360
                    : 40 + (i / (stats.dates.length - 1)) * 640;
                const y = 170 - (q / maxQty) * 140;
  return (
                  <g key={stats.dates[i]}>
                    <circle cx={x} cy={y} r="5" fill="#219150" stroke="#fff" strokeWidth="1.5" />
                    <text x={x} y={y - 10} textAnchor="middle" fontSize="10" fill={t.text}>
                      {q.toFixed(1)}
                    </text>
                    <text x={x} y={190} textAnchor="middle" fontSize="9" fill={t.textMuted}>
                      {stats.dates[i].slice(5)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        )}
      </div>

      {/* Row 3: Recent Collections Table */}
      <div className="rounded-2xl border overflow-hidden" style={cardStyle}>
        <div className="px-4 py-3 font-bold text-sm border-b" style={{ borderColor: t.border }}>
          {tr('dairyRecentCollections')}
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead style={{ backgroundColor: t.tableHeader }}>
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Farmer</th>
                <th className="py-2.5 px-3">Session</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Fat</th>
                <th className="py-2.5 px-3 text-right">Rate</th>
                <th className="py-2.5 px-3 text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {collections.slice(0, 10).map((r, i) => (
                <tr key={r.id} style={{ backgroundColor: i % 2 === 0 ? t.tableOdd : t.tableEven }}>
                  <td className="py-2 px-3">{r.collection_date}</td>
                  <td className="py-2 px-3 font-semibold">{r.parties?.name || 'Farmer'}</td>
                  <td className="py-2 px-3 capitalize">{r.shift}</td>
                  <td className="py-2 px-3 text-right">{Number(r.qty_litres).toFixed(2)} L</td>
                  <td className="py-2 px-3 text-right">{r.fat ?? '-'}</td>
                  <td className="py-2 px-3 text-right">{Number(r.rate_per_litre).toFixed(2)}</td>
                  <td className="py-2 px-3 text-right font-bold">{formatINR(r.total_amount)}</td>
                </tr>
              ))}
              {collections.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-6 text-center" style={{ color: t.textMuted }}>
                    Abhi koi milk entry nahi hai.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   2. MILK COLLECTION (matches collection.py)
   ============================================================ */
function DairyCollectionView({
  shop,
  farmers,
  collections,
  setCollections,
  dairyConfig,
  updateDairyConfig,
  getFarmerCode,
  requirePinThen,
  setPrintModal,
  serialReading,
  clearSerialReading,
  tr,
  t,
  cardStyle,
  inputStyle,
}) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [dateVal, setDateVal] = useState(todayStr);
  const [session, setSession] = useState(new Date().getHours() < 14 ? 'morning' : 'evening');
  const [code, setCode] = useState('');
  const [farmerId, setFarmerId] = useState('');
  const [qty, setQty] = useState('');
  const [fat, setFat] = useState('');
  const [snf, setSnf] = useState('');
  const [rate, setRate] = useState(String(shop?.settings?.buffalo_rate ?? 60));
  const [rateStatus, setRateStatus] = useState(null);
  const [autoPrint, setAutoPrint] = useState(Boolean(dairyConfig.hardware.auto_print));
  const [filterSession, setFilterSession] = useState('All');
  const [saving, setSaving] = useState(false);
  const [editRow, setEditRow] = useState(null);

  const selectedFarmer = useMemo(
    () => farmers.find((f) => f.id === farmerId) || null,
    [farmers, farmerId]
  );

  const farmerBalance = useMemo(
    () => getFarmerOutstandingBalance(collections, dairyConfig, farmerId),
    [collections, dairyConfig, farmerId]
  );

  // Consume live serial reading if received from Hardware tab
  useEffect(() => {
    if (!serialReading) return;
    const nextQty = serialReading.weight ?? qty;
    const nextFat = serialReading.fat ?? fat;
    const nextSnf = serialReading.snf ?? snf;
    if (serialReading.weight != null) setQty(serialReading.weight);
    if (serialReading.fat != null) setFat(serialReading.fat);
    if (serialReading.snf != null) setSnf(serialReading.snf);
    if (nextFat !== '' && nextSnf !== '' && dairyConfig.rate_rules.length > 0) {
      const calc = calculateRateFromRules(dairyConfig.rate_rules, nextFat, nextSnf);
      if (calc != null) {
        setRate(String(calc));
        setRateStatus('auto');
      }
    }
    clearSerialReading();
  }, [serialReading]);

  const onCodeChange = (val) => {
    setCode(val);
    const trimmed = val.trim();
    if (!trimmed) {
      setFarmerId('');
      return;
    }
    const found = farmers.find((f) => String(getFarmerCode(f.id)) === trimmed);
    setFarmerId(found ? found.id : '');
  };

  const recalcRate = (fVal, sVal) => {
    if (fVal === '' || sVal === '' || dairyConfig.rate_rules.length === 0) {
      setRateStatus(null);
      return;
    }
    const calc = calculateRateFromRules(dairyConfig.rate_rules, fVal, sVal);
    if (calc != null) {
      setRate(String(calc));
      setRateStatus('auto');
    } else {
      setRateStatus('missing');
    }
  };

  const totalAmount = Number(qty || 0) * Number(rate || 0);

  const handleSave = async (e) => {
    e?.preventDefault();
    if (!farmerId) {
      alert('Farmer not found. Sahi Farmer Code dalein ya dropdown se chunein.');
      return;
    }
    if (Number(qty) <= 0) {
      alert('Please enter valid positive quantity.');
      return;
    }
    setSaving(true);
    try {
      const added = await addMilkCollection(shop.id, {
        farmer_id: farmerId,
        collection_date: dateVal,
        shift: session,
        milk_type: 'buffalo',
        qty_litres: qty,
        fat,
        snf,
        rate_per_litre: rate,
      });
      const nextList = [added, ...collections];
      setCollections(nextList);

      if (autoPrint) {
        setPrintModal({
          mode: 'slip',
          data: {
            ...added,
            farmer_name: selectedFarmer?.name || 'Farmer',
            farmer_code: getFarmerCode(farmerId),
            balance: getFarmerOutstandingBalance(nextList, dairyConfig, farmerId),
          },
        });
      }

      setCode('');
      setFarmerId('');
      setQty('');
      setFat('');
      setSnf('');
      setRateStatus(null);
    } catch (err) {
      alert(err.message || 'Save failed.');
    } finally {
      setSaving(false);
    }
  };

  const handlePayClear = () => {
    if (!farmerId) {
      alert('Pehle Farmer Code enter karein.');
      return;
    }
    if (farmerBalance <= 0) {
      alert('No outstanding balance for this farmer.');
      return;
    }
    if (!window.confirm(`Clear ${formatINR(farmerBalance)} for ${selectedFarmer?.name}?`)) return;
    requirePinThen(
      'Locked / Admin Verification',
      `Clear ${formatINR(farmerBalance)} karne ke liye Admin PIN dalein.`,
      async () => {
        await updateDairyConfig({
          balance_payments: [
            {
              id: `pay-${Date.now()}`,
              farmer_id: farmerId,
              amount: farmerBalance,
              payment_date: todayStr,
              payment_mode: 'Cash',
              note: 'Pay & Clear from Collection Page',
            },
            ...dairyConfig.balance_payments,
          ],
        });
        alert(`${formatINR(farmerBalance)} cleared!`);
      }
    );
  };

  const stepDate = (delta) => {
    const d = new Date(`${dateVal}T00:00:00`);
    d.setDate(d.getDate() + delta);
    setDateVal(d.toISOString().slice(0, 10));
  };

  const listRows = useMemo(
    () =>
      collections.filter((c) => {
        if (c.collection_date !== dateVal) return false;
        if (filterSession === 'Morning' && c.shift !== 'morning') return false;
        if (filterSession === 'Evening' && c.shift !== 'evening') return false;
        return true;
      }),
    [collections, dateVal, filterSession]
  );

  return (
    <div className="space-y-4">
      <div className="rounded-xl border p-4 space-y-4" style={cardStyle}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold tracking-wide">{tr('dairyEntryTitle')}</h2>
          <div className="flex flex-wrap gap-3 text-xs">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(dairyConfig.hardware.auto_weight)}
                onChange={(e) =>
                  updateDairyConfig({
                    hardware: { ...dairyConfig.hardware, auto_weight: e.target.checked },
                  })
                }
              />
              {tr('dairyAutoWeight')}
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(dairyConfig.hardware.auto_fat)}
                onChange={(e) =>
                  updateDairyConfig({
                    hardware: { ...dairyConfig.hardware, auto_fat: e.target.checked },
                  })
                }
              />
              {tr('dairyAutoFat')}
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(dairyConfig.hardware.auto_snf)}
                onChange={(e) =>
                  updateDairyConfig({
                    hardware: { ...dairyConfig.hardware, auto_snf: e.target.checked },
                  })
                }
              />
              {tr('dairyAutoSnf')}
            </label>
          </div>
        </div>

        <form onSubmit={handleSave} className="space-y-3">
          {/* Row 1: Date / Session / Code / Name */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 text-sm">
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
                Date (- / +)
              </label>
              <div className="flex gap-1">
                <button
                  type="button"
                  onClick={() => stepDate(-1)}
                  className="px-2 rounded border font-bold"
                  style={inputStyle}
                >
                  −
                </button>
                <input
                  type="date"
                  value={dateVal}
                  onChange={(e) => setDateVal(e.target.value)}
                  className="w-full px-2.5 py-2 rounded border"
                  style={inputStyle}
                />
                <button
                  type="button"
                  onClick={() => stepDate(1)}
                  className="px-2 rounded border font-bold"
                  style={inputStyle}
                >
                  +
                </button>
              </div>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
                Session
              </label>
              <select
                value={session}
                onChange={(e) => setSession(e.target.value)}
                className="w-full px-2.5 py-2 rounded border"
                style={inputStyle}
              >
                <option value="morning">Morning</option>
                <option value="evening">Evening</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
                Code
              </label>
              <input
                type="text"
                value={code}
                onChange={(e) => onCodeChange(e.target.value)}
                placeholder="101"
                className="w-full px-3 py-2 rounded border font-bold"
                style={inputStyle}
              />
            </div>

            <div className="sm:col-span-5">
              <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
                Farmer Name
              </label>
              <select
                value={farmerId}
                onChange={(e) => {
                  const id = e.target.value;
                  setFarmerId(id);
                  setCode(id ? getFarmerCode(id) : '');
                }}
                className="w-full px-3 py-2 rounded border font-bold"
                style={{
                  ...inputStyle,
                  color: farmerId ? t.accent : t.textMuted,
                }}
              >
                <option value="">{code && !farmerId ? 'Farmer Not Found' : '--- Select Farmer ---'}</option>
                {farmers.map((f) => (
                  <option key={f.id} value={f.id}>
                    {getFarmerCode(f.id) ? `${getFarmerCode(f.id)} - ` : ''}
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Row 2: Qty / Fat / SNF / Rate / Total */}
          <div className="grid grid-cols-2 sm:grid-cols-12 gap-3 items-end text-sm">
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
                Qty (L)
              </label>
              <input
                type="number"
                step="0.01"
                required
                readOnly={Boolean(dairyConfig.hardware.auto_weight)}
                value={qty}
                onChange={(e) => setQty(e.target.value)}
                className="w-full px-3 py-2 rounded border"
                style={inputStyle}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
                Fat (%)
              </label>
              <input
                type="number"
                step="0.1"
                readOnly={Boolean(dairyConfig.hardware.auto_fat)}
                value={fat}
                onChange={(e) => {
                  setFat(e.target.value);
                  recalcRate(e.target.value, snf);
                }}
                className="w-full px-3 py-2 rounded border"
                style={inputStyle}
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
                SNF
              </label>
              <input
                type="number"
                step="0.1"
                readOnly={Boolean(dairyConfig.hardware.auto_snf)}
                value={snf}
                onChange={(e) => {
                  setSnf(e.target.value);
                  recalcRate(fat, e.target.value);
                }}
                className="w-full px-3 py-2 rounded border"
                style={inputStyle}
              />
            </div>
            <div className="sm:col-span-3">
              <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
                Rate{' '}
                {rateStatus === 'auto' && <span className="text-emerald-400">(Auto)</span>}
                {rateStatus === 'missing' && <span className="text-red-400">(Rule Not Found)</span>}
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={rate}
                onChange={(e) => {
                  setRateStatus(null);
                  setRate(e.target.value);
                }}
                className="w-full px-3 py-2 rounded border"
                style={inputStyle}
              />
            </div>
            <div className="sm:col-span-3">
              <div className="text-xs font-bold mb-1" style={{ color: t.textMuted }}>
                Total Amount
              </div>
              <div className="text-2xl font-extrabold" style={{ color: t.isDark ? '#FFD700' : '#EA580C' }}>
                {formatINR(totalAmount)}
              </div>
            </div>
          </div>

          {/* Actions Row: Balance + Pay & Clear | Print Rec | CLEAR | SAVE */}
          <div
            className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t"
            style={{ borderColor: t.border }}
          >
            <div className="flex flex-wrap items-center gap-3">
              <span className={`text-sm font-bold ${t.isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                {tr('dairyOutstandingBalance')}: {farmerId ? formatINR(farmerBalance) : '₹ --'}
              </span>
              <button
                type="button"
                onClick={handlePayClear}
                className="px-3.5 py-1.5 rounded-lg text-xs font-bold text-white"
                style={{ backgroundColor: '#E17055' }}
              >
                💰 {tr('dairyPayAndClear')}
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <label className="inline-flex items-center gap-1.5 text-xs mr-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoPrint}
                  onChange={(e) => setAutoPrint(e.target.checked)}
                />
                {tr('dairyPrintRec')}
              </label>
              <button
                type="button"
                onClick={() => {
                  setCode('');
                  setFarmerId('');
                  setQty('');
                  setFat('');
                  setSnf('');
                  setRateStatus(null);
                }}
                className="px-4 py-2 rounded-lg text-xs font-bold text-white"
                style={{ backgroundColor: '#78909C' }}
              >
                {tr('clear')}
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-lg text-xs font-bold text-white disabled:opacity-60"
                style={{ backgroundColor: t.accent }}
              >
                {saving ? tr('saving') : tr('save')}
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* RECENT LIST (exact 12-col table) */}
      <div className="rounded-xl border overflow-hidden" style={cardStyle}>
        <div
          className="px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 border-b"
          style={{ borderColor: t.border }}
        >
          <div className="flex items-center gap-3">
            <span className="text-xs font-bold uppercase tracking-wider" style={{ color: t.textMuted }}>
              {tr('dairyRecentList')} ({listRows.length})
            </span>
            <select
              value={filterSession}
              onChange={(e) => setFilterSession(e.target.value)}
              className="px-2 py-1 rounded border text-xs"
              style={inputStyle}
            >
              <option value="All">All</option>
              <option value="Morning">Morning</option>
              <option value="Evening">Evening</option>
            </select>
          </div>
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                `Collections_${dateVal}.csv`,
                ['Date', 'Code', 'Name', 'Session', 'Qty', 'Fat', 'SNF', 'Rate', 'Total'],
                listRows.map((r) => [
                  r.collection_date,
                  getFarmerCode(r.farmer_id),
                  r.parties?.name || 'Farmer',
                  r.shift,
                  r.qty_litres,
                  r.fat ?? '',
                  r.snf ?? '',
                  r.rate_per_litre,
                  r.total_amount,
                ])
              )
            }
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded text-xs font-bold text-white bg-emerald-600"
          >
            <Download className="h-3.5 w-3.5" /> Excel
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[820px]">
            <thead style={{ backgroundColor: t.tableHeader }}>
              <tr>
                <th className="py-2.5 px-2 text-center">S.N.</th>
                <th className="py-2.5 px-2">Date</th>
                <th className="py-2.5 px-2">Code</th>
                <th className="py-2.5 px-2">Name</th>
                <th className="py-2.5 px-2">Session</th>
                <th className="py-2.5 px-2 text-right">Qty</th>
                <th className="py-2.5 px-2 text-right">Fat</th>
                <th className="py-2.5 px-2 text-right">SNF</th>
                <th className="py-2.5 px-2 text-right">Rate</th>
                <th className="py-2.5 px-2 text-right">Total</th>
                <th className="py-2.5 px-2 text-right">⚖ Balance</th>
                <th className="py-2.5 px-2 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {listRows.map((r, i) => {
                const locked = isCycleLockedForFarmer(dairyConfig, r.farmer_id, r.collection_date);
                const bal = getFarmerOutstandingBalance(collections, dairyConfig, r.farmer_id);
  return (
                  <tr key={r.id} style={{ backgroundColor: i % 2 === 0 ? t.tableOdd : t.tableEven }}>
                    <td className="py-2 px-2 text-center">{i + 1}</td>
                    <td className="py-2 px-2">{r.collection_date}</td>
                    <td className="py-2 px-2">{getFarmerCode(r.farmer_id) || '-'}</td>
                    <td className="py-2 px-2 font-semibold">{r.parties?.name || 'Farmer'}</td>
                    <td className="py-2 px-2 capitalize">
                      {r.shift} {locked && <Lock className="inline h-3 w-3 text-amber-400" />}
                    </td>
                    <td className="py-2 px-2 text-right">{Number(r.qty_litres).toFixed(2)}</td>
                    <td className="py-2 px-2 text-right">{r.fat != null ? Number(r.fat).toFixed(2) : '-'}</td>
                    <td className="py-2 px-2 text-right">{r.snf != null ? Number(r.snf).toFixed(2) : '-'}</td>
                    <td className="py-2 px-2 text-right">{Number(r.rate_per_litre).toFixed(2)}</td>
                    <td className="py-2 px-2 text-right font-bold">{Number(r.total_amount).toFixed(2)}</td>
                    <td className={`py-2 px-2 text-right font-semibold ${t.isDark ? 'text-emerald-400' : 'text-emerald-700'}`}>
                      ₹ {bal.toFixed(2)}
                    </td>
                    <td className="py-2 px-2 text-right whitespace-nowrap space-x-1">
                      <button
                        type="button"
                        onClick={() =>
                          setPrintModal({
                            mode: 'slip',
                            data: {
                              ...r,
                              farmer_name: r.parties?.name || 'Farmer',
                              farmer_code: getFarmerCode(r.farmer_id),
                              balance: bal,
                            },
                          })
                        }
                        className="p-1 rounded hover:bg-black/20"
                        title="Print"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          locked
                            ? requirePinThen(
                                'Locked Cycle Entry',
                                'Is entry ko edit karne ke liye Admin PIN dalein.',
                                () => setEditRow({ ...r })
                              )
                            : setEditRow({ ...r })
                        }
                        className="p-1 rounded hover:bg-black/20"
                        title="Edit"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          if (!window.confirm(`Delete entry for ${r.parties?.name || 'Farmer'}?`)) return;
                          await deleteMilkCollection(shop.id, r.id);
                          setCollections((prev) => prev.filter((x) => x.id !== r.id));
                        }}
                        className="p-1 rounded text-red-400 hover:bg-black/20"
                        title="Delete"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {listRows.length === 0 && (
                <tr>
                  <td colSpan={12} className="py-8 text-center" style={{ color: t.textMuted }}>
                    Is date par koi collection entry nahi hai.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Dialog */}
      {editRow && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="rounded-2xl w-full max-w-sm p-5 space-y-3 border shadow-2xl" style={cardStyle}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-sm">Edit Collection Entry</h3>
              <button onClick={() => setEditRow(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                const updated = await updateMilkCollection(shop.id, editRow.id, editRow);
                setCollections((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                setEditRow(null);
              }}
              className="grid grid-cols-2 gap-2.5 text-sm"
            >
              <input
                type="number"
                step="0.01"
                required
                placeholder="Qty"
                value={editRow.qty_litres}
                onChange={(e) => setEditRow({ ...editRow, qty_litres: e.target.value })}
                className="px-3 py-2 rounded border"
                style={inputStyle}
              />
              <input
                type="number"
                step="0.01"
                required
                placeholder="Rate"
                value={editRow.rate_per_litre}
                onChange={(e) => setEditRow({ ...editRow, rate_per_litre: e.target.value })}
                className="px-3 py-2 rounded border"
                style={inputStyle}
              />
              <input
                type="number"
                step="0.1"
                placeholder="Fat"
                value={editRow.fat ?? ''}
                onChange={(e) => setEditRow({ ...editRow, fat: e.target.value })}
                className="px-3 py-2 rounded border"
                style={inputStyle}
              />
              <input
                type="number"
                step="0.1"
                placeholder="SNF"
                value={editRow.snf ?? ''}
                onChange={(e) => setEditRow({ ...editRow, snf: e.target.value })}
                className="px-3 py-2 rounded border"
                style={inputStyle}
              />
              <div className="col-span-2 text-right font-bold" style={{ color: t.isDark ? '#FFD700' : '#EA580C' }}>
                Total: {formatINR(Number(editRow.qty_litres || 0) * Number(editRow.rate_per_litre || 0))}
              </div>
              <button
                type="submit"
                className="col-span-2 py-2.5 rounded-lg font-bold text-white"
                style={{ backgroundColor: t.accent }}
              >
                Save Changes
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   3. RATE LIST (matches snf_rates.py)
   ============================================================ */
function DairyRateListView({ rules, onSaveRules, t, cardStyle, inputStyle }) {
  const [form, setForm] = useState({
    snf_value: '8.5',
    base_rate: '',
    per_fat: '',
    start_fat: '3.5',
    end_fat: '10.0',
  });
  const [testFat, setTestFat] = useState('4.5');
  const [testSnf, setTestSnf] = useState('8.5');
  const testResult = calculateRateFromRules(rules, testFat, testSnf);

  const handleSave = async (e) => {
    e.preventDefault();
    const row = {
      id: `rule-${Date.now()}`,
      snf_value: Number(form.snf_value),
      base_rate: Number(form.base_rate),
      per_fat: Number(form.per_fat),
      start_fat: Number(form.start_fat),
      end_fat: Number(form.end_fat),
    };
    const filtered = rules.filter(
      (r) =>
        !(
          Math.abs(r.snf_value - row.snf_value) < 0.001 &&
          Math.abs(r.start_fat - row.start_fat) < 0.001 &&
          Math.abs(r.end_fat - row.end_fat) < 0.001
        )
    );
    await onSaveRules([...filtered, row].sort((a, b) => a.snf_value - b.snf_value));
    setForm((p) => ({ ...p, base_rate: '', per_fat: '' }));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border p-5 space-y-4" style={cardStyle}>
        <div>
          <h2 className="text-lg font-bold">DYNAMIC RATE RULES</h2>
          <p className="text-xs italic" style={{ color: t.textMuted }}>
            Formula: Rate = Base Rate + ((Fat - Start Fat) × 10 × Per Fat Incr)
          </p>
        </div>

        <form onSubmit={handleSave} className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end text-xs">
          {[
            ['snf_value', 'SNF Base', '8.5'],
            ['base_rate', 'Base Rate', '40'],
            ['per_fat', 'Per Fat Incr', '0.5'],
            ['start_fat', 'Start Fat', '3.5'],
            ['end_fat', 'End Fat', '10.0'],
          ].map(([key, label, ph]) => (
            <div key={key}>
              <label className="block font-bold mb-1" style={{ color: t.textMuted }}>
                {label}
              </label>
              <input
                type="number"
                step="0.01"
                required
                value={form[key]}
                onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                placeholder={ph}
                className="w-full px-3 py-2 rounded border text-sm"
                style={inputStyle}
              />
            </div>
          ))}
          <button
            type="submit"
            className="py-2.5 px-4 rounded-lg font-bold text-white text-sm"
            style={{ backgroundColor: t.accent }}
          >
            Save Rule
          </button>
        </form>

        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t text-xs"
          style={{ borderColor: t.border }}
        >
          <div className="flex items-center gap-2">
            <span className="font-bold">Test Rate:</span>
            <span>Fat</span>
            <input
              type="number"
              step="0.1"
              value={testFat}
              onChange={(e) => setTestFat(e.target.value)}
              className="w-16 px-2 py-1 rounded border"
              style={inputStyle}
            />
            <span>SNF</span>
            <input
              type="number"
              step="0.1"
              value={testSnf}
              onChange={(e) => setTestSnf(e.target.value)}
              className="w-16 px-2 py-1 rounded border"
              style={inputStyle}
            />
          </div>
          <span className="font-bold text-sm" style={{ color: testResult != null ? '#2ECC71' : '#E74C3C' }}>
            {testResult != null ? `Rate: ${formatINR(testResult)} / L` : 'Rule Not Found'}
          </span>
        </div>
      </div>

      <div className="rounded-xl border overflow-hidden" style={cardStyle}>
        <table className="w-full text-left text-xs">
          <thead style={{ backgroundColor: t.tableHeader }}>
            <tr>
              <th className="py-2.5 px-4">SNF</th>
              <th className="py-2.5 px-4 text-right">Base Rate</th>
              <th className="py-2.5 px-4 text-right">Per Fat</th>
              <th className="py-2.5 px-4 text-center">Start Fat</th>
              <th className="py-2.5 px-4 text-center">End Fat</th>
              <th className="py-2.5 px-4 text-right">Delete</th>
            </tr>
          </thead>
          <tbody>
            {rules.map((r, i) => (
              <tr key={r.id} style={{ backgroundColor: i % 2 === 0 ? t.tableOdd : t.tableEven }}>
                <td className="py-2 px-4 font-bold">{r.snf_value}</td>
                <td className="py-2 px-4 text-right">{formatINR(r.base_rate)}</td>
                <td className="py-2 px-4 text-right">{Number(r.per_fat).toFixed(2)}</td>
                <td className="py-2 px-4 text-center">{r.start_fat}</td>
                <td className="py-2 px-4 text-center">{r.end_fat}</td>
                <td className="py-2 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => onSaveRules(rules.filter((x) => x.id !== r.id))}
                    className="p-1 text-red-400 hover:bg-black/20 rounded"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </td>
              </tr>
            ))}
            {rules.length === 0 && (
              <tr>
                <td colSpan={6} className="py-8 text-center" style={{ color: t.textMuted }}>
                  No rate rules saved yet.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ============================================================
   4. FARMERS LIST (matches farmers.py)
   ============================================================ */
function DairyFarmersView({
  shop,
  farmers,
  setFarmers,
  dairyConfig,
  updateDairyConfig,
  getFarmerCode,
  t,
  cardStyle,
  inputStyle,
}) {
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null); // null | { editing?: farmer }
  const [form, setForm] = useState({ code: '', name: '', phone: '', address: '' });

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return farmers;
    return farmers.filter(
      (f) =>
        f.name?.toLowerCase().includes(q) ||
        String(getFarmerCode(f.id)).toLowerCase().includes(q) ||
        f.phone?.includes(q)
    );
  }, [farmers, search, getFarmerCode]);

  const openAdd = () => {
    setForm({ code: '', name: '', phone: '', address: '' });
    setModal({});
  };

  const openEdit = (f) => {
    setForm({
      code: getFarmerCode(f.id),
      name: f.name || '',
      phone: f.phone || '',
      address: f.address || '',
    });
    setModal({ editing: f });
  };

  const handleSave = async (e) => {
    e.preventDefault();
    const editing = modal?.editing;
    const saved = await saveParty(
      shop.id,
      {
        name: form.name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        party_type: 'farmer',
        current_balance: editing?.current_balance || 0,
      },
      editing?.id || null
    );
    if (editing) {
      setFarmers((prev) => prev.map((f) => (f.id === saved.id ? saved : f)));
    } else {
      setFarmers((prev) => [...prev, saved].sort((a, b) => a.name.localeCompare(b.name)));
    }
    if (form.code.trim()) {
      await updateDairyConfig({
        farmer_codes: { ...dairyConfig.farmer_codes, [saved.id]: form.code.trim() },
      });
    }
    setModal(null);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3" style={cardStyle}>
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold">Farmer Management</h2>
          <span className="px-3 py-0.5 rounded-full text-xs font-bold text-white bg-emerald-500">
            Total: {farmers.length}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="relative">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-60" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search Name or Code..."
              className="pl-8 pr-3 py-1.5 rounded-lg border text-xs"
              style={inputStyle}
            />
          </div>
          <button
            type="button"
            onClick={() =>
              exportRowsToCsv(
                `Farmers_List_${new Date().toISOString().slice(0, 10)}.csv`,
                ['Code', 'Name', 'Phone', 'Address'],
                farmers.map((f) => [getFarmerCode(f.id), f.name, f.phone || '', f.address || ''])
              )
            }
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600"
          >
            Export Excel
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold text-white"
            style={{ backgroundColor: t.accent }}
          >
            <Plus className="h-3.5 w-3.5" /> Add New Farmer
          </button>
        </div>
      </div>

      <div className="rounded-xl border overflow-hidden" style={cardStyle}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[600px]">
            <thead style={{ backgroundColor: t.tableHeader }}>
              <tr>
                <th className="py-2.5 px-3 text-center">S.N.</th>
                <th className="py-2.5 px-3">Code</th>
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Phone</th>
                <th className="py-2.5 px-3">Address</th>
                <th className="py-2.5 px-3 text-right">Edit</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((f, i) => (
                <tr key={f.id} style={{ backgroundColor: i % 2 === 0 ? t.tableOdd : t.tableEven }}>
                  <td className="py-2 px-3 text-center">{i + 1}</td>
                  <td className="py-2 px-3 font-bold">{getFarmerCode(f.id) || '-'}</td>
                  <td className="py-2 px-3 font-semibold">{f.name}</td>
                  <td className="py-2 px-3">{f.phone || '-'}</td>
                  <td className="py-2 px-3">{f.address || '-'}</td>
                  <td className="py-2 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => openEdit(f)}
                      className="p-1 rounded hover:bg-black/20"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center" style={{ color: t.textMuted }}>
                    No farmers found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="rounded-2xl w-full max-w-sm p-5 space-y-3 border shadow-2xl" style={cardStyle}>
            <div className="flex items-center justify-between">
              <h3 className="font-bold">{modal.editing ? 'Edit Farmer' : 'Add New Farmer'}</h3>
              <button onClick={() => setModal(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="space-y-3 text-sm">
              {[
                ['code', 'Farmer Code (e.g. 101)', false],
                ['name', 'Full Name *', true],
                ['phone', 'Phone Number', false],
                ['address', 'Address', false],
              ].map(([key, ph, req]) => (
                <input
                  key={key}
                  type="text"
                  required={req}
                  placeholder={ph}
                  value={form[key]}
                  onChange={(e) => setForm({ ...form, [key]: e.target.value })}
                  className="w-full px-3 py-2 rounded border"
                  style={inputStyle}
                />
              ))}
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg font-bold text-white"
                style={{ backgroundColor: t.accent }}
              >
                Save Farmer
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ============================================================
   5. SALES (matches sales.py)
   ============================================================ */
function DairySalesView({
  farmers,
  dairyConfig,
  updateDairyConfig,
  getFarmerCode,
  setPrintModal,
  t,
  cardStyle,
  inputStyle,
}) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [dateVal, setDateVal] = useState(todayStr);
  const [code, setCode] = useState('');
  const [farmerId, setFarmerId] = useState('');
  const [name, setName] = useState('');
  const [product, setProduct] = useState('Milk');
  const [qty, setQty] = useState('1');
  const [rate, setRate] = useState('');
  const [discount, setDiscount] = useState('0');

  const netTotal = Math.max(0, Number(qty || 0) * Number(rate || 0) - Number(discount || 0));

  const saveSale = async (shouldPrint) => {
    if (!rate || Number(qty) <= 0) {
      alert('Qty and Rate required.');
      return;
    }
    const row = {
      id: `sale-${Date.now()}`,
      farmer_id: farmerId || null,
      farmer_code: code.trim(),
      farmer_name: name.trim() || 'Guest',
      date: dateVal,
      item_name: product,
      qty: Number(qty),
      rate: Number(rate),
      discount: Number(discount || 0),
      amount: Number(netTotal.toFixed(2)),
    };
    await updateDairyConfig({ deductions: [row, ...dairyConfig.deductions] });
    if (shouldPrint) {
      setPrintModal({ mode: 'sale', data: row });
    }
    setQty('1');
    setDiscount('0');
  };

  return (
    <div className="space-y-4">
      <div className="rounded-xl border p-5 space-y-4" style={cardStyle}>
        <h2 className="text-lg font-bold">RECORD NEW SALE</h2>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-sm">
          <div>
            <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
              Date
            </label>
            <input
              type="date"
              value={dateVal}
              onChange={(e) => setDateVal(e.target.value)}
              className="w-full px-3 py-2 rounded border"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
              Customer / Farmer Code
            </label>
            <input
              type="text"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                const found = farmers.find((f) => String(getFarmerCode(f.id)) === e.target.value.trim());
                if (found) {
                  setFarmerId(found.id);
                  setName(found.name);
                } else {
                  setFarmerId('');
                }
              }}
              placeholder="101"
              className="w-full px-3 py-2 rounded border"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
              Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Customer / Farmer Name"
              className="w-full px-3 py-2 rounded border"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
              Product
            </label>
            <select
              value={product}
              onChange={(e) => setProduct(e.target.value)}
              className="w-full px-3 py-2 rounded border"
              style={inputStyle}
            >
              {['Milk', 'Advance', 'Feed Sell', 'Ghee', 'Paneer', 'Other'].map((p) => (
                <option key={p} value={p}>{p}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
              Rate (₹)
            </label>
            <input
              type="number"
              step="0.01"
              value={rate}
              onChange={(e) => setRate(e.target.value)}
              className="w-full px-3 py-2 rounded border"
              style={inputStyle}
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1" style={{ color: t.textMuted }}>
              Qty
            </label>
            <input
              type="number"
              step="0.1"
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="w-full px-3 py-2 rounded border"
              style={inputStyle}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: t.border }}>
          <div className="flex flex-wrap items-center gap-4 text-sm">
            <label className="flex items-center gap-2">
              <span className="text-xs font-bold" style={{ color: t.textMuted }}>Discount (₹):</span>
              <input
                type="number"
                step="0.01"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-24 px-2 py-1 rounded border"
                style={inputStyle}
              />
            </label>
            <span className="text-xs font-bold" style={{ color: t.textMuted }}>Net Total:</span>
            <span className="text-2xl font-extrabold" style={{ color: t.isDark ? '#FFD700' : '#EA580C' }}>
              {formatINR(netTotal)}
            </span>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => saveSale(true)}
              className="px-4 py-2 rounded-lg text-xs font-bold text-white"
              style={{ backgroundColor: '#78909C' }}
            >
              Print Bill
            </button>
            <button
              type="button"
              onClick={() => saveSale(false)}
              className="px-5 py-2 rounded-lg text-xs font-bold text-white bg-emerald-500"
            >
              Save Sale
            </button>
          </div>
        </div>
      </div>

      <div className="rounded-xl border overflow-hidden" style={cardStyle}>
        <div className="px-4 py-3 font-bold text-sm border-b" style={{ borderColor: t.border }}>
          RECENT SALES ({dairyConfig.deductions.length})
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs min-w-[650px]">
            <thead style={{ backgroundColor: t.tableHeader }}>
              <tr>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Code</th>
                <th className="py-2.5 px-3">Name</th>
                <th className="py-2.5 px-3">Product</th>
                <th className="py-2.5 px-3 text-right">Qty</th>
                <th className="py-2.5 px-3 text-right">Rate</th>
                <th className="py-2.5 px-3 text-right">Disc</th>
                <th className="py-2.5 px-3 text-right">Total</th>
                <th className="py-2.5 px-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {dairyConfig.deductions.map((s, i) => (
                <tr key={s.id} style={{ backgroundColor: i % 2 === 0 ? t.tableOdd : t.tableEven }}>
                  <td className="py-2 px-3">{s.date}</td>
                  <td className="py-2 px-3">{s.farmer_code || '-'}</td>
                  <td className="py-2 px-3 font-semibold">{s.farmer_name}</td>
                  <td className="py-2 px-3">{s.item_name}</td>
                  <td className="py-2 px-3 text-right">{s.qty}</td>
                  <td className="py-2 px-3 text-right">{Number(s.rate).toFixed(2)}</td>
                  <td className="py-2 px-3 text-right">{Number(s.discount || 0).toFixed(2)}</td>
                  <td className="py-2 px-3 text-right font-bold">{formatINR(s.amount)}</td>
                  <td className="py-2 px-3 text-right space-x-1">
                    <button
                      type="button"
                      onClick={() => setPrintModal({ mode: 'sale', data: s })}
                      className="p-1 rounded hover:bg-black/20"
                    >
                      <Printer className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        updateDairyConfig({
                          deductions: dairyConfig.deductions.filter((x) => x.id !== s.id),
                        })
                      }
                      className="p-1 rounded text-red-400 hover:bg-black/20"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/* ============================================================
   6. REPORTS (matches reports.py — 4 tabs)
   ============================================================ */
function DairyReportsView({
  shop,
  farmers,
  collections,
  dairyConfig,
  updateDairyConfig,
  getFarmerCode,
  setPrintModal,
  t,
  cardStyle,
  inputStyle,
}) {
  const todayStr = new Date().toISOString().slice(0, 10);
  const [tab, setTab] = useState('daily'); // daily | monthly | sales | bill
  const [dailyDate, setDailyDate] = useState(todayStr);
  const [month, setMonth] = useState(todayStr.slice(0, 7));
  const [period, setPeriod] = useState('Full Month');
  const [salesSearch, setSalesSearch] = useState('');
  const [billFarmerId, setBillFarmerId] = useState(farmers[0]?.id || '');
  const [billStart, setBillStart] = useState(`${todayStr.slice(0, 7)}-01`);
  const [billEnd, setBillEnd] = useState(todayStr);

  const dailyRows = useMemo(
    () => collections.filter((c) => c.collection_date === dailyDate),
    [collections, dailyDate]
  );

  const monthlyRows = useMemo(() => {
    const map = {};
    for (const c of collections) {
      if (!c.collection_date?.startsWith(month)) continue;
      const day = Number(c.collection_date.slice(8, 10));
      if (period === '1-10' && (day < 1 || day > 10)) continue;
      if (period === '11-20' && (day < 11 || day > 20)) continue;
      if (period === '21-End' && day < 21) continue;
      if (!map[c.farmer_id]) {
        map[c.farmer_id] = {
          farmer_id: c.farmer_id,
          code: getFarmerCode(c.farmer_id),
          name: c.parties?.name || 'Farmer',
          days: new Set(),
          qty: 0,
          fatSum: 0,
          fatN: 0,
          amt: 0,
        };
      }
      map[c.farmer_id].days.add(c.collection_date);
      map[c.farmer_id].qty += Number(c.qty_litres || 0);
      map[c.farmer_id].amt += Number(c.total_amount || 0);
      if (c.fat != null) {
        map[c.farmer_id].fatSum += Number(c.fat);
        map[c.farmer_id].fatN += 1;
      }
    }
    return Object.values(map);
  }, [collections, month, period, getFarmerCode]);

  const billData = useMemo(() => {
    if (!billFarmerId) return null;
    const farmer = farmers.find((f) => f.id === billFarmerId);
    const rows = collections
      .filter((c) => c.farmer_id === billFarmerId && c.collection_date >= billStart && c.collection_date <= billEnd)
      .sort((a, b) => a.collection_date.localeCompare(b.collection_date));
    const merged = {};
    let totalQty = 0, fatSum = 0, fatN = 0, snfSum = 0, snfN = 0, billAmt = 0;
    for (const r of rows) {
      if (!merged[r.collection_date]) merged[r.collection_date] = { date: r.collection_date, morning: null, evening: null };
      if (r.shift === 'morning') merged[r.collection_date].morning = r;
      else merged[r.collection_date].evening = r;
      totalQty += Number(r.qty_litres || 0);
      billAmt += Number(r.total_amount || 0);
      if (r.fat != null) { fatSum += Number(r.fat); fatN += 1; }
      if (r.snf != null) { snfSum += Number(r.snf); snfN += 1; }
    }
    const deductions = dairyConfig.deductions.filter(
      (d) => d.farmer_id === billFarmerId && d.date >= billStart && d.date <= billEnd
    );
    const payments = dairyConfig.balance_payments.filter(
      (p) => p.farmer_id === billFarmerId && p.payment_date >= billStart && p.payment_date <= billEnd
    );
    const totalDeductions = deductions.reduce((s, d) => s + Number(d.amount || 0), 0);
    const paidInRange = payments.reduce((s, p) => s + Number(p.amount || 0), 0);
    return {
      farmerName: farmer?.name || 'Farmer',
      farmerPhone: farmer?.phone || '',
      farmerCode: getFarmerCode(billFarmerId),
      startDate: billStart,
      endDate: billEnd,
      mergedRows: Object.values(merged),
      deductions,
      payments,
      totals: {
        totalQty,
        avgFat: fatN > 0 ? fatSum / fatN : 0,
        avgSnf: snfN > 0 ? snfSum / snfN : 0,
        avgRate: totalQty > 0 ? billAmt / totalQty : 0,
        billAmt,
        paidInRange,
        totalDeductions,
        netPayable: billAmt - paidInRange - totalDeductions,
      },
    };
  }, [billFarmerId, billStart, billEnd, collections, farmers, dairyConfig, getFarmerCode]);

  const filteredSales = useMemo(() => {
    const q = salesSearch.trim().toLowerCase();
    if (!q) return dairyConfig.deductions;
    return dairyConfig.deductions.filter(
      (s) => String(s.farmer_code).toLowerCase().includes(q) || s.farmer_name?.toLowerCase().includes(q)
    );
  }, [dairyConfig.deductions, salesSearch]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-1.5 rounded-xl p-1 w-fit" style={{ backgroundColor: t.sidebar }}>
        {[
          ['daily', 'Daily Milk Report'],
          ['monthly', 'Monthly Report'],
          ['sales', 'Sales Report'],
          ['bill', 'Generate Bill'],
        ].map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className="px-4 py-2 rounded-lg text-xs font-bold transition"
            style={{
              backgroundColor: tab === k ? t.accent : 'transparent',
              color: tab === k ? '#FFFFFF' : t.textMuted,
            }}
          >
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'daily' && (
        <div className="space-y-3">
          <div className="rounded-xl border p-4 flex flex-wrap items-center gap-3 text-xs" style={cardStyle}>
            <input type="date" value={dailyDate} onChange={(e) => setDailyDate(e.target.value)} className="px-3 py-2 rounded border" style={inputStyle} />
            <span className="font-bold">
              Qty: {dailyRows.reduce((s, r) => s + Number(r.qty_litres || 0), 0).toFixed(2)} L · Amt:{' '}
              {formatINR(dailyRows.reduce((s, r) => s + Number(r.total_amount || 0), 0))}
            </span>
            <button
              type="button"
              onClick={() =>
                exportRowsToCsv(
                  `Daily_Report_${dailyDate}.csv`,
                  ['Code', 'Name', 'Session', 'Qty', 'Fat', 'SNF', 'Rate', 'Total'],
                  dailyRows.map((r) => [getFarmerCode(r.farmer_id), r.parties?.name || '', r.shift, r.qty_litres, r.fat ?? '', r.snf ?? '', r.rate_per_litre, r.total_amount])
                )
              }
              className="ml-auto px-3 py-2 rounded-lg font-bold text-white bg-emerald-600"
            >
              Export Excel
            </button>
          </div>
          <div className="rounded-xl border overflow-x-auto" style={cardStyle}>
            <table className="w-full text-left text-xs">
              <thead style={{ backgroundColor: t.tableHeader }}>
                <tr>
                  <th className="py-2 px-3">Code</th><th className="py-2 px-3">Name</th><th className="py-2 px-3">Session</th>
                  <th className="py-2 px-3 text-right">Qty</th><th className="py-2 px-3 text-right">Fat</th>
                  <th className="py-2 px-3 text-right">SNF</th><th className="py-2 px-3 text-right">Rate</th><th className="py-2 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {dailyRows.map((r, i) => (
                  <tr key={r.id} style={{ backgroundColor: i % 2 === 0 ? t.tableOdd : t.tableEven }}>
                    <td className="py-2 px-3">{getFarmerCode(r.farmer_id) || '-'}</td>
                    <td className="py-2 px-3 font-semibold">{r.parties?.name || 'Farmer'}</td>
                    <td className="py-2 px-3 capitalize">{r.shift}</td>
                    <td className="py-2 px-3 text-right">{Number(r.qty_litres).toFixed(2)}</td>
                    <td className="py-2 px-3 text-right">{r.fat ?? '-'}</td>
                    <td className="py-2 px-3 text-right">{r.snf ?? '-'}</td>
                    <td className="py-2 px-3 text-right">{Number(r.rate_per_litre).toFixed(2)}</td>
                    <td className="py-2 px-3 text-right font-bold">{formatINR(r.total_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'monthly' && (
        <div className="space-y-3">
          <div className="rounded-xl border p-4 flex flex-wrap items-center gap-3 text-xs" style={cardStyle}>
            <input type="month" value={month} onChange={(e) => setMonth(e.target.value)} className="px-3 py-2 rounded border" style={inputStyle} />
            <select value={period} onChange={(e) => setPeriod(e.target.value)} className="px-3 py-2 rounded border" style={inputStyle}>
              {['Full Month', '1-10', '11-20', '21-End'].map((p) => <option key={p}>{p}</option>)}
            </select>
            {period !== 'Full Month' && (
              <button
                type="button"
                onClick={async () => {
                  const sample = period === '1-10' ? '05' : period === '11-20' ? '15' : '25';
                  const { start, end } = getCycleDates(`${month}-${sample}`);
                  const nextLocked = { ...dairyConfig.locked_cycles };
                  monthlyRows.forEach((r) => {
                    nextLocked[`${r.farmer_id}_${start}`] = { cycle_start: start, cycle_end: end, total_amount: r.amt };
                  });
                  await updateDairyConfig({ locked_cycles: nextLocked });
                  alert(`Locked cycle ${start} to ${end}!`);
                }}
                className="px-3 py-2 rounded-lg font-bold text-white bg-amber-600 inline-flex items-center gap-1"
              >
                <Lock className="h-3.5 w-3.5" /> Lock Cycle
              </button>
            )}
          </div>
          <div className="rounded-xl border overflow-x-auto" style={cardStyle}>
            <table className="w-full text-left text-xs">
              <thead style={{ backgroundColor: t.tableHeader }}>
                <tr>
                  <th className="py-2 px-3">Code</th><th className="py-2 px-3">Name</th><th className="py-2 px-3 text-center">Days</th>
                  <th className="py-2 px-3 text-right">Total Qty</th><th className="py-2 px-3 text-right">Avg Fat</th>
                  <th className="py-2 px-3 text-right">Avg Rate</th><th className="py-2 px-3 text-right">Total Amount</th>
                </tr>
              </thead>
              <tbody>
                {monthlyRows.map((r, i) => (
                  <tr key={r.farmer_id} style={{ backgroundColor: i % 2 === 0 ? t.tableOdd : t.tableEven }}>
                    <td className="py-2 px-3">{r.code || '-'}</td>
                    <td className="py-2 px-3 font-semibold">{r.name}</td>
                    <td className="py-2 px-3 text-center">{r.days.size}</td>
                    <td className="py-2 px-3 text-right">{r.qty.toFixed(2)} L</td>
                    <td className="py-2 px-3 text-right">{r.fatN > 0 ? (r.fatSum / r.fatN).toFixed(2) : '-'}</td>
                    <td className="py-2 px-3 text-right">{r.qty > 0 ? (r.amt / r.qty).toFixed(2) : '0.00'}</td>
                    <td className="py-2 px-3 text-right font-bold">{formatINR(r.amt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'sales' && (
        <div className="space-y-3">
          <div className="rounded-xl border p-4 flex flex-wrap items-center gap-3 text-xs" style={cardStyle}>
            <input
              type="text"
              value={salesSearch}
              onChange={(e) => setSalesSearch(e.target.value)}
              placeholder="Search Customer Code / Name"
              className="px-3 py-2 rounded border"
              style={inputStyle}
            />
            <span className="font-bold">
              Total Sales: {formatINR(filteredSales.reduce((s, x) => s + Number(x.amount || 0), 0))}
            </span>
          </div>
          <div className="rounded-xl border overflow-x-auto" style={cardStyle}>
            <table className="w-full text-left text-xs">
              <thead style={{ backgroundColor: t.tableHeader }}>
                <tr>
                  <th className="py-2 px-3">Date</th><th className="py-2 px-3">Code</th><th className="py-2 px-3">Name</th>
                  <th className="py-2 px-3">Product</th><th className="py-2 px-3 text-right">Qty</th><th className="py-2 px-3 text-right">Total</th>
                </tr>
              </thead>
              <tbody>
                {filteredSales.map((s, i) => (
                  <tr key={s.id} style={{ backgroundColor: i % 2 === 0 ? t.tableOdd : t.tableEven }}>
                    <td className="py-2 px-3">{s.date}</td><td className="py-2 px-3">{s.farmer_code || '-'}</td>
                    <td className="py-2 px-3 font-semibold">{s.farmer_name}</td><td className="py-2 px-3">{s.item_name}</td>
                    <td className="py-2 px-3 text-right">{s.qty}</td><td className="py-2 px-3 text-right font-bold">{formatINR(s.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'bill' && (
        <div className="space-y-4">
          <div className="rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end text-xs" style={cardStyle}>
            <div>
              <label className="block font-bold mb-1" style={{ color: t.textMuted }}>Select Farmer</label>
              <select value={billFarmerId} onChange={(e) => setBillFarmerId(e.target.value)} className="w-full px-3 py-2 rounded border" style={inputStyle}>
                <option value="">-- Select Farmer --</option>
                {farmers.map((f) => (
                  <option key={f.id} value={f.id}>
                    {getFarmerCode(f.id) ? `${getFarmerCode(f.id)} - ` : ''}{f.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block font-bold mb-1" style={{ color: t.textMuted }}>From Date</label>
              <input type="date" value={billStart} onChange={(e) => setBillStart(e.target.value)} className="w-full px-3 py-2 rounded border" style={inputStyle} />
            </div>
            <div>
              <label className="block font-bold mb-1" style={{ color: t.textMuted }}>To Date</label>
              <input type="date" value={billEnd} onChange={(e) => setBillEnd(e.target.value)} className="w-full px-3 py-2 rounded border" style={inputStyle} />
            </div>
            <button
              type="button"
              disabled={!billData || billData.mergedRows.length === 0}
              onClick={() => setPrintModal({ mode: 'passbook', data: billData })}
              className="py-2 px-4 rounded-lg font-bold text-white bg-red-600 disabled:opacity-50"
            >
              Save PDF / Print Bill
            </button>
          </div>

          {billData && (
            <div className="rounded-xl border p-4 space-y-3" style={cardStyle}>
              <pre className="bg-slate-50 text-slate-900 border rounded-lg p-4 text-xs font-mono overflow-x-auto leading-relaxed">
{`${(shop?.shop_name || 'DAIRY NAME').toUpperCase()}
${'-'.repeat(48)}
Farmer : ${billData.farmerName} (Code: ${billData.farmerCode || '-'})
Period : ${billData.startDate} to ${billData.endDate}
${'-'.repeat(48)}
Total Qty          : ${billData.totals.totalQty.toFixed(2)} L
Avg Fat / Avg SNF  : ${billData.totals.avgFat.toFixed(2)}% / ${billData.totals.avgSnf.toFixed(2)}%
Avg Rate           : ₹ ${billData.totals.avgRate.toFixed(2)}
Total Milk Amt     : ${formatINR(billData.totals.billAmt)}
Received in Period : ${formatINR(billData.totals.paidInRange)}
Total Deductions   : ${formatINR(billData.totals.totalDeductions)}
${'-'.repeat(48)}
NET PAYABLE        : ${formatINR(billData.totals.netPayable)}`}
              </pre>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => {
                    const msg = encodeURIComponent(
                      `*${shop?.shop_name || 'Dairy'} - Passbook Bill*\nFarmer: ${billData.farmerName}\n${billData.startDate} to ${billData.endDate}\nMilk: ${billData.totals.totalQty.toFixed(2)} L\nMilk Amt: ${formatINR(billData.totals.billAmt)}\nDeductions: ${formatINR(billData.totals.totalDeductions)}\n*Net Payable: ${formatINR(billData.totals.netPayable)}*`
                    );
                    const phone = billData.farmerPhone?.replace(/\D/g, '');
                    window.open(phone ? `https://wa.me/91${phone.slice(-10)}?text=${msg}` : `https://wa.me/?text=${msg}`, '_blank');
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-emerald-600"
                >
                  <MessageCircle className="h-3.5 w-3.5" /> WhatsApp Bill
                </button>
                <button
                  type="button"
                  onClick={() =>
                    exportRowsToCsv(
                      `Bill_${billData.farmerName}_${billData.startDate}.csv`,
                      ['Date', 'M Qty', 'M Fat', 'M SNF', 'M Amt', 'E Qty', 'E Fat', 'E SNF', 'E Amt'],
                      billData.mergedRows.map((r) => [r.date, r.morning?.qty_litres ?? '', r.morning?.fat ?? '', r.morning?.snf ?? '', r.morning?.total_amount ?? '', r.evening?.qty_litres ?? '', r.evening?.fat ?? '', r.evening?.snf ?? '', r.evening?.total_amount ?? ''])
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold text-white bg-slate-600"
                >
                  <Download className="h-3.5 w-3.5" /> Export Excel
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/* ============================================================
   7. SETTINGS (matches settings.py)
   ============================================================ */
function DairySettingsView({
  shop,
  dairyConfig,
  themeName,
  lang,
  setLang,
  tr,
  pendingSync,
  setPendingSync,
  updateDairyConfig,
  syncShopState,
  onSerialReading,
  onOpenTestSlip,
  t,
  cardStyle,
  inputStyle,
}) {
  const [name, setName] = useState(shop?.shop_name || '');
  const [address, setAddress] = useState(shop?.address || '');
  const [phone, setPhone] = useState(shop?.phone || '');
  const [selectedTheme, setSelectedTheme] = useState(themeName);
  const [syncing, setSyncing] = useState(false);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const updated = await updateShop(shop.id, {
      shop_name: name.trim(),
      address: address.trim(),
      phone: phone.trim(),
    });
    syncShopState(updated);
    alert('Dairy Profile saved!');
  };

  return (
    <div className="max-w-4xl space-y-4">
      <h2 className="text-xl font-bold">{tr('dairySettingsTitle')}</h2>

      {/* Language Switcher */}
      <div className="rounded-xl border p-5 flex flex-wrap items-center justify-between gap-3 text-sm" style={cardStyle}>
        <div>
          <div className="font-bold" style={{ color: t.accent }}>{tr('dairyLanguageTitle')}</div>
          <div className="text-xs" style={{ color: t.textMuted }}>{tr('dairyLanguageSubtitle')}</div>
        </div>
        <div className="inline-flex rounded-xl p-1 border" style={{ borderColor: t.border }}>
          {[
            { id: 'hi', label: 'हिंदी' },
            { id: 'en', label: 'English' },
          ].map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={async () => {
                setLang(opt.id);
                const updated = await updateShop(shop.id, {
                  settings: { ...(shop.settings || {}), language: opt.id },
                });
                syncShopState(updated);
              }}
              className="px-4 py-1.5 rounded-lg text-xs font-bold transition"
              style={{
                backgroundColor: lang === opt.id ? t.accent : 'transparent',
                color: lang === opt.id ? '#FFFFFF' : t.text,
              }}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* General Profile */}
      <form onSubmit={handleSaveProfile} className="rounded-xl border p-5 space-y-3 text-sm" style={cardStyle}>
        <div className="font-bold" style={{ color: t.accent }}>General Settings (Dairy Profile)</div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Dairy Name" className="px-3 py-2 rounded border" style={inputStyle} />
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Address" className="px-3 py-2 rounded border" style={inputStyle} />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Contact No" className="px-3 py-2 rounded border" style={inputStyle} />
        </div>
        <button type="submit" className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold text-white" style={{ backgroundColor: t.accent }}>
          <Save className="h-3.5 w-3.5" /> Save Profile
        </button>
      </form>

      {/* Theme Switcher */}
      <div className="rounded-xl border p-5 flex flex-wrap items-center justify-between gap-3 text-sm" style={cardStyle}>
        <div>
          <div className="font-bold" style={{ color: t.accent }}>Appearance (Theme)</div>
          <div className="text-xs" style={{ color: t.textMuted }}>Professional / Dark / Light</div>
        </div>
        <div className="flex gap-2">
          <select value={selectedTheme} onChange={(e) => setSelectedTheme(e.target.value)} className="px-3 py-2 rounded border text-xs" style={inputStyle}>
            {Object.keys(THEMES).map((k) => <option key={k} value={k}>{k}</option>)}
          </select>
          <button
            type="button"
            onClick={() => updateDairyConfig({ app_theme: selectedTheme })}
            className="px-4 py-2 rounded-lg text-xs font-bold text-white"
            style={{ backgroundColor: t.accent }}
          >
            Apply Theme
          </button>
        </div>
      </div>

      {/* Offline Sync */}
      <div className="rounded-xl border p-5 flex flex-wrap items-center justify-between gap-3 text-sm" style={cardStyle}>
        <div>
          <div className="font-bold" style={{ color: t.accent }}>Cloud Backup / Offline Sync</div>
          <div className="text-xs" style={{ color: t.textMuted }}>Pending offline items: {pendingSync}</div>
        </div>
        <button
          type="button"
          disabled={syncing}
          onClick={async () => {
            setSyncing(true);
            try {
              const res = await syncOfflineQueue(shop.id);
              setPendingSync(await getPendingSyncCount(shop.id));
              alert(`Sync complete: ${res.synced} synced, ${res.failed} failed.`);
            } finally {
              setSyncing(false);
            }
          }}
          className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-emerald-600 disabled:opacity-60"
        >
          {syncing ? 'Syncing...' : 'Sync Now'}
        </button>
      </div>

      {/* Hardware, Scale, Printer & Admin PIN */}
      <div className="text-slate-900">
        <MilkHardwarePanel
          hardware={dairyConfig.hardware}
          cyclePin={dairyConfig.cycle_pin}
          onSaveSettings={async (hw, pin) => {
            await updateDairyConfig({ hardware: hw, cycle_pin: pin });
            alert('Hardware & PIN settings saved!');
          }}
          onSerialReading={onSerialReading}
          onOpenTestSlip={onOpenTestSlip}
        />
      </div>
    </div>
  );
}

