import { useState } from 'react';
import {
  ShoppingBasket,
  Pill,
  Milk,
  Store,
  Phone,
  MapPin,
  FileText,
  CheckCircle2,
  Loader2,
  LogOut,
} from 'lucide-react';
import { createShop } from '../services/shopService';
import { signOut } from '../services/authService';
import { useLanguage } from '../i18n/LanguageContext';
import WelcomeCelebration from '../components/WelcomeCelebration';

const SHOP_CATEGORIES = [
  {
    id: 'kiryana',
    title: 'Kiryana / General Store',
    subtitle: 'Rashan, FMCG, Daily Needs',
    icon: ShoppingBasket,
    activeClass: 'border-orange-500 bg-orange-50/70 ring-2 ring-orange-500/20',
    iconClass: 'bg-orange-100 text-orange-600',
  },
  {
    id: 'medical',
    title: 'Medical / Pharmacy Store',
    subtitle: 'Dawai, Chemist, Batch & Expiry',
    icon: Pill,
    activeClass: 'border-emerald-500 bg-emerald-50/70 ring-2 ring-emerald-500/20',
    iconClass: 'bg-emerald-100 text-emerald-600',
  },
  {
    id: 'dairy',
    title: 'Milk Dairy',
    subtitle: 'Doodh, Fat/SNF, Morning-Evening',
    icon: Milk,
    activeClass: 'border-sky-500 bg-sky-50/70 ring-2 ring-sky-500/20',
    iconClass: 'bg-sky-100 text-sky-600',
  },
];

export default function OnboardingPage({ user, onShopCreated }) {
  const { lang, setLang, t } = useLanguage();
  const [shopName, setShopName] = useState('');
  const [shopType, setShopType] = useState('kiryana');
  const [phone, setPhone] = useState('');
  const [address, setAddress] = useState('');
  const [gstin, setGstin] = useState('');
  const [drugLicenseNo, setDrugLicenseNo] = useState('');
  const [loading, setLoading] = useState(false);
  const [btnState, setBtnState] = useState('idle'); // 'idle' | 'loading' | 'success'
  const [createdShop, setCreatedShop] = useState(null);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    setBtnState('loading');

    try {
      const created = await createShop(user.id, {
        shop_name: shopName,
        shop_type: shopType,
        phone,
        address,
        gstin,
        drug_license_no: drugLicenseNo,
        settings: { language: lang },
      });
      setBtnState('success');
      setTimeout(() => {
        setCreatedShop(created);
      }, 450);
    } catch (err) {
      setBtnState('idle');
      setError(err.message || 'Dukaan save karne me error aaya. Dobara try karein.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 py-8 px-4 sm:px-6 lg:px-8">
      <div className="max-w-2xl mx-auto">
        <div className="flex items-center justify-between mb-6">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">
              {t('onboardingTitle')}
            </h1>
            <p className="text-sm text-slate-600 mt-0.5">
              {t('onboardingSubtitle')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => signOut()}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-800 px-3 py-1.5 rounded-lg border border-slate-200 bg-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            {t('logout')}
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-2xl shadow-sm border border-slate-200 p-5 sm:p-8 space-y-6"
        >
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
              {error}
            </div>
          )}

          {/* Language Selection */}
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-2">
              {t('selectLanguage')} (भाषा चुनें) *
            </label>
            <div className="grid grid-cols-2 gap-3">
              {[
                { id: 'hi', label: 'हिंदी', sub: 'पूरा ऐप हिंदी में दिखेगा' },
                { id: 'en', label: 'English', sub: 'Full app in English' },
              ].map((opt) => {
                const selected = lang === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setLang(opt.id)}
                    className={`text-left p-3.5 rounded-xl border transition-all ${
                      selected
                        ? 'border-orange-500 bg-orange-50/70 ring-2 ring-orange-500/20'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="font-bold text-sm text-slate-900">{opt.label}</div>
                    <div className="text-[11px] text-slate-500">{opt.sub}</div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Shop Category Cards */}
          <div>
            <label className="block text-sm font-semibold text-slate-800 mb-3">
              {t('shopCategoryLabel')}
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {SHOP_CATEGORIES.map((cat) => {
                const Icon = cat.icon;
                const isSelected = shopType === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setShopType(cat.id)}
                    className={`relative text-left p-4 rounded-xl border transition-all ${
                      isSelected
                        ? cat.activeClass
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    {isSelected && (
                      <CheckCircle2 className="h-5 w-5 text-slate-900 absolute top-3 right-3" />
                    )}
                    <div
                      className={`h-10 w-10 rounded-lg flex items-center justify-center mb-3 ${cat.iconClass}`}
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <div className="font-semibold text-sm text-slate-900">
                      {cat.title}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {cat.subtitle}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Shop Name */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Dukaan ka Naam (Shop Name) *
            </label>
            <div className="relative">
              <Store className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                required
                value={shopName}
                onChange={(e) => setShopName(e.target.value)}
                placeholder="Jaise: Sharma Kiryana Store"
                className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          {/* Phone & GSTIN */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Mobile Number *
              </label>
              <div className="relative">
                <Phone className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="9876543210"
                  className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                GSTIN (Optional)
              </label>
              <div className="relative">
                <FileText className="h-5 w-5 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={gstin}
                  onChange={(e) => setGstin(e.target.value.toUpperCase())}
                  placeholder="22AAAAA0000A1Z5"
                  className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>
            </div>
          </div>

          {/* Drug License No - Only for Medical */}
          {shopType === 'medical' && (
            <div>
              <label className="block text-sm font-medium text-slate-700 mb-1.5">
                Drug License No *
              </label>
              <div className="relative">
                <Pill className="h-5 w-5 text-emerald-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  value={drugLicenseNo}
                  onChange={(e) => setDrugLicenseNo(e.target.value.toUpperCase())}
                  placeholder="DL-20B-123456"
                  className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-emerald-300 bg-emerald-50/30 text-sm uppercase focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            </div>
          )}

          {/* Address */}
          <div>
            <label className="block text-sm font-medium text-slate-700 mb-1.5">
              Dukaan ka Pata (Address) *
            </label>
            <div className="relative">
              <MapPin className="h-5 w-5 text-slate-400 absolute left-3.5 top-3" />
              <textarea
                rows={2}
                required
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Main Market, Near Bus Stand, City"
                className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              />
            </div>
          </div>

          <div className="flex justify-center">
            <button
              type="submit"
              disabled={loading || btnState === 'success'}
              className={`flex items-center justify-center gap-2 font-semibold text-sm text-white shadow-md transition-all duration-300 ${
                btnState === 'idle'
                  ? 'w-full h-12 rounded-xl bg-orange-600 hover:bg-orange-700 shadow-orange-600/20'
                  : btnState === 'loading'
                  ? 'w-12 h-12 rounded-full bg-orange-600 shadow-orange-600/30'
                  : 'w-12 h-12 rounded-full bg-emerald-600 shadow-emerald-600/30 scale-110'
              }`}
            >
              {btnState === 'loading' ? (
                <Loader2 className="h-5 w-5 animate-spin" />
              ) : btnState === 'success' ? (
                <CheckCircle2 className="h-6 w-6" />
              ) : (
                <span>{t('startShopBtn')}</span>
              )}
            </button>
          </div>
        </form>
      </div>

      {createdShop && (
        <WelcomeCelebration
          shopName={createdShop.shop_name}
          onDone={() => onShopCreated(createdShop)}
        />
      )}
    </div>
  );
}

