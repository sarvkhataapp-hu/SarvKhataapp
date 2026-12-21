import { useState, useEffect } from 'react';
import {
  LayoutDashboard,
  ReceiptIndianRupee,
  Package,
  BookOpen,
  Users,
  BarChart3,
  Settings,
  Milk,
  LogOut,
  Wifi,
  WifiOff,
  Store,
  PackagePlus,
  FileCheck2,
} from 'lucide-react';
import { SHOP_TYPE_META } from '../utils/formatters';
import { signOut } from '../services/authService';
import { getPendingSyncCount, syncOfflineQueue } from '../services/syncService';
import { useLanguage } from '../i18n/LanguageContext';

export function getNavItems(shopType, t = (k, f) => f || k) {
  const base = [
    { id: 'dashboard', label: t('navDashboard', 'Dashboard'), icon: LayoutDashboard },
    { id: 'billing', label: t('navBilling', 'POS Billing'), icon: ReceiptIndianRupee },
  ];

  if (shopType === 'dairy') {
    base.push({
      id: 'milk-register',
      label: t('navMilkRegister', 'Milk Register'),
      icon: Milk,
      highlight: true,
    });
  }

  base.push({ id: 'items', label: t('navItems', 'Stock / Items'), icon: Package });

  if (shopType === 'medical') {
    base.push({ id: 'purchase', label: t('navPurchase', 'Purchase Bills'), icon: PackagePlus });
  }

  if (shopType !== 'kiryana') {
    base.push(
      { id: 'khata', label: t('navKhata', 'Khata (Udhaar)'), icon: BookOpen },
      { id: 'vouchers', label: t('navVouchers', 'Vouchers'), icon: FileCheck2 }
    );
  }

  base.push(
    { id: 'parties', label: t('navParties', 'Parties'), icon: Users },
    { id: 'reports', label: t('navReports', 'Reports'), icon: BarChart3 },
    { id: 'settings', label: t('navSettings', 'Settings'), icon: Settings }
  );

  return base;
}

export default function AppShell({ shop, activeTab, onTabChange, children }) {
  const { t } = useLanguage();
  const [isOnline, setIsOnline] = useState(navigator.onLine);
  const [pendingSync, setPendingSync] = useState(0);
  const navItems = getNavItems(shop?.shop_type, t);
  const meta = SHOP_TYPE_META[shop?.shop_type] || SHOP_TYPE_META.kiryana;

  // Mobile bottom nav shows first 5 items (includes Milk Register for dairy!)
  const mobileNavItems = navItems.slice(0, 5);

  useEffect(() => {
    if (!shop?.id) return;
    getPendingSyncCount(shop.id).then(setPendingSync);

    const handleOnline = async () => {
      setIsOnline(true);
      await syncOfflineQueue(shop.id);
      const remaining = await getPendingSyncCount(shop.id);
      setPendingSync(remaining);
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [shop?.id, activeTab]);

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white border-r border-slate-200">
        <div className="h-16 flex items-center gap-3 px-5 border-b border-slate-200">
          <div className="h-9 w-9 rounded-xl bg-orange-600 text-white flex items-center justify-center shrink-0">
            <Store className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-slate-900 text-base leading-tight truncate">
              {t('appName')}
            </div>
            <div className="text-[11px] text-slate-500 truncate">
              {t('digitalDukaanErp')}
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onTabChange(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition ${
                  isActive
                    ? 'bg-orange-50 text-orange-700 font-semibold'
                    : item.highlight
                    ? 'text-sky-700 bg-sky-50/60 hover:bg-sky-100/70'
                    : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                }`}
              >
                <Icon
                  className={`h-5 w-5 shrink-0 ${
                    isActive
                      ? 'text-orange-600'
                      : item.highlight
                      ? 'text-sky-600'
                      : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-slate-200">
          <button
            onClick={() => signOut()}
            className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 transition"
          >
            <LogOut className="h-5 w-5 text-slate-400" />
            <span>{t('logout')}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-h-screen">
        {/* Top Header */}
        <header className="sticky top-0 z-20 h-16 bg-white/95 backdrop-blur border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden h-8 w-8 rounded-lg bg-orange-600 text-white flex items-center justify-center shrink-0">
              <Store className="h-4 w-4" />
            </div>
            <h1 className="font-bold text-slate-900 text-base sm:text-lg truncate">
              {shop?.shop_name || 'My Dukaan'}
            </h1>
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border shrink-0 ${meta.badgeClass}`}
            >
              {meta.label}
            </span>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {pendingSync > 0 && (
              <button
                onClick={() => onTabChange('settings')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-100 text-orange-800"
                title="Pending offline items"
              >
                <span>{pendingSync} Pending</span>
              </button>
            )}
            <span
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'bg-amber-50 text-amber-700'
              }`}
            >
              {isOnline ? (
                <>
                  <Wifi className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('online')}</span>
                </>
              ) : (
                <>
                  <WifiOff className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t('offline')}</span>
                </>
              )}
            </span>

            <button
              onClick={() => onTabChange('settings')}
              className="lg:hidden p-2 rounded-lg text-slate-500 hover:bg-slate-100"
              aria-label="Settings"
            >
              <Settings className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-1 py-1.5 flex items-center justify-around">
        {mobileNavItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => onTabChange(item.id)}
              className={`flex flex-col items-center justify-center py-1 px-2 rounded-xl min-w-0 flex-1 transition ${
                isActive
                  ? 'text-orange-600'
                  : item.highlight
                  ? 'text-sky-600'
                  : 'text-slate-500'
              }`}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="text-[10px] font-medium mt-0.5 truncate max-w-full">
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}

