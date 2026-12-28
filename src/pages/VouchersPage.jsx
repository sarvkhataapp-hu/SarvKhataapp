import { useState, useEffect, useMemo } from 'react';
import {
  FileCheck2,
  Plus,
  Printer,
  MessageCircle,
  Loader2,
  X,
} from 'lucide-react';
import { getShopParties } from '../services/partyService';
import {
  generateVoucherNo,
  getShopVouchers,
  createVoucher,
} from '../services/voucherService';
import { formatINR } from '../utils/formatters';
import { useLanguage } from '../i18n/LanguageContext';

export default function VouchersPage({ shop }) {
  const { t } = useLanguage();
  const [vouchers, setVouchers] = useState([]);
  const [parties, setParties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filterType, setFilterType] = useState('all'); // 'all' | 'receipt' | 'payment'

  // Form Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [voucherType, setVoucherType] = useState('receipt'); // 'receipt' | 'payment'
  const [voucherNo, setVoucherNo] = useState('');
  const [form, setForm] = useState({
    party_id: '',
    amount: '',
    payment_mode: 'cash',
    reference_no: '',
    notes: '',
    voucher_date: new Date().toISOString().slice(0, 10),
  });
  const [saving, setSaving] = useState(false);

  // Printable Voucher Slip
  const [printVoucher, setPrintVoucher] = useState(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    setLoadError('');
    Promise.all([getShopVouchers(shop.id), getShopParties(shop.id)])
      .then(([vData, pData]) => {
        if (!mounted) return;
        setVouchers(vData);
        setParties(pData);
      })
      .catch((err) => {
        if (mounted) setLoadError(err?.message || 'Vouchers load karne mein error aaya.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [shop.id]);

  const openNewVoucher = async (type) => {
    setVoucherType(type);
    try {
      const nextNo = await generateVoucherNo(shop.id);
      setVoucherNo(nextNo);
    } catch (err) {
      alert(err?.message || 'Voucher number generate karne mein error aaya.');
      return;
    }
    setForm({
      party_id: '',
      amount: '',
      payment_mode: 'cash',
      reference_no: '',
      notes: '',
      voucher_date: new Date().toISOString().slice(0, 10),
    });
    setModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!form.party_id || !form.amount) return;
    setSaving(true);
    try {
      const party = parties.find((p) => p.id === form.party_id);
      const created = await createVoucher(shop.id, {
        ...form,
        voucher_no: voucherNo,
        voucher_type: voucherType,
        party_name: party?.name,
        party_phone: party?.phone,
        voucher_date: new Date(form.voucher_date).toISOString(),
      });
      setVouchers((prev) => [created, ...prev]);
      setModalOpen(false);
      setPrintVoucher(created);
    } catch (err) {
      alert(err.message || 'Voucher save karne me error aaya.');
    } finally {
      setSaving(false);
    }
  };

  const filteredVouchers = useMemo(() => {
    if (filterType === 'all') return vouchers;
    return vouchers.filter((v) => v.voucher_type === filterType);
  }, [vouchers, filterType]);

  const handleWhatsAppShare = (v) => {
    const isReceipt = v.voucher_type === 'receipt';
    const msg = encodeURIComponent(
      `*${shop?.shop_name || 'SarvKhata'}*\n${isReceipt ? 'Receipt Voucher' : 'Payment Voucher'}: ${v.voucher_no}\nParty: ${v.parties?.name || '-'}\nAmount: ${formatINR(v.amount)}\nMode: ${v.payment_mode?.toUpperCase()}\nDate: ${new Date(v.voucher_date).toLocaleDateString('en-IN')}\nDhanyawad!`
    );
    const phone = v.parties?.phone?.replace(/\D/g, '');
    const url = phone
      ? `https://wa.me/91${phone.slice(-10)}?text=${msg}`
      : `https://wa.me/?text=${msg}`;
    window.open(url, '_blank', 'noopener,noreferrer');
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
            <FileCheck2 className="h-5 w-5 text-orange-600" />
            <span>{t('vouchersTitle')}</span>
          </h2>
          <p className="text-sm text-slate-600">
            {t('vouchersSubtitle')}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => openNewVoucher('receipt')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold"
          >
            <Plus className="h-4 w-4" />
            <span>{t('vouchersReceiptBtn')}</span>
          </button>
          <button
            onClick={() => openNewVoucher('payment')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold"
          >
            <Plus className="h-4 w-4" />
            <span>{t('vouchersPaymentBtn')}</span>
          </button>
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start w-fit">
        {[
          { id: 'all', label: `${t('vouchersAll')} (${vouchers.length})` },
          { id: 'receipt', label: t('vouchersReceipts') },
          { id: 'payment', label: t('vouchersPayments') },
        ].map((f) => (
          <button
            key={f.id}
            onClick={() => setFilterType(f.id)}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
              filterType === f.id
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {/* Voucher History */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-7 w-7 text-orange-600 animate-spin" />
        </div>
      ) : filteredVouchers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          {t('vouchersEmpty')}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[640px]">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3.5">Voucher No</th>
                  <th className="py-2.5 px-3">Date</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Party Name</th>
                  <th className="py-2.5 px-3">Mode &amp; Ref</th>
                  <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredVouchers.map((v) => {
                  const isReceipt = v.voucher_type === 'receipt';
                  return (
                    <tr key={v.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-2.5 px-3.5 font-bold text-slate-900">
                        {v.voucher_no}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-600">
                        {new Date(v.voucher_date).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3">
                        <span
                          className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                            isReceipt
                              ? 'bg-emerald-50 text-emerald-700'
                              : 'bg-orange-50 text-orange-700'
                          }`}
                        >
                          {isReceipt ? 'Receipt' : 'Payment'}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {v.parties?.name || 'Party'}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-500">
                        {v.payment_mode?.toUpperCase()}
                        {v.reference_no ? ` • ${v.reference_no}` : ''}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                        {formatINR(v.amount)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            onClick={() => handleWhatsAppShare(v)}
                            className="p-1.5 rounded-lg bg-emerald-50 text-emerald-600 hover:bg-emerald-100"
                            title="WhatsApp Share"
                          >
                            <MessageCircle className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setPrintVoucher(v)}
                            className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                            title="Print Slip"
                          >
                            <Printer className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* New Voucher Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">
                {voucherType === 'receipt'
                  ? 'Receipt Voucher (Jama)'
                  : 'Payment Voucher (Bhugtan)'}{' '}
                — {voucherNo}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3 text-sm">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Party *
                </label>
                <select
                  required
                  value={form.party_id}
                  onChange={(e) => setForm({ ...form, party_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">-- Select Party --</option>
                  {parties.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.party_type})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    placeholder="1000"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Date
                  </label>
                  <input
                    type="date"
                    value={form.voucher_date}
                    onChange={(e) =>
                      setForm({ ...form, voucher_date: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Payment Mode
                  </label>
                  <select
                    value={form.payment_mode}
                    onChange={(e) =>
                      setForm({ ...form, payment_mode: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank">Bank / NEFT</option>
                    <option value="cheque">Cheque</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Ref / UTR No
                  </label>
                  <input
                    type="text"
                    value={form.reference_no}
                    onChange={(e) =>
                      setForm({ ...form, reference_no: e.target.value })
                    }
                    placeholder="Optional"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Notes
                </label>
                <input
                  type="text"
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Optional"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold disabled:opacity-60"
              >
                {saving ? 'Saving...' : 'Save & Print Voucher'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Printable Voucher Slip Modal */}
      {printVoucher && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm overflow-hidden shadow-2xl">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200 bg-slate-50">
              <span className="font-bold text-xs text-slate-700">
                Voucher Slip
              </span>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold"
                >
                  <Printer className="h-3.5 w-3.5" />
                  Print
                </button>
                <button
                  onClick={() => setPrintVoucher(null)}
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-200"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div id="invoice-print-area" className="p-5 text-xs font-mono space-y-2">
              <div className="text-center border-b border-dashed border-slate-300 pb-2">
                <div className="font-bold text-sm uppercase">
                  {shop?.shop_name}
                </div>
                <div className="text-slate-500">
                  {printVoucher.voucher_type === 'receipt'
                    ? 'RECEIPT VOUCHER'
                    : 'PAYMENT VOUCHER'}
                </div>
              </div>
              <div className="flex justify-between">
                <span>No: {printVoucher.voucher_no}</span>
                <span>
                  {new Date(printVoucher.voucher_date).toLocaleDateString('en-IN')}
                </span>
              </div>
              <div>Party: {printVoucher.parties?.name || '-'}</div>
              <div>Mode: {printVoucher.payment_mode?.toUpperCase()}</div>
              {printVoucher.reference_no && (
                <div>Ref: {printVoucher.reference_no}</div>
              )}
              <div className="border-t border-dashed border-slate-300 pt-2 flex justify-between font-bold text-sm">
                <span>Amount:</span>
                <span>{formatINR(printVoucher.amount)}</span>
              </div>
              {printVoucher.notes && (
                <div className="text-slate-500">Note: {printVoucher.notes}</div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

