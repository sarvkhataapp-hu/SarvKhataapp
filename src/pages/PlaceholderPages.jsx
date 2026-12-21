import {
  IndianRupee,
  TrendingUp,
  BookOpen,
  Package,
  Milk,
  ReceiptIndianRupee,
  Users,
  BarChart3,
  Settings,
  LogOut,
} from 'lucide-react';
import { formatINR, SHOP_TYPE_META } from '../utils/formatters';
import { signOut } from '../services/authService';

export function DashboardPage({ shop, onNavigate }) {
  const kpis = [
    {
      label: 'Aaj ki Bikri (Today Sales)',
      value: formatINR(0),
      icon: IndianRupee,
      color: 'bg-orange-50 text-orange-600',
    },
    {
      label: 'Kul Udhaar (Pending Khata)',
      value: formatINR(0),
      icon: BookOpen,
      color: 'bg-red-50 text-red-600',
    },
    {
      label: 'Total Stock Items',
      value: '0',
      icon: Package,
      color: 'bg-emerald-50 text-emerald-600',
    },
    {
      label: 'Aaj ka Munafa (Est. Profit)',
      value: formatINR(0),
      icon: TrendingUp,
      color: 'bg-sky-50 text-sky-600',
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          Namaste, {shop?.shop_name}!
        </h2>
        <p className="text-sm text-slate-600 mt-0.5">
          Aaj ka hisaab-kitaab aur dukaan ka summary
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs"
            >
              <div
                className={`h-9 w-9 rounded-xl flex items-center justify-center mb-3 ${kpi.color}`}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="text-xs text-slate-500 font-medium">
                {kpi.label}
              </div>
              <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
                {kpi.value}
              </div>
            </div>
          );
        })}
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 p-5">
        <h3 className="font-semibold text-slate-900 mb-3">Quick Actions</h3>
        <div className="flex flex-wrap gap-2.5">
          <button
            onClick={() => onNavigate('billing')}
            className="px-4 py-2.5 rounded-xl bg-orange-600 text-white text-sm font-semibold hover:bg-orange-700 transition"
          >
            + Naya Bill Banayein
          </button>
          <button
            onClick={() => onNavigate('khata')}
            className="px-4 py-2.5 rounded-xl bg-slate-100 text-slate-800 text-sm font-semibold hover:bg-slate-200 transition"
          >
            Udhaar Likhein
          </button>
          {shop?.shop_type === 'dairy' && (
            <button
              onClick={() => onNavigate('milk-register')}
              className="px-4 py-2.5 rounded-xl bg-sky-600 text-white text-sm font-semibold hover:bg-sky-700 transition"
            >
              + Milk Entry
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

function PlaceholderCard({ icon: Icon, title, subtitle, badge }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center max-w-lg mx-auto mt-6">
      <div className="h-14 w-14 rounded-2xl bg-orange-50 text-orange-600 flex items-center justify-center mx-auto mb-4">
        <Icon className="h-7 w-7" />
      </div>
      {badge && (
        <span className="inline-block px-3 py-1 rounded-full bg-slate-100 text-slate-700 text-xs font-semibold mb-2">
          {badge}
        </span>
      )}
      <h2 className="text-xl font-bold text-slate-900">{title}</h2>
      <p className="text-sm text-slate-600 mt-1.5">{subtitle}</p>
    </div>
  );
}

export function BillingPage() {
  return (
    <PlaceholderCard
      icon={ReceiptIndianRupee}
      title="POS Billing"
      badge="Phase 2"
      subtitle="Fast barcode/search billing, thermal print aur WhatsApp bill share yahan aayega."
    />
  );
}

export function ItemsPage() {
  return (
    <PlaceholderCard
      icon={Package}
      title="Stock / Items"
      badge="Phase 2"
      subtitle="Apni dukaan ke saare items, MRP, purchase rate aur low-stock alerts yahan manage karein."
    />
  );
}

export function KhataPage() {
  return (
    <PlaceholderCard
      icon={BookOpen}
      title="Khata (Udhaar)"
      badge="Phase 2"
      subtitle="Grahakon ka udhaar aur jama hisaab, WhatsApp payment reminder ke saath."
    />
  );
}

export function MilkRegisterPage() {
  return (
    <PlaceholderCard
      icon={Milk}
      title="Milk Register"
      badge="Dairy Special"
      subtitle="Subah-Shaam (Morning/Evening) doodh collection, Fat/SNF rate chart aur farmer payout."
    />
  );
}

export function PartiesPage() {
  return (
    <PlaceholderCard
      icon={Users}
      title="Parties & Suppliers"
      badge="Phase 2"
      subtitle="Customers aur wholesale suppliers ki directory aur ledger."
    />
  );
}

export function ReportsPage() {
  return (
    <PlaceholderCard
      icon={BarChart3}
      title="Reports & GST"
      badge="Phase 2"
      subtitle="Daily sales, profit-loss, aur GST summary reports."
    />
  );
}

export function SettingsPage({ shop }) {
  const meta = SHOP_TYPE_META[shop?.shop_type] || SHOP_TYPE_META.kiryana;

  return (
    <div className="max-w-2xl space-y-4">
      <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
        <Settings className="h-5 w-5 text-slate-500" />
        Dukaan Settings
      </h2>

      <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 text-sm">
        <div className="flex justify-between py-2 border-b border-slate-100">
          <span className="text-slate-500">Shop Name</span>
          <span className="font-semibold text-slate-900">{shop?.shop_name}</span>
        </div>
        <div className="flex justify-between py-2 border-b border-slate-100">
          <span className="text-slate-500">Category</span>
          <span className="font-semibold text-slate-900">{meta.fullName}</span>
        </div>
        <div className="flex justify-between py-2 border-b border-slate-100">
          <span className="text-slate-500">Phone</span>
          <span className="font-semibold text-slate-900">{shop?.phone}</span>
        </div>
        <div className="flex justify-between py-2 border-b border-slate-100">
          <span className="text-slate-500">Address</span>
          <span className="font-semibold text-slate-900 text-right max-w-xs">
            {shop?.address}
          </span>
        </div>
        {shop?.gstin && (
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-500">GSTIN</span>
            <span className="font-semibold text-slate-900">{shop.gstin}</span>
          </div>
        )}
        {shop?.drug_license_no && (
          <div className="flex justify-between py-2 border-b border-slate-100">
            <span className="text-slate-500">Drug License No</span>
            <span className="font-semibold text-slate-900">
              {shop.drug_license_no}
            </span>
          </div>
        )}
      </div>

      <button
        onClick={() => signOut()}
        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-red-50 text-red-700 font-semibold text-sm hover:bg-red-100 transition"
      >
        <LogOut className="h-4 w-4" />
        Logout Karein
      </button>
    </div>
  );
}

