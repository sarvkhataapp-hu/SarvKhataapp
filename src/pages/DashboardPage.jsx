import { useState, useEffect, useMemo } from 'react';
import {
  IndianRupee,
  BookOpen,
  AlertTriangle,
  Milk,
  CalendarClock,
  Printer,
  MessageCircle,
  ArrowRight,
  Loader2,
} from 'lucide-react';
import { getShopItems } from '../services/itemService';
import { getShopParties } from '../services/partyService';
import { getShopInvoices } from '../services/invoiceService';
import { getMilkCollections } from '../services/milkService';
import { formatINR } from '../utils/formatters';
import InvoicePrintModal from '../components/InvoicePrintModal';
import { useLanguage } from '../i18n/LanguageContext';

export default function DashboardPage({ shop, onNavigate }) {
  const { t } = useLanguage();
  const [items, setItems] = useState([]);
  const [parties, setParties] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [milkLogs, setMilkLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [printInvoice, setPrintInvoice] = useState(null);

  const isMedical = shop?.shop_type === 'medical';
  const isDairy = shop?.shop_type === 'dairy';
  const todayStr = new Date().toISOString().slice(0, 10);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    const tasks = [
      getShopItems(shop.id),
      getShopParties(shop.id),
      getShopInvoices(shop.id),
      isDairy ? getMilkCollections(shop.id) : Promise.resolve([]),
    ];

    Promise.all(tasks)
      .then(([it, pt, inv, mk]) => {
        if (!mounted) return;
        setLoadError('');
        setItems(it);
        setParties(pt);
        setInvoices(inv);
        setMilkLogs(mk);
      })
      .catch((err) => {
        if (mounted) setLoadError(err?.message || 'Dashboard data load karne mein error aaya.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [shop.id, isDairy]);

  const metrics = useMemo(() => {
    const activeInvoices = invoices.filter((inv) => inv.status !== 'cancelled');
    const todaySales = activeInvoices
      .filter((inv) => inv.invoice_date?.slice(0, 10) === todayStr)
      .reduce((sum, inv) => sum + Number(inv.grand_total || 0), 0);

    const totalUdhaar = parties
      .filter((p) => Number(p.current_balance || 0) > 0)
      .reduce((sum, p) => sum + Number(p.current_balance || 0), 0);

    const lowStockItems = items.filter(
      (it) => Number(it.stock_qty || 0) <= Number(it.min_stock_alert || 5)
    );

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const nearExpiryItems = isMedical
      ? items.filter((it) => {
          if (!it.expiry_date) return false;
          const diff = Math.ceil(
            (new Date(it.expiry_date) - today) / (1000 * 60 * 60 * 24)
          );
          return diff <= 90;
        })
      : [];

    const todayMilkLitres = isDairy
      ? milkLogs
          .filter((m) => m.collection_date === todayStr)
          .reduce((sum, m) => sum + Number(m.qty_litres || 0), 0)
      : 0;

    const topUdhaarParties = parties
      .filter((p) => Number(p.current_balance || 0) > 0)
      .sort((a, b) => Number(b.current_balance) - Number(a.current_balance))
      .slice(0, 5);

    return {
      todaySales,
      totalUdhaar,
      lowStockItems,
      nearExpiryItems,
      todayMilkLitres,
      topUdhaarParties,
    };
  }, [items, parties, invoices, milkLogs, todayStr, isMedical, isDairy]);

  const sendWhatsAppReminder = (party) => {
    const msg = encodeURIComponent(
      `Namaste ${party.name} ji, ${shop.shop_name} par aapka ${formatINR(party.current_balance)} udhaar baki hai. Kripya jald jama karwayein.`
    );
    const phone = party.phone?.replace(/\D/g, '');
    const url = phone
      ? `https://wa.me/91${phone.slice(-10)}?text=${msg}`
      : `https://wa.me/?text=${msg}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  if (loading) {
    return (
      <div className="py-12 flex justify-center">
        <Loader2 className="h-7 w-7 text-orange-600 animate-spin" />
      </div>
    );
  }

  if (loadError) {
    return (
      <div className="rounded-2xl bg-red-50 border border-red-200 p-5 text-sm text-red-700 font-medium">
        {loadError}
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {t('dashGreeting')}, {shop?.shop_name}!
          </h2>
          <p className="text-sm text-slate-600">
            {t('dashSubtitle')}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => onNavigate('billing')}
            className="px-4 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold"
          >
            {t('dashNewBill')}
          </button>
          {isDairy && (
            <button
              onClick={() => onNavigate('milk-register')}
              className="px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs sm:text-sm font-semibold"
            >
              {t('dashMilkEntry')}
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="h-9 w-9 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center mb-3">
            <IndianRupee className="h-5 w-5" />
          </div>
          <div className="text-xs text-slate-500 font-medium">
            {t('dashTodaySales')}
          </div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
            {formatINR(metrics.todaySales)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="h-9 w-9 rounded-xl bg-red-50 text-red-600 flex items-center justify-center mb-3">
            <BookOpen className="h-5 w-5" />
          </div>
          <div className="text-xs text-slate-500 font-medium">
            {t('dashTotalUdhaar')}
          </div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
            {formatINR(metrics.totalUdhaar)}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="h-9 w-9 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center mb-3">
            <AlertTriangle className="h-5 w-5" />
          </div>
          <div className="text-xs text-slate-500 font-medium">
            {t('dashLowStock')}
          </div>
          <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
            {metrics.lowStockItems.length}
          </div>
        </div>

        {isMedical ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="h-9 w-9 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mb-3">
              <CalendarClock className="h-5 w-5" />
            </div>
            <div className="text-xs text-slate-500 font-medium">
              {t('dashNearExpiry')}
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
              {metrics.nearExpiryItems.length}
            </div>
          </div>
        ) : isDairy ? (
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="h-9 w-9 rounded-xl bg-sky-50 text-sky-600 flex items-center justify-center mb-3">
              <Milk className="h-5 w-5" />
            </div>
            <div className="text-xs text-slate-500 font-medium">
              {t('dashTodayMilk')}
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
              {metrics.todayMilkLitres.toFixed(1)} L
            </div>
          </div>
        ) : (
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="h-9 w-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center mb-3">
              <IndianRupee className="h-5 w-5" />
            </div>
            <div className="text-xs text-slate-500 font-medium">
              {t('dashTotalBills')}
            </div>
            <div className="text-lg sm:text-xl font-bold text-slate-900 mt-1">
              {invoices.length}
            </div>
          </div>
        )}
      </div>

      {/* Actionable Alerts & Recent Invoices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Low Stock / Expiry Alerts */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm">
              {t('dashAlertsTitle')}
            </h3>
            <button
              onClick={() => onNavigate('items')}
              className="text-xs font-semibold text-orange-600 inline-flex items-center gap-1"
            >
              {t('dashViewAll')} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {metrics.lowStockItems.length === 0 &&
          metrics.nearExpiryItems.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              {t('dashAllGood')}
            </p>
          ) : (
            <div className="space-y-2">
              {metrics.lowStockItems.slice(0, 4).map((it) => (
                <div
                  key={it.id}
                  className="flex items-center justify-between text-xs bg-amber-50/70 border border-amber-200 px-3 py-2 rounded-xl"
                >
                  <span className="font-semibold text-slate-900">
                    {it.name}
                  </span>
                  <span className="text-amber-800 font-bold">
                    Stock: {it.stock_qty} {it.unit}
                  </span>
                </div>
              ))}
              {metrics.nearExpiryItems.slice(0, 3).map((it) => (
                <div
                  key={`exp-${it.id}`}
                  className="flex items-center justify-between text-xs bg-red-50/70 border border-red-200 px-3 py-2 rounded-xl"
                >
                  <span className="font-semibold text-slate-900">
                    {it.name} (B: {it.batch_no || '-'})
                  </span>
                  <span className="text-red-700 font-bold">
                    Exp: {it.expiry_date}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Top Pending Udhaar */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm">
              {t('dashTopUdhaar')}
            </h3>
            <button
              onClick={() => onNavigate('khata')}
              className="text-xs font-semibold text-orange-600 inline-flex items-center gap-1"
            >
              {t('dashOpenKhata')} <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {metrics.topUdhaarParties.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              {t('dashNoPendingUdhaar')}
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {metrics.topUdhaarParties.map((p) => (
                <div
                  key={p.id}
                  className="py-2 flex items-center justify-between text-xs"
                >
                  <div>
                    <div className="font-semibold text-slate-900">{p.name}</div>
                    <div className="text-slate-500">{p.phone || 'No phone'}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-red-600">
                      {formatINR(p.current_balance)}
                    </span>
                    <button
                      onClick={() => sendWhatsAppReminder(p)}
                      className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                      title="WhatsApp Reminder"
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Invoices Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h3 className="font-bold text-slate-900 text-sm">
            {t('dashRecentBills')}
          </h3>
          <button
            onClick={() => onNavigate('billing')}
            className="text-xs font-semibold text-orange-600"
          >
            {t('dashAllBills')}
          </button>
        </div>
        {invoices.length === 0 ? (
          <div className="p-6 text-center text-xs text-slate-500">
            Abhi tak koi bill nahi bana hai.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[520px]">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2 px-3.5">Bill No</th>
                  <th className="py-2 px-3">Customer</th>
                  <th className="py-2 px-3">Date</th>
                  <th className="py-2 px-3">Mode</th>
                  <th className="py-2 px-3 text-right">Amount (₹)</th>
                  <th className="py-2 px-3.5 text-right">Print</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {invoices.slice(0, 5).map((inv) => (
                  <tr key={inv.id} className="hover:bg-slate-50/80 transition">
                    <td className="py-2 px-3.5 font-semibold text-slate-900">
                      {inv.invoice_no}
                    </td>
                    <td className="py-2 px-3 text-slate-700">
                      {inv.customer_name || 'Walk-in'}
                    </td>
                    <td className="py-2 px-3 text-xs text-slate-500">
                      {new Date(inv.invoice_date).toLocaleDateString('en-IN')}
                    </td>
                    <td className="py-2 px-3 text-xs uppercase font-semibold text-slate-600">
                      {inv.payment_mode}
                    </td>
                    <td className="py-2 px-3 text-right font-bold text-slate-900 tabular-nums">
                      {formatINR(inv.grand_total)}
                    </td>
                    <td className="py-2 px-3.5 text-right">
                      <button
                        onClick={() => setPrintInvoice(inv)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                        title="Reprint"
                      >
                        <Printer className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {printInvoice && (
        <InvoicePrintModal
          shop={shop}
          invoice={printInvoice}
          onClose={() => setPrintInvoice(null)}
        />
      )}
    </div>
  );
}

