import { supabase } from './supabaseClient';
import {
  cacheMilkCollections,
  getCachedMilkCollections,
  upsertCachedMilkCollection,
  removeCachedMilkCollection,
  enqueueOfflineAction,
  cacheShop,
} from '../db/offlineDb';
import { addKhataEntry } from './khataService';
import { updateShop } from './shopService';

export async function getMilkCollections(shopId) {
  if (!shopId) return [];

  try {
    const { data, error } = await supabase
      .from('milk_collections')
      .select('*, parties(name, phone)')
      .eq('shop_id', shopId)
      .order('collection_date', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(1000);

    if (error) throw error;
    await cacheMilkCollections(shopId, data || []);
    return data || [];
  } catch (err) {
    if (!navigator.onLine) {
      return await getCachedMilkCollections(shopId);
    }
    throw err;
  }
}

export async function addMilkCollection(shopId, entry) {
  const qty = Number(entry.qty_litres || 0);
  const rate = Number(entry.rate_per_litre || 0);
  const totalAmount = Number((qty * rate).toFixed(2));

  const payload = {
    shop_id: shopId,
    farmer_id: entry.farmer_id,
    collection_date: entry.collection_date,
    shift: entry.shift || 'morning',
    milk_type: entry.milk_type || 'buffalo',
    qty_litres: qty,
    fat: entry.fat !== '' && entry.fat != null ? Number(entry.fat) : null,
    snf: entry.snf !== '' && entry.snf != null ? Number(entry.snf) : null,
    rate_per_litre: rate,
    total_amount: totalAmount,
    is_settled: false,
  };

  if (!navigator.onLine) {
    const localRow = {
      ...payload,
      id: `offline-milk-${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    await upsertCachedMilkCollection(localRow);
    await enqueueOfflineAction(shopId, 'milk_collection', payload);
    return localRow;
  }

  const { data, error } = await supabase
    .from('milk_collections')
    .insert(payload)
    .select('*, parties(name, phone)')
    .single();

  if (error) throw error;
  await upsertCachedMilkCollection(data);
  return data;
}

export async function updateMilkCollection(shopId, id, updates) {
  const qty = Number(updates.qty_litres || 0);
  const rate = Number(updates.rate_per_litre || 0);
  const totalAmount = Number((qty * rate).toFixed(2));

  const payload = {
    collection_date: updates.collection_date,
    shift: updates.shift || 'morning',
    milk_type: updates.milk_type || 'buffalo',
    qty_litres: qty,
    fat: updates.fat !== '' && updates.fat != null ? Number(updates.fat) : null,
    snf: updates.snf !== '' && updates.snf != null ? Number(updates.snf) : null,
    rate_per_litre: rate,
    total_amount: totalAmount,
  };

  if (!navigator.onLine || String(id).startsWith('offline-milk-')) {
    const all = await getCachedMilkCollections(shopId);
    const existing = all.find((r) => r.id === id);
    const merged = { ...(existing || {}), ...payload, id, shop_id: shopId };
    await upsertCachedMilkCollection(merged);
    return merged;
  }

  const { data, error } = await supabase
    .from('milk_collections')
    .update(payload)
    .eq('id', id)
    .eq('shop_id', shopId)
    .select('*, parties(name, phone)')
    .single();

  if (error) throw error;
  await upsertCachedMilkCollection(data);
  return data;
}

export async function deleteMilkCollection(shopId, id) {
  if (!navigator.onLine || String(id).startsWith('offline-milk-')) {
    await removeCachedMilkCollection(id);
    return;
  }

  const { error } = await supabase
    .from('milk_collections')
    .delete()
    .eq('id', id)
    .eq('shop_id', shopId);

  if (error) throw error;
  await removeCachedMilkCollection(id);
}

export async function markMilkSettled(shopId, ids, farmerId, totalAmount) {
  if (!ids || ids.length === 0) return;

  const { error } = await supabase
    .from('milk_collections')
    .update({ is_settled: true })
    .in('id', ids)
    .eq('shop_id', shopId);

  if (error) throw error;

  if (farmerId && Number(totalAmount) > 0) {
    await addKhataEntry(shopId, {
      party_id: farmerId,
      entry_type: 'credit',
      amount: Number(totalAmount),
      payment_mode: 'cash',
      note: `Milk Payout Settled (${ids.length} entries)`,
      entry_date: new Date().toISOString(),
    });
  }
}

// ============================================================
// Dairy Extended Config & Logic (stored inside shop.settings.dairy)
// Zero extra DB migrations needed — syncs with Supabase & Dexie!
// ============================================================

export const DEFAULT_DAIRY_CONFIG = {
  rate_rules: [],       // { id, snf_value, base_rate, per_fat, start_fat, end_fat }
  farmer_codes: {},     // { [party_id]: "101" }
  deductions: [],       // { id, farmer_id, farmer_name, farmer_code, date, item_name, qty, rate, discount, amount, note, kind }
  balance_payments: [], // { id, farmer_id, amount, payment_date, payment_mode, note }
  locked_cycles: {},    // { [`${farmer_id}_${cycle_start}`]: { farmer_id, cycle_start, cycle_end, total_amount, locked_at } }
  cycle_pin: '',        // Optional admin PIN to unlock locked cycles / Pay & Clear
  hardware: {
    baud_rate: 9600,
    auto_weight: false,
    auto_fat: false,
    auto_snf: false,
    auto_print: false,
    paper_size: '58mm',
  },
};

export function getDairyConfig(shop) {
  const raw = shop?.settings?.dairy || {};
  return {
    ...DEFAULT_DAIRY_CONFIG,
    ...raw,
    rate_rules: Array.isArray(raw.rate_rules) ? raw.rate_rules : [],
    farmer_codes: raw.farmer_codes && typeof raw.farmer_codes === 'object' ? raw.farmer_codes : {},
    deductions: Array.isArray(raw.deductions) ? raw.deductions : [],
    balance_payments: Array.isArray(raw.balance_payments) ? raw.balance_payments : [],
    locked_cycles: raw.locked_cycles && typeof raw.locked_cycles === 'object' ? raw.locked_cycles : {},
    hardware: {
      ...DEFAULT_DAIRY_CONFIG.hardware,
      ...(raw.hardware || {}),
    },
  };
}

export async function saveDairyConfig(shop, nextDairyConfig) {
  const nextSettings = {
    ...(shop?.settings || {}),
    dairy: nextDairyConfig,
  };
  const updatedLocalShop = { ...shop, settings: nextSettings };
  await cacheShop(updatedLocalShop);

  if (!navigator.onLine) {
    return updatedLocalShop;
  }

  try {
    const saved = await updateShop(shop.id, { settings: nextSettings });
    return saved;
  } catch (err) {
    console.warn('Dairy config saved locally; online sync failed:', err);
    return updatedLocalShop;
  }
}

/**
 * Dynamic Rate Formula (same as Python Milk Dairy system):
 * Rate = base_rate + ((fat - start_fat) * 10 * per_fat)
 */
export function calculateRateFromRules(rules, fatInput, snfInput) {
  const fat = Number(fatInput);
  const snf = Number(snfInput);
  if (!Number.isFinite(fat) || !Number.isFinite(snf) || !Array.isArray(rules) || rules.length === 0) {
    return null;
  }

  const rule = rules.find(
    (r) =>
      Math.abs(Number(r.snf_value) - snf) < 0.001 &&
      fat >= Number(r.start_fat) &&
      fat <= Number(r.end_fat)
  );

  if (!rule) return null;

  const baseRate = Number(rule.base_rate);
  const perFat = Number(rule.per_fat);
  const startFat = Number(rule.start_fat);
  const finalRate = baseRate + (fat - startFat) * 10 * perFat;
  return Number(finalRate.toFixed(2));
}

/**
 * Exact 10-day Billing Cycles:
 *   Cycle 1: 1st  - 10th
 *   Cycle 2: 11th - 20th
 *   Cycle 3: 21st - end of month
 */
export function getCycleDates(dateStr) {
  const safe = dateStr || new Date().toISOString().slice(0, 10);
  const [y, m, d] = safe.split('-').map(Number);
  const lastDay = new Date(y, m, 0).getDate();
  const pad = (n) => String(n).padStart(2, '0');

  if (d <= 10) {
    return { start: `${y}-${pad(m)}-01`, end: `${y}-${pad(m)}-10`, label: '1-10' };
  }
  if (d <= 20) {
    return { start: `${y}-${pad(m)}-11`, end: `${y}-${pad(m)}-20`, label: '11-20' };
  }
  return { start: `${y}-${pad(m)}-21`, end: `${y}-${pad(m)}-${pad(lastDay)}`, label: '21-End' };
}

export function isCycleLockedForFarmer(dairyConfig, farmerId, dateStr) {
  if (!farmerId || !dateStr) return false;
  const { start } = getCycleDates(dateStr);
  const key = `${farmerId}_${start}`;
  return Boolean(dairyConfig?.locked_cycles?.[key]);
}

/**
 * All-time cumulative outstanding balance for a farmer:
 *   SUM(milk_collections.total_amount) - SUM(balance_payments.amount) - SUM(deductions.amount)
 */
export function getFarmerOutstandingBalance(collections, dairyConfig, farmerId) {
  if (!farmerId) return 0;
  const milkTotal = (collections || [])
    .filter((c) => c.farmer_id === farmerId)
    .reduce((sum, c) => sum + Number(c.total_amount || 0), 0);

  const paidTotal = (dairyConfig?.balance_payments || [])
    .filter((p) => p.farmer_id === farmerId)
    .reduce((sum, p) => sum + Number(p.amount || 0), 0);

  const dedTotal = (dairyConfig?.deductions || [])
    .filter((d) => d.farmer_id === farmerId)
    .reduce((sum, d) => sum + Number(d.amount || 0), 0);

  return Number((milkTotal - paidTotal - dedTotal).toFixed(2));
}

/**
 * Parses incoming serial line from Weighing Scale / Milk Analyzer.
 * Supports:
 *  - "FAT: 4.5 SNF: 8.5 WT: 12.30"
 *  - "F=4.5 S=8.5 W=5.2"
 *  - "ST,GS,  +  2.555kg" (scale only)
 */
export function parseSerialMachineLine(line) {
  if (!line || typeof line !== 'string') return {};
  const result = {};

  const fatMatch = line.match(/fat\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const snfMatch = line.match(/snf\s*[:=]?\s*(\d+(?:\.\d+)?)/i);
  const wtMatch = line.match(/(?:wt|weight|qty|w)\s*[:=]?\s*(\d+(?:\.\d+)?)/i);

  if (fatMatch) result.fat = parseFloat(fatMatch[1]).toFixed(1);
  if (snfMatch) result.snf = parseFloat(snfMatch[1]).toFixed(1);
  if (wtMatch) result.weight = parseFloat(wtMatch[1]).toFixed(2);

  // Fallback for plain weighing scale string like "ST,GS,  +  2.555kg"
  if (!result.fat && !result.snf && !result.weight) {
    const plainFloat = line.match(/[-+]?(\d+\.\d+)/);
    if (plainFloat) {
      result.weight = parseFloat(plainFloat[1]).toFixed(2);
    }
  }

  return result;
}

/**
 * Exports rows as Excel-compatible CSV (opens directly in MS Excel with UTF-8 BOM).
 */
export function exportRowsToCsv(filename, headers, rows) {
  const esc = (val) => {
    const s = val == null ? '' : String(val);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  };
  const lines = [
    headers.map(esc).join(','),
    ...rows.map((r) => r.map(esc).join(',')),
  ];
  const csv = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}


