import { useState, useEffect, useRef } from 'react';
import { Loader2 } from 'lucide-react';
import { getCurrentSession, onAuthStateChange, updateUserPassword, friendlyAuthError } from './services/authService';
import { getUserShop } from './services/shopService';
import AuthPage from './pages/AuthPage';
import OnboardingPage from './pages/OnboardingPage';
import AppShell from './components/AppShell';
import LicenseBlockedScreen from './components/LicenseBlockedScreen';
import ItemsPage from './pages/ItemsPage';
import PartiesPage from './pages/PartiesPage';
import BillingPage from './pages/BillingPage';
import KhataPage from './pages/KhataPage';
import DashboardPage from './pages/DashboardPage';
import MilkRegisterPage from './pages/MilkRegisterPage';
import ReportsPage from './pages/ReportsPage';
import SettingsPage from './pages/SettingsPage';
import PurchasePage from './pages/PurchasePage';
import VouchersPage from './pages/VouchersPage';
import KiryanaDashboardPage from './pages/KiryanaDashboardPage';
import DairyAppShell from './pages/DairyAppShell';
import AdminPanelPage from './pages/AdminPanelPage';
import OfflineOverlay from './components/OfflineOverlay';
import { isAdminEmail } from './services/adminService';
import { useLanguage } from './i18n/LanguageContext';
import { isOnline as checkOnline } from './utils/network';

export default function App() {
  const { lang, setLang, t } = useLanguage();
  const [session, setSession] = useState(null);
  const [recoveryOpen, setRecoveryOpen] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [recoveryMsg, setRecoveryMsg] = useState('');
  const [recoveryError, setRecoveryError] = useState('');
  const [recoverySaving, setRecoverySaving] = useState(false);
  const [shop, setShop] = useState(null);
  const [loading, setLoading] = useState(true);
  const [isAppOnline, setIsAppOnline] = useState(navigator.onLine);
  const [checkingNetwork, setCheckingNetwork] = useState(false);
  const [activeTab, setActiveTab] = useState('dashboard');
  const [showAdminPanel, setShowAdminPanel] = useState(() =>
    typeof window !== 'undefined' && window.location.pathname.startsWith('/admin')
  );
  const loadedUserIdRef = useRef(null);
  const sessionRef = useRef(null);
  const shopRef = useRef(null);

  useEffect(() => {
    sessionRef.current = session;
  }, [session]);

  useEffect(() => {
    shopRef.current = shop;
  }, [shop]);

  const loadShopForSession = async (currentSession) => {
    if (!currentSession?.user) {
      setShop(null);
      setLoading(false);
      return;
    }
    try {
      const userShop = await getUserShop(currentSession.user.id);
      setShop(userShop);
      if (userShop?.settings?.language) {
        setLang(userShop.settings.language);
      }
    } catch (err) {
      console.error('Failed to load shop:', err);
    } finally {
      setLoading(false);
    }
  };

  const reloadSessionAndShop = async () => {
    try {
      const currentSession = await getCurrentSession();
      if (currentSession) {
        setSession(currentSession);
        loadedUserIdRef.current = currentSession.user?.id || null;
        await loadShopForSession(currentSession);
      } else {
        setLoading(false);
      }
    } catch {
      setLoading(false);
    }
  };

  const verifyConnection = async (skipCache = false) => {
    setCheckingNetwork(true);
    try {
      const online = await checkOnline(skipCache);
      setIsAppOnline(online);
      if (online && (!sessionRef.current || !shopRef.current)) {
        await reloadSessionAndShop();
      }
      return online;
    } finally {
      setCheckingNetwork(false);
    }
  };

  useEffect(() => {
    let mounted = true;

    const init = async () => {
      const online = await checkOnline(true);
      if (!mounted) return;
      setIsAppOnline(online);

      try {
        const initialSession = await getCurrentSession();
        if (!mounted) return;
        setSession(initialSession);
        loadedUserIdRef.current = initialSession?.user?.id || null;
        await loadShopForSession(initialSession);
      } catch {
        if (mounted) setLoading(false);
      }
    };

    init();

    const handleOnlineEvent = () => {
      verifyConnection(true);
    };
    const handleOfflineEvent = () => {
      setIsAppOnline(false);
    };

    const interval = setInterval(() => {
      verifyConnection(false);
    }, 15000);

    window.addEventListener('online', handleOnlineEvent);
    window.addEventListener('offline', handleOfflineEvent);

    const unsubscribe = onAuthStateChange((newSession, event) => {
      if (event === 'PASSWORD_RECOVERY') {
        setRecoveryOpen(true);
      }
      if (newSession) {
        setSession(newSession);
        // Only show loading screen if user changed (e.g. fresh login), NOT on token refresh / app resume
        if (loadedUserIdRef.current !== newSession.user.id) {
          loadedUserIdRef.current = newSession.user.id;
          setLoading(true);
          loadShopForSession(newSession);
        }
      } else if (event === 'SIGNED_OUT') {
        setSession(null);
        loadedUserIdRef.current = null;
        setShop(null);
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      clearInterval(interval);
      window.removeEventListener('online', handleOnlineEvent);
      window.removeEventListener('offline', handleOfflineEvent);
      unsubscribe();
    };
  }, []);

  const offlineOverlay = (
    <OfflineOverlay
      visible={!isAppOnline}
      checking={checkingNetwork}
      onRetry={() => verifyConnection(true)}
    />
  );

  if (loading) {
    return (
      <>
        <div className="min-h-screen bg-slate-50 flex flex-col items-center justify-center gap-3">
          <Loader2 className="h-8 w-8 text-orange-600 animate-spin" />
          <p className="text-sm font-medium text-slate-600">
            {t('loadingApp')}
          </p>
        </div>
        {offlineOverlay}
      </>
    );
  }

  if (!session) {
    return (
      <>
        <AuthPage onAuthSuccess={(s) => setSession(s)} />
        {offlineOverlay}
      </>
    );
  }

  if (recoveryOpen) {
    const hi = lang === 'hi';
    return (
      <>
        <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
        <div className="bg-white rounded-2xl border border-slate-200 shadow-xl max-w-sm w-full p-6 space-y-4">
          <h2 className="text-xl font-bold text-slate-900">
            {hi ? 'नया पासवर्ड सेट करें' : 'Set New Password'}
          </h2>
          {recoveryError && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
              {recoveryError}
            </div>
          )}
          {recoveryMsg && (
            <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3 text-xs text-emerald-700">
              {recoveryMsg}
            </div>
          )}
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setRecoveryError('');
              setRecoverySaving(true);
              try {
                await updateUserPassword(newPassword);
                setRecoveryMsg(hi ? 'पासवर्ड अपडेट हो गया!' : 'Password updated successfully!');
                setTimeout(() => {
                  setRecoveryOpen(false);
                  setNewPassword('');
                  setRecoveryMsg('');
                }, 900);
              } catch (err) {
                setRecoveryError(friendlyAuthError(err, lang));
              } finally {
                setRecoverySaving(false);
              }
            }}
            className="space-y-3"
          >
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder={hi ? 'नया पासवर्ड (कम से कम 6 अक्षर)' : 'New password (min 6 chars)'}
              className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 text-sm"
            />
            <button
              type="submit"
              disabled={recoverySaving}
              className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm disabled:opacity-60"
            >
              {recoverySaving ? t('saving') : hi ? 'पासवर्ड सेव करें' : 'Save Password'}
            </button>
          </form>
        </div>
        </div>
        {offlineOverlay}
      </>
    );
  }

  const isAdmin = isAdminEmail(session?.user?.email);

  // Admin Control Panel (ONLY accessible when logged in as VITE_ADMIN_EMAIL)
  if (isAdmin && showAdminPanel) {
    return (
      <>
        <AdminPanelPage
          user={session.user}
          onExit={
            shop
              ? () => {
                  setShowAdminPanel(false);
                  if (window.location.pathname.startsWith('/admin')) {
                    window.history.replaceState({}, '', '/');
                  }
                }
              : null
          }
        />
        {offlineOverlay}
      </>
    );
  }

  // If admin logs in without a personal shop, open Admin Panel directly
  if (isAdmin && !shop) {
    return (
      <>
        <AdminPanelPage user={session.user} onExit={null} />
        {offlineOverlay}
      </>
    );
  }

  if (!shop) {
    return (
      <>
        <OnboardingPage
          user={session.user}
          onShopCreated={(createdShop) => setShop(createdShop)}
        />
        {offlineOverlay}
      </>
    );
  }

  if (shop.subscription_status === 'suspended') {
    return (
      <>
        <LicenseBlockedScreen
          shop={shop}
          onRetry={() => {
            setLoading(true);
            loadShopForSession(session);
          }}
        />
        {offlineOverlay}
      </>
    );
  }

  if (shop.shop_type === 'dairy') {
    return (
      <>
        <DairyAppShell shop={shop} onShopUpdated={setShop} />
        {isAdmin && (
          <button
            type="button"
            onClick={() => setShowAdminPanel(true)}
            className="fixed bottom-4 right-4 z-50 px-3.5 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-lg"
          >
            🛡️ Admin Panel
          </button>
        )}
        {offlineOverlay}
      </>
    );
  }

  const renderPage = () => {
    switch (activeTab) {
      case 'dashboard':
        return shop.shop_type === 'kiryana' ? (
          <KiryanaDashboardPage shop={shop} />
        ) : (
          <DashboardPage shop={shop} onNavigate={setActiveTab} />
        );
      case 'billing':
        return <BillingPage shop={shop} />;
      case 'milk-register':
        return <MilkRegisterPage shop={shop} />;
      case 'items':
        return <ItemsPage shop={shop} onShopUpdated={setShop} />;
      case 'purchase':
        return <PurchasePage shop={shop} onShopUpdated={setShop} />;
      case 'khata':
        return shop.shop_type === 'kiryana' ? (
          <KiryanaDashboardPage shop={shop} />
        ) : (
          <KhataPage shop={shop} />
        );
      case 'vouchers':
        return <VouchersPage shop={shop} />;
      case 'parties':
        return <PartiesPage shop={shop} />;
      case 'reports':
        return <ReportsPage shop={shop} />;
      case 'settings':
        return <SettingsPage shop={shop} onShopUpdated={setShop} />;
      default:
        return <DashboardPage shop={shop} onNavigate={setActiveTab} />;
    }
  };

  return (
    <>
      <AppShell shop={shop} activeTab={activeTab} onTabChange={setActiveTab}>
        {renderPage()}
      </AppShell>
      {isAdmin && (
        <button
          type="button"
          onClick={() => setShowAdminPanel(true)}
          className="fixed bottom-20 lg:bottom-4 right-4 z-50 px-3.5 py-2 rounded-full bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-lg"
        >
          🛡️ Admin Panel
        </button>
      )}
      {offlineOverlay}
    </>
  );
}
