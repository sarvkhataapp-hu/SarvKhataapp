import { supabase } from './supabaseClient';
import {
  cacheParties,
  getCachedParties,
  upsertCachedParty,
  getCachedInvoices,
} from '../db/offlineDb';

export async function getShopParties(shopId) {
  if (!shopId) return [];

  try {
    const { data, error } = await supabase
      .from('parties')
      .select('*')
      .eq('shop_id', shopId)
      .order('name', { ascending: true });

    if (error) throw error;
    await cacheParties(shopId, data || []);
    return data || [];
  } catch (err) {
    if (!navigator.onLine) {
      return await getCachedParties(shopId);
    }
    throw err;
  }
}

export async function saveParty(shopId, partyData, partyId = null) {
  const payload = {
    shop_id: shopId,
    name: partyData.name.trim(),
    phone: partyData.phone?.trim() || null,
    party_type: partyData.party_type,
    address: partyData.address?.trim() || null,
    gstin: partyData.gstin?.trim().toUpperCase() || null,
    drug_license_no:
      partyData.party_type === 'supplier'
        ? partyData.drug_license_no?.trim().toUpperCase() || null
        : null,
    current_balance: Number(partyData.current_balance || 0),
  };

  let result;
  if (partyId) {
    const { data, error } = await supabase
      .from('parties')
      .update(payload)
      .eq('id', partyId)
      .eq('shop_id', shopId)
      .select()
      .single();
    if (error) throw error;
    result = data;
  } else {
    const { data, error } = await supabase
      .from('parties')
      .insert(payload)
      .select()
      .single();
    if (error) throw error;
    result = data;
  }

  await upsertCachedParty(result);
  return result;
}

export async function getPartyInvoices(shopId, partyId) {
  if (!shopId || !partyId) return [];
  try {
    const { data, error } = await supabase
      .from('invoices')
      .select('*, invoice_items(*)')
      .eq('shop_id', shopId)
      .eq('party_id', partyId)
      .order('invoice_date', { ascending: false });

    if (error) throw error;
    return data || [];
  } catch (err) {
    if (!navigator.onLine) {
      const all = await getCachedInvoices(shopId);
      return all.filter((inv) => inv.party_id === partyId);
    }
    throw err;
  }
}

