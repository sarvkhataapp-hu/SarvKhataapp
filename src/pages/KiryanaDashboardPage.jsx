import { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Plus,
  ArrowUpCircle,
  ArrowDownCircle,
  ArrowLeft,
  MessageCircle,
  Trash2,
  Loader2,
  X,
  Phone,
  MapPin,
} from 'lucide-react';
import { getShopParties, saveParty } from '../services/partyService';
import {
  getPartyLedger,
  addKhataEntry,
  getTodayCollectedAmount,
  deleteKhataEntry,
} from '../services/khataService';
import { formatINR } from '../utils/formatters';

export default function KiryanaDashboardPage({ shop }) {
  const [customers, setCustomers] = useState([]);
  const [collectedToday, setCollectedToday] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [search, setSearch] = useState('');

  // Add Customer Modal
  const [addCustOpen, setAddCustOpen] = useState(false);
  const [custForm, setCustForm] = useState({
    name: '',
    phone: '',
    address: '',
    current_balance: '',
  });
  const [savingCust, setSavingCust] = useState(false);

  // Customer Detail / Passbook
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [ledger, setLedger] = useState([]);
  const [ledgerLoading, setLedgerLoading] = useState(false);

  // Transaction Modal ('debit' = GAVE / उधार दिया, 'credit' = GOT / पैसे मिले)
  const [txModal, setTxModal] = useState(null);
  const [txForm, setTxForm] = useState({
    amount: '',
    note: '',
    entry_date: new Date().toISOString().slice(0, 10),
  });
  const [savingTx, setSavingTx] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setLoadError('');
    try {
      const [partiesData, todayGot] = await Promise.all([
        getShopParties(shop.id),
        getTodayCollectedAmount(shop.id),
      ]);
      setCustomers(partiesData.filter((p) => p.party_type === 'customer'));
      setCollectedToday(todayGot);
    } catch (err) {
      setLoadError(err?.message || 'Data load karne mein error aaya.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [shop.id]);

  const totalPending = useMemo(
    () =>
      customers.reduce(
        (sum, c) =>
          Number(c.current_balance || 0) > 0
            ? sum + Number(c.current_balance)
            : sum,
        0
      ),
    [customers]
  );

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        c.name?.toLowerCase().includes(q) || c.phone?.includes(search.trim())
    );
  }, [customers, search]);

  const openCustomerDetail = async (cust) => {
    setSelectedCustomer(cust);
    setLedgerLoading(true);
    try {
      const entries = await getPartyLedger(shop.id, cust.id);
      setLedger(entries);
    } finally {
      setLedgerLoading(false);
    }
  };

  const handleAddCustomer = async (e) => {
    e.preventDefault();
    if (!custForm.name.trim()) return;
    setSavingCust(true);
    try {
      const created = await saveParty(shop.id, {
        ...custForm,
        party_type: 'customer',
      });
      setCustomers((prev) =>
        [...prev, created].sort((a, b) => a.name.localeCompare(b.name))
      );
      setCustForm({ name: '', phone: '', address: '', current_balance: '' });
      setAddCustOpen(false);
    } catch (err) {
      alert(err.message || 'ग्राहक जोड़ने में त्रुटि आई।');
    } finally {
      setSavingCust(false);
    }
  };

  const handleAddTx = async (e) => {
    e.preventDefault();
    if (!selectedCustomer || !txModal) return;
    setSavingTx(true);
    try {
      await addKhataEntry(shop.id, {
        party_id: selectedCustomer.id,
        entry_type: txModal,
        amount: Number(txForm.amount),
        payment_mode: 'cash',
        note: txForm.note,
        entry_date: new Date(txForm.entry_date).toISOString(),
      });

      const delta =
        txModal === 'debit' ? Number(txForm.amount) : -Number(txForm.amount);
      const updated = {
        ...selectedCustomer,
        current_balance: Number(selectedCustomer.current_balance || 0) + delta,
      };
      setSelectedCustomer(updated);
      setCustomers((prev) =>
        prev.map((c) => (c.id === updated.id ? updated : c))
      );
      if (
        txModal === 'credit' &&
        txForm.entry_date === new Date().toISOString().slice(0, 10)
      ) {
        setCollectedToday((prev) => prev + Number(txForm.amount));
      }

      const entries = await getPartyLedger(shop.id, selectedCustomer.id);
      setLedger(entries);
      setTxModal(null);
      setTxForm({
        amount: '',
        note: '',
        entry_date: new Date().toISOString().slice(0, 10),
      });
    } catch (err) {
      alert(err.message || 'लेन-देन दर्ज करने में गड़बड़ हुई।');
    } finally {
      setSavingTx(false);
    }
  };

  const handleDeleteTx = async (entry) => {
    if (!window.confirm('क्या आप इस लेन-देन को हटाना चाहते हैं?')) return;
    try {
      const updatedParty = await deleteKhataEntry(shop.id, entry);
      setSelectedCustomer(updatedParty);
      setCustomers((prev) =>
        prev.map((c) => (c.id === updatedParty.id ? updatedParty : c))
      );
      setLedger((prev) => prev.filter((e) => e.id !== entry.id));
    } catch (err) {
      alert(err.message || 'लेन-देन हटाने में परेशानी आई।');
    }
  };

  const handleWhatsAppReminder = (cust) => {
    const bal = Number(cust.current_balance || 0);
    const msg = encodeURIComponent(
      `नमस्ते ${cust.name} जी,\n${shop?.shop_name || 'हमारी दुकान'} पर आपका ${formatINR(bal)} बकाया है। कृपया जल्द जमा करवाने की कृपा करें।\nधन्यवाद!`
    );
    const phone = cust.phone?.replace(/\D/g, '');
    const url = phone
      ? `https://wa.me/91${phone.slice(-10)}?text=${msg}`
      : `https://wa.me/?text=${msg}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  if (selectedCustomer) {
    const bal = Number(selectedCustomer.current_balance || 0);
    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="flex items-center justify-between gap-2">
          <button
            onClick={() => setSelectedCustomer(null)}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>वापस सूची</span>
          </button>

          {bal > 0 && (
            <button
              onClick={() => handleWhatsAppReminder(selectedCustomer)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold shadow-xs"
            >
              <MessageCircle className="h-4 w-4" />
              <span>WhatsApp Reminder</span>
            </button>
          )}
        </div>

        {/* Customer Header Card */}
        <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-xl font-bold text-slate-900">
              {selectedCustomer.name}
            </h2>
            <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-1">
              {selectedCustomer.phone && (
                <span className="inline-flex items-center gap-1">
                  <Phone className="h-3.5 w-3.5" />
                  {selectedCustomer.phone}
                </span>
              )}
              {selectedCustomer.address && (
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" />
                  {selectedCustomer.address}
                </span>
              )}
            </div>
          </div>

          <div className="text-left sm:text-right">
            <div className="text-xs text-slate-500">कुल बकाया / जमा</div>
            <div
              className={`text-2xl font-extrabold ${
                bal > 0
                  ? 'text-rose-600'
                  : bal < 0
                  ? 'text-emerald-600'
                  : 'text-slate-700'
              }`}
            >
              {formatINR(Math.abs(bal))}{' '}
              <span className="text-xs font-semibold">
                {bal > 0 ? 'बाकी' : bal < 0 ? 'जमा' : ''}
              </span>
            </div>
          </div>
        </div>

        {/* GAVE / GOT Action Buttons */}
        <div className="grid grid-cols-2 gap-3">
          <button
            onClick={() => setTxModal('debit')}
            className="flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-sm shadow-sm transition"
          >
            <ArrowUpCircle className="h-5 w-5" />
            <span>उधार दिया (GAVE)</span>
          </button>
          <button
            onClick={() => setTxModal('credit')}
            className="flex items-center justify-center gap-2 py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-sm transition"
          >
            <ArrowDownCircle className="h-5 w-5" />
            <span>पैसे मिले (GOT)</span>
          </button>
        </div>

        {/* Transaction Timeline */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 font-bold text-sm text-slate-900">
            लेन-देन का इतिहास ({ledger.length})
          </div>
          {ledgerLoading ? (
            <div className="p-8 flex justify-center">
              <Loader2 className="h-6 w-6 text-orange-600 animate-spin" />
            </div>
          ) : ledger.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              अभी तक कोई लेन-देन नहीं हुआ है।
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {ledger.map((entry) => {
                const isGave = entry.entry_type === 'debit';
                return (
                  <div
                    key={entry.id}
                    className="p-3.5 flex items-center justify-between gap-3 text-sm hover:bg-slate-50"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {entry.note || (isGave ? 'उधार दिया' : 'पैसे मिले')}
                      </div>
                      <div className="text-xs text-slate-500">
                        {new Date(entry.entry_date).toLocaleDateString('en-IN')}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`font-bold ${
                          isGave ? 'text-rose-600' : 'text-emerald-600'
                        }`}
                      >
                        {isGave ? '+' : '-'} {formatINR(entry.amount)}
                      </span>
                      <button
                        onClick={() => handleDeleteTx(entry)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* GAVE / GOT Modal */}
        {txModal && (
          <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
            <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-slate-900">
                  {txModal === 'debit'
                    ? 'उधार दिया (GAVE)'
                    : 'पैसे मिले (GOT)'}
                </h3>
                <button
                  onClick={() => setTxModal(null)}
                  className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <form onSubmit={handleAddTx} className="space-y-3 text-sm">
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
                <input
                  type="date"
                  value={txForm.entry_date}
                  onChange={(e) =>
                    setTxForm({ ...txForm, entry_date: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
                />
                <input
                  type="text"
                  placeholder="विवरण (जैसे: चीनी, आटा)"
                  value={txForm.note}
                  onChange={(e) =>
                    setTxForm({ ...txForm, note: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
                />
                <button
                  type="submit"
                  disabled={savingTx}
                  className={`w-full py-3 rounded-xl text-white font-bold ${
                    txModal === 'debit'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  } disabled:opacity-60`}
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
    <div className="max-w-4xl mx-auto space-y-5">
      {loadError && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700 font-medium">
          {loadError}
        </div>
      )}
      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:gap-4">
        <div className="bg-gradient-to-br from-rose-50 to-rose-100/50 border border-rose-100 rounded-2xl p-4 sm:p-5 relative overflow-hidden">
          <div className="text-xs font-bold text-rose-700 uppercase tracking-wider">
            कुल बकाया राशि 🔴
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-rose-600 mt-1.5">
            {formatINR(totalPending)}
          </div>
          <div className="text-[11px] font-medium text-rose-500 mt-2">
            ग्राहकों से लेनी है
          </div>
        </div>

        <div className="bg-gradient-to-br from-emerald-50 to-emerald-100/50 border border-emerald-100 rounded-2xl p-4 sm:p-5 relative overflow-hidden">
          <div className="text-xs font-bold text-emerald-700 uppercase tracking-wider">
            आज की कुल वसूली 🟢
          </div>
          <div className="text-2xl sm:text-3xl font-extrabold text-emerald-600 mt-1.5">
            {formatINR(collectedToday)}
          </div>
          <div className="text-[11px] font-medium text-emerald-600 mt-2">
            आज जमा हुए
          </div>
        </div>
      </div>

      {/* Search & Add Customer */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="नाम या फ़ोन नंबर से खोजें..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <button
          onClick={() => setAddCustOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-bold shadow-sm"
        >
          <Plus className="h-4 w-4" />
          <span>नया ग्राहक जोड़ें</span>
        </button>
      </div>

      {/* Customers List */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-7 w-7 text-orange-600 animate-spin" />
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center text-sm text-slate-500">
          कोई ग्राहक नहीं मिला। &quot;नया ग्राहक जोड़ें&quot; पर क्लिक करें।
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 divide-y divide-slate-100 overflow-hidden">
          {filteredCustomers.map((c) => {
            const bal = Number(c.current_balance || 0);
            return (
              <button
                key={c.id}
                onClick={() => openCustomerDetail(c)}
                className="w-full text-left p-4 hover:bg-slate-50 flex items-center justify-between gap-3 transition"
              >
                <div>
                  <div className="font-bold text-slate-900 text-sm sm:text-base">
                    {c.name}
                  </div>
                  <div className="text-xs text-slate-500">
                    {c.phone || 'फ़ोन नंबर नहीं'}
                  </div>
                </div>
                <div className="text-right">
                  <div
                    className={`font-extrabold text-sm sm:text-base ${
                      bal > 0
                        ? 'text-rose-600'
                        : bal < 0
                        ? 'text-emerald-600'
                        : 'text-slate-500'
                    }`}
                  >
                    {formatINR(Math.abs(bal))}
                  </div>
                  <div className="text-[11px] text-slate-400">
                    {bal > 0 ? 'बाकी है' : bal < 0 ? 'जमा है' : 'बराबर'}
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {/* Add Customer Modal */}
      {addCustOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">नया ग्राहक जोड़ें</h3>
              <button
                onClick={() => setAddCustOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddCustomer} className="space-y-3 text-sm">
              <input
                type="text"
                required
                placeholder="ग्राहक का नाम *"
                value={custForm.name}
                onChange={(e) =>
                  setCustForm({ ...custForm, name: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
              <input
                type="tel"
                placeholder="फ़ोन नंबर"
                value={custForm.phone}
                onChange={(e) =>
                  setCustForm({ ...custForm, phone: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
              <input
                type="text"
                placeholder="पता (Address)"
                value={custForm.address}
                onChange={(e) =>
                  setCustForm({ ...custForm, address: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
              <input
                type="number"
                step="0.01"
                placeholder="पुराना बकाया (₹) - Optional"
                value={custForm.current_balance}
                onChange={(e) =>
                  setCustForm({ ...custForm, current_balance: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
              <button
                type="submit"
                disabled={savingCust}
                className="w-full py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-bold disabled:opacity-60"
              >
                {savingCust ? 'Saving...' : 'ग्राहक सेव करें'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

