import { useState, useEffect } from 'react';
import { Settings, Save, RefreshCw, LogOut, CheckCircle2 } from 'lucide-react';
import { updateShop } from '../services/shopService';
import { signOut } from '../services/authService';
import { getPendingSyncCount, syncOfflineQueue } from '../services/syncService';
import { SHOP_TYPE_META } from '../utils/formatters';
import { useLanguage } from '../i18n/LanguageContext';

export default function SettingsPage({ shop, onShopUpdated }) {
  const { lang, setLang, t } = useLanguage();
  const isMedical = shop?.shop_type === 'medical';
  const isDairy = shop?.shop_type === 'dairy';
  const meta = SHOP_TYPE_META[shop?.shop_type] || SHOP_TYPE_META.kiryana;

  const [form, setForm] = useState({
    shop_name: shop?.shop_name || '',
    phone: shop?.phone || '',
    address: shop?.address || '',
    gstin: shop?.gstin || '',
    drug_license_no: shop?.drug_license_no || '',
    cow_rate: shop?.settings?.cow_rate ?? '',
    buffalo_rate: shop?.settings?.buffalo_rate ?? '',
  });
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState('');

  const [pendingCount, setPendingCount] = useState(0);
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState('');

  useEffect(() => {
    getPendingSyncCount(shop.id).then(setPendingCount);
  }, [shop.id]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setSavedMsg('');
    try {
      const updates = {
        shop_name: form.shop_name.trim(),
        phone: form.phone.trim(),
        address: form.address.trim(),
        gstin: form.gstin.trim().toUpperCase() || null,
        drug_license_no: isMedical
          ? form.drug_license_no.trim().toUpperCase() || null
          : shop.drug_license_no,
        settings: {
          ...(shop.settings || {}),
          language: lang,
          ...(isDairy
            ? {
                cow_rate: Number(form.cow_rate || 0),
                buffalo_rate: Number(form.buffalo_rate || 0),
              }
            : {}),
        },
      };
      const updated = await updateShop(shop.id, updates);
      onShopUpdated?.(updated);
      setSavedMsg('Settings save ho gayi!');
      setTimeout(() => setSavedMsg(''), 3000);
    } catch (err) {
      alert(err.message || 'Settings save karne me error aaya.');
    } finally {
      setSaving(false);
    }
  };

  const handleManualSync = async () => {
    if (!navigator.onLine) {
      setSyncMsg('Aap abhi offline hain. Internet connect karke try karein.');
      return;
    }
    setSyncing(true);
    setSyncMsg('');
    try {
      const res = await syncOfflineQueue(shop.id);
      const remaining = await getPendingSyncCount(shop.id);
      setPendingCount(remaining);
      setSyncMsg(
        `Sync complete: ${res.synced} synced${res.failed ? `, ${res.failed} failed` : ''}.`
      );
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Settings className="h-5 w-5 text-slate-500" />
            <span>{t('settingsTitle')}</span>
          </h2>
          <p className="text-sm text-slate-600">{meta.fullName}</p>
        </div>

        {savedMsg && (
          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 bg-emerald-100 px-3 py-1 rounded-full">
            <CheckCircle2 className="h-3.5 w-3.5" />
            {savedMsg}
          </span>
        )}
      </div>

      {/* Language Switcher Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-slate-900 text-sm">
            {t('dairyLanguageTitle')}
          </div>
          <div className="text-xs text-slate-500">
            {t('dairyLanguageSubtitle')}
          </div>
        </div>
        <div className="inline-flex rounded-xl bg-slate-100 p-1">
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
                onShopUpdated?.(updated);
              }}
              className={`px-4 py-1.5 rounded-lg text-xs font-bold transition ${
                lang === opt.id
                  ? 'bg-orange-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Offline Sync Card */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="font-semibold text-slate-900 text-sm">
            Offline Data Sync
          </div>
          <div className="text-xs text-slate-500">
            Pending items in queue: <strong>{pendingCount}</strong>
            {syncMsg && <span className="ml-2 text-emerald-700">{syncMsg}</span>}
          </div>
        </div>
        <button
          type="button"
          onClick={handleManualSync}
          disabled={syncing}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold disabled:opacity-60"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${syncing ? 'animate-spin' : ''}`} />
          <span>{syncing ? 'Syncing...' : 'Sync Now'}</span>
        </button>
      </div>

      {/* Shop Profile Form */}
      <form
        onSubmit={handleSave}
        className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4 text-sm"
      >
        <div>
          <label className="block font-medium text-slate-700 mb-1">
            Shop Name *
          </label>
          <input
            type="text"
            required
            value={form.shop_name}
            onChange={(e) => setForm({ ...form, shop_name: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Phone *
            </label>
            <input
              type="tel"
              required
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
            />
          </div>
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              GSTIN (Optional)
            </label>
            <input
              type="text"
              value={form.gstin}
              onChange={(e) => setForm({ ...form, gstin: e.target.value })}
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 uppercase"
            />
          </div>
        </div>

        {isMedical && (
          <div>
            <label className="block font-medium text-slate-700 mb-1">
              Drug License No
            </label>
            <input
              type="text"
              value={form.drug_license_no}
              onChange={(e) =>
                setForm({ ...form, drug_license_no: e.target.value })
              }
              className="w-full px-3.5 py-2 rounded-xl border border-slate-300 uppercase"
            />
          </div>
        )}

        {isDairy && (
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Default Cow Rate (₹/L)
              </label>
              <input
                type="number"
                step="0.5"
                value={form.cow_rate}
                onChange={(e) => setForm({ ...form, cow_rate: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
            </div>
            <div>
              <label className="block font-medium text-slate-700 mb-1">
                Default Buffalo Rate (₹/L)
              </label>
              <input
                type="number"
                step="0.5"
                value={form.buffalo_rate}
                onChange={(e) =>
                  setForm({ ...form, buffalo_rate: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
            </div>
          </div>
        )}

        <div>
          <label className="block font-medium text-slate-700 mb-1">
            Address *
          </label>
          <textarea
            rows={2}
            required
            value={form.address}
            onChange={(e) => setForm({ ...form, address: e.target.value })}
            className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
          />
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold disabled:opacity-60"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? t('saving') : t('saveSettings')}</span>
        </button>
      </form>

      <button
        onClick={() => signOut()}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-50 text-red-700 font-semibold text-sm hover:bg-red-100 transition"
      >
        <LogOut className="h-4 w-4" />
        <span>{t('logoutBtn')}</span>
      </button>
    </div>
  );
}

