import { supabase } from './supabaseClient';
import {
  cacheVouchers,
  getCachedVouchers,
  upsertCachedVoucher,
  enqueueOfflineAction,
} from '../db/offlineDb';
import { addKhataEntry } from './khataService';
import { generateUUID } from '../utils/formatters';

export async function generateVoucherNo(shopId) {
  try {
    if (!navigator.onLine) {
      const cached = await getCachedVouchers(shopId);
      return `VCH-${String(cached.length + 1).padStart(3, '0')}`;
    }
    const { count, error } = await supabase
      .from('vouchers')
      .select('id', { count: 'exact', head: true })
      .eq('shop_id', shopId);
    if (error) throw error;
    return `VCH-${String((count || 0) + 1).padStart(3, '0')}`;
  } catch {
    return `VCH-${String(Math.floor(100 + Math.random() * 900))}`;
  }
}

export async function getShopVouchers(shopId) {
  if (!shopId) return [];

  try {
    const { data, error } = await supabase
      .from('vouchers')
      .select('*, parties(name, phone)')
      .eq('shop_id', shopId)
      .order('voucher_date', { ascending: false })
      .limit(100);

    if (error) throw error;
    await cacheVouchers(shopId, data || []);
    return data || [];
  } catch (err) {
    if (!navigator.onLine) {
      return await getCachedVouchers(shopId);
    }
    throw err;
  }
}

export async function createVoucher(shopId, voucherData) {
  const amount = Number(voucherData.amount || 0);
  if (amount <= 0) throw new Error('Amount 0 se zyada hona chahiye.');

  const payload = {
    id: voucherData.id || generateUUID(),
    shop_id: shopId,
    party_id: voucherData.party_id,
    voucher_no: voucherData.voucher_no,
    voucher_type: voucherData.voucher_type, // 'receipt' | 'payment'
    amount,
    payment_mode: voucherData.payment_mode || 'cash',
    reference_no: voucherData.reference_no?.trim() || null,
    notes: voucherData.notes?.trim() || null,
    voucher_date: voucherData.voucher_date || new Date().toISOString(),
  };

  if (!navigator.onLine) {
    const localRow = {
      ...payload,
      parties: voucherData.party_name
        ? { name: voucherData.party_name, phone: voucherData.party_phone || null }
        : null,
    };
    await upsertCachedVoucher(localRow);
    await addKhataEntry(
      shopId,
      {
        id: payload.id,
        party_id: payload.party_id,
        entry_type: payload.voucher_type === 'receipt' ? 'credit' : 'debit',
        amount: payload.amount,
        payment_mode: payload.payment_mode,
        note: `${payload.voucher_type === 'receipt' ? 'Receipt' : 'Payment'} ${payload.voucher_no}${payload.notes ? ` - ${payload.notes}` : ''}`,
        entry_date: payload.voucher_date,
      },
      { skipQueue: true }
    );
    await enqueueOfflineAction(shopId, 'create_voucher', payload);
    return localRow;
  }

  const { data: inserted, error } = await supabase
    .from('vouchers')
    .upsert(payload, { onConflict: 'id' })
    .select('*, parties(name, phone)')
    .single();

  if (error) throw error;

  await addKhataEntry(shopId, {
    id: payload.id,
    party_id: payload.party_id,
    entry_type: payload.voucher_type === 'receipt' ? 'credit' : 'debit',
    amount: payload.amount,
    payment_mode: payload.payment_mode,
    note: `${payload.voucher_type === 'receipt' ? 'Receipt' : 'Payment'} ${payload.voucher_no}${payload.notes ? ` - ${payload.notes}` : ''}`,
    entry_date: payload.voucher_date,
  });

  await upsertCachedVoucher(inserted);
  return inserted;
}

