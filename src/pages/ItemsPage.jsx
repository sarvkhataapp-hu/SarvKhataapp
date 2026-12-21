import { useState, useEffect, useMemo } from 'react';
import {
  Search,
  Plus,
  Minus,
  Edit2,
  Trash2,
  Package,
  AlertTriangle,
  Milk,
  X,
  Loader2,
  Save,
} from 'lucide-react';
import {
  getShopItems,
  saveItem,
  adjustItemStock,
  softDeleteItem,
  getShopBatches,
} from '../services/itemService';
import { updateShop } from '../services/shopService';
import { formatINR } from '../utils/formatters';
import { useLanguage } from '../i18n/LanguageContext';

const KIRYANA_CATEGORIES = [
  'Atta / Dal',
  'Oil / Ghee',
  'Masala',
  'Snacks',
  'Beverages',
  'Household',
  'Loose',
];

const DAIRY_CATEGORIES = ['Milk', 'Paneer', 'Dahi', 'Ghee', 'Lassi', 'Khoya'];

const UNITS_BY_TYPE = {
  medical: ['strip', 'tablet', 'bottle', 'box', 'pcs'],
  kiryana: ['kg', 'gm', 'litre', 'ml', 'pcs', 'packet', 'box'],
  dairy: ['litre', 'ml', 'kg', 'gm', 'pcs', 'packet'],
};

function getExpiryStatus(expiryDate) {
  if (!expiryDate) return null;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const exp = new Date(expiryDate);
  const diffDays = Math.ceil((exp - today) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) {
    return { label: 'Expired', className: 'bg-red-100 text-red-800 border-red-200', isNear: true };
  }
  if (diffDays <= 90) {
    return {
      label: `Exp in ${diffDays}d`,
      className: 'bg-amber-100 text-amber-800 border-amber-200',
      isNear: true,
    };
  }
  return { label: expiryDate, className: 'bg-slate-100 text-slate-600 border-slate-200', isNear: false };
}

const EMPTY_FORM = {
  name: '',
  sku_barcode: '',
  category: '',
  unit: 'pcs',
  purchase_price: '',
  selling_price: '',
  mrp: '',
  gst_rate: 0,
  stock_qty: '',
  min_stock_alert: 5,
  batch_no: '',
  expiry_date: '',
  manufacturer: '',
  salt_composition: '',
  pack_size: 1,
  schedule_type: 'General',
  rack_no: '',
  hsn_code: '',
  pack_label: '',
};

export default function ItemsPage({ shop, onShopUpdated }) {
  const { t } = useLanguage();
  const [items, setItems] = useState([]);
  const [batches, setBatches] = useState([]);
  const [expandedItemId, setExpandedItemId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [filterTab, setFilterTab] = useState('all'); // 'all' | 'low_stock' | 'near_expiry'
  const [modalOpen, setModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  // Dairy Default Milk Rates state
  const [cowRate, setCowRate] = useState(shop?.settings?.cow_rate ?? '');
  const [buffaloRate, setBuffaloRate] = useState(shop?.settings?.buffalo_rate ?? '');
  const [rateMode, setRateMode] = useState(shop?.settings?.rate_mode ?? 'flat');
  const [savingRates, setSavingRates] = useState(false);
  const [rateSavedMsg, setRateSavedMsg] = useState('');

  const shopType = shop?.shop_type || 'kiryana';
  const units = UNITS_BY_TYPE[shopType] || UNITS_BY_TYPE.kiryana;

  useEffect(() => {
    let mounted = true;
    setLoading(true);
    Promise.all([
      getShopItems(shop.id),
      shopType === 'medical' ? getShopBatches(shop.id) : Promise.resolve([]),
    ])
      .then(([data, batchData]) => {
        if (mounted) {
          setItems(data);
          setBatches(batchData);
        }
      })
      .catch((err) => {
        if (mounted) setError(err.message || 'Items load karne me error aaya.');
      })
      .finally(() => {
        if (mounted) setLoading(false);
      });
    return () => {
      mounted = false;
    };
  }, [shop.id]);

  const filteredItems = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      const matchesSearch =
        !q ||
        item.name?.toLowerCase().includes(q) ||
        item.batch_no?.toLowerCase().includes(q) ||
        item.sku_barcode?.toLowerCase().includes(q) ||
        item.salt_composition?.toLowerCase().includes(q) ||
        item.rack_no?.toLowerCase().includes(q);

      if (!matchesSearch) return false;

      if (filterTab === 'low_stock') {
        return Number(item.stock_qty || 0) <= Number(item.min_stock_alert || 5);
      }
      if (filterTab === 'near_expiry' && shopType === 'medical') {
        const exp = getExpiryStatus(item.expiry_date);
        return exp?.isNear;
      }
      return true;
    });
  }, [items, search, filterTab, shopType]);

  const openAddModal = () => {
    setEditingItem(null);
    setForm({
      ...EMPTY_FORM,
      unit: units[0],
      category:
        shopType === 'kiryana'
          ? KIRYANA_CATEGORIES[0]
          : shopType === 'dairy'
          ? DAIRY_CATEGORIES[0]
          : '',
    });
    setError('');
    setModalOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setForm({
      name: item.name || '',
      sku_barcode: item.sku_barcode || '',
      category: item.category || '',
      unit: item.unit || units[0],
      purchase_price: item.purchase_price ?? '',
      selling_price: item.selling_price ?? '',
      mrp: item.mrp ?? '',
      gst_rate: item.gst_rate ?? 0,
      stock_qty: item.stock_qty ?? '',
      min_stock_alert: item.min_stock_alert ?? 5,
      batch_no: item.batch_no || '',
      expiry_date: item.expiry_date || '',
      manufacturer: item.manufacturer || '',
      salt_composition: item.salt_composition || '',
      pack_size: item.pack_size ?? 1,
      schedule_type: item.schedule_type || 'General',
      rack_no: item.rack_no || '',
      hsn_code: item.hsn_code || '',
      pack_label: item.pack_label || '',
    });
    setError('');
    setModalOpen(true);
  };

  const handleSaveItem = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const saved = await saveItem(shop.id, form, editingItem?.id || null);
      if (editingItem) {
        setItems((prev) => prev.map((it) => (it.id === saved.id ? saved : it)));
      } else {
        setItems((prev) => [...prev, saved].sort((a, b) => a.name.localeCompare(b.name)));
      }
      setModalOpen(false);
    } catch (err) {
      setError(err.message || 'Item save karne me error aaya.');
    } finally {
      setSaving(false);
    }
  };

  const handleQuickStock = async (item, delta) => {
    const nextQty = Math.max(0, Number(item.stock_qty || 0) + delta);
    setItems((prev) =>
      prev.map((it) => (it.id === item.id ? { ...it, stock_qty: nextQty } : it))
    );
    try {
      await adjustItemStock(shop.id, item.id, nextQty);
    } catch {
      // Revert on failure
      setItems((prev) =>
        prev.map((it) => (it.id === item.id ? { ...it, stock_qty: item.stock_qty } : it))
      );
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(`"${item.name}" ko delete karein?`)) return;
    try {
      await softDeleteItem(shop.id, item.id);
      setItems((prev) => prev.filter((it) => it.id !== item.id));
    } catch (err) {
      alert(err.message || 'Delete karne me error aaya.');
    }
  };

  const handleSaveMilkRates = async (e) => {
    e.preventDefault();
    setSavingRates(true);
    setRateSavedMsg('');
    try {
      const updatedSettings = {
        ...(shop.settings || {}),
        cow_rate: Number(cowRate || 0),
        buffalo_rate: Number(buffaloRate || 0),
        rate_mode: rateMode,
      };
      const updated = await updateShop(shop.id, { settings: updatedSettings });
      onShopUpdated?.(updated);
      setRateSavedMsg('Milk rates save ho gaye!');
      setTimeout(() => setRateSavedMsg(''), 3000);
    } catch (err) {
      alert(err.message || 'Rates save karne me error aaya.');
    } finally {
      setSavingRates(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900">{t('itemsTitle')}</h2>
          <p className="text-sm text-slate-600">
            Apni dukaan ke saare items aur stock yahan manage karein
          </p>
        </div>
        <button
          onClick={openAddModal}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-sm font-semibold shadow-sm transition"
        >
          <Plus className="h-4 w-4" />
          <span>{t('itemsAdd')}</span>
        </button>
      </div>

      {/* Dairy Default Milk Rates Card */}
      {shopType === 'dairy' && (
        <form
          onSubmit={handleSaveMilkRates}
          className="bg-sky-50/70 border border-sky-200 rounded-2xl p-4 sm:p-5"
        >
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <Milk className="h-5 w-5 text-sky-600" />
              <h3 className="font-semibold text-slate-900 text-sm sm:text-base">
                Default Milk Rates (₹ / Litre)
              </h3>
            </div>
            {rateSavedMsg && (
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-100 px-2.5 py-1 rounded-full">
                {rateSavedMsg}
              </span>
            )}
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Cow Milk (₹/L)
              </label>
              <input
                type="number"
                step="0.5"
                value={cowRate}
                onChange={(e) => setCowRate(e.target.value)}
                placeholder="45"
                className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Buffalo Milk (₹/L)
              </label>
              <input
                type="number"
                step="0.5"
                value={buffaloRate}
                onChange={(e) => setBuffaloRate(e.target.value)}
                placeholder="60"
                className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Rate Mode
              </label>
              <select
                value={rateMode}
                onChange={(e) => setRateMode(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-sky-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-sky-500"
              >
                <option value="flat">Flat Rate (₹/L)</option>
                <option value="fat_snf">Fat / SNF Based</option>
              </select>
            </div>
            <button
              type="submit"
              disabled={savingRates}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-semibold transition disabled:opacity-60"
            >
              <Save className="h-4 w-4" />
              <span>{savingRates ? 'Saving...' : 'Save Rates'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Search & Filter Tabs */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              shopType === 'medical'
                ? 'Medicine naam, salt composition, batch ya rack se khojein...'
                : 'Item naam, batch no, ya barcode se khojein...'
            }
            className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-slate-200 bg-white text-sm focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start">
          <button
            onClick={() => setFilterTab('all')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              filterTab === 'all'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            All Items ({items.length})
          </button>
          <button
            onClick={() => setFilterTab('low_stock')}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
              filterTab === 'low_stock'
                ? 'bg-white text-red-700 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Low Stock
          </button>
          {shopType === 'medical' && (
            <button
              onClick={() => setFilterTab('near_expiry')}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition ${
                filterTab === 'near_expiry'
                  ? 'bg-white text-amber-700 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Near Expiry (90d)
            </button>
          )}
        </div>
      </div>

      {/* Items List */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-7 w-7 text-orange-600 animate-spin" />
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200 p-10 text-center">
          <Package className="h-10 w-10 text-slate-300 mx-auto mb-3" />
          <p className="text-sm font-medium text-slate-700">
            Koi item nahi mila.
          </p>
          <p className="text-xs text-slate-500 mt-1">
            "Naya Item Jodein" button par click karke apna pehla item add karein.
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-slate-200 overflow-x-auto shadow-xs">
          <table className="w-full text-left border-collapse min-w-[720px]">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="py-2.5 px-3.5">Item / Medicine</th>
                <th className="py-2.5 px-3">Pack &amp; Batch</th>
                <th className="py-2.5 px-3 text-right">Price (₹)</th>
                <th className="py-2.5 px-3 text-center">Stock</th>
                <th className="py-2.5 px-3.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-sm">
              {filteredItems.map((item) => {
                const isLowStock =
                  Number(item.stock_qty || 0) <= Number(item.min_stock_alert || 5);
                const expStatus =
                  shopType === 'medical' ? getExpiryStatus(item.expiry_date) : null;
                const itemBatches = batches.filter((b) => b.item_id === item.id);
                const isExpanded = expandedItemId === item.id;

                return (
                  <>
                    <tr key={item.id} className="hover:bg-slate-50/70 transition">
                      {/* 1. Item / Medicine */}
                      <td className="py-2.5 px-3.5 align-top">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-semibold text-slate-900">
                            {item.name}
                          </span>
                          {shopType === 'medical' && item.schedule_type && (
                            <span className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold bg-purple-50 text-purple-700 border border-purple-200">
                              {item.schedule_type === 'General'
                                ? 'General'
                                : `Sch ${item.schedule_type}`}
                            </span>
                          )}
                          {isLowStock && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-red-50 text-red-700 border border-red-200">
                              <AlertTriangle className="h-2.5 w-2.5" />
                              Low Stock
                            </span>
                          )}
                          {expStatus?.isNear && (
                            <span
                              className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${expStatus.className}`}
                            >
                              {expStatus.label}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5 flex flex-wrap gap-x-2.5">
                          {item.salt_composition && (
                            <span className="text-emerald-700 font-medium">
                              {item.salt_composition}
                            </span>
                          )}
                          {item.manufacturer && <span>Mfr: {item.manufacturer}</span>}
                          {item.hsn_code && <span>HSN: {item.hsn_code}</span>}
                          {item.rack_no && <span>Rack: {item.rack_no}</span>}
                          {!shopType === 'medical' && item.category && (
                            <span>{item.category}</span>
                          )}
                        </div>
                      </td>

                      {/* 2. Pack & Batch */}
                      <td className="py-2.5 px-3 align-top text-xs text-slate-600">
                        <div>
                          {item.pack_label && (
                            <span className="font-medium text-slate-800 mr-1.5">
                              {item.pack_label}
                            </span>
                          )}
                          {item.batch_no && <span>B: {item.batch_no}</span>}
                        </div>
                        {item.expiry_date && (
                          <div className="text-[11px] text-slate-400">
                            Exp: {item.expiry_date}
                          </div>
                        )}
                      </td>

                      {/* 3. Price */}
                      <td className="py-2.5 px-3 align-top text-right whitespace-nowrap">
                        <div className="font-bold text-slate-900">
                          {formatINR(item.selling_price)}
                        </div>
                        {Number(item.mrp) > 0 && (
                          <div className="text-[11px] text-slate-500">
                            MRP {formatINR(item.mrp)}
                          </div>
                        )}
                      </td>

                      {/* 4. Stock Stepper */}
                      <td className="py-2.5 px-3 align-top">
                        <div className="flex items-center justify-center gap-1 bg-slate-50 border border-slate-200 rounded-lg p-0.5 w-fit mx-auto">
                          <button
                            type="button"
                            onClick={() => handleQuickStock(item, -1)}
                            className="h-6 w-6 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                          >
                            <Minus className="h-3 w-3" />
                          </button>
                          <span className="px-1.5 text-xs font-bold text-slate-900 whitespace-nowrap">
                            {item.stock_qty} {item.unit}
                            {shopType === 'medical' && Number(item.pack_size) > 1
                              ? ` (${Number(item.stock_qty || 0) * Number(item.pack_size)} Tabs)`
                              : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleQuickStock(item, 1)}
                            className="h-6 w-6 rounded bg-white border border-slate-200 flex items-center justify-center text-slate-700 hover:bg-slate-100"
                          >
                            <Plus className="h-3 w-3" />
                          </button>
                        </div>
                      </td>

                      {/* 5. Actions */}
                      <td className="py-2.5 px-3.5 align-top text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {shopType === 'medical' && (
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedItemId(isExpanded ? null : item.id)
                              }
                              className="px-2 py-1 rounded-lg text-[11px] font-semibold text-orange-600 hover:bg-orange-50"
                            >
                              Batches ({itemBatches.length})
                            </button>
                          )}
                          <button
                            onClick={() => openEditModal(item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100"
                            title="Edit"
                          >
                            <Edit2 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => handleDelete(item)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                            title="Delete"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>

                    {shopType === 'medical' && isExpanded && (
                      <tr key={`${item.id}-batches`} className="bg-slate-50/80">
                        <td colSpan={5} className="px-6 py-2.5">
                          {itemBatches.length === 0 ? (
                            <div className="text-xs text-slate-500">
                              No batch-wise records yet.
                            </div>
                          ) : (
                            <div className="space-y-1 text-xs">
                              {itemBatches.map((b) => (
                                <div
                                  key={b.id}
                                  className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/70 pb-1 last:border-0 last:pb-0"
                                >
                                  <span className="font-semibold text-slate-800">
                                    Batch: {b.batch_no} • Exp: {b.expiry_date || '-'}
                                  </span>
                                  <span className="text-slate-600">
                                    MRP: {formatINR(b.mrp)} • Sell:{' '}
                                    {formatINR(b.selling_price)} • Stock:{' '}
                                    <strong>{b.stock_qty}</strong>
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </td>
                      </tr>
                    )}
                  </>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add / Edit Item Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-white w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl max-h-[90vh] flex flex-col shadow-xl">
            <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200">
              <h3 className="font-bold text-slate-900 text-base">
                {editingItem ? 'Item Edit Karein' : 'Naya Item Jodein'}
              </h3>
              <button
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form
              onSubmit={handleSaveItem}
              className="p-5 overflow-y-auto space-y-4 text-sm"
            >
              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-xs text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Item Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder={
                    shopType === 'medical'
                      ? 'Jaise: Dolo 650mg'
                      : shopType === 'dairy'
                      ? 'Jaise: Fresh Paneer'
                      : 'Jaise: Aashirvaad Atta 5kg'
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

              {shopType === 'medical' && (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Batch No
                      </label>
                      <input
                        type="text"
                        value={form.batch_no}
                        onChange={(e) =>
                          setForm({ ...form, batch_no: e.target.value })
                        }
                        placeholder="B-1042"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Expiry Date
                      </label>
                      <input
                        type="date"
                        value={form.expiry_date}
                        onChange={(e) =>
                          setForm({ ...form, expiry_date: e.target.value })
                        }
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Salt Composition (Generic)
                    </label>
                    <input
                      type="text"
                      value={form.salt_composition}
                      onChange={(e) =>
                        setForm({ ...form, salt_composition: e.target.value })
                      }
                      placeholder="Paracetamol 650mg"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Pack Size
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={form.pack_size}
                        onChange={(e) =>
                          setForm({ ...form, pack_size: e.target.value })
                        }
                        placeholder="10"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Schedule
                      </label>
                      <select
                        value={form.schedule_type}
                        onChange={(e) =>
                          setForm({ ...form, schedule_type: e.target.value })
                        }
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                      >
                        <option value="General">General</option>
                        <option value="H">Schedule H</option>
                        <option value="H1">Schedule H1</option>
                        <option value="OTC">OTC</option>
                      </select>
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Rack No
                      </label>
                      <input
                        type="text"
                        value={form.rack_no}
                        onChange={(e) =>
                          setForm({ ...form, rack_no: e.target.value })
                        }
                        placeholder="R-12"
                        className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        HSN Code
                      </label>
                      <input
                        type="text"
                        value={form.hsn_code}
                        onChange={(e) =>
                          setForm({ ...form, hsn_code: e.target.value })
                        }
                        placeholder="3004"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                    <div>
                      <label className="block font-medium text-slate-700 mb-1">
                        Pack Label
                      </label>
                      <input
                        type="text"
                        value={form.pack_label}
                        onChange={(e) =>
                          setForm({ ...form, pack_label: e.target.value })
                        }
                        placeholder="1x10 / 100 ML"
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Company / Manufacturer
                    </label>
                    <input
                      type="text"
                      value={form.manufacturer}
                      onChange={(e) =>
                        setForm({ ...form, manufacturer: e.target.value })
                      }
                      placeholder="Micro Labs"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                </>
              )}

              {shopType !== 'medical' && (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      Category
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) =>
                        setForm({ ...form, category: e.target.value })
                      }
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                    >
                      {(shopType === 'dairy'
                        ? DAIRY_CATEGORIES
                        : KIRYANA_CATEGORIES
                      ).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-slate-700 mb-1">
                      SKU / Barcode
                    </label>
                    <input
                      type="text"
                      value={form.sku_barcode}
                      onChange={(e) =>
                        setForm({ ...form, sku_barcode: e.target.value })
                      }
                      placeholder="890123456"
                      className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Purchase (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.purchase_price}
                    onChange={(e) =>
                      setForm({ ...form, purchase_price: e.target.value })
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Selling (₹) *
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    required
                    value={form.selling_price}
                    onChange={(e) =>
                      setForm({ ...form, selling_price: e.target.value })
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    MRP (₹)
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.mrp}
                    onChange={(e) => setForm({ ...form, mrp: e.target.value })}
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Unit
                  </label>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                  >
                    {units.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    Stock Qty
                  </label>
                  <input
                    type="number"
                    step="0.01"
                    value={form.stock_qty}
                    onChange={(e) =>
                      setForm({ ...form, stock_qty: e.target.value })
                    }
                    placeholder="0"
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-700 mb-1">
                    GST %
                  </label>
                  <select
                    value={form.gst_rate}
                    onChange={(e) =>
                      setForm({ ...form, gst_rate: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white focus:outline-none focus:ring-2 focus:ring-orange-500"
                  >
                    {[0, 5, 12, 18, 28].map((rate) => (
                      <option key={rate} value={rate}>
                        {rate}%
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-700 mb-1">
                  Low Stock Alert Limit
                </label>
                <input
                  type="number"
                  value={form.min_stock_alert}
                  onChange={(e) =>
                    setForm({ ...form, min_stock_alert: e.target.value })
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-slate-300 focus:outline-none focus:ring-2 focus:ring-orange-500"
                />
              </div>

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
                  {saving ? 'Saving...' : 'Save Item'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

