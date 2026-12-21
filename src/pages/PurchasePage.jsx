import { useState, useEffect, useMemo, useRef } from 'react';
import {
  Search,
  Plus,
  Trash2,
  PackagePlus,
  Loader2,
  CheckCircle2,
  X,
  Camera,
  DownloadCloud,
  Sparkles,
} from 'lucide-react';
import { getShopItems } from '../services/itemService';
import { getShopParties, saveParty } from '../services/partyService';
import {
  getPurchaseInvoices,
  createPurchaseInvoice,
  cancelPurchaseInvoice,
} from '../services/purchaseService';
import { updateShop } from '../services/shopService';
import {
  extractBillWithGemini,
  resolveGeminiApiKey,
  sendScannedBillToDesktop,
  fetchLatestPendingScan,
  markScannedBillConsumed,
  subscribeToPendingScans,
} from '../services/billOcrService';
import { formatINR } from '../utils/formatters';
import { useLanguage } from '../i18n/LanguageContext';

function parseMmYyToDate(mmYy) {
  if (!mmYy) return null;
  const cleaned = mmYy.trim();
  const match = cleaned.match(/^(\d{1,2})\/(\d{2,4})$/);
  if (!match) return null;
  const month = parseInt(match[1], 10);
  let year = parseInt(match[2], 10);
  if (month < 1 || month > 12) return null;
  if (year < 100) year += 2000;
  const lastDay = new Date(year, month, 0).getDate();
  return `${year}-${String(month).padStart(2, '0')}-${String(lastDay).padStart(2, '0')}`;
}

function formatDateToMmYy(isoDate) {
  if (!isoDate) return '';
  const parts = isoDate.split('-');
  if (parts.length < 2) return '';
  return `${parts[1]}/${parts[0].slice(-2)}`;
}

export default function PurchasePage({ shop, onShopUpdated }) {
  const { t } = useLanguage();
  const [activeTab, setActiveTab] = useState('new'); // 'new' | 'history'
  const [items, setItems] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [purchases, setPurchases] = useState([]);
  const [loading, setLoading] = useState(true);

  const isMedical = shop?.shop_type === 'medical';

  // Form Header
  const [supplierId, setSupplierId] = useState('');
  const [supplierInvoiceNo, setSupplierInvoiceNo] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [dueDate, setDueDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [paymentMode, setPaymentMode] = useState('udhaar');
  const [paidAmount, setPaidAmount] = useState('0');
  const [paidTouched, setPaidTouched] = useState(false);
  const [roundOffOverride, setRoundOffOverride] = useState(null);

  // Search & Line Items
  const [search, setSearch] = useState('');
  const [lineItems, setLineItems] = useState([]);
  const [activeAutocompleteRow, setActiveAutocompleteRow] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [scanBanner, setScanBanner] = useState('');

  // Quick Add Supplier Modal
  const [supplierModal, setSupplierModal] = useState(false);
  const [newSupplier, setNewSupplier] = useState({
    name: '',
    phone: '',
    gstin: '',
    drug_license_no: '',
  });

  // Mobile AI Bill Scanner State
  const fileInputRef = useRef(null);
  const [mobileScanModal, setMobileScanModal] = useState(false);
  const [apiKeyInput, setApiKeyInput] = useState(
    resolveGeminiApiKey(shop)
  );
  const [scanning, setScanning] = useState(false);
  const [extractedBill, setExtractedBill] = useState(null);
  const [scanPaymentMode, setScanPaymentMode] = useState('udhaar');
  const [scanPaidAmount, setScanPaidAmount] = useState('0');
  const [sendingToDesktop, setSendingToDesktop] = useState(false);
  const [fetchingScan, setFetchingScan] = useState(false);

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([
      getShopItems(shop.id),
      getShopParties(shop.id),
      getPurchaseInvoices(shop.id),
    ])
      .then(([it, pt, pur]) => {
        if (!mounted) return;
        setItems(it);
        setSuppliers(pt.filter((p) => p.party_type === 'supplier'));
        setPurchases(pur);
      })
      .catch((err) => {
        if (mounted) setError(err.message || 'Data load karne me error aaya.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    const handleCancelPurchase = async (p) => {
    const reason = window.prompt(
      `Purchase Bill ${p.supplier_invoice_no || p.invoice_no} cancel karne ka reason:`,
      'Returned to supplier'
    );
    if (reason === null) return;
    try {
      const updated = await cancelPurchaseInvoice(shop.id, p.id, reason);
      setPurchases((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    } catch (err) {
      alert(err.message || 'Purchase cancel karne me error aaya.');
    }
  };

  return () => {
      mounted = false;
    };
  }, [shop.id]);

  const applyScannedBill = async (scanRecord) => {
    if (!scanRecord?.payload) return;
    const data = scanRecord.payload;

    if (data.supplier_invoice_no) setSupplierInvoiceNo(data.supplier_invoice_no);
    if (data.bill_date) setPurchaseDate(data.bill_date);
    if (data.due_date) setDueDate(data.due_date);
    if (data.payment_mode) setPaymentMode(data.payment_mode);
    if (data.paid_amount !== undefined && data.paid_amount !== null) {
      setPaidTouched(true);
      setPaidAmount(String(data.paid_amount));
    }

    if (data.supplier_name) {
      const match = suppliers.find((s) =>
        s.name.toLowerCase().includes(data.supplier_name.toLowerCase())
      );
      if (match) {
        setSupplierId(match.id);
      } else {
        setScanBanner(
          `Scanned Supplier "${data.supplier_name}" list me nahi mila. Kripya select ya "+ Add Supplier" karein.`
        );
      }
    }

    const mappedRows = (data.items || []).map((it) => {
      const existing = items.find(
        (ex) => ex.name.toLowerCase() === (it.name || '').toLowerCase()
      );
      return {
        item_id: existing?.id || null,
        item_name: existing?.name || it.name || '',
        unit: existing?.unit || (isMedical ? 'strip' : 'pcs'),
        pack_label: it.pack_label || existing?.pack_label || '1x10',
        batch_no: it.batch_no || '',
        exp_mmyy: it.expiry_mmyy || '',
        hsn_code: it.hsn_code || existing?.hsn_code || (isMedical ? '3004' : ''),
        qty: Number(it.qty || 1),
        free_qty: Number(it.free_qty || 0),
        pack_size: existing?.pack_size || (isMedical ? 10 : 1),
        mrp: Number(it.mrp || existing?.mrp || 0),
        purchase_rate: Number(it.rate || existing?.purchase_price || 0),
        selling_rate: Number(existing?.selling_price || it.mrp || 0),
        scheme_pct: Number(it.scheme_pct || 0),
        discount_pct: Number(it.discount_pct || 0),
        gst_rate: Number(it.gst_rate ?? 5),
      };
    });

    if (mappedRows.length > 0) {
      setLineItems(mappedRows);
      setActiveTab('new');
    }

    await markScannedBillConsumed(scanRecord.id);
  };

  // Desktop Realtime Subscription for Mobile Scans
  useEffect(() => {
    const unsubscribe = subscribeToPendingScans(shop.id, (newScan) => {
      applyScannedBill(newScan);
    });
    const handleCancelPurchase = async (p) => {
    const reason = window.prompt(
      `Purchase Bill ${p.supplier_invoice_no || p.invoice_no} cancel karne ka reason:`,
      'Returned to supplier'
    );
    if (reason === null) return;
    try {
      const updated = await cancelPurchaseInvoice(shop.id, p.id, reason);
      setPurchases((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    } catch (err) {
      alert(err.message || 'Purchase cancel karne me error aaya.');
    }
  };

  return () => unsubscribe();
  }, [shop.id, suppliers, items]);

  const handleFetchMobileScan = async () => {
    setFetchingScan(true);
    try {
      const latest = await fetchLatestPendingScan(shop.id);
      if (latest) {
        await applyScannedBill(latest);
      } else {
        setScanBanner('Abhi koi pending mobile scan nahi hai.');
        setTimeout(() => setScanBanner(''), 3000);
      }
    } finally {
      setFetchingScan(false);
    }
  };

  const handleMobileFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const key = apiKeyInput.trim() || resolveGeminiApiKey(shop);
    if (!key) {
      setMobileScanModal(true);
      return;
    }
    setMobileScanModal(true);
    setScanning(true);
    setExtractedBill(null);
    setError('');
    try {
      const parsed = await extractBillWithGemini(file, key);
      setExtractedBill(parsed);
      const initialPaid = Number(parsed?.paid_amount || 0);
      setScanPaidAmount(String(initialPaid));
      setScanPaymentMode(initialPaid > 0 ? 'cash' : 'udhaar');
    } catch (err) {
      setError(err.message || 'Bill scan karne me error aaya.');
    } finally {
      setScanning(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleSaveApiKeyInline = async () => {
    if (!apiKeyInput.trim()) return;
    try {
      const updated = await updateShop(shop.id, {
        settings: {
          ...(shop.settings || {}),
          gemini_api_key: apiKeyInput.trim(),
        },
      });
      onShopUpdated?.(updated);
    } catch (err) {
      alert(err.message || 'API Key save karne me error aaya.');
    }
  };

  const scannedBillTotal = useMemo(() => {
    if (!extractedBill) return 0;
    if (Number(extractedBill.bill_grand_total) > 0) {
      return Number(extractedBill.bill_grand_total);
    }
    const handleCancelPurchase = async (p) => {
    const reason = window.prompt(
      `Purchase Bill ${p.supplier_invoice_no || p.invoice_no} cancel karne ka reason:`,
      'Returned to supplier'
    );
    if (reason === null) return;
    try {
      const updated = await cancelPurchaseInvoice(shop.id, p.id, reason);
      setPurchases((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    } catch (err) {
      alert(err.message || 'Purchase cancel karne me error aaya.');
    }
  };

  return (extractedBill.items || []).reduce((sum, it) => {
      const base =
        Number(it.qty || 0) *
        Number(it.rate || 0) *
        (1 - Number(it.scheme_pct || 0) / 100) *
        (1 - Number(it.discount_pct || 0) / 100);
      return sum + base * (1 + Number(it.gst_rate || 0) / 100);
    }, 0);
  }, [extractedBill]);

  const handleSendToDesktop = async () => {
    if (!extractedBill) return;
    setSendingToDesktop(true);
    try {
      const paid = Number(scanPaidAmount || 0);
      const pending = Math.max(0, Number((scannedBillTotal - paid).toFixed(2)));
      await sendScannedBillToDesktop(shop.id, {
        ...extractedBill,
        payment_mode: scanPaymentMode,
        paid_amount: paid,
        pending_amount: pending,
      });
      setMobileScanModal(false);
      setExtractedBill(null);
      setScanBanner('Bill Desktop par bhej diya gaya hai!');
      setTimeout(() => setScanBanner(''), 4000);
    } catch (err) {
      alert(err.message || 'Desktop par bhejne me error aaya.');
    } finally {
      setSendingToDesktop(false);
    }
  };

  const selectedSupplier = useMemo(
    () => suppliers.find((s) => s.id === supplierId) || null,
    [suppliers, supplierId]
  );

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return [];
    return items
      .filter(
        (it) =>
          it.name?.toLowerCase().includes(q) ||
          it.salt_composition?.toLowerCase().includes(q) ||
          it.sku_barcode?.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [items, search]);

  const addItemRow = (item) => {
    setLineItems((prev) => [
      ...prev,
      {
        item_id: item.id,
        item_name: item.name,
        unit: item.unit || 'pcs',
        pack_label:
          item.pack_label || (item.pack_size > 1 ? `1x${item.pack_size}` : ''),
        batch_no: item.batch_no || '',
        exp_mmyy: formatDateToMmYy(item.expiry_date),
        hsn_code: item.hsn_code || (isMedical ? '3004' : ''),
        qty: 1,
        free_qty: 0,
        pack_size: item.pack_size || 1,
        mrp: Number(item.mrp || 0),
        purchase_rate: Number(item.purchase_price || 0),
        selling_rate: Number(item.selling_price || 0),
        scheme_pct: 0,
        discount_pct: 0,
        gst_rate: Number(item.gst_rate ?? 5),
      },
    ]);
    setSearch('');
  };

  const addBlankRow = () => {
    setLineItems((prev) => [
      ...prev,
      {
        item_id: null,
        item_name: '',
        unit: isMedical ? 'strip' : 'pcs',
        pack_label: isMedical ? '1x10' : '',
        batch_no: '',
        exp_mmyy: '',
        hsn_code: isMedical ? '3004' : '',
        qty: 1,
        free_qty: 0,
        pack_size: isMedical ? 10 : 1,
        mrp: 0,
        purchase_rate: 0,
        selling_rate: 0,
        scheme_pct: 0,
        discount_pct: 0,
        gst_rate: 5,
      },
    ]);
  };

  const selectAutocompleteForRow = (idx, item) => {
    setLineItems((prev) => {
      const next = [...prev];
      next[idx] = {
        ...next[idx],
        item_id: item.id,
        item_name: item.name,
        unit: item.unit || 'pcs',
        pack_label:
          item.pack_label || (item.pack_size > 1 ? `1x${item.pack_size}` : ''),
        hsn_code: item.hsn_code || next[idx].hsn_code,
        pack_size: item.pack_size || 1,
        mrp: Number(item.mrp || 0),
        purchase_rate: Number(item.purchase_price || 0),
        selling_rate: Number(item.selling_price || 0),
        gst_rate: Number(item.gst_rate ?? 5),
      };
      return next;
    });
    setActiveAutocompleteRow(null);
  };

  const updateRow = (idx, field, value) => {
    setLineItems((prev) => {
      const next = [...prev];
      next[idx] = { ...next[idx], [field]: value };
      return next;
    });
  };

  const removeRow = (idx) => {
    setLineItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const totals = useMemo(() => {
    let subTotal = 0;
    let totalDiscount = 0;
    let totalTax = 0;

    const slabs = {
      0: { label: 'EXEMPT (0%)', taxable: 0, tax: 0 },
      5: { label: 'GST 5.00%', taxable: 0, tax: 0 },
      12: { label: 'GST 12.00%', taxable: 0, tax: 0 },
      18: { label: 'GST 18.00%', taxable: 0, tax: 0 },
    };

    const enriched = lineItems.map((row) => {
      const qty = Number(row.qty || 0);
      const freeQty = Number(row.free_qty || 0);
      const rate = Number(row.purchase_rate || 0);
      const schPct = Number(row.scheme_pct || 0);
      const disPct = Number(row.discount_pct || 0);
      const gstPct = Number(row.gst_rate || 0);

      const gross = qty * rate;
      const afterScheme = gross * (1 - schPct / 100);
      const taxableAmount = afterScheme * (1 - disPct / 100);
      const lineDiscount = gross - taxableAmount;
      const lineTax = taxableAmount * (gstPct / 100);
      const lineTotal = taxableAmount + lineTax;
      const totalUnits = qty + freeQty;
      const landingCost = totalUnits > 0 ? lineTotal / totalUnits : 0;

      subTotal += gross;
      totalDiscount += lineDiscount;
      totalTax += lineTax;

      const slabKey = slabs[gstPct] ? gstPct : 0;
      slabs[slabKey].taxable += taxableAmount;
      slabs[slabKey].tax += lineTax;

      return {
        ...row,
        expiry_date: parseMmYyToDate(row.exp_mmyy),
        taxable_amount: Number(taxableAmount.toFixed(2)),
        tax_amount: Number(lineTax.toFixed(2)),
        total: Number(lineTotal.toFixed(2)),
        landingCost: Number(landingCost.toFixed(2)),
      };
    });

    const netBeforeRound = subTotal - totalDiscount + totalTax;
    const autoRoundOff = Number(
      (Math.round(netBeforeRound) - netBeforeRound).toFixed(2)
    );
    const roundOff =
      roundOffOverride !== null ? Number(roundOffOverride || 0) : autoRoundOff;
    const grandTotal = Number((netBeforeRound + roundOff).toFixed(2));

    return {
      enriched,
      slabs,
      subTotal: Number(subTotal.toFixed(2)),
      totalDiscount: Number(totalDiscount.toFixed(2)),
      totalTax: Number(totalTax.toFixed(2)),
      cgst: Number((totalTax / 2).toFixed(2)),
      sgst: Number((totalTax / 2).toFixed(2)),
      roundOff,
      grandTotal,
    };
  }, [lineItems, roundOffOverride]);

  const effectivePaid =
    paymentMode === 'udhaar'
      ? 0
      : paidTouched
      ? Number(paidAmount || 0)
      : totals.grandTotal;

  const prevBal = Math.abs(Number(selectedSupplier?.current_balance || 0));
  const totalOS = prevBal + totals.grandTotal - effectivePaid;

  const handleQuickAddSupplier = async (e) => {
    e.preventDefault();
    if (!newSupplier.name.trim()) return;
    try {
      const created = await saveParty(shop.id, {
        name: newSupplier.name.trim(),
        phone: newSupplier.phone.trim(),
        gstin: newSupplier.gstin.trim().toUpperCase(),
        drug_license_no: newSupplier.drug_license_no.trim().toUpperCase(),
        party_type: 'supplier',
        current_balance: 0,
      });
      setSuppliers((prev) => [...prev, created]);
      setSupplierId(created.id);
      setNewSupplier({ name: '', phone: '', gstin: '', drug_license_no: '' });
      setSupplierModal(false);
    } catch (err) {
      alert(err.message || 'Supplier add karne me error aaya.');
    }
  };

  const handleSavePurchase = async () => {
    if (lineItems.length === 0) {
      setError('Kam se kam 1 item add karein.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      const saved = await createPurchaseInvoice(
        shop.id,
        {
          party_id: supplierId || null,
          supplier_name: selectedSupplier?.name || 'Supplier',
          supplier_invoice_no: supplierInvoiceNo.trim() || `PUR-${Date.now()}`,
          subtotal: totals.subTotal,
          discount_amount: totals.totalDiscount,
          tax_amount: totals.totalTax,
          cgst_amount: totals.cgst,
          sgst_amount: totals.sgst,
          round_off: totals.roundOff,
          grand_total: totals.grandTotal,
          paid_amount: effectivePaid,
          payment_mode: paymentMode,
          invoice_date: new Date(purchaseDate).toISOString(),
          due_date: dueDate || null,
        },
        totals.enriched
      );

      setPurchases((prev) => [saved, ...prev]);
      setLineItems([]);
      setSupplierInvoiceNo('');
      setPaidAmount('0');
      setPaidTouched(false);
      setRoundOffOverride(null);
      setActiveTab('history');
    } catch (err) {
      setError(err.message || 'Purchase save karne me error aaya.');
    } finally {
      setSaving(false);
    }
  };

  const handleCancelPurchase = async (p) => {
    const reason = window.prompt(
      `Purchase Bill ${p.supplier_invoice_no || p.invoice_no} cancel karne ka reason:`,
      'Returned to supplier'
    );
    if (reason === null) return;
    try {
      const updated = await cancelPurchaseInvoice(shop.id, p.id, reason);
      setPurchases((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    } catch (err) {
      alert(err.message || 'Purchase cancel karne me error aaya.');
    }
  };

  return (
    <div className="space-y-4 max-w-full">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <PackagePlus className="h-5 w-5 text-orange-600" />
            <span>Purchase Bills (Stock Inward)</span>
          </h2>
          <p className="text-sm text-slate-600">
            Wholesale GST Distributor Bill Entry &amp; Stock Update
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Mobile-Only AI Camera Scan Button */}
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleMobileFileChange}
            className="hidden"
          />
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="md:hidden inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold shadow-sm"
          >
            <Camera className="h-4 w-4" />
            <span>{t('purchaseScanBill')}</span>
          </button>

          {/* Desktop Fetch Mobile Scan Button */}
          <button
            type="button"
            onClick={handleFetchMobileScan}
            disabled={fetchingScan}
            className="hidden md:inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-sky-50 hover:bg-sky-100 text-sky-700 border border-sky-200 text-xs font-semibold"
          >
            <DownloadCloud className="h-4 w-4" />
            <span>{fetchingScan ? 'Fetching...' : 'Fetch Mobile Scan'}</span>
          </button>

          <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl">
            <button
              onClick={() => setActiveTab('new')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeTab === 'new'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              Naya Purchase Bill
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                activeTab === 'history'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600'
              }`}
            >
              History ({purchases.length})
            </button>
          </div>
        </div>
      </div>

      {scanBanner && (
        <div className="rounded-xl bg-sky-50 border border-sky-200 p-3 text-xs font-medium text-sky-800 flex items-center justify-between">
          <span>{scanBanner}</span>
          <button onClick={() => setScanBanner('')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-7 w-7 text-orange-600 animate-spin" />
        </div>
      ) : activeTab === 'new' ? (
        <div className="space-y-4">
          {/* Supplier & Bill Header */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-sm">
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="sm:col-span-2">
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">
                    Supplier / Distributor
                  </label>
                  <button
                    type="button"
                    onClick={() => setSupplierModal(true)}
                    className="text-xs font-semibold text-orange-600 hover:underline"
                  >
                    + Add Supplier
                  </button>
                </div>
                <select
                  value={supplierId}
                  onChange={(e) => setSupplierId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">-- Select Supplier --</option>
                  {suppliers.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Distributor Bill No
                </label>
                <input
                  type="text"
                  value={supplierInvoiceNo}
                  onChange={(e) => setSupplierInvoiceNo(e.target.value)}
                  placeholder="E002057"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Bill Date
                  </label>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Due Date
                  </label>
                  <input
                    type="date"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    className="w-full px-2 py-2 rounded-xl border border-slate-300 text-xs"
                  />
                </div>
              </div>
            </div>

            {selectedSupplier && (
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs bg-slate-50 px-3 py-2 rounded-xl border border-slate-200/70">
                <span>
                  <strong>GSTIN:</strong> {selectedSupplier.gstin || 'N/A'}
                </span>
                <span>
                  <strong>DL No:</strong>{' '}
                  {selectedSupplier.drug_license_no || 'N/A'}
                </span>
                <span>
                  <strong>Prev. Bal.:</strong> {formatINR(prevBal)}
                </span>
              </div>
            )}
          </div>

          {/* Search & Direct Inline "+ New Item" */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Existing medicine/item search karein..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-300 text-sm"
                />
              </div>
              <button
                type="button"
                onClick={addBlankRow}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs sm:text-sm font-semibold shrink-0"
              >
                <Plus className="h-4 w-4" />
                <span>+ New Item</span>
              </button>
            </div>

            {searchResults.length > 0 && (
              <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 max-h-56 overflow-y-auto">
                {searchResults.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => addItemRow(it)}
                    className="w-full text-left px-3.5 py-2.5 hover:bg-orange-50 flex items-center justify-between text-sm"
                  >
                    <div>
                      <div className="font-semibold text-slate-900">
                        {it.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        Stock: {it.stock_qty} {it.unit}
                        {it.hsn_code ? ` • HSN: ${it.hsn_code}` : ''}
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-orange-600">
                      + Add
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Single-Screen Wholesale Purchase Items Table */}
          <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto">
            {lineItems.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Upar se items search karein ya &quot;+ New Item&quot; par click karke blank row jodein.
              </div>
            ) : (
              <table className="w-full text-xs border-collapse min-w-[960px]">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-left text-slate-600">
                    <th className="p-2 min-w-[160px]">Product</th>
                    <th className="p-1.5 w-16">Pack</th>
                    <th className="p-1.5 w-20">Batch</th>
                    <th className="p-1.5 w-16">Exp</th>
                    <th className="p-1.5 w-16">HSN</th>
                    <th className="p-1.5 w-14">Qty</th>
                    <th className="p-1.5 w-14">Free</th>
                    <th className="p-1.5 w-16">MRP</th>
                    <th className="p-1.5 w-16">Rate</th>
                    <th className="p-1.5 w-14">Sch%</th>
                    <th className="p-1.5 w-14">Dis%</th>
                    <th className="p-1.5 w-16">GST%</th>
                    <th className="p-2 w-20 text-right">Amount</th>
                    <th className="p-1.5 w-8"></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {totals.enriched.map((row, idx) => {
                    const rowMatches =
                      activeAutocompleteRow === idx && row.item_name.trim()
                        ? items
                            .filter((it) =>
                              it.name
                                .toLowerCase()
                                .includes(row.item_name.toLowerCase())
                            )
                            .slice(0, 5)
                        : [];

                    const handleCancelPurchase = async (p) => {
    const reason = window.prompt(
      `Purchase Bill ${p.supplier_invoice_no || p.invoice_no} cancel karne ka reason:`,
      'Returned to supplier'
    );
    if (reason === null) return;
    try {
      const updated = await cancelPurchaseInvoice(shop.id, p.id, reason);
      setPurchases((prev) => prev.map((x) => (x.id === p.id ? updated : x)));
    } catch (err) {
      alert(err.message || 'Purchase cancel karne me error aaya.');
    }
  };

  return (
                      <tr key={idx} className="hover:bg-slate-50/50 align-top">
                        <td className="p-1.5 relative">
                          <input
                            type="text"
                            value={row.item_name}
                            onFocus={() => setActiveAutocompleteRow(idx)}
                            onBlur={() =>
                              setTimeout(() => setActiveAutocompleteRow(null), 150)
                            }
                            onChange={(e) => {
                              updateRow(idx, 'item_name', e.target.value);
                              updateRow(idx, 'item_id', null);
                              setActiveAutocompleteRow(idx);
                            }}
                            placeholder="Type product name..."
                            className="w-full px-2 py-1 rounded border border-slate-300 font-semibold text-slate-900"
                          />
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            Landed: {formatINR(row.landingCost)}/u
                          </div>
                          {rowMatches.length > 0 && (
                            <div className="absolute z-20 left-1.5 right-1.5 bg-white border border-slate-200 rounded-lg shadow-lg max-h-36 overflow-y-auto">
                              {rowMatches.map((m) => (
                                <button
                                  key={m.id}
                                  type="button"
                                  onMouseDown={() =>
                                    selectAutocompleteForRow(idx, m)
                                  }
                                  className="w-full text-left px-2 py-1.5 hover:bg-orange-50 text-xs truncate"
                                >
                                  {m.name}
                                </button>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.pack_label}
                            onChange={(e) =>
                              updateRow(idx, 'pack_label', e.target.value)
                            }
                            placeholder="1x10"
                            className="w-full px-1.5 py-1 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.batch_no}
                            onChange={(e) =>
                              updateRow(idx, 'batch_no', e.target.value)
                            }
                            className="w-full px-1.5 py-1 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.exp_mmyy}
                            onChange={(e) =>
                              updateRow(idx, 'exp_mmyy', e.target.value)
                            }
                            placeholder="05/28"
                            className="w-full px-1.5 py-1 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.hsn_code}
                            onChange={(e) =>
                              updateRow(idx, 'hsn_code', e.target.value)
                            }
                            className="w-full px-1.5 py-1 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={row.qty}
                            onChange={(e) => updateRow(idx, 'qty', e.target.value)}
                            className="w-full px-1.5 py-1 rounded border border-slate-300 font-semibold"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={row.free_qty}
                            onChange={(e) =>
                              updateRow(idx, 'free_qty', e.target.value)
                            }
                            className="w-full px-1.5 py-1 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={row.mrp}
                            onChange={(e) => updateRow(idx, 'mrp', e.target.value)}
                            className="w-full px-1.5 py-1 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={row.purchase_rate}
                            onChange={(e) =>
                              updateRow(idx, 'purchase_rate', e.target.value)
                            }
                            className="w-full px-1.5 py-1 rounded border border-slate-300 font-semibold"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={row.scheme_pct}
                            onChange={(e) =>
                              updateRow(idx, 'scheme_pct', e.target.value)
                            }
                            className="w-full px-1.5 py-1 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            step="0.01"
                            value={row.discount_pct}
                            onChange={(e) =>
                              updateRow(idx, 'discount_pct', e.target.value)
                            }
                            className="w-full px-1.5 py-1 rounded border border-slate-300"
                          />
                        </td>
                        <td className="p-1.5">
                          <select
                            value={row.gst_rate}
                            onChange={(e) =>
                              updateRow(idx, 'gst_rate', Number(e.target.value))
                            }
                            className="w-full px-1 py-1 rounded border border-slate-300 bg-white"
                          >
                            <option value={0}>0%</option>
                            <option value={5}>5%</option>
                            <option value={12}>12%</option>
                            <option value={18}>18%</option>
                            <option value={28}>28%</option>
                          </select>
                        </td>
                        <td className="p-2 text-right font-bold text-slate-900">
                          {formatINR(row.total)}
                        </td>
                        <td className="p-1.5 text-center">
                          <button
                            type="button"
                            onClick={() => removeRow(idx)}
                            className="p-1 rounded text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>

          {/* GST Slab Summary + Totals Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-4 text-xs space-y-2">
              <div className="font-bold text-slate-900 text-sm">
                GST Slab Summary
              </div>
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500 text-left">
                    <th className="py-1">GST %</th>
                    <th className="py-1 text-right">Taxable Amt</th>
                    <th className="py-1 text-right">Tax Amt</th>
                  </tr>
                </thead>
                <tbody>
                  {[5, 12, 18, 0].map((rate) => (
                    <tr key={rate} className="border-b border-slate-100">
                      <td className="py-1 font-medium">
                        {totals.slabs[rate].label}
                      </td>
                      <td className="py-1 text-right">
                        {formatINR(totals.slabs[rate].taxable)}
                      </td>
                      <td className="py-1 text-right">
                        {formatINR(totals.slabs[rate].tax)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              {selectedSupplier && (
                <div className="pt-2 border-t border-slate-200 flex flex-wrap justify-between gap-2 font-semibold text-slate-700">
                  <span>Prev. Bal: {formatINR(prevBal)}</span>
                  <span>Curr. Bill: {formatINR(totals.grandTotal)}</span>
                  <span className="text-red-600">
                    Total O/S: {formatINR(totalOS)}
                  </span>
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2 text-sm">
              <div className="flex justify-between text-xs text-slate-600">
                <span>Sub Total</span>
                <span>{formatINR(totals.subTotal)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-600">
                <span>Total Discount (Sch + Dis)</span>
                <span>-{formatINR(totals.totalDiscount)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-600">
                <span>CGST Payable</span>
                <span>{formatINR(totals.cgst)}</span>
              </div>
              <div className="flex justify-between text-xs text-slate-600">
                <span>SGST Payable</span>
                <span>{formatINR(totals.sgst)}</span>
              </div>
              <div className="flex items-center justify-between text-xs text-slate-600">
                <span>Round Off</span>
                <input
                  type="number"
                  step="0.01"
                  value={
                    roundOffOverride !== null
                      ? roundOffOverride
                      : totals.roundOff
                  }
                  onChange={(e) => setRoundOffOverride(e.target.value)}
                  className="w-20 px-2 py-1 rounded border border-slate-300 text-right"
                />
              </div>
              <div className="flex justify-between font-bold text-base text-slate-900 pt-2 border-t border-slate-200">
                <span>Grand Total</span>
                <span>{formatINR(totals.grandTotal)}</span>
              </div>

              <div className="flex justify-between text-xs font-semibold text-red-600 bg-red-50 px-3 py-1.5 rounded-xl">
                <span>Baki Pending Udhaar</span>
                <span>
                  {formatINR(Math.max(0, totals.grandTotal - effectivePaid))}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 pt-2">
                <select
                  value={paymentMode}
                  onChange={(e) => {
                    setPaymentMode(e.target.value);
                    if (e.target.value === 'udhaar') {
                      setPaidTouched(true);
                      setPaidAmount('0');
                    } else {
                      setPaidTouched(false);
                    }
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold uppercase"
                >
                  <option value="udhaar">Udhaar / Credit</option>
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="mixed">Mixed</option>
                </select>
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
                  placeholder="Paid ₹"
                  className="w-28 px-3 py-2 rounded-xl border border-slate-300 text-xs font-semibold"
                />
                <button
                  type="button"
                  disabled={saving || lineItems.length === 0}
                  onClick={handleSavePurchase}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs sm:text-sm font-semibold disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{saving ? 'Saving...' : 'Save Purchase Bill'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
          {purchases.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-500">
              Abhi tak koi purchase bill nahi chadhaya gaya hai.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse min-w-[680px]">
                <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                  <tr>
                    <th className="py-2.5 px-3.5">Date</th>
                    <th className="py-2.5 px-3">Bill No</th>
                    <th className="py-2.5 px-3">Supplier</th>
                    <th className="py-2.5 px-3 text-right">Items</th>
                    <th className="py-2.5 px-3 text-right">Dis / GST</th>
                    <th className="py-2.5 px-3 text-right">Grand Total (₹)</th>
                    <th className="py-2.5 px-3 text-right">Paid / Mode</th>
                    <th className="py-2.5 px-3.5 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {purchases.map((p) => (
                    <tr key={p.id} className="hover:bg-slate-50/80 transition">
                      <td className="py-2.5 px-3.5 text-xs text-slate-600">
                        {new Date(p.invoice_date).toLocaleDateString('en-IN')}
                      </td>
                      <td className="py-2.5 px-3 font-bold text-slate-900">
                        {p.supplier_invoice_no || p.invoice_no}
                        {p.status === 'cancelled' && (
                          <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700 font-bold">
                            CANCELLED
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-slate-900">
                        {p.customer_name || 'Supplier'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-xs text-slate-600">
                        {p.invoice_items?.length || 0}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-xs text-slate-500">
                        -{formatINR(p.discount_amount)} / +{formatINR(p.tax_amount)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-bold text-slate-900 tabular-nums">
                        {formatINR(p.grand_total)}
                      </td>
                      <td className="py-2.5 px-3 text-right text-xs text-slate-600 tabular-nums">
                        {formatINR(p.paid_amount)} ({p.payment_mode?.toUpperCase()})
                      </td>
                      <td className="py-2.5 px-3.5 text-right">
                        {p.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleCancelPurchase(p)}
                            className="px-2 py-1 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 text-xs font-semibold"
                          >
                            Cancel
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Quick Add Supplier Modal */}
      {supplierModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Naya Supplier Jodein</h3>
              <button
                onClick={() => setSupplierModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleQuickAddSupplier} className="space-y-3 text-sm">
              <input
                type="text"
                required
                placeholder="Supplier / Distributor Name"
                value={newSupplier.name}
                onChange={(e) =>
                  setNewSupplier({ ...newSupplier, name: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
              <input
                type="tel"
                placeholder="Phone Number"
                value={newSupplier.phone}
                onChange={(e) =>
                  setNewSupplier({ ...newSupplier, phone: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
              <input
                type="text"
                placeholder="GSTIN (Optional)"
                value={newSupplier.gstin}
                onChange={(e) =>
                  setNewSupplier({ ...newSupplier, gstin: e.target.value })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 uppercase"
              />
              <input
                type="text"
                placeholder="Drug License No (Optional)"
                value={newSupplier.drug_license_no}
                onChange={(e) =>
                  setNewSupplier({
                    ...newSupplier,
                    drug_license_no: e.target.value,
                  })
                }
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300 uppercase"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-orange-600 text-white font-semibold"
              >
                Save Supplier
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Mobile-Only AI Bill Scanner Modal */}
      {mobileScanModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-slate-200">
              <div className="flex items-center gap-2 font-bold text-slate-900 text-sm">
                <Sparkles className="h-4 w-4 text-sky-600" />
                <span>AI Bill Scanner</span>
              </div>
              <button
                onClick={() => setMobileScanModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto space-y-4 text-sm">
              {!shop?.settings?.gemini_api_key && (
                <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 space-y-2">
                  <div className="text-xs font-semibold text-amber-800">
                    Gemini API Key Save Karein
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="password"
                      value={apiKeyInput}
                      onChange={(e) => setApiKeyInput(e.target.value)}
                      placeholder="AIzaSy..."
                      className="flex-1 px-3 py-1.5 rounded-lg border border-amber-300 bg-white text-xs"
                    />
                    <button
                      type="button"
                      onClick={handleSaveApiKeyInline}
                      className="px-3 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}

              {scanning ? (
                <div className="py-10 flex flex-col items-center gap-2 text-slate-600">
                  <Loader2 className="h-8 w-8 text-sky-600 animate-spin" />
                  <span className="text-xs font-medium">
                    Gemini AI bill padh raha hai...
                  </span>
                </div>
              ) : extractedBill ? (
                <div className="space-y-3">
                  <div className="bg-slate-50 rounded-xl p-3 text-xs space-y-1">
                    <div>
                      <strong>Supplier:</strong>{' '}
                      {extractedBill.supplier_name || '-'}
                    </div>
                    <div>
                      <strong>Bill No:</strong>{' '}
                      {extractedBill.supplier_invoice_no || '-'}
                    </div>
                    <div>
                      <strong>Items Found:</strong>{' '}
                      {extractedBill.items?.length || 0}
                    </div>
                  </div>

                  <div className="divide-y divide-slate-100 border border-slate-200 rounded-xl max-h-40 overflow-y-auto">
                    {(extractedBill.items || []).map((it, i) => (
                      <div key={i} className="p-2.5 text-xs flex justify-between">
                        <div>
                          <div className="font-semibold">{it.name}</div>
                          <div className="text-slate-500">
                            Qty: {it.qty} • Batch: {it.batch_no || '-'} • Exp:{' '}
                            {it.expiry_mmyy || '-'}
                          </div>
                        </div>
                        <div className="font-bold">{formatINR(it.rate)}</div>
                      </div>
                    ))}
                  </div>

                  {/* Mobile Payment & Pending Summary Box */}
                  <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5 text-xs">
                    <div className="flex justify-between font-bold text-slate-900 text-sm">
                      <span>Bill Total</span>
                      <span>{formatINR(scannedBillTotal)}</span>
                    </div>

                    <div className="grid grid-cols-4 gap-1">
                      {[
                        { id: 'udhaar', label: 'Udhaar' },
                        { id: 'cash', label: 'Cash' },
                        { id: 'upi', label: 'UPI' },
                        { id: 'mixed', label: 'Mixed' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => {
                            setScanPaymentMode(m.id);
                            if (m.id === 'udhaar') setScanPaidAmount('0');
                          }}
                          className={`py-1.5 rounded-lg font-semibold border ${
                            scanPaymentMode === m.id
                              ? 'bg-orange-600 text-white border-orange-600'
                              : 'bg-white text-slate-700 border-slate-200'
                          }`}
                        >
                          {m.label}
                        </button>
                      ))}
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                          Kitni Payment Di (₹)
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          value={scanPaidAmount}
                          onChange={(e) => setScanPaidAmount(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white font-semibold"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setScanPaidAmount(String(scannedBillTotal.toFixed(2)))
                        }
                        className="mt-4 px-2.5 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 font-semibold whitespace-nowrap"
                      >
                        Full Paid
                      </button>
                    </div>

                    <div className="flex justify-between font-bold text-red-600 bg-red-50 px-2.5 py-1.5 rounded-lg">
                      <span>Baki Pending:</span>
                      <span>
                        {formatINR(
                          Math.max(0, scannedBillTotal - Number(scanPaidAmount || 0))
                        )}
                      </span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={sendingToDesktop}
                    onClick={handleSendToDesktop}
                    className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold text-sm disabled:opacity-60"
                  >
                    {sendingToDesktop
                      ? 'Sending...'
                      : 'Done (Send to Desktop)'}
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="w-full py-3 rounded-xl bg-sky-600 text-white font-semibold text-sm flex items-center justify-center gap-2"
                >
                  <Camera className="h-4 w-4" />
                  <span>Take Bill Photo</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
