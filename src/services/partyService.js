import { supabase } from './supabaseClient';
import { addKhataEntry } from './khataService';

export async function getShopParties(shopId) {
  if (!shopId) return [];

  const { data, error } = await supabase
    .from('parties')
    .select('*')
    .eq('shop_id', shopId)
    .order('name', { ascending: true });

  if (error) throw error;
  return data || [];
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
  };

  if (partyId) {
    const { data, error } = await supabase
      .from('parties')
      .update(payload)
      .eq('id', partyId)
      .eq('shop_id', shopId)
      .select()
      .single();
    if (error) throw error;
    return data;
  }

  const openingBalance = Number(partyData.current_balance || 0);
  const { data, error } = await supabase
    .from('parties')
    .insert({ ...payload, current_balance: 0 })
    .select()
    .single();
  if (error) throw error;

  if (openingBalance !== 0) {
    await addKhataEntry(shopId, {
      party_id: data.id,
      entry_type: openingBalance > 0 ? 'debit' : 'credit',
      amount: Math.abs(openingBalance),
      payment_mode: 'cash',
      note: 'Opening Balance',
      entry_date: new Date().toISOString(),
    });
    return { ...data, current_balance: openingBalance };
  }

  return data;
}

export async function getPartyInvoices(shopId, partyId) {
  if (!shopId || !partyId) return [];
  const { data, error } = await supabase
    .from('invoices')
    .select('*, invoice_items(*)')
    .eq('shop_id', shopId)
    .eq('party_id', partyId)
    .order('invoice_date', { ascending: false });

  if (error) throw error;
  return data || [];
}

