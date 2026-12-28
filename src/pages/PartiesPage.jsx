import { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Plus,
  Edit2,
  Users,
  X,
  Loader2,
  ArrowLeft,
  Printer,
  ReceiptIndianRupee,
  ArrowUpCircle,
  ArrowDownCircle,
} from 'lucide-react';
import {
  getShopParties,
  saveParty,
  getPartyInvoices,
} from '../services/partyService';
import { getPartyLedger, addKhataEntry } from '../services/khataService';
import { formatINR } from '../utils/formatters';
import InvoicePrintModal from '../components/InvoicePrintModal';
import { useLanguage } from '../i18n/LanguageContext';

const EMPTY_PARTY = {
  name: '',
  phone: '',
  address: '',
  gstin: '',
  drug_license_no: '',
  current_balance: '',
};

export default function PartiesPage({ shop }) {
  const { t } = useLanguage();
  const isDairy = shop?.shop_type === 'dairy';
  const tabs = isDairy
    ? [
        { id: 'farmer', label: 'Milk Farmers (Dudhiya)' },
        { id: 'customer', label: 'Customers' },
      ]
    : [
        { id: 'customer', label: 'Customers' },
        { id: 'supplier', label: 'Suppliers / Wholesalers' },
      ];

  const [activePartyTab, setActivePartyTab] = useState(tabs[0].id);
  const [parties, setParties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingParty, setEditingParty] = useState(null);
  const [form, setForm] = useState(EMPTY_PARTY);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Party Detail & Bills View
  const [selectedParty, setSelectedParty] = useState(null);
  const [detailTab, setDetailTab] = useState('passbook'); // 'passbook' | 'bills'
  const [partyInvoices, setPartyInvoices] = useState([]);
  const [partyLedger, setPartyLedger] = useState([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);
  const [printInvoice, setPrintInvoice] = useState(null);

  // Quick GAVE / GOT Entry Modal in Party Passbook
  const [txModal, setTxModal] = useState(null); // { entry_type: 'debit' | 'credit', label: string }
  const [txForm, setTxForm] = useState({
    amount: '',
    payment_mode: 'cash',
    note: '',
    entry_date: new Date().toISOString().slice(0, 10),
  });
  const [savingTx, setSavingTx] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    getShopParties(shop.id)
      .then((data) => {
        if (mounted) setParties(data);
      })
      .catch((err) => {
        if (mounted) setError(err.message || 'Parties load karne me error aaya.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [shop.id]);

  const filteredParties = useMemo(() => {
    const q = search.trim().toLowerCase();
    return parties.filter((p) => {
      if (p.party_type !== activePartyTab) return false;
      if (!q) return true;
      return (
        p.name?.toLowerCase().includes(q) ||
        p.phone?.toLowerCase().includes(q)
      );
    });
  }, [parties, activePartyTab, search]);

  const openAddModal = () => {
    setEditingParty(null);
    setForm(EMPTY_PARTY);
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (party) => {
    setEditingParty(party);
    setForm({
      name: party.name || '',
      phone: party.phone || '',
      address: party.address || '',
      gstin: party.gstin || '',
      drug_license_no: party.drug_license_no || '',
      current_balance: party.current_balance ?? '',
    });
    setError('');
    setModalOpen(true);
  };

  const handleSaveParty = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const saved = await saveParty(
        shop.id,
        {
          ...form,
          party_type: editingParty ? editingParty.party_type : activePartyTab,
        },
        editingParty?.id || null
      );
      if (editingParty) {
        setParties((prev) => prev.map((p) => (p.id === saved.id ? saved : p)));
      } else {
        setParties((prev) =>
          [...prev, saved].sort((a, b) => a.name.localeCompare(b.name))
        );
      }
      setModalOpen(false);
    } catch (err) {
      setError(err.message || 'Party save karne me error aaya.');
    } finally {
      setSaving(false);
    }
  };

  const openPartyDetail = async (party) => {
    setSelectedParty(party);
    setDetailTab('passbook');
    setInvoicesLoading(true);
    try {
      const [invs, ledger] = await Promise.all([
        getPartyInvoices(shop.id, party.id),
        getPartyLedger(shop.id, party.id),
      ]);
      setPartyInvoices(invs);
      setPartyLedger(ledger);
    } finally {
      setInvoicesLoading(false);
    }
  };

  const handleSaveTx = async (e) => {
    e.preventDefault();
    if (!selectedParty || !txModal) return;
    setSavingTx(true);
    try {
      await addKhataEntry(shop.id, {
        party_id: selectedParty.id,
        entry_type: txModal.entry_type,
        amount: Number(txForm.amount),
        payment_mode: txForm.payment_mode,
        note: txForm.note,
        entry_date: new Date(txForm.entry_date).toISOString(),
      });

      const delta =
        txModal.entry_type === 'debit'
          ? Number(txForm.amount)
          : -Number(txForm.amount);
      const updated = {
        ...selectedParty,
        current_balance: Number(selectedParty.current_balance || 0) + delta,
      };
      setSelectedParty(updated);
      setParties((prev) =>
        prev.map((p) => (p.id === updated.id ? updated : p))
      );

      const refreshed = await getPartyLedger(shop.id, selectedParty.id);
      setPartyLedger(refreshed);
      setTxModal(null);
      setTxForm({
        amount: '',
        payment_mode: 'cash',
        note: '',
        entry_date: new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      alert(err.message || 'Entry save karne me error aaya.');
    } finally {
      setSavingTx(false);
    }
  };

  const renderBalanceBadge = (balance) => {
    const bal = Number(balance || 0);
    if (bal > 0) {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
          {formatINR(bal)} To Receive
        </span>
      );
    }
    if (bal < 0) {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
          {formatINR(Math.abs(bal))} To Pay
        </span>
      );
    }
    return (
      <span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium bg-slate-100 text-slate-600">
        {formatINR(0)} Settled
      </span>
    );
  };

  if (selectedParty) {
    let runningBal = 0;

    return (
      <div className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <button
            onClick={() => setSelectedParty(null)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Wapas Parties List</span>
          </button>
          {renderBalanceBadge(selectedParty.current_balance)}
        </div>

        {/* Party Info Card */}
        <div className="bg-white rounded-xl border border-slate-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {selectedParty.name}
            </h2>
            <div className="text-xs text-slate-500 mt-0.5 flex flex-wrap gap-x-3 gap-y-0.5">
              <span>{selectedParty.phone || 'No Phone'}</span>
              <span className="uppercase font-semibold">
                {selectedParty.party_type}
              </span>
              {selectedParty.gstin && <span>GSTIN: {selectedParty.gstin}</span>}
              {selectedParty.drug_license_no && (
                <span>DL: {selectedParty.drug_license_no}</span>
              )}
              {selectedParty.address && <span>{selectedParty.address}</span>}
            </div>
          </div>
          <div className="text-xs text-slate-500">
            Total Bills: <strong>{partyInvoices.length}</strong>
          </div>
        </div>

        {/* GAVE / GOT Action Buttons */}
        <div className="grid grid-cols-2 gap-3">
          {selectedParty.party_type === 'supplier' ? (
            <>
              <button
                onClick={() =>
                  setTxModal({
                    entry_type: 'credit',
                    label: 'माल लिया / उधार (GOT)',
                  })
                }
                className="flex items-center justify-center gap-2 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-sm transition"
              >
                <ArrowDownCircle className="h-4 w-4" />
                <span>माल लिया / उधार (GOT)</span>
              </button>
              <button
                onClick={() =>
                  setTxModal({
                    entry_type: 'debit',
                    label: 'पेमेंट दी (GAVE)',
                  })
                }
                className="flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition"
              >
                <ArrowUpCircle className="h-4 w-4" />
                <span>पेमेंट दी (GAVE)</span>
              </button>
            </>
          ) : (
            <>
              <button
                onClick={() =>
                  setTxModal({
                    entry_type: 'debit',
                    label: 'उधार दिया (GAVE)',
                  })
                }
                className="flex items-center justify-center gap-2 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-sm transition"
              >
                <ArrowUpCircle className="h-4 w-4" />
                <span>उधार दिया (GAVE)</span>
              </button>
              <button
                onClick={() =>
                  setTxModal({
                    entry_type: 'credit',
                    label: 'पैसे मिले (GOT)',
                  })
                }
                className="flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition"
              >
                <ArrowDownCircle className="h-4 w-4" />
                <span>पैसे मिले (GOT)</span>
              </button>
            </>
          )}
        </div>

        {/* Detail Tabs: Passbook vs All Bills */}
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start w-fit">
          <button
            onClick={() => setDetailTab('passbook')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition ${
              detailTab === 'passbook'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            Passbook / Khata ({partyLedger.length})
          </button>
          <button
            onClick={() => setDetailTab('bills')}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition ${
              detailTab === 'bills'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600'
            }`}
          >
            All Bills ({partyInvoices.length})
          </button>
        </div>

        {detailTab === 'passbook' ? (
          /* Party Passbook Table */
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 font-semibold text-sm text-slate-900">
              Passbook / Hisaab-Kitaab ({partyLedger.length})
            </div>

            {invoicesLoading ? (
              <div className="p-8 flex justify-center">
                <Loader2 className="h-6 w-6 text-orange-600 animate-spin" />
              </div>
            ) : partyLedger.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Abhi tak koi passbook entry nahi hai.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3.5">Date</th>
                      <th className="py-2.5 px-3">Particulars / Ref</th>
                      <th className="py-2.5 px-3 text-right">Udhaar / Debit (+)</th>
                      <th className="py-2.5 px-3 text-right">Jama / Credit (-)</th>
                      <th className="py-2.5 px-3.5 text-right">Balance (₹)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {partyLedger.map((entry) => {
                      const isDebit = entry.entry_type === 'debit';
                      runningBal += isDebit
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
                            {formatINR(runningBal)}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        ) : (
          /* Party Bills Table */
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 font-semibold text-sm text-slate-900 flex items-center gap-2">
            <ReceiptIndianRupee className="h-4 w-4 text-orange-600" />
            <span>All Bills ({partyInvoices.length})</span>
          </div>

          {invoicesLoading ? (
            <div className="p-8 flex justify-center">
              <Loader2 className="h-6 w-6 text-orange-600 animate-spin" />
            </div>
          ) : partyInvoices.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              Is party ke saath abhi tak koi bill nahi bana hai.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[640px]">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3.5">Bill No</th>
                    <th className="py-2.5 px-3">Type</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3 text-right">Items</th>
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3 text-right">Grand Total (₹)</th>
                    <th className="py-2.5 px-3 text-right">Paid (₹)</th>
                    <th className="py-2.5 px-3.5 text-right">View</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {partyInvoices.map((inv) => (
                    <tr
                      key={inv.id}
                      onClick={() => setPrintInvoice(inv)}
                      className="hover:bg-slate-50/80 cursor-pointer transition"
                    >
                      <td className="py-2.5 px-3.5 font-bold text-slate-900">
                        {inv.supplier_invoice_no || inv.invoice_no}
                        {inv.status === 'cancelled' && (
                          <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-bold">
                            CANCELLED
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-xs uppercase font-semibold text-slate-600">
                        {inv.invoice_type}
                      </td>
                      <td className="py-2.5 px-3 text-xs text-slate-500">
                        {new Date(inv.invoice_date).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-xs text-slate-600">
                        {inv.invoice_items?.length || 0}
                      </td>
                      <td className="py-2.5 px-3 text-xs uppercase font-semibold text-slate-600">
                        {inv.payment_mode}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                        {formatINR(inv.grand_total)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-xs text-slate-600 tabular-nums">
                        {formatINR(inv.paid_amount)}
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setPrintInvoice(inv);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                        >
                          <Printer className="h-3.5 w-3.5" />
                          <span>View</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
        )}

        {printInvoice && (
          <InvoicePrintModal
            shop={shop}
            invoice={printInvoice}
            onClose={() => setPrintInvoice(null)}
          />
        )}

        {txModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900">{txModal.label}</h3>
                <button
                  onClick={() => setTxModal(null)}
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleSaveTx} className="space-y-3 text-sm">
                <input
                  type="number"
                  step="0.01"
                  required
                  autoFocus
                  placeholder="राशि (₹)"
                  value={txForm.amount}
                  onChange={(e) =>
                    setTxForm({ ...txForm, amount: e.target.value })
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 font-bold text-base"
                />
                <div className="grid grid-cols-2 gap-2">
                  <select
                    value={txForm.payment_mode}
                    onChange={(e) =>
                      setTxForm({ ...txForm, payment_mode: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="cash">Cash</option>
                    <option value="upi">UPI</option>
                    <option value="bank">Bank</option>
                    <option value="udhaar">Udhaar</option>
                  </select>
                  <input
                    type="date"
                    value={txForm.entry_date}
                    onChange={(e) =>
                      setTxForm({ ...txForm, entry_date: e.target.value })
                    }
                    className="px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <input
                  type="text"
                  placeholder="विवरण (जैसे: बिल नं / सामान)"
                  value={txForm.note}
                  onChange={(e) =>
                    setTxForm({ ...txForm, note: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
                />
                <button
                  type="submit"
                  disabled={savingTx}
                  className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold disabled:opacity-60"
                >
                  {savingTx ? 'Saving...' : 'सेव करें'}
                </button>
              </form>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">
            {t('partiesTitle')}
          </h2>
          <p className="text-sm text-slate-600">
            {t('partiesSubtitle')}
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold shadow-sm transition"
        >
          <Plus className="h-4 w-4" />
          <span>{t('partiesAdd')}</span>
        </button>
      </div>

      {/* Role-based Tabs & Search */}
      <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActivePartyTab(tab.id)}
              className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold transition ${
                activePartyTab === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="relative flex-1 sm:max-w-xs">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Naam ya phone se khojein..."
            className="w-full pl-10 pr-4 py-2 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
      </div>

      {/* Parties List */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-7 w-7 text-orange-600 animate-spin" />
        </div>
      ) : filteredParties.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <Users className="h-10 w-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-700">
            Is category me koi party nahi mili.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            &quot;Nayi Party Jodein&quot; par click karke add karein.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[680px]">
              <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-3.5">Party Name &amp; Phone</th>
                  <th className="py-2.5 px-3">Role</th>
                  <th className="py-2.5 px-3">GSTIN / DL No.</th>
                  <th className="py-2.5 px-3">Address</th>
                  <th className="py-2.5 px-3 text-right">Net Balance (₹)</th>
                  <th className="py-2.5 px-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {filteredParties.map((party) => (
                  <tr
                    key={party.id}
                    onClick={() => openPartyDetail(party)}
                    className="hover:bg-slate-50/80 cursor-pointer transition"
                  >
                    <td className="py-2.5 px-3.5">
                      <div className="font-semibold text-slate-900">
                        {party.name}
                      </div>
                      {party.phone && (
                        <div className="text-xs text-slate-500">
                          {party.phone}
                        </div>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-xs uppercase font-semibold text-slate-600">
                      {party.party_type}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500">
                      {party.gstin && <div>GST: {party.gstin}</div>}
                      {party.drug_license_no && (
                        <div>DL: {party.drug_license_no}</div>
                      )}
                      {!party.gstin && !party.drug_license_no && '-'}
                    </td>
                    <td className="py-2.5 px-3 text-xs text-slate-500 max-w-[180px] truncate">
                      {party.address || '-'}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {renderBalanceBadge(party.current_balance)}
                    </td>
                    <td className="py-2.5 px-3.5 text-right">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          openEditModal(party);
                        }}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                        title="Edit"
                      >
                        <Edit2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Add / Edit Party Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-base">
                {editingParty ? 'Party Edit Karein' : 'Nayi Party Jodein'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveParty}
              className="p-5 overflow-y-auto space-y-4 text-sm"
            >
              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Party Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Jaise: Ramesh Kumar"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Phone Number
                </label>
                <input
                  type="tel"
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="9876543210"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Address
                </label>
                <input
                  type="text"
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Village / Mohalla / City"
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              <div className={editingParty ? 'grid grid-cols-1 gap-3' : 'grid grid-cols-2 gap-3'}>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    GSTIN (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.gstin}
                    onChange={(e) =>
                      setForm({ ...form, gstin: e.target.value.toUpperCase() })
                    }
                    placeholder="22AAAAA0000A1Z5"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 uppercase focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                {!editingParty && (
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Opening Balance (₹)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      value={form.current_balance}
                      onChange={(e) =>
                        setForm({ ...form, current_balance: e.target.value })
                      }
                      placeholder="0"
                      className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                )}
              </div>
              {!editingParty && (
                <p className="text-[11px] text-slate-500 -mt-2">
                  Positive (+) = Lena hai (To Receive), Negative (-) = Dena hai (To Pay)
                </p>
              )}

              {(editingParty?.party_type === 'supplier' ||
                (!editingParty && activePartyTab === 'supplier')) && (
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Drug License No (Optional)
                  </label>
                  <input
                    type="text"
                    value={form.drug_license_no}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        drug_license_no: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="RLF20B2023HR000592"
                    className="w-full px-3.5 py-2 rounded-xl border border-slate-300 uppercase focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              )}

              <div className="pt-2 flex gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold disabled:opacity-60"
                >
                  {saving ? 'Saving...' : 'Save Party'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
