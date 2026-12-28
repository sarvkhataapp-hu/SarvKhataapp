import { useState, useEffect, useMemo } from 'react';
import {
  Search,
  BookOpen,
  ArrowLeft,
  Plus,
  Minus,
  MessageCircle,
  Loader2,
  X,
  Printer,
  RefreshCw,
} from 'lucide-react';
import { getShopParties } from '../services/partyService';
import {
  getPartyLedger,
  addKhataEntry,
  recalculatePartyBalance,
} from '../services/khataService';
import { formatINR } from '../utils/formatters';
import { useLanguage } from '../i18n/LanguageContext';

export default function KhataPage({ shop }) {
  const { t } = useLanguage();
  const [parties, setParties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all'); // 'all' | 'due' | 'settled'

  // Selected Party Passbook
  const [selectedParty, setSelectedParty] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  // Entry Modal
  const [entryModal, setEntryModal] = useState(null); // 'debit' | 'credit' | null
  const [entryForm, setEntryForm] = useState({
    amount: '',
    payment_mode: 'cash',
    note: '',
    entry_date: new Date().toISOString().slice(0, 10),
  });
  const [savingEntry, setSavingEntry] = useState(false);
  const [recalculating, setRecalculating] = useState(false);
  const [statementOpen, setStatementOpen] = useState(false);
  const [stmtStart, setStmtStart] = useState('');
  const [stmtEnd, setStmtEnd] = useState('');

  const loadParties = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const data = await getShopParties(shop.id);
      setParties(data);
    } catch (err) {
      setLoadError(err?.message || 'Khata data load karne mein error aaya.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadParties();
  }, [shop.id]);

  const openPassbook = async (party) => {
    setSelectedParty(party);
    setLedgerLoading(true);
    try {
      const entries = await getPartyLedger(shop.id, party.id);
      setLedger(entries);
    } catch (err) {
      setLoadError(err?.message || 'Passbook load karne mein error aaya.');
    } finally {
      setLedgerLoading(false);
    }
  };

  const kpis = useMemo(() => {
    let receivable = 0;
    let payable = 0;
    for (const p of parties) {
      const bal = Number(p.current_balance || 0);
      if (bal > 0) receivable += bal;
      if (bal < 0) payable += Math.abs(bal);
    }
    return {
      receivable,
      payable,
      net: receivable - payable,
    };
  }, [parties]);

  const filteredParties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parties.filter((p) => {
      const bal = Number(p.current_balance || 0);
      if (filter === 'due' && bal === 0) return false;
      if (filter === 'settled' && bal !== 0) return false;
      if (!q) return true;
      return (
        p.name?.toLowerCase().includes(q) ||
        p.phone?.toLowerCase().includes(q)
      );
    });
  }, [parties, search, filter]);

  const handleSaveEntry = async (e) => {
    e.preventDefault();
    if (!selectedParty || !entryModal) return;
    setSavingEntry(true);
    try {
      await addKhataEntry(shop.id, {
        party_id: selectedParty.id,
        entry_type: entryModal,
        amount: Number(entryForm.amount),
        payment_mode: entryForm.payment_mode,
        note: entryForm.note,
        entry_date: new Date(entryForm.entry_date).toISOString(),
      });

      const delta =
        entryModal === 'debit'
          ? Number(entryForm.amount)
          : -Number(entryForm.amount);
      const updatedParty = {
        ...selectedParty,
        current_balance: Number(selectedParty.current_balance || 0) + delta,
      };
      setSelectedParty(updatedParty);
      setParties((prev) =>
        prev.map((p) => (p.id === updatedParty.id ? updatedParty : p))
      );

      const refreshedLedger = await getPartyLedger(shop.id, selectedParty.id);
      setLedger(refreshedLedger);
      setEntryModal(null);
      setEntryForm({
        amount: '',
        payment_mode: 'cash',
        note: '',
        entry_date: new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      alert(err.message || 'Entry save karne me error aaya.');
    } finally {
      setSavingEntry(false);
    }
  };

  const handleRecalculate = async () => {
    if (!selectedParty) return;
    setRecalculating(true);
    try {
      const updated = await recalculatePartyBalance(shop.id, selectedParty.id);
      setSelectedParty(updated);
      setParties((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p))
      );
    } catch (err) {
      alert(err.message || 'Recalculate karne me error aaya.');
    } finally {
      setRecalculating(false);
    }
  };

  const handleWhatsAppReminder = (party) => {
    const bal = Number(party.current_balance || 0);
    const msg = encodeURIComponent(
      `Namaste ${party.name} ji,\n${shop?.shop_name || 'SarvKhata'} par aapka ${formatINR(bal)} udhaar baki hai. Kripya jald jama karwane ki kripa karein.\nDhanyawad!`
    );
    const phone = party.phone?.replace(/\D/g, '');
    const url = phone
      ? `https://wa.me/91${phone.slice(-10)}?text=${msg}`
      : `https://wa.me/?text=${msg}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  // Passbook View
  if (selectedParty) {
    const bal = Number(selectedParty.current_balance || 0);
    let running = 0;

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => setSelectedParty(null)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Wapas Khata List</span>
          </button>

          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleRecalculate}
              disabled={recalculating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold"
              title="Recalculate Balance"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${recalculating ? 'animate-spin' : ''}`}
              />
              <span>Recalculate</span>
            </button>
            <button
              onClick={() => setStatementOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print Statement</span>
            </button>
            {bal > 0 && (
              <button
                onClick={() => handleWhatsAppReminder(selectedParty)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp Reminder</span>
              </button>
            )}
          </div>
        </div>

        {/* Party Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {selectedParty.name}
            </h2>
            <p className="text-xs text-slate-500">
              {selectedParty.phone || 'No Phone'} •{' '}
              {selectedParty.party_type?.toUpperCase()}
            </p>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-xs text-slate-500">Current Balance</div>
            <div
              className={`text-xl font-bold ${
                bal > 0
                  ? 'text-emerald-600'
                  : bal < 0
                  ? 'text-red-600'
                  : 'text-slate-700'
              }`}
            >
              {formatINR(Math.abs(bal))}{' '}
              <span className="text-xs font-semibold">
                {bal > 0 ? '(Lena Hai)' : bal < 0 ? '(Dena Hai)' : '(Settled)'}
              </span>
            </div>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => setEntryModal('debit')}
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 font-semibold text-sm transition"
          >
            <Plus className="h-4 w-4" />
            <span>Udhaar Diya (Debit)</span>
          </button>
          <button
            onClick={() => setEntryModal('credit')}
            className="flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 font-semibold text-sm transition"
          >
            <Minus className="h-4 w-4" />
            <span>Jama Liya (Credit)</span>
          </button>
        </div>

        {/* Passbook Entries Table */}
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 font-semibold text-sm text-slate-900">
            Passbook / Ledger Entries
          </div>

          {ledgerLoading ? (
            <div className="p-8 flex justify-center">
              <Loader2 className="h-6 w-6 text-orange-600 animate-spin" />
            </div>
          ) : ledger.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Abhi tak koi transaction nahi hai.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[600px]">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3.5">Date</th>
                    <th className="py-2.5 px-3">Particulars / Ref</th>
                    <th className="py-2.5 px-3 text-right">Debit (Diya)</th>
                    <th className="py-2.5 px-3 text-right">Credit (Liya)</th>
                    <th className="py-2.5 px-3.5 text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {ledger.map((entry) => {
                    const isDebit = entry.entry_type === 'debit';
                    running += isDebit
                      ? Number(entry.amount)
                      : -Number(entry.amount);
                    return (
                      <tr key={entry.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-2.5 px-3.5 text-xs text-slate-600 whitespace-nowrap">
                          {new Date(entry.entry_date).toLocaleDateString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-medium text-slate-900">
                            {entry.note ||
                              (isDebit ? 'Udhaar Diya' : 'Jama Liya')}
                          </div>
                          <div className="text-[11px] text-slate-500">
                            {entry.payment_mode?.toUpperCase()}
                            {entry.invoices?.invoice_no
                              ? ` • ${entry.invoices.invoice_no}`
                              : ''}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-red-600 tabular-nums">
                          {isDebit ? formatINR(entry.amount) : '-'}
                        </td>
                        <td className="py-2.5 px-3 text-right font-semibold text-emerald-600 tabular-nums">
                          {!isDebit ? formatINR(entry.amount) : '-'}
                        </td>
                        <td className="py-2.5 px-3.5 text-right font-bold text-slate-900 tabular-nums">
                          {formatINR(running)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Print Statement Modal */}
        {statementOpen && (
          <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-xl max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
              <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-slate-50">
                <div className="flex items-center gap-2 text-xs">
                  <input
                    type="date"
                    value={stmtStart}
                    onChange={(e) => setStmtStart(e.target.value)}
                    className="px-2 py-1 rounded-lg border border-slate-300"
                  />
                  <span>to</span>
                  <input
                    type="date"
                    value={stmtEnd}
                    onChange={(e) => setStmtEnd(e.target.value)}
                    className="px-2 py-1 rounded-lg border border-slate-300"
                  />
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    Print
                  </button>
                  <button
                    onClick={() => setStatementOpen(false)}
                    className="p-1 rounded-lg text-slate-400 hover:bg-slate-200"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              </div>

              <div id="invoice-print-area" className="p-5 overflow-y-auto text-xs space-y-3">
                <div className="text-center border-b border-slate-300 pb-2">
                  <div className="font-bold text-base uppercase">{shop?.shop_name}</div>
                  <div className="text-slate-600">Account Statement: {selectedParty.name}</div>
                </div>
                <table className="w-full border-collapse">
                  <thead>
                    <tr className="border-b border-slate-300 text-left">
                      <th className="py-1">Date</th>
                      <th className="py-1">Particulars</th>
                      <th className="py-1 text-right">Debit (+)</th>
                      <th className="py-1 text-right">Credit (-)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {ledger
                      .filter((e) => {
                        const d = e.entry_date?.slice(0, 10);
                        if (stmtStart && d < stmtStart) return false;
                        if (stmtEnd && d > stmtEnd) return false;
                        return true;
                      })
                      .map((e) => (
                        <tr key={e.id} className="border-b border-slate-100">
                          <td className="py-1">
                            {new Date(e.entry_date).toLocaleDateString('en-IN')}
                          </td>
                          <td className="py-1">{e.note || e.entry_type}</td>
                          <td className="py-1 text-right">
                            {e.entry_type === 'debit' ? formatINR(e.amount) : '-'}
                          </td>
                          <td className="py-1 text-right">
                            {e.entry_type === 'credit' ? formatINR(e.amount) : '-'}
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
                <div className="border-t border-slate-300 pt-2 flex justify-between font-bold text-sm">
                  <span>Closing Balance:</span>
                  <span>{formatINR(selectedParty.current_balance)}</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Add Entry Modal */}
        {entryModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900">
                  {entryModal === 'debit'
                    ? 'Udhaar Diya (Debit)'
                    : 'Jama Liya (Credit)'}
                </h3>
                <button
                  onClick={() => setEntryModal(null)}
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <form onSubmit={handleSaveEntry} className="space-y-3 text-sm">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Amount (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={entryForm.amount}
                    onChange={(e) =>
                      setEntryForm({ ...entryForm, amount: e.target.value })
                    }
                    placeholder="500"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Mode
                    </label>
                    <select
                      value={entryForm.payment_mode}
                      onChange={(e) =>
                        setEntryForm({
                          ...entryForm,
                          payment_mode: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                    >
                      <option value="cash">Cash</option>
                      <option value="upi">UPI</option>
                      <option value="card">Card</option>
                      <option value="udhaar">Udhaar</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Date
                    </label>
                    <input
                      type="date"
                      value={entryForm.entry_date}
                      onChange={(e) =>
                        setEntryForm({
                          ...entryForm,
                          entry_date: e.target.value,
                        })
                      }
                      className="w-full px-3 py-2 rounded-xl border border-slate-300"
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Note (Optional)
                  </label>
                  <input
                    type="text"
                    value={entryForm.note}
                    onChange={(e) =>
                      setEntryForm({ ...entryForm, note: e.target.value })
                    }
                    placeholder="Bill / Payment details"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
                  />
                </div>

                <button
                  type="submit"
                  disabled={savingEntry}
                  className={`w-full py-2.5 rounded-xl text-white font-semibold ${
                    entryModal === 'debit'
                      ? 'bg-red-600 hover:bg-red-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  } disabled:opacity-60`}
                >
                  {savingEntry ? 'Saving...' : 'Save Entry'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  // Main Khata List View
  return (
    <div className="space-y-5">
      {loadError && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-medium">
          {loadError}
        </div>
      )}
      <div>
        <h2 className="text-xl font-bold text-slate-900">
          {t('khataTitle')}
        </h2>
        <p className="text-sm text-slate-600">
          {t('khataSubtitle')}
        </p>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">
            {t('khataReceivable')}
          </div>
          <div className="text-xl font-bold text-emerald-600 mt-1">
            {formatINR(kpis.receivable)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">
            {t('khataPayable')}
          </div>
          <div className="text-xl font-bold text-red-600 mt-1">
            {formatINR(kpis.payable)}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4">
          <div className="text-xs text-slate-500 font-medium">
            {t('khataNet')}
          </div>
          <div className="text-xl font-bold text-slate-900 mt-1">
            {formatINR(kpis.net)}
          </div>
        </div>
      </div>

      {/* Search & Filter */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Party naam ya phone se khojein..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start">
          {[
            { id: 'all', label: 'All' },
            { id: 'due', label: 'Udhaar Baki' },
            { id: 'settled', label: 'Settled' },
          ].map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                filter === f.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Party List */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-7 w-7 text-orange-600 animate-spin" />
        </div>
      ) : filteredParties.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <BookOpen className="h-10 w-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-700">
            Koi party nahi mili.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[540px]">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3.5">Party Name</th>
                  <th className="py-2.5 px-3">Phone</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3.5 text-right">Net Balance (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredParties.map((party) => {
                  const bal = Number(party.current_balance || 0);
                  return (
                    <tr
                      key={party.id}
                      onClick={() => openPassbook(party)}
                      className="hover:bg-slate-50/80 cursor-pointer transition"
                    >
                      <td className="py-2.5 px-3.5 font-semibold text-slate-900">
                        {party.name}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-500">
                        {party.phone || '-'}
                      </td>
                      <td className="py-2.5 px-3 text-xs uppercase font-semibold text-slate-600">
                        {party.party_type}
                      </td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums">
                        <span
                          className={`font-bold ${
                            bal > 0
                              ? 'text-emerald-600'
                              : bal < 0
                              ? 'text-red-600'
                              : 'text-slate-500'
                          }`}
                        >
                          {formatINR(Math.abs(bal))}
                        </span>
                        <span className="text-[11px] text-slate-400 ml-1.5">
                          {bal > 0 ? '(Lena)' : bal < 0 ? '(Dena)' : '(Settled)'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

