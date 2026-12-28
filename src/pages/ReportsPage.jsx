import { useState, useEffect } from 'react';
import { BarChart3, Download, Loader2 } from 'lucide-react';
import { getSalesReport } from '../services/reportService';
import { formatINR } from '../utils/formatters';
import { useLanguage } from '../i18n/LanguageContext';

export default function ReportsPage({ shop }) {
  const { t } = useLanguage();
  const todayStr = new Date().toISOString().slice(0, 10);
  const [range, setRange] = useState('today'); // 'today' | '7days' | 'month' | 'custom'
  const [startDate, setStartDate] = useState(todayStr);
  const [endDate, setEndDate] = useState(todayStr);
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const applyPreset = (preset) => {
    setRange(preset);
    const now = new Date();
    const end = now.toISOString().slice(0, 10);
    if (preset === 'today') {
      setStartDate(end);
      setEndDate(end);
    } else if (preset === '7days') {
      const d = new Date();
      d.setDate(d.getDate() - 6);
      setStartDate(d.toISOString().slice(0, 10));
      setEndDate(end);
    } else if (preset === 'month') {
      const d = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(d.toISOString().slice(0, 10));
      setEndDate(end);
    }
  };

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setLoadError('');
    getSalesReport(shop.id, startDate, endDate)
      .then((data) => {
        if (mounted) setReport(data);
      })
      .catch((err) => {
        if (mounted) setLoadError(err?.message || 'Report load karne mein error aaya.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [shop.id, startDate, endDate]);

  const handleExportCSV = () => {
    if (!report?.invoices?.length) return;
    const headers = [
      'Invoice No',
      'Date',
      'Customer',
      'Payment Mode',
      'Subtotal',
      'GST',
      'Grand Total',
      'Paid',
    ];
    const rows = report.invoices.map((inv) => [
      inv.invoice_no,
      new Date(inv.invoice_date).toLocaleDateString('en-IN'),
      `"${inv.customer_name || 'Walk-in'}"`,
      inv.payment_mode,
      inv.subtotal,
      inv.tax_amount,
      inv.grand_total,
      inv.paid_amount,
    ]);
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `SarvKhata-Report-${startDate}-to-${endDate}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {loadError && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-medium">
          {loadError}
        </div>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-orange-600" />
            <span>{t('reportsTitle')}</span>
          </h2>
          <p className="text-sm text-slate-600">
            {t('reportsSubtitle')}
          </p>
        </div>

        <button
          onClick={handleExportCSV}
          disabled={!report?.invoices?.length}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold disabled:opacity-50 self-start"
        >
          <Download className="h-4 w-4" />
          <span>{t('reportsExportCsv')}</span>
        </button>
      </div>

      {/* Date Range Filter */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start">
          {[
            { id: 'today', label: t('reportsToday') },
            { id: '7days', label: t('reportsLast7Days') },
            { id: 'month', label: t('reportsThisMonth') },
            { id: 'custom', label: t('reportsCustom') },
          ].map((p) => (
            <button
              key={p.id}
              onClick={() => applyPreset(p.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                range === p.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2 text-xs">
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setRange('custom');
              setStartDate(e.target.value);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
          <span className="text-slate-400">to</span>
          <input
            type="date"
            value={endDate}
            onChange={(e) => {
              setRange('custom');
              setEndDate(e.target.value);
            }}
            className="px-2.5 py-1.5 rounded-lg border border-slate-300"
          />
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-7 w-7 text-orange-600 animate-spin" />
        </div>
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">{t('reportsTotalSales')}</div>
              <div className="text-lg font-bold text-slate-900 mt-1">
                {formatINR(report?.totalSales)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">{t('reportsCashUpi')}</div>
              <div className="text-lg font-bold text-emerald-600 mt-1">
                {formatINR(report?.cashUpiCollected)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">{t('reportsUdhaarGiven')}</div>
              <div className="text-lg font-bold text-red-600 mt-1">
                {formatINR(report?.udhaarGiven)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">{t('reportsGstCollected')}</div>
              <div className="text-lg font-bold text-slate-900 mt-1">
                {formatINR(report?.totalGst)}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4 col-span-2 lg:col-span-1">
              <div className="text-xs text-slate-500">{t('reportsEstProfit')}</div>
              <div className="text-lg font-bold text-sky-600 mt-1">
                {formatINR(report?.estimatedProfit)}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Top Selling Items Table */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 font-bold text-slate-900 text-sm">
                {t('reportsTopItems')}
              </div>
              {report?.topItems?.length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  Is date range me koi sale nahi hai.
                </p>
              ) : (
                <table className="w-full text-left border-collapse text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2 px-3.5">Item</th>
                      <th className="py-2 px-3 text-right">Qty</th>
                      <th className="py-2 px-3.5 text-right">Revenue (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {report.topItems.map((it) => (
                      <tr key={it.name} className="hover:bg-slate-50/80">
                        <td className="py-2 px-3.5 font-medium text-slate-900">
                          {it.name}
                        </td>
                        <td className="py-2 px-3 text-right tabular-nums text-xs text-slate-600">
                          {it.qty}
                        </td>
                        <td className="py-2 px-3.5 text-right tabular-nums font-bold text-slate-900">
                          {formatINR(it.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            {/* Payment Mode Breakup Table */}
            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 font-bold text-slate-900 text-sm">
                {t('reportsPaymentBreakup')}
              </div>
              <table className="w-full text-left border-collapse text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2 px-3.5">Mode</th>
                    <th className="py-2 px-3.5 text-right">Amount (₹)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {Object.entries(report?.paymentBreakup || {}).map(
                    ([mode, amt]) => (
                      <tr key={mode} className="hover:bg-slate-50/80">
                        <td className="py-2 px-3.5 uppercase font-semibold text-xs text-slate-600">
                          {mode}
                        </td>
                        <td className="py-2 px-3.5 text-right tabular-nums font-bold text-slate-900">
                          {formatINR(amt)}
                        </td>
                      </tr>
                    )
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

