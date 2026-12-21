import { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Plus,
  Trash2,
  ReceiptIndianRupee,
  Printer,
  ShoppingCart,
  User,
  Loader2,
  CheckCircle2,
  X,
  Camera,
  PauseCircle,
  AlertTriangle,
  Edit2,
  Ban,
} from 'lucide-react';
import { getShopItems, getShopBatches } from '../services/itemService';
import { getShopParties } from '../services/partyService';
import {
  generateInvoiceNo,
  getShopInvoices,
  createInvoice,
  cancelSaleInvoice,
  updateSaleInvoice,
} from '../services/invoiceService';
import { formatINR } from '../utils/formatters';
import InvoicePrintModal from '../components/InvoicePrintModal';
import BarcodeScannerModal from '../components/BarcodeScannerModal';
import { useLanguage } from '../i18n/LanguageContext';

export default function BillingPage({ shop }) {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState('pos'); // 'pos' | 'history'
  const [items, setItems] = useState([]);
  const [batches, setBatches] = useState([]);
  const [parties, setParties] = useState([]);
  const [invoices, setInvoices] = useState([]);
  const [loading, setLoading] = useState(true);

  // POS State
  const [invoiceNo, setInvoiceNo] = useState('');
  const [search, setSearch] = useState('');
  const [cart, setCart] = useState([]);
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [withGst, setWithGst] = useState(true);
  const [discount, setDiscount] = useState('');
  const [paymentMode, setPaymentMode] = useState('cash');
  const [paidAmount, setPaidAmount] = useState('');
  const [paidTouched, setPaidTouched] = useState(false);
  const [splitCash, setSplitCash] = useState('');
  const [splitUpi, setSplitUpi] = useState('');
  const [splitCard, setSplitCard] = useState('');
  const [editingInvoiceId, setEditingInvoiceId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Medical Doctor & Patient Details
  const [doctorName, setDoctorName] = useState('');
  const [patientName, setPatientName] = useState('');
  const [patientAge, setPatientAge] = useState('');

  // Hold / Park Bills (persisted in localStorage)
  const [heldBills, setHeldBills] = useState(() => {
    try {
      const raw = localStorage.getItem(`sarvkhata_held_${shop.id}`);
      return raw ? JSON.parse(raw) : [];
    } catch {
      return [];
    }
  });
  const [heldDrawerOpen, setHeldDrawerOpen] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(`sarvkhata_held_${shop.id}`, JSON.stringify(heldBills));
    } catch {
      // ignore storage quota errors
    }
  }, [heldBills, shop.id]);

  // Barcode Scanner Modal
  const [scannerOpen, setScannerOpen] = useState(false);

  // Quick Custom Item Modal
  const [customModalOpen, setCustomModalOpen] = useState(false);
  const [customItem, setCustomItem] = useState({
    name: '',
    qty: '1',
    unit: 'pcs',
    rate: '',
    gst_rate: 0,
  });

  // Print Modal
  const [printInvoice, setPrintInvoice] = useState(null);

  const isMedical = shop?.shop_type === 'medical';

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([
      getShopItems(shop.id),
      isMedical ? getShopBatches(shop.id) : Promise.resolve([]),
      getShopParties(shop.id),
      getShopInvoices(shop.id),
      generateInvoiceNo(shop.id),
    ])
      .then(([itemsData, batchData, partiesData, invData, nextNo]) => {
        if (!mounted) return;
        setItems(itemsData);
        setBatches(batchData);
        setParties(partiesData);
        setInvoices(invData);
        setInvoiceNo(nextNo);
      })
      .catch((err) => {
        if (mounted) setError(err.message || 'Data load karne me error aaya.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });

    return () => {
      mounted = false;
    };
  }, [shop.id]);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return items
      .filter(
        (it) =>
          it.name?.toLowerCase().includes(q) ||
          it.sku_barcode?.toLowerCase().includes(q) ||
          it.batch_no?.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [items, search]);

  const addItemToCart = (item) => {
    const itemBatches = isMedical
      ? batches.filter((b) => b.item_id === item.id && Number(b.stock_qty) > 0)
      : [];
    const defaultBatch = itemBatches[0] || null;

    setCart((prev) => {
      const existingIdx = prev.findIndex((c) => c.item_id === item.id);
      if (existingIdx >= 0) {
        const updated = [...prev];
        updated[existingIdx] = {
          ...updated[existingIdx],
          qty: Number(updated[existingIdx].qty) + 1,
        };
        return updated;
      }
      const stripRate = Number(
        defaultBatch?.selling_price || item.selling_price || 0
      );
      return [
        ...prev,
        {
          item_id: item.id,
          item_name: item.name,
          batch_id: defaultBatch?.id || null,
          batch_no: defaultBatch?.batch_no || item.batch_no || null,
          expiry_date: defaultBatch?.expiry_date || item.expiry_date || null,
          qty: 1,
          unit: item.unit || 'pcs',
          sell_mode: 'strip',
          pack_size: Math.max(1, parseInt(item.pack_size || 1, 10)),
          mrp: Number(defaultBatch?.mrp || item.mrp || 0),
          strip_rate: stripRate,
          rate: stripRate,
          gst_rate: Number(item.gst_rate || 0),
          schedule_type: item.schedule_type || 'General',
        },
      ];
    });
    setSearch('');
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === 'Enter' && searchResults.length > 0) {
      e.preventDefault();
      addItemToCart(searchResults[0]);
    }
  };

  const handleAddCustomItem = (e) => {
    e.preventDefault();
    if (!customItem.name.trim() || !customItem.rate) return;
    setCart((prev) => [
      ...prev,
      {
        item_id: null,
        item_name: customItem.name.trim(),
        batch_no: null,
        expiry_date: null,
        qty: Number(customItem.qty || 1),
        unit: customItem.unit || 'pcs',
        rate: Number(customItem.rate || 0),
        gst_rate: Number(customItem.gst_rate || 0),
      },
    ]);
    setCustomItem({ name: '', qty: '1', unit: 'pcs', rate: '', gst_rate: 0 });
    setCustomModalOpen(false);
  };

  const updateCartRow = (idx, field, value) => {
    setCart((prev) => {
      const updated = [...prev];
      updated[idx] = { ...updated[idx], [field]: value };
      return updated;
    });
  };

  const toggleSellMode = (idx, mode) => {
    setCart((prev) => {
      const updated = [...prev];
      const row = updated[idx];
      const pack = Math.max(1, parseInt(row.pack_size || 1, 10));
      const baseStripRate = Number(row.strip_rate ?? row.rate ?? 0);
      const nextRate =
        mode === 'loose'
          ? Number((baseStripRate / pack).toFixed(2))
          : baseStripRate;
      updated[idx] = { ...row, sell_mode: mode, rate: nextRate };
      return updated;
    });
  };

  const handleBarcodeDetected = (code) => {
    const match = items.find(
      (it) => it.sku_barcode?.toLowerCase() === code.toLowerCase()
    );
    if (match) {
      addItemToCart(match);
      setScannerOpen(false);
    } else {
      setSearch(code);
      setScannerOpen(false);
    }
  };

  const handleHoldBill = () => {
    if (cart.length === 0) return;
    setHeldBills((prev) => [
      ...prev,
      {
        id: Date.now(),
        cart,
        selectedPartyId,
        customerName,
        customerPhone,
        doctorName,
        patientName,
        patientAge,
        discount,
        heldAt: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
        }),
      },
    ]);
    setCart([]);
    setSelectedPartyId('');
    setCustomerName('');
    setCustomerPhone('');
    setDoctorName('');
    setPatientName('');
    setPatientAge('');
    setDiscount('');
  };

  const handleResumeHeldBill = (held) => {
    setCart(held.cart);
    setSelectedPartyId(held.selectedPartyId);
    setCustomerName(held.customerName);
    setCustomerPhone(held.customerPhone);
    setDoctorName(held.doctorName || '');
    setPatientName(held.patientName || '');
    setPatientAge(held.patientAge || '');
    setDiscount(held.discount || '');
    setHeldBills((prev) => prev.filter((b) => b.id !== held.id));
    setHeldDrawerOpen(false);
  };

  const hasScheduleH = useMemo(
    () =>
      isMedical &&
      cart.some(
        (c) => c.schedule_type === 'H' || c.schedule_type === 'H1'
      ),
    [cart, isMedical]
  );

  const removeCartRow = (idx) => {
    setCart((prev) => prev.filter((_, i) => i !== idx));
  };

  // Calculations
  const totals = useMemo(() => {
    let subtotal = 0;
    let taxAmount = 0;

    const enrichedCart = cart.map((row) => {
      const qty = Number(row.qty || 0);
      const rate = Number(row.rate || 0);
      const lineBase = qty * rate;
      const gstPct = withGst ? Number(row.gst_rate || 0) : 0;
      const lineTax = (lineBase * gstPct) / 100;
      const lineTotal = lineBase + lineTax;

      subtotal += lineBase;
      taxAmount += lineTax;

      return {
        ...row,
        tax_amount: Number(lineTax.toFixed(2)),
        total: Number(lineTotal.toFixed(2)),
      };
    });

    const discountAmt = Math.max(0, Number(discount || 0));
    const grandTotal = Math.max(0, subtotal + taxAmount - discountAmt);

    return {
      enrichedCart,
      subtotal: Number(subtotal.toFixed(2)),
      taxAmount: Number(taxAmount.toFixed(2)),
      discountAmt: Number(discountAmt.toFixed(2)),
      grandTotal: Number(grandTotal.toFixed(2)),
    };
  }, [cart, withGst, discount]);

  const splitSum =
    Number(splitCash || 0) + Number(splitUpi || 0) + Number(splitCard || 0);

  const effectivePaid =
    paymentMode === 'udhaar'
      ? 0
      : paymentMode === 'mixed'
      ? splitSum
      : paidTouched
      ? Number(paidAmount || 0)
      : totals.grandTotal;

  const dueAmount = Math.max(
    0,
    Number((totals.grandTotal - effectivePaid).toFixed(2))
  );

  const paymentSplitPayload =
    paymentMode === 'mixed'
      ? {
          cash: Number(splitCash || 0),
          upi: Number(splitUpi || 0),
          card: Number(splitCard || 0),
          udhaar: dueAmount,
        }
      : {
          cash: paymentMode === 'cash' ? effectivePaid : 0,
          upi: paymentMode === 'upi' ? effectivePaid : 0,
          card: paymentMode === 'card' ? effectivePaid : 0,
          udhaar: dueAmount,
        };

  const handlePartySelect = (partyId) => {
    setSelectedPartyId(partyId);
    const found = parties.find((p) => p.id === partyId);
    if (found) {
      setCustomerName(found.name);
      setCustomerPhone(found.phone || '');
    } else {
      setCustomerName('');
      setCustomerPhone('');
    }
  };

  const handleSaveBill = async () => {
    if (cart.length === 0) {
      setError('Bill save karne ke liye kam se kam 1 item add karein.');
      return;
    }
    if (paymentMode === 'mixed' && splitSum > totals.grandTotal) {
      setError('Split payment (Cash + UPI + Card) Grand Total se zyada hai.');
      return;
    }
    if (
      dueAmount > 0 &&
      !selectedPartyId &&
      !(customerName.trim() && customerPhone.trim())
    ) {
      setError('Udhaar rakhne ke liye pehle Customer select karein.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const payload = {
        invoice_no: invoiceNo,
        party_id: selectedPartyId || null,
        customer_name: customerName || 'Walk-in Customer',
        customer_phone: customerPhone || null,
        subtotal: totals.subtotal,
        discount_amount: totals.discountAmt,
        tax_amount: totals.taxAmount,
        grand_total: totals.grandTotal,
        paid_amount: effectivePaid,
        payment_mode: paymentMode,
        payment_split: paymentSplitPayload,
        doctor_name: isMedical ? doctorName : null,
        patient_name: isMedical ? patientName : null,
        patient_age: isMedical ? patientAge : null,
      };

      const saved = editingInvoiceId
        ? await updateSaleInvoice(
            shop.id,
            editingInvoiceId,
            payload,
            totals.enrichedCart
          )
        : await createInvoice(shop.id, payload, totals.enrichedCart);

      if (editingInvoiceId) {
        setInvoices((prev) => [
          saved,
          ...prev.map((inv) =>
            inv.id === editingInvoiceId ? { ...inv, status: 'cancelled' } : inv
          ),
        ]);
      } else {
        setInvoices((prev) => [saved, ...prev]);
      }
      setPrintInvoice(saved);

      // Reset POS for next bill
      setCart([]);
      setSelectedPartyId('');
      setCustomerName('');
      setCustomerPhone('');
      setDoctorName('');
      setPatientName('');
      setPatientAge('');
      setDiscount('');
      setPaidAmount('');
      setPaidTouched(false);
      setSplitCash('');
      setSplitUpi('');
      setSplitCard('');
      setEditingInvoiceId(null);
      setPaymentMode('cash');
      const nextNo = await generateInvoiceNo(shop.id);
      setInvoiceNo(nextNo);
    } catch (err) {
      setError(err.message || 'Bill save karne me error aaya.');
    } finally {
      setSaving(false);
    }
  };

  const handleEditInvoice = (inv) => {
    setEditingInvoiceId(inv.id);
    setInvoiceNo(inv.invoice_no);
    setSelectedPartyId(inv.party_id || '');
    setCustomerName(inv.customer_name || '');
    setCustomerPhone(inv.customer_phone || '');
    setDoctorName(inv.doctor_name || '');
    setPatientName(inv.patient_name || '');
    setPatientAge(inv.patient_age || '');
    setDiscount(inv.discount_amount ? String(inv.discount_amount) : '');
    setPaymentMode(inv.payment_mode || 'cash');
    if (inv.payment_mode === 'mixed' && inv.payment_split) {
      setSplitCash(String(inv.payment_split.cash || 0));
      setSplitUpi(String(inv.payment_split.upi || 0));
      setSplitCard(String(inv.payment_split.card || 0));
    } else {
      setPaidTouched(true);
      setPaidAmount(String(inv.paid_amount ?? inv.grand_total));
    }
    setCart(
      (inv.invoice_items || []).map((it) => ({
        item_id: it.item_id,
        item_name: it.item_name,
        batch_no: it.batch_no,
        expiry_date: it.expiry_date,
        qty: Number(it.qty || 1),
        unit: it.unit || 'pcs',
        sell_mode: it.sell_mode || 'strip',
        pack_size: it.pack_size || 1,
        mrp: Number(it.mrp || 0),
        strip_rate: Number(it.rate || 0),
        rate: Number(it.rate || 0),
        gst_rate: Number(it.gst_rate || 0),
      }))
    );
    setActiveTab('pos');
  };

  const handleCancelInvoice = async (inv) => {
    const reason = window.prompt(
      `Bill ${inv.invoice_no} cancel karne ka reason likhein:`,
      'Customer returned'
    );
    if (reason === null) return;
    try {
      const updated = await cancelSaleInvoice(shop.id, inv.id, reason);
      setInvoices((prev) =>
        prev.map((x) => (x.id === inv.id ? updated : x))
      );
    } catch (err) {
      alert(err.message || 'Bill cancel karne me error aaya.');
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start">
          <button
            onClick={() => setActiveTab('pos')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
              activeTab === 'pos'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('billingNewBill')}
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`px-4 py-2 rounded-lg text-sm font-semibold transition ${
              activeTab === 'history'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t('billingHistory')} ({invoices.length})
          </button>
        </div>

        {activeTab === 'pos' && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {heldBills.length > 0 && (
              <button
                type="button"
                onClick={() => setHeldDrawerOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-100 text-amber-800 text-xs font-semibold"
              >
                <PauseCircle className="h-3.5 w-3.5" />
                <span>Held ({heldBills.length})</span>
              </button>
            )}
            <div className="text-xs font-semibold text-slate-600 bg-white border border-slate-200 px-3 py-1.5 rounded-xl">
              Bill No: <span className="text-slate-900">{invoiceNo}</span>
            </div>
          </div>
        )}
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-7 w-7 text-orange-600 animate-spin" />
        </div>
      ) : activeTab === 'pos' ? (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left 8 Columns: Search + Cart */}
          <div className="lg:col-span-8 space-y-4">
            {/* Search & Quick Custom Item */}
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    onKeyDown={handleSearchKeyDown}
                    placeholder="Item naam, barcode ya batch no likhein (Enter to add)..."
                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setScannerOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs sm:text-sm font-semibold shrink-0"
                  title="Scan Barcode"
                >
                  <Camera className="h-4 w-4" />
                  <span className="hidden sm:inline">Scan</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCustomModalOpen(true)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs sm:text-sm font-semibold shrink-0"
                >
                  <Plus className="h-4 w-4" />
                  <span className="hidden sm:inline">Custom Item</span>
                </button>
              </div>

              {searchResults.length > 0 && (
                <div className="border border-slate-200 rounded-xl overflow-x-auto max-h-60 overflow-y-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 border-b border-slate-200 sticky top-0">
                      <tr>
                        <th className="py-2 px-3">Item Name</th>
                        <th className="py-2 px-2">Batch &amp; Exp</th>
                        <th className="py-2 px-2 text-right">Stock</th>
                        <th className="py-2 px-2 text-right">Rate (₹)</th>
                        <th className="py-2 px-3 text-right">Add</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {searchResults.map((it) => (
                        <tr
                          key={it.id}
                          onClick={() => addItemToCart(it)}
                          className="hover:bg-orange-50/70 cursor-pointer transition"
                        >
                          <td className="py-2 px-3 font-semibold text-slate-900">
                            {it.name}
                            {it.pack_label ? (
                              <span className="ml-1.5 font-normal text-slate-500">
                                • {it.pack_label}
                              </span>
                            ) : null}
                          </td>
                          <td className="py-2 px-2 text-slate-500 whitespace-nowrap">
                            {it.batch_no || '-'}
                            {it.expiry_date ? ` • ${it.expiry_date}` : ''}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums text-slate-600 whitespace-nowrap">
                            {it.stock_qty} {it.unit}
                          </td>
                          <td className="py-2 px-2 text-right tabular-nums font-bold text-orange-600 whitespace-nowrap">
                            {formatINR(it.selling_price)}
                          </td>
                          <td className="py-2 px-3 text-right">
                            <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-700 font-semibold">
                              + Add
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Cart Items */}
            <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
                <div className="flex items-center gap-2 font-semibold text-slate-900 text-sm">
                  <ShoppingCart className="h-4 w-4 text-orange-600" />
                  <span>Bill Items ({cart.length})</span>
                </div>
              </div>

              {cart.length === 0 ? (
                <div className="p-8 text-center text-sm text-slate-500">
                  Upar search bar se items add karein ya "Custom Item" jodein.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead className="bg-slate-50 text-[11px] font-semibold uppercase text-slate-500 border-b border-slate-200">
                      <tr>
                        <th className="py-2 px-2.5 w-8">#</th>
                        <th className="py-2 px-2.5">Item &amp; Batch</th>
                        <th className="py-2 px-2">Unit / Mode</th>
                        <th className="py-2 px-2 text-center w-16">Qty</th>
                        <th className="py-2 px-2 text-right w-24">Rate (₹)</th>
                        {withGst && <th className="py-2 px-2 text-right w-14">GST</th>}
                        <th className="py-2 px-2.5 text-right w-24">Amount (₹)</th>
                        <th className="py-2 px-2 w-10"></th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-sm">
                      {totals.enrichedCart.map((row, idx) => (
                        <tr
                          key={`${row.item_id || 'custom'}-${idx}`}
                          className="hover:bg-slate-50/70 transition"
                        >
                          <td className="py-2 px-2.5 text-xs text-slate-400">
                            {idx + 1}
                          </td>
                          <td className="py-2 px-2.5">
                            <div
                              className="font-semibold text-slate-800 truncate max-w-[200px]"
                              title={row.item_name}
                            >
                              {row.item_name}
                            </div>
                            {isMedical && (row.batch_no || row.expiry_date) && (
                              <div className="text-[11px] text-emerald-700">
                                Batch: {row.batch_no || '-'} • Exp:{' '}
                                {row.expiry_date || '-'}
                              </div>
                            )}
                          </td>
                          <td className="py-2 px-2 whitespace-nowrap">
                            {isMedical && Number(row.pack_size) > 1 ? (
                              <div className="inline-flex items-center gap-0.5 bg-slate-100 p-0.5 rounded-lg">
                                <button
                                  type="button"
                                  onClick={() => toggleSellMode(idx, 'strip')}
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                                    row.sell_mode !== 'loose'
                                      ? 'bg-white text-slate-900 shadow-xs'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  Strip
                                </button>
                                <button
                                  type="button"
                                  onClick={() => toggleSellMode(idx, 'loose')}
                                  className={`px-2 py-0.5 rounded-md text-[10px] font-semibold ${
                                    row.sell_mode === 'loose'
                                      ? 'bg-white text-orange-700 shadow-xs'
                                      : 'text-slate-500'
                                  }`}
                                >
                                  Loose
                                </button>
                              </div>
                            ) : (
                              <span className="text-xs text-slate-500">
                                {row.unit}
                              </span>
                            )}
                          </td>
                          <td className="py-2 px-2 text-center">
                            <input
                              type="number"
                              step="0.01"
                              min="0.01"
                              value={row.qty}
                              onChange={(e) =>
                                updateCartRow(idx, 'qty', e.target.value)
                              }
                              className="w-14 px-1.5 py-1 rounded-lg border border-slate-300 text-xs text-center font-semibold"
                            />
                          </td>
                          <td className="py-2 px-2 text-right">
                            <input
                              type="number"
                              step="0.01"
                              value={row.rate}
                              onChange={(e) =>
                                updateCartRow(idx, 'rate', e.target.value)
                              }
                              className="w-20 px-1.5 py-1 rounded-lg border border-slate-300 text-xs text-right font-semibold"
                            />
                          </td>
                          {withGst && (
                            <td className="py-2 px-2 text-right text-[11px] text-slate-500">
                              +{row.gst_rate}%
                            </td>
                          )}
                          <td className="py-2 px-2.5 text-right font-bold text-slate-900 tabular-nums whitespace-nowrap">
                            {formatINR(row.total)}
                          </td>
                          <td className="py-2 px-2 text-right">
                            <button
                              type="button"
                              onClick={() => removeCartRow(idx)}
                              className="p-1 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Customer & Payment */}
          <div className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
            {/* Customer Selector */}
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
                <User className="h-4 w-4 text-slate-500" />
                <span>Customer Details</span>
              </div>

              <select
                value={selectedPartyId}
                onChange={(e) => handlePartySelect(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
              >
                <option value="">-- Walk-in Customer --</option>
                {parties.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} {p.phone ? `(${p.phone})` : ''}
                  </option>
                ))}
              </select>

              {!selectedPartyId && (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Customer Name"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Phone (Optional)"
                    className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              )}

              {isMedical && (
                <div className="space-y-2 pt-1">
                  <input
                    type="text"
                    value={doctorName}
                    onChange={(e) => setDoctorName(e.target.value)}
                    placeholder="Doctor Name (Optional)"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      value={patientName}
                      onChange={(e) => setPatientName(e.target.value)}
                      placeholder="Patient Name"
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                    <input
                      type="text"
                      value={patientAge}
                      onChange={(e) => setPatientAge(e.target.value)}
                      placeholder="Age / Gender"
                      className="px-3 py-2 rounded-xl border border-slate-300 text-xs"
                    />
                  </div>
                </div>
              )}

              {hasScheduleH && (
                <div className="flex items-start gap-2 rounded-xl bg-purple-50 border border-purple-200 p-2.5 text-[11px] text-purple-800">
                  <AlertTriangle className="h-4 w-4 shrink-0 text-purple-600 mt-0.5" />
                  <span>
                    Schedule H/H1 medicine in cart. Doctor &amp; Patient details record karna zaroori hai.
                  </span>
                </div>
              )}
            </div>

            <hr className="border-slate-100" />

            {/* Totals */}
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between">
                <span className="text-slate-600">GST Bill</span>
                <button
                  type="button"
                  onClick={() => setWithGst(!withGst)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold border ${
                    withGst
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : 'bg-slate-100 text-slate-600 border-slate-200'
                  }`}
                >
                  {withGst ? 'With GST' : 'Without GST'}
                </button>
              </div>

              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatINR(totals.subtotal)}</span>
              </div>

              {withGst && (
                <div className="flex justify-between text-slate-600">
                  <span>GST Tax</span>
                  <span>{formatINR(totals.taxAmount)}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-slate-600">
                <span>Discount (₹)</span>
                <input
                  type="number"
                  min="0"
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  placeholder="0"
                  className="w-24 px-2.5 py-1 rounded-lg border border-slate-300 text-right text-sm"
                />
              </div>

              <div className="flex justify-between text-base font-bold text-slate-900 pt-2 border-t border-slate-200">
                <span>Grand Total</span>
                <span>{formatINR(totals.grandTotal)}</span>
              </div>
            </div>

            {/* Payment Mode & Paid Amount */}
            <div className="space-y-2.5 pt-2 border-t border-slate-100">
              <label className="block text-xs font-semibold text-slate-700">
                Payment Mode
              </label>
              <div className="grid grid-cols-3 gap-1.5">
                {['cash', 'upi', 'card', 'udhaar', 'mixed'].map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => {
                      setPaymentMode(mode);
                      if (mode === 'udhaar') {
                        setPaidTouched(true);
                        setPaidAmount('0');
                      } else {
                        setPaidTouched(false);
                      }
                    }}
                    className={`py-1.5 rounded-lg text-xs font-semibold uppercase border transition ${
                      paymentMode === mode
                        ? 'bg-orange-600 text-white border-orange-600'
                        : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                    }`}
                  >
                    {mode}
                  </button>
                ))}
              </div>

              {paymentMode === 'mixed' ? (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-2 text-xs">
                  <div className="grid grid-cols-3 gap-1.5">
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        Cash (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={splitCash}
                        onChange={(e) => setSplitCash(e.target.value)}
                        placeholder="0"
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        UPI (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={splitUpi}
                        onChange={(e) => setSplitUpi(e.target.value)}
                        placeholder="0"
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] text-slate-500 mb-0.5">
                        Card (₹)
                      </label>
                      <input
                        type="number"
                        step="0.01"
                        value={splitCard}
                        onChange={(e) => setSplitCard(e.target.value)}
                        placeholder="0"
                        className="w-full px-2 py-1 rounded-lg border border-slate-300 bg-white font-semibold"
                      />
                    </div>
                  </div>
                  {splitSum > totals.grandTotal && (
                    <div className="text-[11px] font-semibold text-red-600">
                      Split total Grand Total se zyada hai!
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between text-sm pt-1">
                  <span className="text-slate-700 font-medium">Paid (₹)</span>
                  <input
                    type="number"
                    step="0.01"
                    value={
                      paymentMode === 'udhaar'
                        ? 0
                        : paidTouched
                        ? paidAmount
                        : totals.grandTotal
                    }
                    onChange={(e) => {
                      setPaidTouched(true);
                      setPaidAmount(e.target.value);
                    }}
                    className="w-28 px-2.5 py-1.5 rounded-lg border border-slate-300 text-right font-semibold"
                  />
                </div>
              )}

              {dueAmount > 0 && (
                <div className="flex justify-between text-xs font-bold text-red-600 bg-red-50 px-3 py-2 rounded-xl">
                  <span>Udhaar / Balance Due:</span>
                  <span>{formatINR(dueAmount)}</span>
                </div>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={cart.length === 0}
                onClick={handleHoldBill}
                className="px-3.5 py-3 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs disabled:opacity-50"
                title="Hold Bill"
              >
                Hold
              </button>
              <button
                type="button"
                disabled={saving || cart.length === 0}
                onClick={handleSaveBill}
                className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl bg-orange-600 hover:bg-orange-700 text-white font-semibold text-sm shadow-md shadow-orange-600/20 disabled:opacity-60 transition"
              >
                {saving ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Saving...</span>
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    <span>
                      {editingInvoiceId ? 'Update Bill' : 'Save & Print Bill'}
                    </span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      ) : (
        /* Purane Bills History */
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          {invoices.length === 0 ? (
            <div className="p-10 text-center">
              <ReceiptIndianRupee className="h-10 w-10 text-slate-300 mx-auto mb-3" />
              <p className="text-sm font-medium text-slate-700">
                Abhi tak koi bill nahi bana hai.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[660px]">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3.5">Bill No</th>
                    <th className="py-2.5 px-3">Date</th>
                    <th className="py-2.5 px-3">Customer / Patient</th>
                    <th className="py-2.5 px-3 text-right">Items</th>
                    <th className="py-2.5 px-3">Mode</th>
                    <th className="py-2.5 px-3 text-right">Grand Total (₹)</th>
                    <th className="py-2.5 px-3.5 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {invoices.map((inv) => {
                    const due = Math.max(
                      0,
                      Number(inv.grand_total || 0) - Number(inv.paid_amount || 0)
                    );
                    return (
                      <tr key={inv.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-2.5 px-3.5 font-bold text-slate-900">
                          {inv.invoice_no}
                          {inv.status === 'cancelled' && (
                            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-bold">
                              CANCELLED
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-xs text-slate-500 whitespace-nowrap">
                          {new Date(inv.invoice_date).toLocaleDateString('en-IN')}
                        </td>
                        <td className="py-2.5 px-3 font-medium text-slate-900">
                          {inv.customer_name || 'Walk-in'}
                          {due > 0 && (
                            <span className="ml-2 text-[10px] px-1.5 py-0.5 rounded-full bg-red-50 text-red-700 font-semibold">
                              Due: {formatINR(due)}
                            </span>
                          )}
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
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => setPrintInvoice(inv)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              <span>Print</span>
                            </button>
                            {inv.status !== 'cancelled' && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleEditInvoice(inv)}
                                  className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100"
                                  title="Edit Bill"
                                >
                                  <Edit2 className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleCancelInvoice(inv)}
                                  className="p-1.5 rounded-lg border border-red-200 text-red-600 hover:bg-red-50"
                                  title="Cancel Bill"
                                >
                                  <Ban className="h-3.5 w-3.5" />
                                </button>
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Quick Custom Item Modal */}
      {customModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Quick Custom Item</h3>
              <button
                onClick={() => setCustomModalOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleAddCustomItem} className="space-y-3 text-sm">
              <input
                type="text"
                required
                placeholder="Item Name (e.g. Loose Sugar)"
                value={customItem.name}
                onChange={(e) =>
                  setCustomItem({ ...customItem, name: e.target.value })
                }
                className="w-full px-3 py-2 rounded-xl border border-slate-300"
              />
              <div className="grid grid-cols-3 gap-2">
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Qty"
                  value={customItem.qty}
                  onChange={(e) =>
                    setCustomItem({ ...customItem, qty: e.target.value })
                  }
                  className="px-3 py-2 rounded-xl border border-slate-300"
                />
                <input
                  type="text"
                  placeholder="Unit"
                  value={customItem.unit}
                  onChange={(e) =>
                    setCustomItem({ ...customItem, unit: e.target.value })
                  }
                  className="px-3 py-2 rounded-xl border border-slate-300"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Rate ₹"
                  value={customItem.rate}
                  onChange={(e) =>
                    setCustomItem({ ...customItem, rate: e.target.value })
                  }
                  className="px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-orange-600 text-white font-semibold"
              >
                Add to Bill
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Print Modal */}
      {printInvoice && (
        <InvoicePrintModal
          shop={shop}
          invoice={printInvoice}
          onClose={() => setPrintInvoice(null)}
        />
      )}

      {/* Barcode Scanner Modal */}
      {scannerOpen && (
        <BarcodeScannerModal
          onDetected={handleBarcodeDetected}
          onClose={() => setScannerOpen(false)}
        />
      )}

      {/* Held Bills Drawer Modal */}
      {heldDrawerOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-md p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Held Bills ({heldBills.length})</h3>
              <button
                onClick={() => setHeldDrawerOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="divide-y divide-slate-100 max-h-72 overflow-y-auto">
              {heldBills.map((b) => (
                <div key={b.id} className="py-3 flex items-center justify-between gap-2 text-sm">
                  <div>
                    <div className="font-semibold text-slate-900">
                      {b.customerName || b.patientName || 'Walk-in'}
                    </div>
                    <div className="text-xs text-slate-500">
                      {b.cart.length} items • Held at {b.heldAt}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleResumeHeldBill(b)}
                      className="px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-semibold"
                    >
                      Resume
                    </button>
                    <button
                      onClick={() =>
                        setHeldBills((prev) => prev.filter((x) => x.id !== b.id))
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-red-600"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

