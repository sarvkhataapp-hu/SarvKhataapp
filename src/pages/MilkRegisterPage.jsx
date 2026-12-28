import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Milk,
  Plus,
  Trash2,
  Pencil,
  Printer,
  CheckCircle2,
  MessageCircle,
  Loader2,
  X,
  Sun,
  Moon,
  Download,
  Lock,
  Calculator,
  ShoppingBag,
  FileText,
  Usb,
  Wallet,
} from 'lucide-react';
import { getShopParties, saveParty } from '../services/partyService';
import {
  getMilkCollections,
  addMilkCollection,
  updateMilkCollection,
  deleteMilkCollection,
  markMilkSettled,
  getDairyConfig,
  saveDairyConfig,
  calculateRateFromRules,
  getCycleDates,
  isCycleLockedForFarmer,
  getFarmerOutstandingBalance,
  exportRowsToCsv,
} from '../services/milkService';
import { formatINR } from '../utils/formatters';
import MilkRateRulesPanel from '../components/MilkRateRulesPanel';
import MilkHardwarePanel from '../components/MilkHardwarePanel';
import MilkBillPrintModal from '../components/MilkBillPrintModal';

const TABS = [
  { id: 'entry', label: 'Daily Entry', icon: Milk },
  { id: 'rates', label: 'Rate Rules', icon: Calculator },
  { id: 'sales', label: 'Sales & Advance', icon: ShoppingBag },
  { id: 'reports', label: 'Reports & Bill', icon: FileText },
  { id: 'payout', label: 'Farmer Payout', icon: Wallet },
  { id: 'hardware', label: 'Hardware', icon: Usb },
];

export default function MilkRegisterPage({ shop }) {
  const [activeTab, setActiveTab] = useState('entry');
  const [shopState, setShopState] = useState(shop);
  const [farmers, setFarmers] = useState([]);
  const [collections, setCollections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);

  const todayStr = new Date().toISOString().slice(0, 10);
  const buffaloDefault = shopState?.settings?.buffalo_rate ?? 60;
  const cowDefault = shopState?.settings?.cow_rate ?? 45;

  const dairyConfig = useMemo(() => getDairyConfig(shopState), [shopState]);

  const [form, setForm] = useState({
    collection_date: todayStr,
    shift: new Date().getHours() < 14 ? 'morning' : 'evening',
    farmer_code: '',
    farmer_id: '',
    milk_type: 'buffalo',
    qty_litres: '',
    fat: '',
    snf: '',
    rate_per_litre: buffaloDefault,
  });
  const [rateAutoStatus, setRateAutoStatus] = useState(null); // 'auto' | 'not_found' | null
  const [saving, setSaving] = useState(false);
  const [shiftFilter, setShiftFilter] = useState('all'); // 'all' | 'morning' | 'evening'

  // Modals
  const [farmerModal, setFarmerModal] = useState(false);
  const [newFarmer, setNewFarmer] = useState({ name: '', phone: '', code: '' });
  const [editEntry, setEditEntry] = useState(null);
  const [printModal, setPrintModal] = useState(null); // { mode: 'slip'|'sale'|'passbook'|'test', data }
  const [pinPrompt, setPinPrompt] = useState(null); // { title, message, onSuccess }
  const [pinInput, setPinInput] = useState('');

  // Sales / Advance form
  const [saleForm, setSaleForm] = useState({
    date: todayStr,
    farmer_id: '',
    item_name: 'Feed Sale',
    qty: '1',
    rate: '',
    discount: '0',
    note: '',
  });

  // Reports & Bill tab state
  const [reportSubTab, setReportSubTab] = useState('daily'); // 'daily' | 'monthly' | 'bill'
  const [dailyReportDate, setDailyReportDate] = useState(todayStr);
  const [reportMonth, setReportMonth] = useState(todayStr.slice(0, 7)); // YYYY-MM
  const [reportCycle, setReportCycle] = useState('Full Month'); // 'Full Month' | '1-10' | '11-20' | '21-End'
  const [billFarmerId, setBillFarmerId] = useState('');
  const [billStartDate, setBillStartDate] = useState(`${todayStr.slice(0, 7)}-01`);
  const [billEndDate, setBillEndDate] = useState(todayStr);

  // Payout Tab Filters
  const [payoutFarmerId, setPayoutFarmerId] = useState('');
  const [payoutRange, setPayoutRange] = useState('unsettled'); // 'unsettled' | 'cycle' | '10days' | 'month'
  const [settling, setSettling] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [partiesData, milkData] = await Promise.all([
        getShopParties(shop.id),
        getMilkCollections(shop.id),
      ]);
      const farmerList = partiesData.filter((p) => p.party_type === 'farmer');
      setFarmers(farmerList);
      setCollections(milkData);
      if (farmerList.length > 0 && !form.farmer_id) {
        const first = farmerList[0];
        setForm((prev) => ({
          ...prev,
          farmer_id: first.id,
          farmer_code: dairyConfig.farmer_codes?.[first.id] || '',
        }));
        setBillFarmerId(first.id);
        setSaleForm((prev) => ({ ...prev, farmer_id: first.id }));
      }
    } catch (err) {
      alert(err?.message || 'Milk data load karne mein error aaya.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [shop.id]);

  // Persist dairy config helper
  const updateDairyConfig = async (patch) => {
    setSavingConfig(true);
    try {
      const next = { ...dairyConfig, ...patch };
      const updated = await saveDairyConfig(shopState, next);
      setShopState(updated);
      return next;
    } catch (err) {
      alert(err?.message || 'Save karne mein error aaya. Internet check karke dubara try karein.');
      throw err;
    } finally {
      setSavingConfig(false);
    }
  };

  // Require optional Admin PIN before sensitive actions
  const requirePinThen = (title, message, onSuccess) => {
    if (!dairyConfig.cycle_pin) {
      onSuccess();
      return;
    }
    setPinInput('');
    setPinPrompt({ title, message, onSuccess });
  };

  const handlePinSubmit = (e) => {
    e.preventDefault();
    if (pinInput === dairyConfig.cycle_pin) {
      const cb = pinPrompt.onSuccess;
      setPinPrompt(null);
      setPinInput('');
      cb();
    } else {
      alert('Galat Admin PIN! Dobara koshish karein.');
      setPinInput('');
    }
  };

  // Farmer lookup helpers
  const getFarmerCode = useCallback(
    (farmerId) => dairyConfig.farmer_codes?.[farmerId] || '',
    [dairyConfig.farmer_codes]
  );

  const handleFarmerCodeChange = (codeVal) => {
    const trimmed = codeVal.trim();
    const matched = farmers.find(
      (f) => String(dairyConfig.farmer_codes?.[f.id] || '') === trimmed && trimmed !== ''
    );
    setForm((prev) => ({
      ...prev,
      farmer_code: codeVal,
      farmer_id: matched ? matched.id : '',
    }));
  };

  const handleFarmerSelectChange = (farmerId) => {
    setForm((prev) => ({
      ...prev,
      farmer_id: farmerId,
      farmer_code: farmerId ? dairyConfig.farmer_codes?.[farmerId] || '' : '',
    }));
  };

  // Auto-calculate rate whenever Fat / SNF change and rules exist
  const applyAutoRate = (nextFat, nextSnf, currentRate) => {
    if (dairyConfig.rate_rules.length === 0 || nextFat === '' || nextSnf === '') {
      setRateAutoStatus(null);
      return currentRate;
    }
    const calc = calculateRateFromRules(dairyConfig.rate_rules, nextFat, nextSnf);
    if (calc != null) {
      setRateAutoStatus('auto');
      return calc;
    }
    setRateAutoStatus('not_found');
    return currentRate;
  };

  const handleMilkTypeChange = (type) => {
    const rate =
      type === 'cow'
        ? cowDefault
        : type === 'buffalo'
        ? buffaloDefault
        : form.rate_per_litre;
    setForm((prev) => ({ ...prev, milk_type: type, rate_per_litre: rate }));
    setRateAutoStatus(null);
  };

  // Date quick +/- stepper
  const stepDate = (deltaDays) => {
    const d = new Date(`${form.collection_date}T00:00:00`);
    d.setDate(d.getDate() + deltaDays);
    setForm((prev) => ({ ...prev, collection_date: d.toISOString().slice(0, 10) }));
  };

  // Incoming Web Serial reading from Weighing Scale / Analyzer
  const handleSerialReading = useCallback(
    (parsed) => {
      setForm((prev) => {
        const nextFat = parsed.fat ?? prev.fat;
        const nextSnf = parsed.snf ?? prev.snf;
        const nextQty = parsed.weight ?? prev.qty_litres;
        let nextRate = prev.rate_per_litre;
        if (dairyConfig.rate_rules.length > 0 && nextFat !== '' && nextSnf !== '') {
          const calc = calculateRateFromRules(dairyConfig.rate_rules, nextFat, nextSnf);
          if (calc != null) {
            nextRate = calc;
            setRateAutoStatus('auto');
          }
        }
        return {
          ...prev,
          qty_litres: nextQty,
          fat: nextFat,
          snf: nextSnf,
          rate_per_litre: nextRate,
        };
      });
    },
    [dairyConfig.rate_rules]
  );

  // Save new milk collection entry
  const handleAddEntry = async (e) => {
    e.preventDefault();
    if (!form.farmer_id) {
      alert('Kripya Farmer chunein ya sahi Farmer Code dalein.');
      return;
    }
    if (Number(form.qty_litres) <= 0) {
      alert('Litres 0 se zyada hona chahiye.');
      return;
    }
    setSaving(true);
    try {
      const added = await addMilkCollection(shop.id, form);
      const nextCollections = [added, ...collections];
      setCollections(nextCollections);

      if (dairyConfig.hardware.auto_print) {
        const farmer = farmers.find((f) => f.id === form.farmer_id);
        setPrintModal({
          mode: 'slip',
          data: {
            ...added,
            farmer_name: farmer?.name || added.parties?.name || 'Farmer',
            farmer_code: getFarmerCode(form.farmer_id),
            balance: getFarmerOutstandingBalance(nextCollections, dairyConfig, form.farmer_id),
          },
        });
      }

      setForm((prev) => ({ ...prev, qty_litres: '', fat: '', snf: '' }));
      setRateAutoStatus(null);
    } catch (err) {
      alert(err.message || 'Entry save karne me error aaya.');
    } finally {
      setSaving(false);
    }
  };

  // Save edited entry
  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editEntry) return;
    try {
      const updated = await updateMilkCollection(shop.id, editEntry.id, editEntry);
      setCollections((prev) => prev.map((c) => (c.id === updated.id ? updated : c)));
      setEditEntry(null);
    } catch (err) {
      alert(err.message || 'Update karne me error aaya.');
    }
  };

  const requestEditEntry = (entry) => {
    const locked = isCycleLockedForFarmer(dairyConfig, entry.farmer_id, entry.collection_date);
    if (locked) {
      requirePinThen(
        'Locked Billing Cycle',
        'Yeh entry locked 10-day cycle ki hai. Edit karne ke liye Admin PIN dalein.',
        () => setEditEntry({ ...entry })
      );
    } else {
      setEditEntry({ ...entry });
    }
  };

  const handleQuickAddFarmer = async (e) => {
    e.preventDefault();
    if (!newFarmer.name.trim()) return;
    const code = newFarmer.code.trim();
    if (code) {
      const dup = Object.entries(dairyConfig.farmer_codes).find(([, c]) => String(c) === code);
      if (dup) {
        alert(`Farmer Code "${code}" pehle se kisi farmer ko assigned hai.`);
        return;
      }
    }
    try {
      const created = await saveParty(shop.id, {
        name: newFarmer.name.trim(),
        phone: newFarmer.phone.trim(),
        party_type: 'farmer',
        current_balance: 0,
      });
      setFarmers((prev) => [...prev, created]);
      if (code) {
        await updateDairyConfig({
          farmer_codes: { ...dairyConfig.farmer_codes, [created.id]: code },
        });
      }
      setForm((prev) => ({ ...prev, farmer_id: created.id, farmer_code: code }));
      setNewFarmer({ name: '', phone: '', code: '' });
      setFarmerModal(false);
    } catch (err) {
      alert(err.message || 'Farmer add karne me error aaya.');
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Is milk entry ko delete karein?')) return;
    try {
      await deleteMilkCollection(shop.id, id);
      setCollections((prev) => prev.filter((c) => c.id !== id));
    } catch (err) {
      alert(err.message || 'Delete karne me error aaya.');
    }
  };

  // Selected farmer balance + Pay & Clear
  const selectedFarmerBalance = useMemo(
    () => getFarmerOutstandingBalance(collections, dairyConfig, form.farmer_id),
    [collections, dairyConfig, form.farmer_id]
  );

  const handlePayAndClear = () => {
    if (!form.farmer_id) {
      alert('Pehle Farmer select karein.');
      return;
    }
    if (selectedFarmerBalance <= 0) {
      alert('Is farmer ka koi outstanding balance nahi hai.');
      return;
    }
    const farmer = farmers.find((f) => f.id === form.farmer_id);
    if (!window.confirm(`${farmer?.name || 'Farmer'} ka ${formatINR(selectedFarmerBalance)} clear karein?`)) {
      return;
    }
    requirePinThen(
      'Pay & Clear Verification',
      `${formatINR(selectedFarmerBalance)} clear karne ke liye Admin PIN dalein.`,
      async () => {
        const paymentRow = {
          id: `pay-${Date.now()}`,
          farmer_id: form.farmer_id,
          amount: selectedFarmerBalance,
          payment_date: todayStr,
          payment_mode: 'Cash',
          note: 'Pay & Clear from Daily Entry',
        };
        await updateDairyConfig({
          balance_payments: [paymentRow, ...dairyConfig.balance_payments],
        });
        alert(`${formatINR(selectedFarmerBalance)} cleared & recorded!`);
      }
    );
  };

  // Sales / Advance Handlers
  const handleAddSaleDeduction = async (e) => {
    e.preventDefault();
    if (!saleForm.farmer_id) {
      alert('Farmer select karein.');
      return;
    }
    const qty = Number(saleForm.qty || 1);
    const rate = Number(saleForm.rate || 0);
    const discount = Number(saleForm.discount || 0);
    const amount = Math.max(0, Number((qty * rate - discount).toFixed(2)));
    if (amount <= 0) {
      alert('Net Total 0 se zyada hona chahiye.');
      return;
    }
    const farmer = farmers.find((f) => f.id === saleForm.farmer_id);
    const newItem = {
      id: `ded-${Date.now()}`,
      farmer_id: saleForm.farmer_id,
      farmer_name: farmer?.name || 'Farmer',
      farmer_code: getFarmerCode(saleForm.farmer_id),
      date: saleForm.date,
      item_name: saleForm.item_name,
      qty,
      rate,
      discount,
      amount,
      note: saleForm.note.trim(),
    };
    await updateDairyConfig({
      deductions: [newItem, ...dairyConfig.deductions],
    });
    setSaleForm((prev) => ({ ...prev, qty: '1', rate: '', discount: '0', note: '' }));
  };

  const handleDeleteDeduction = async (id) => {
    if (!window.confirm('Is sale / advance entry ko delete karein?')) return;
    await updateDairyConfig({
      deductions: dairyConfig.deductions.filter((d) => d.id !== id),
    });
  };

  // Filtered date entries for Daily Register
  const activeDateEntries = useMemo(
    () =>
      collections.filter((c) => {
        if (c.collection_date !== form.collection_date) return false;
        if (shiftFilter !== 'all' && c.shift !== shiftFilter) return false;
        return true;
      }),
    [collections, form.collection_date, shiftFilter]
  );

  // Today's summary KPIs
  const todaySummary = useMemo(() => {
    let morning = 0;
    let evening = 0;
    let amount = 0;
    for (const c of collections) {
      if (c.collection_date !== todayStr) continue;
      const q = Number(c.qty_litres || 0);
      if (c.shift === 'morning') morning += q;
      else evening += q;
      amount += Number(c.total_amount || 0);
    }
    return {
      morning: morning.toFixed(1),
      evening: evening.toFixed(1),
      total: (morning + evening).toFixed(1),
      amount,
    };
  }, [collections, todayStr]);

  // Daily report rows
  const dailyReportRows = useMemo(
    () => collections.filter((c) => c.collection_date === dailyReportDate),
    [collections, dailyReportDate]
  );

  // Monthly / 10-day cycle summary
  const monthlySummary = useMemo(() => {
    const map = {};
    for (const c of collections) {
      if (!c.collection_date?.startsWith(reportMonth)) continue;
      const day = Number(c.collection_date.slice(8, 10));
      if (reportCycle === '1-10' && (day < 1 || day > 10)) continue;
      if (reportCycle === '11-20' && (day < 11 || day > 20)) continue;
      if (reportCycle === '21-End' && day < 21) continue;

      if (!map[c.farmer_id]) {
        map[c.farmer_id] = {
          farmer_id: c.farmer_id,
          code: getFarmerCode(c.farmer_id),
          name: c.parties?.name || farmers.find((f) => f.id === c.farmer_id)?.name || 'Farmer',
          daysSet: new Set(),
          qty: 0,
          fatSum: 0,
          fatCount: 0,
          amount: 0,
        };
      }
      const g = map[c.farmer_id];
      g.daysSet.add(c.collection_date);
      g.qty += Number(c.qty_litres || 0);
      if (c.fat != null) {
        g.fatSum += Number(c.fat);
        g.fatCount += 1;
      }
      g.amount += Number(c.total_amount || 0);
    }
    return Object.values(map).map((g) => ({
      ...g,
      days: g.daysSet.size,
      avgFat: g.fatCount > 0 ? g.fatSum / g.fatCount : 0,
      avgRate: g.qty > 0 ? g.amount / g.qty : 0,
    }));
  }, [collections, reportMonth, reportCycle, farmers, getFarmerCode]);

  const handleLockCycle = async () => {
    if (reportCycle === 'Full Month') {
      alert('Lock karne ke liye exact cycle chunein: 1-10, 11-20, ya 21-End.');
      return;
    }
    const sampleDay = reportCycle === '1-10' ? '05' : reportCycle === '11-20' ? '15' : '25';
    const { start, end } = getCycleDates(`${reportMonth}-${sampleDay}`);
    const nextLocked = { ...dairyConfig.locked_cycles };
    for (const row of monthlySummary) {
      nextLocked[`${row.farmer_id}_${start}`] = {
        farmer_id: row.farmer_id,
        cycle_start: start,
        cycle_end: end,
        total_amount: Number(row.amount.toFixed(2)),
        locked_at: new Date().toISOString(),
      };
    }
    await updateDairyConfig({ locked_cycles: nextLocked });
    alert(`Cycle ${start} to ${end} locked (${monthlySummary.length} farmers).`);
  };

  // Passbook bill calculation
  const billData = useMemo(() => {
    if (!billFarmerId) return null;
    const farmer = farmers.find((f) => f.id === billFarmerId);
    const rows = collections
      .filter(
        (c) =>
          c.farmer_id === billFarmerId &&
          c.collection_date >= billStartDate &&
          c.collection_date <= billEndDate
      )
      .sort((a, b) => a.collection_date.localeCompare(b.collection_date));

    const merged = {};
    let totalQty = 0;
    let fatSum = 0;
    let fatCount = 0;
    let snfSum = 0;
    let snfCount = 0;
    let billAmt = 0;

    for (const r of rows) {
      if (!merged[r.collection_date]) {
        merged[r.collection_date] = { date: r.collection_date, morning: null, evening: null };
      }
      if (r.shift === 'morning') merged[r.collection_date].morning = r;
      else merged[r.collection_date].evening = r;

      totalQty += Number(r.qty_litres || 0);
      billAmt += Number(r.total_amount || 0);
      if (r.fat != null) {
        fatSum += Number(r.fat);
        fatCount += 1;
      }
      if (r.snf != null) {
        snfSum += Number(r.snf);
        snfCount += 1;
      }
    }

    const deductions = dairyConfig.deductions.filter(
      (d) => d.farmer_id === billFarmerId && d.date >= billStartDate && d.date <= billEndDate
    );
    const totalDeductions = deductions.reduce((s, d) => s + Number(d.amount || 0), 0);

    const payments = dairyConfig.balance_payments.filter(
      (p) =>
        p.farmer_id === billFarmerId &&
        p.payment_date >= billStartDate &&
        p.payment_date <= billEndDate
    );
    const paidInRange = payments.reduce((s, p) => s + Number(p.amount || 0), 0);

    return {
      farmerName: farmer?.name || 'Farmer',
      farmerPhone: farmer?.phone || '',
      farmerCode: getFarmerCode(billFarmerId),
      startDate: billStartDate,
      endDate: billEndDate,
      mergedRows: Object.values(merged).sort((a, b) => a.date.localeCompare(b.date)),
      deductions,
      payments,
      totals: {
        totalQty,
        avgFat: fatCount > 0 ? fatSum / fatCount : 0,
        avgSnf: snfCount > 0 ? snfSum / snfCount : 0,
        avgRate: totalQty > 0 ? billAmt / totalQty : 0,
        billAmt,
        paidInRange,
        totalDeductions,
        netPayable: billAmt - paidInRange - totalDeductions,
      },
    };
  }, [billFarmerId, billStartDate, billEndDate, collections, farmers, dairyConfig, getFarmerCode]);

  // Payout filtered entries
  const payoutEntries = useMemo(() => {
    const now = new Date();
    const currentCycle = getCycleDates(todayStr);
    return collections.filter((c) => {
      if (payoutFarmerId && c.farmer_id !== payoutFarmerId) return false;
      if (payoutRange === 'unsettled' && c.is_settled) return false;
      if (payoutRange === 'cycle') {
        if (c.collection_date < currentCycle.start || c.collection_date > currentCycle.end) {
          return false;
        }
      }
      if (payoutRange === '10days') {
        const diff = (now - new Date(c.collection_date)) / (1000 * 60 * 60 * 24);
        if (diff > 10) return false;
      }
      if (payoutRange === 'month') {
        const d = new Date(c.collection_date);
        if (d.getMonth() !== now.getMonth() || d.getFullYear() !== now.getFullYear()) {
          return false;
        }
      }
      return true;
    });
  }, [collections, payoutFarmerId, payoutRange, todayStr]);

  const payoutTotals = useMemo(() => {
    let litres = 0;
    let amount = 0;
    const unsettledIds = [];
    for (const c of payoutEntries) {
      litres += Number(c.qty_litres || 0);
      amount += Number(c.total_amount || 0);
      if (!c.is_settled) unsettledIds.push(c.id);
    }
    return { litres: litres.toFixed(1), amount, unsettledIds };
  }, [payoutEntries]);

  const handleMarkSettled = async () => {
    if (payoutTotals.unsettledIds.length === 0) return;
    setSettling(true);
    try {
      await markMilkSettled(
        shop.id,
        payoutTotals.unsettledIds,
        payoutFarmerId || null,
        payoutTotals.amount
      );
      setCollections((prev) =>
        prev.map((c) =>
          payoutTotals.unsettledIds.includes(c.id) ? { ...c, is_settled: true } : c
        )
      );
    } catch (err) {
      alert(err.message || 'Settle karne me error aaya.');
    } finally {
      setSettling(false);
    }
  };

  const openWhatsApp = (phoneRaw, lines) => {
    const msg = encodeURIComponent(lines.join('\n'));
    const phone = String(phoneRaw || '').replace(/\D/g, '');
    const url = phone
      ? `https://wa.me/91${phone.slice(-10)}?text=${msg}`
      : `https://wa.me/?text=${msg}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleWhatsAppSlip = () => {
    const farmer = farmers.find((f) => f.id === payoutFarmerId);
    openWhatsApp(farmer?.phone, [
      `*${shopState?.shop_name || 'Milk Dairy'} - Milk Hisaab*`,
      farmer ? `Farmer: ${farmer.name}` : `All Farmers`,
      `Total Milk: ${payoutTotals.litres} Litres`,
      `*Total Payable: ${formatINR(payoutTotals.amount)}*`,
      `Entries: ${payoutEntries.length}`,
      `Dhanyawad!`,
    ]);
  };

  const calculatedTotal = Number(form.qty_litres || 0) * Number(form.rate_per_litre || 0);
  const saleNetTotal = Math.max(
    0,
    Number(saleForm.qty || 0) * Number(saleForm.rate || 0) - Number(saleForm.discount || 0)
  );

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <div className="flex flex-col gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <Milk className="h-5 w-5 text-sky-600" />
            <span>Milk Dairy System</span>
          </h2>
          <p className="text-sm text-slate-600">
            Subah-Shaam collection, dynamic Fat/SNF rate rules, passbook PDF, advance/sales &amp; hardware scale
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl overflow-x-auto">
          {TABS.map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                onClick={() => setActiveTab(t.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap transition ${
                  activeTab === t.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {loading ? (
        <div className="py-12 flex justify-center">
          <Loader2 className="h-7 w-7 text-sky-600 animate-spin" />
        </div>
      ) : activeTab === 'entry' ? (
        <div className="space-y-5">
          {/* Today's Summary Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <Sun className="h-3.5 w-3.5 text-amber-500" /> Morning (Subah)
              </div>
              <div className="text-lg font-bold text-slate-900 mt-1">{todaySummary.morning} L</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500 flex items-center gap-1">
                <Moon className="h-3.5 w-3.5 text-indigo-500" /> Evening (Shaam)
              </div>
              <div className="text-lg font-bold text-slate-900 mt-1">{todaySummary.evening} L</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Total Today</div>
              <div className="text-lg font-bold text-sky-600 mt-1">{todaySummary.total} L</div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-4">
              <div className="text-xs text-slate-500">Today&apos;s Amount</div>
              <div className="text-lg font-bold text-emerald-600 mt-1">
                {formatINR(todaySummary.amount)}
              </div>
            </div>
          </div>

          {/* Daily Milk Entry Form */}
          <form
            onSubmit={handleAddEntry}
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 text-sm"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-slate-900">Nayi Milk Entry</h3>
              <div className="flex items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold">
                  Balance: {form.farmer_id ? formatINR(selectedFarmerBalance) : '--'}
                </span>
                <button
                  type="button"
                  onClick={handlePayAndClear}
                  className="px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-semibold"
                >
                  Pay &amp; Clear
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                <div className="flex gap-1">
                  <button
                    type="button"
                    onClick={() => stepDate(-1)}
                    className="px-2 rounded-xl border border-slate-300 text-xs font-bold hover:bg-slate-50"
                  >
                    −
                  </button>
                  <input
                    type="date"
                    value={form.collection_date}
                    onChange={(e) => setForm({ ...form, collection_date: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-xl border border-slate-300"
                  />
                  <button
                    type="button"
                    onClick={() => stepDate(1)}
                    className="px-2 rounded-xl border border-slate-300 text-xs font-bold hover:bg-slate-50"
                  >
                    +
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Shift</label>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { id: 'morning', label: 'Subah' },
                    { id: 'evening', label: 'Shaam' },
                  ].map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => setForm({ ...form, shift: s.id })}
                      className={`py-2 rounded-xl text-xs font-semibold border ${
                        form.shift === s.id
                          ? 'bg-sky-600 text-white border-sky-600'
                          : 'bg-white text-slate-700 border-slate-300'
                      }`}
                    >
                      {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Farmer Code
                </label>
                <input
                  type="text"
                  value={form.farmer_code}
                  onChange={(e) => handleFarmerCodeChange(e.target.value)}
                  placeholder="e.g. 101"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-slate-700">Farmer (Dudhiya) *</label>
                  <button
                    type="button"
                    onClick={() => setFarmerModal(true)}
                    className="text-xs font-semibold text-sky-600 hover:underline"
                  >
                    + Add
                  </button>
                </div>
                <select
                  value={form.farmer_id}
                  onChange={(e) => handleFarmerSelectChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">-- Select Farmer --</option>
                  {farmers.map((f) => (
                    <option key={f.id} value={f.id}>
                      {getFarmerCode(f.id) ? `[${getFarmerCode(f.id)}] ` : ''}
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-6 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Milk Type</label>
                <select
                  value={form.milk_type}
                  onChange={(e) => handleMilkTypeChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="buffalo">Buffalo</option>
                  <option value="cow">Cow</option>
                  <option value="mixed">Mixed</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Litres * {dairyConfig.hardware.auto_weight ? '(Auto)' : ''}
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  readOnly={dairyConfig.hardware.auto_weight}
                  value={form.qty_litres}
                  onChange={(e) => setForm({ ...form, qty_litres: e.target.value })}
                  placeholder="5.50"
                  className={`w-full px-3 py-2 rounded-xl border border-slate-300 ${
                    dairyConfig.hardware.auto_weight ? 'bg-slate-100' : ''
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Fat % {dairyConfig.hardware.auto_fat ? '(Auto)' : ''}
                </label>
                <input
                  type="number"
                  step="0.1"
                  readOnly={dairyConfig.hardware.auto_fat}
                  value={form.fat}
                  onChange={(e) => {
                    const nextFat = e.target.value;
                    const nextRate = applyAutoRate(nextFat, form.snf, form.rate_per_litre);
                    setForm({ ...form, fat: nextFat, rate_per_litre: nextRate });
                  }}
                  placeholder="6.5"
                  className={`w-full px-3 py-2 rounded-xl border border-slate-300 ${
                    dairyConfig.hardware.auto_fat ? 'bg-slate-100' : ''
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  SNF {dairyConfig.hardware.auto_snf ? '(Auto)' : ''}
                </label>
                <input
                  type="number"
                  step="0.1"
                  readOnly={dairyConfig.hardware.auto_snf}
                  value={form.snf}
                  onChange={(e) => {
                    const nextSnf = e.target.value;
                    const nextRate = applyAutoRate(form.fat, nextSnf, form.rate_per_litre);
                    setForm({ ...form, snf: nextSnf, rate_per_litre: nextRate });
                  }}
                  placeholder="8.5"
                  className={`w-full px-3 py-2 rounded-xl border border-slate-300 ${
                    dairyConfig.hardware.auto_snf ? 'bg-slate-100' : ''
                  }`}
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Rate (₹/L) *{' '}
                  {rateAutoStatus === 'auto' && (
                    <span className="text-emerald-600 font-semibold">Auto</span>
                  )}
                  {rateAutoStatus === 'not_found' && (
                    <span className="text-amber-600 font-semibold">Manual</span>
                  )}
                </label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={form.rate_per_litre}
                  onChange={(e) => {
                    setRateAutoStatus(null);
                    setForm({ ...form, rate_per_litre: e.target.value });
                  }}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>

              <button
                type="submit"
                disabled={saving}
                className="col-span-2 sm:col-span-1 py-2.5 px-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold disabled:opacity-60"
              >
                {saving ? 'Saving...' : `Save (${formatINR(calculatedTotal)})`}
              </button>
            </div>
          </form>

          {/* Date Register Table */}
          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
              <div className="font-semibold text-sm text-slate-900">
                Register: {form.collection_date} ({activeDateEntries.length})
              </div>
              <div className="flex items-center gap-2">
                <select
                  value={shiftFilter}
                  onChange={(e) => setShiftFilter(e.target.value)}
                  className="px-2.5 py-1 rounded-lg border border-slate-300 text-xs bg-white"
                >
                  <option value="all">All Shifts</option>
                  <option value="morning">Morning</option>
                  <option value="evening">Evening</option>
                </select>
                <button
                  type="button"
                  onClick={() =>
                    exportRowsToCsv(
                      `Milk_Register_${form.collection_date}.csv`,
                      ['Date', 'Shift', 'Code', 'Farmer', 'Type', 'Litres', 'Fat', 'SNF', 'Rate', 'Total'],
                      activeDateEntries.map((c) => [
                        c.collection_date,
                        c.shift,
                        getFarmerCode(c.farmer_id),
                        c.parties?.name || 'Farmer',
                        c.milk_type,
                        c.qty_litres,
                        c.fat ?? '',
                        c.snf ?? '',
                        c.rate_per_litre,
                        c.total_amount,
                      ])
                    )
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold hover:bg-emerald-100"
                >
                  <Download className="h-3.5 w-3.5" />
                  Excel
                </button>
              </div>
            </div>

            {activeDateEntries.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Is date par koi milk entry nahi hai.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[740px]">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3.5">Shift</th>
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">Farmer</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3 text-right">Litres</th>
                      <th className="py-2.5 px-3 text-right">Fat %</th>
                      <th className="py-2.5 px-3 text-right">SNF</th>
                      <th className="py-2.5 px-3 text-right">Rate/L</th>
                      <th className="py-2.5 px-3 text-right">Total (₹)</th>
                      <th className="py-2.5 px-3.5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {activeDateEntries.map((c) => {
                      const locked = isCycleLockedForFarmer(
                        dairyConfig,
                        c.farmer_id,
                        c.collection_date
                      );
                      return (
                        <tr key={c.id} className="hover:bg-slate-50/80 transition">
                          <td className="py-2.5 px-3.5 text-xs font-semibold text-slate-700">
                            {c.shift === 'morning' ? 'Subah' : 'Shaam'}
                            {locked && <Lock className="inline h-3 w-3 ml-1 text-amber-600" />}
                          </td>
                          <td className="py-2.5 px-3 text-xs text-slate-500">
                            {getFarmerCode(c.farmer_id) || '-'}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {c.parties?.name || 'Farmer'}
                          </td>
                          <td className="py-2.5 px-3 text-xs uppercase text-slate-600">
                            {c.milk_type}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-medium">
                            {Number(c.qty_litres).toFixed(2)} L
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-xs text-slate-500">
                            {c.fat != null ? `${c.fat}%` : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-xs text-slate-500">
                            {c.snf != null ? c.snf : '-'}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-xs text-slate-600">
                            {formatINR(c.rate_per_litre)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900">
                            {formatINR(c.total_amount)}
                          </td>
                          <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              title="Print Thermal Slip"
                              onClick={() =>
                                setPrintModal({
                                  mode: 'slip',
                                  data: {
                                    ...c,
                                    farmer_name: c.parties?.name || 'Farmer',
                                    farmer_code: getFarmerCode(c.farmer_id),
                                    balance: getFarmerOutstandingBalance(
                                      collections,
                                      dairyConfig,
                                      c.farmer_id
                                    ),
                                  },
                                })
                              }
                              className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50"
                            >
                              <Printer className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Edit"
                              onClick={() => requestEditEntry(c)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-amber-600 hover:bg-amber-50"
                            >
                              <Pencil className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              title="Delete"
                              onClick={() => handleDelete(c.id)}
                              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : activeTab === 'rates' ? (
        <MilkRateRulesPanel
          rules={dairyConfig.rate_rules}
          saving={savingConfig}
          onSaveRules={(nextRules) => updateDairyConfig({ rate_rules: nextRules })}
        />
      ) : activeTab === 'sales' ? (
        <div className="space-y-4 text-sm">
          <form
            onSubmit={handleAddSaleDeduction}
            className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4"
          >
            <h3 className="font-bold text-slate-900">
              Record Dairy Sale / Advance / Feed Deduction
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Date</label>
                <input
                  type="date"
                  value={saleForm.date}
                  onChange={(e) => setSaleForm({ ...saleForm, date: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Farmer *</label>
                <select
                  value={saleForm.farmer_id}
                  onChange={(e) => setSaleForm({ ...saleForm, farmer_id: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  <option value="">-- Select Farmer --</option>
                  {farmers.map((f) => (
                    <option key={f.id} value={f.id}>
                      {getFarmerCode(f.id) ? `[${getFarmerCode(f.id)}] ` : ''}
                      {f.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Item / Type</label>
                <select
                  value={saleForm.item_name}
                  onChange={(e) => setSaleForm({ ...saleForm, item_name: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  {['Cash Advance', 'Feed Sale', 'Milk', 'Ghee', 'Paneer', 'Other'].map((it) => (
                    <option key={it} value={it}>{it}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Qty</label>
                <input
                  type="number"
                  step="0.1"
                  value={saleForm.qty}
                  onChange={(e) => setSaleForm({ ...saleForm, qty: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Rate (₹) *</label>
                <input
                  type="number"
                  step="0.01"
                  required
                  value={saleForm.rate}
                  onChange={(e) => setSaleForm({ ...saleForm, rate: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Discount (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  value={saleForm.discount}
                  onChange={(e) => setSaleForm({ ...saleForm, discount: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Note</label>
                <input
                  type="text"
                  value={saleForm.note}
                  onChange={(e) => setSaleForm({ ...saleForm, note: e.target.value })}
                  placeholder="Optional"
                  className="w-full px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <button
                type="submit"
                className="col-span-2 sm:col-span-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold"
              >
                Save ({formatINR(saleNetTotal)})
              </button>
            </div>
          </form>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <span className="font-semibold text-slate-900">
                Recent Sales &amp; Advances ({dairyConfig.deductions.length})
              </span>
              <button
                type="button"
                onClick={() =>
                  exportRowsToCsv(
                    `Dairy_Sales_${todayStr}.csv`,
                    ['Date', 'Code', 'Farmer', 'Item', 'Qty', 'Rate', 'Discount', 'Net Total', 'Note'],
                    dairyConfig.deductions.map((d) => [
                      d.date,
                      d.farmer_code || '',
                      d.farmer_name,
                      d.item_name,
                      d.qty,
                      d.rate,
                      d.discount || 0,
                      d.amount,
                      d.note || '',
                    ])
                  )
                }
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-700 text-xs font-semibold"
              >
                <Download className="h-3.5 w-3.5" />
                Excel
              </button>
            </div>
            {dairyConfig.deductions.length === 0 ? (
              <div className="p-8 text-center text-slate-500">Abhi koi sales ya advance record nahi hai.</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[640px]">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3.5">Date</th>
                      <th className="py-2.5 px-3">Farmer</th>
                      <th className="py-2.5 px-3">Item</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3 text-right">Rate</th>
                      <th className="py-2.5 px-3 text-right">Disc</th>
                      <th className="py-2.5 px-3 text-right">Net Total</th>
                      <th className="py-2.5 px-3.5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dairyConfig.deductions.map((d) => (
                      <tr key={d.id} className="hover:bg-slate-50/80">
                        <td className="py-2.5 px-3.5 text-xs text-slate-600">{d.date}</td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">{d.farmer_name}</td>
                        <td className="py-2.5 px-3 text-xs">{d.item_name}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{d.qty}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(d.rate)}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{formatINR(d.discount || 0)}</td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-bold">{formatINR(d.amount)}</td>
                        <td className="py-2.5 px-3.5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => setPrintModal({ mode: 'sale', data: d })}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-sky-600 hover:bg-sky-50"
                          >
                            <Printer className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteDeduction(d.id)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50"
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
      ) : activeTab === 'reports' ? (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap gap-1.5 bg-slate-100 p-1 rounded-xl w-fit">
            {[
              { id: 'daily', label: 'Daily Milk Report' },
              { id: 'monthly', label: 'Monthly / 10-Day Cycle' },
              { id: 'bill', label: 'Generate Passbook Bill' },
            ].map((s) => (
              <button
                key={s.id}
                onClick={() => setReportSubTab(s.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                  reportSubTab === s.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                }`}
              >
                {s.label}
              </button>
            ))}
          </div>

          {reportSubTab === 'daily' && (
            <div className="space-y-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
                <input
                  type="date"
                  value={dailyReportDate}
                  onChange={(e) => setDailyReportDate(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300"
                />
                <div className="text-xs font-semibold text-slate-700">
                  Total:{' '}
                  {dailyReportRows.reduce((s, r) => s + Number(r.qty_litres || 0), 0).toFixed(2)} L
                  {' · '}
                  {formatINR(dailyReportRows.reduce((s, r) => s + Number(r.total_amount || 0), 0))}
                </div>
                <button
                  type="button"
                  onClick={() =>
                    exportRowsToCsv(
                      `Daily_Milk_Report_${dailyReportDate}.csv`,
                      ['Code', 'Farmer', 'Shift', 'Qty', 'Fat', 'SNF', 'Rate', 'Total'],
                      dailyReportRows.map((r) => [
                        getFarmerCode(r.farmer_id),
                        r.parties?.name || 'Farmer',
                        r.shift,
                        r.qty_litres,
                        r.fat ?? '',
                        r.snf ?? '',
                        r.rate_per_litre,
                        r.total_amount,
                      ])
                    )
                  }
                  className="ml-auto inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                >
                  <Download className="h-4 w-4" /> Export Excel
                </button>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">Farmer</th>
                      <th className="py-2.5 px-3">Shift</th>
                      <th className="py-2.5 px-3 text-right">Qty</th>
                      <th className="py-2.5 px-3 text-right">Fat</th>
                      <th className="py-2.5 px-3 text-right">SNF</th>
                      <th className="py-2.5 px-3 text-right">Rate</th>
                      <th className="py-2.5 px-3 text-right">Total</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {dailyReportRows.map((r) => (
                      <tr key={r.id}>
                        <td className="py-2 px-3 text-xs">{getFarmerCode(r.farmer_id) || '-'}</td>
                        <td className="py-2 px-3 font-semibold">{r.parties?.name || 'Farmer'}</td>
                        <td className="py-2 px-3 text-xs uppercase">{r.shift}</td>
                        <td className="py-2 px-3 text-right tabular-nums">{Number(r.qty_litres).toFixed(2)} L</td>
                        <td className="py-2 px-3 text-right tabular-nums">{r.fat ?? '-'}</td>
                        <td className="py-2 px-3 text-right tabular-nums">{r.snf ?? '-'}</td>
                        <td className="py-2 px-3 text-right tabular-nums">{formatINR(r.rate_per_litre)}</td>
                        <td className="py-2 px-3 text-right tabular-nums font-bold">{formatINR(r.total_amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {reportSubTab === 'monthly' && (
            <div className="space-y-3">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center gap-3">
                <input
                  type="month"
                  value={reportMonth}
                  onChange={(e) => setReportMonth(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300"
                />
                <select
                  value={reportCycle}
                  onChange={(e) => setReportCycle(e.target.value)}
                  className="px-3 py-2 rounded-xl border border-slate-300 bg-white"
                >
                  {['Full Month', '1-10', '11-20', '21-End'].map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
                {reportCycle !== 'Full Month' && (
                  <button
                    type="button"
                    onClick={handleLockCycle}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-600 text-white text-xs font-semibold"
                  >
                    <Lock className="h-3.5 w-3.5" /> Lock Cycle
                  </button>
                )}
                <button
                  type="button"
                  onClick={() =>
                    exportRowsToCsv(
                      `Monthly_Milk_${reportMonth}_${reportCycle}.csv`,
                      ['Code', 'Farmer', 'Days', 'Total Qty (L)', 'Avg Fat', 'Avg Rate', 'Total Amount'],
                      monthlySummary.map((r) => [
                        r.code,
                        r.name,
                        r.days,
                        r.qty.toFixed(2),
                        r.avgFat.toFixed(2),
                        r.avgRate.toFixed(2),
                        r.amount.toFixed(2),
                      ])
                    )
                  }
                  className="ml-auto inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                >
                  <Download className="h-4 w-4" /> Export Excel
                </button>
              </div>
              <div className="bg-white rounded-xl border border-slate-200 overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3">Code</th>
                      <th className="py-2.5 px-3">Farmer</th>
                      <th className="py-2.5 px-3 text-center">Days</th>
                      <th className="py-2.5 px-3 text-right">Total Qty</th>
                      <th className="py-2.5 px-3 text-right">Avg Fat</th>
                      <th className="py-2.5 px-3 text-right">Avg Rate</th>
                      <th className="py-2.5 px-3 text-right">Total Amt</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {monthlySummary.map((r) => (
                      <tr key={r.farmer_id}>
                        <td className="py-2 px-3 text-xs">{r.code || '-'}</td>
                        <td className="py-2 px-3 font-semibold">{r.name}</td>
                        <td className="py-2 px-3 text-center">{r.days}</td>
                        <td className="py-2 px-3 text-right tabular-nums">{r.qty.toFixed(2)} L</td>
                        <td className="py-2 px-3 text-right tabular-nums">{r.avgFat.toFixed(2)}%</td>
                        <td className="py-2 px-3 text-right tabular-nums">{formatINR(r.avgRate)}</td>
                        <td className="py-2 px-3 text-right tabular-nums font-bold">{formatINR(r.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {reportSubTab === 'bill' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">Farmer</label>
                  <select
                    value={billFarmerId}
                    onChange={(e) => setBillFarmerId(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300 bg-white"
                  >
                    <option value="">-- Select Farmer --</option>
                    {farmers.map((f) => (
                      <option key={f.id} value={f.id}>
                        {getFarmerCode(f.id) ? `[${getFarmerCode(f.id)}] ` : ''}
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">From Date</label>
                  <input
                    type="date"
                    value={billStartDate}
                    onChange={(e) => setBillStartDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">To Date</label>
                  <input
                    type="date"
                    value={billEndDate}
                    onChange={(e) => setBillEndDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-300"
                  />
                </div>
                <button
                  type="button"
                  disabled={!billData || billData.mergedRows.length === 0}
                  onClick={() => setPrintModal({ mode: 'passbook', data: billData })}
                  className="py-2.5 px-4 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                >
                  <Printer className="h-4 w-4" /> Print / Save PDF Bill
                </button>
              </div>

              {billData && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="bg-slate-50 rounded-xl p-3">
                      <div className="text-slate-500">Total Milk</div>
                      <div className="font-bold text-base mt-0.5">{billData.totals.totalQty.toFixed(2)} L</div>
                    </div>
                    <div className="bg-slate-50 rounded-xl p-3">
                      <div className="text-slate-500">Milk Amount</div>
                      <div className="font-bold text-base mt-0.5">{formatINR(billData.totals.billAmt)}</div>
                    </div>
                    <div className="bg-amber-50 rounded-xl p-3">
                      <div className="text-amber-700">Deductions + Paid</div>
                      <div className="font-bold text-base text-amber-800 mt-0.5">
                        {formatINR(billData.totals.totalDeductions + billData.totals.paidInRange)}
                      </div>
                    </div>
                    <div className="bg-emerald-50 rounded-xl p-3">
                      <div className="text-emerald-700">Net Payable</div>
                      <div className="font-bold text-base text-emerald-800 mt-0.5">
                        {formatINR(billData.totals.netPayable)}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        openWhatsApp(billData.farmerPhone, [
                          `*${shopState?.shop_name || 'Milk Dairy'} - Passbook Bill*`,
                          `Farmer: ${billData.farmerName}`,
                          `Period: ${billData.startDate} to ${billData.endDate}`,
                          `Total Milk: ${billData.totals.totalQty.toFixed(2)} L`,
                          `Milk Amt: ${formatINR(billData.totals.billAmt)}`,
                          `Deductions: ${formatINR(billData.totals.totalDeductions)}`,
                          `*Net Payable: ${formatINR(billData.totals.netPayable)}*`,
                        ])
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
                    >
                      <MessageCircle className="h-4 w-4" /> WhatsApp Bill
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportRowsToCsv(
                          `Bill_${billData.farmerName}_${billData.startDate}.csv`,
                          ['Date', 'M Qty', 'M Fat', 'M SNF', 'M Amt', 'E Qty', 'E Fat', 'E SNF', 'E Amt'],
                          billData.mergedRows.map((row) => [
                            row.date,
                            row.morning?.qty_litres ?? '',
                            row.morning?.fat ?? '',
                            row.morning?.snf ?? '',
                            row.morning?.total_amount ?? '',
                            row.evening?.qty_litres ?? '',
                            row.evening?.fat ?? '',
                            row.evening?.snf ?? '',
                            row.evening?.total_amount ?? '',
                          ])
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-100 text-slate-800 text-xs font-semibold"
                    >
                      <Download className="h-4 w-4" /> Export Excel
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      ) : activeTab === 'payout' ? (
        /* Farmer Payout / Hisaab Tab */
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-col sm:flex-row gap-3">
            <select
              value={payoutFarmerId}
              onChange={(e) => setPayoutFarmerId(e.target.value)}
              className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-white text-sm"
            >
              <option value="">All Farmers</option>
              {farmers.map((f) => (
                <option key={f.id} value={f.id}>
                  {getFarmerCode(f.id) ? `[${getFarmerCode(f.id)}] ` : ''}
                  {f.name}
                </option>
              ))}
            </select>

            <div className="flex flex-wrap items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start">
              {[
                { id: 'unsettled', label: 'Unsettled' },
                { id: 'cycle', label: 'Current 10-Day' },
                { id: '10days', label: 'Last 10 Days' },
                { id: 'month', label: 'This Month' },
              ].map((r) => (
                <button
                  key={r.id}
                  onClick={() => setPayoutRange(r.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                    payoutRange === r.id ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>
          </div>

          <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs text-sky-700 font-medium">
                Total Milk: {payoutTotals.litres} Litres ({payoutEntries.length} entries)
              </div>
              <div className="text-2xl font-bold text-slate-900 mt-0.5">
                Payable: {formatINR(payoutTotals.amount)}
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={handleWhatsAppSlip}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold"
              >
                <MessageCircle className="h-4 w-4" />
                <span>WhatsApp Slip</span>
              </button>

              {payoutTotals.unsettledIds.length > 0 && (
                <button
                  onClick={handleMarkSettled}
                  disabled={settling}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold disabled:opacity-60"
                >
                  <CheckCircle2 className="h-4 w-4" />
                  <span>{settling ? 'Settling...' : 'Mark as Settled'}</span>
                </button>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            {payoutEntries.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Is filter me koi entry nahi hai.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse min-w-[600px]">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase text-slate-500 border-b border-slate-200">
                    <tr>
                      <th className="py-2.5 px-3.5">Date &amp; Shift</th>
                      <th className="py-2.5 px-3">Farmer</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3 text-right">Litres</th>
                      <th className="py-2.5 px-3 text-right">Rate/L</th>
                      <th className="py-2.5 px-3 text-right">Amount (₹)</th>
                      <th className="py-2.5 px-3.5 text-right">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {payoutEntries.map((c) => (
                      <tr key={c.id} className="hover:bg-slate-50/80 transition">
                        <td className="py-2.5 px-3.5 text-xs text-slate-600">
                          {c.collection_date} ({c.shift})
                        </td>
                        <td className="py-2.5 px-3 font-semibold text-slate-900">
                          {c.parties?.name || 'Farmer'}
                        </td>
                        <td className="py-2.5 px-3 text-xs uppercase text-slate-600">
                          {c.milk_type}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{c.qty_litres} L</td>
                        <td className="py-2.5 px-3 text-right tabular-nums text-xs text-slate-600">
                          {formatINR(c.rate_per_litre)}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-bold text-slate-900">
                          {formatINR(c.total_amount)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right">
                          <span
                            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full ${
                              c.is_settled
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-amber-50 text-amber-700'
                            }`}
                          >
                            {c.is_settled ? 'Settled' : 'Pending'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <MilkHardwarePanel
          hardware={dairyConfig.hardware}
          cyclePin={dairyConfig.cycle_pin}
          onSaveSettings={async (hw, pin) => {
            await updateDairyConfig({ hardware: hw, cycle_pin: pin });
            alert('Hardware & PIN settings saved!');
          }}
          onSerialReading={handleSerialReading}
          onOpenTestSlip={() => setPrintModal({ mode: 'test', data: {} })}
        />
      )}

      {/* Quick Add Farmer Modal */}
      {farmerModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Naya Farmer Jodein</h3>
              <button
                onClick={() => setFarmerModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleQuickAddFarmer} className="space-y-3 text-sm">
              <input
                type="text"
                placeholder="Farmer Code (e.g. 101 - Optional)"
                value={newFarmer.code}
                onChange={(e) => setNewFarmer({ ...newFarmer, code: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
              <input
                type="text"
                required
                placeholder="Farmer Name (e.g. Ram Singh)"
                value={newFarmer.name}
                onChange={(e) => setNewFarmer({ ...newFarmer, name: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
              <input
                type="tel"
                placeholder="Phone Number"
                value={newFarmer.phone}
                onChange={(e) => setNewFarmer({ ...newFarmer, phone: e.target.value })}
                className="w-full px-3.5 py-2 rounded-xl border border-slate-300"
              />
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-sky-600 text-white font-semibold"
              >
                Save Farmer
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Edit Collection Entry Modal */}
      {editEntry && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-sm p-5 space-y-4 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="font-bold text-slate-900">Edit Milk Entry</h3>
              <button
                onClick={() => setEditEntry(null)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-3 text-sm">
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Litres"
                  value={editEntry.qty_litres}
                  onChange={(e) => setEditEntry({ ...editEntry, qty_litres: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-300"
                />
                <input
                  type="number"
                  step="0.01"
                  required
                  placeholder="Rate"
                  value={editEntry.rate_per_litre}
                  onChange={(e) => setEditEntry({ ...editEntry, rate_per_litre: e.target.value })}
                  className="px-3 py-2 rounded-xl border border-slate-300"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="Fat %"
                  value={editEntry.fat ?? ''}
                  onChange={(e) => {
                    const fat = e.target.value;
                    const calc = calculateRateFromRules(dairyConfig.rate_rules, fat, editEntry.snf);
                    setEditEntry({
                      ...editEntry,
                      fat,
                      rate_per_litre: calc != null ? calc : editEntry.rate_per_litre,
                    });
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-300"
                />
                <input
                  type="number"
                  step="0.1"
                  placeholder="SNF"
                  value={editEntry.snf ?? ''}
                  onChange={(e) => {
                    const snf = e.target.value;
                    const calc = calculateRateFromRules(dairyConfig.rate_rules, editEntry.fat, snf);
                    setEditEntry({
                      ...editEntry,
                      snf,
                      rate_per_litre: calc != null ? calc : editEntry.rate_per_litre,
                    });
                  }}
                  className="px-3 py-2 rounded-xl border border-slate-300"
                />
              </div>
              <div className="text-right font-bold text-slate-900">
                Total: {formatINR(Number(editEntry.qty_litres || 0) * Number(editEntry.rate_per_litre || 0))}
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-sky-600 text-white font-semibold"
              >
                Save Changes
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Admin PIN Verification Modal */}
      {pinPrompt && (
        <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl w-full max-w-xs p-5 space-y-3 shadow-xl">
            <h3 className="font-bold text-slate-900 flex items-center gap-1.5 text-sm">
              <Lock className="h-4 w-4 text-amber-600" /> {pinPrompt.title}
            </h3>
            <p className="text-xs text-slate-600">{pinPrompt.message}</p>
            <form onSubmit={handlePinSubmit} className="space-y-3">
              <input
                type="password"
                autoFocus
                required
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value)}
                placeholder="Enter Admin PIN"
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPinPrompt(null)}
                  className="flex-1 py-2 rounded-xl bg-slate-100 text-slate-700 text-xs font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 rounded-xl bg-sky-600 text-white text-xs font-semibold"
                >
                  Unlock
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Passbook / Thermal Slip Print Modal */}
      {printModal && (
        <MilkBillPrintModal
          mode={printModal.mode}
          data={printModal.data}
          shop={shopState}
          paperSize={dairyConfig.hardware.paper_size}
          onClose={() => setPrintModal(null)}
        />
      )}
    </div>
  );
}
