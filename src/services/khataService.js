import { supabase } from './supabaseClient';
import { generateUUID } from '../utils/formatters';

export async function getPartyLedger(shopId, partyId) {
  if (!shopId || !partyId) return [];

  const { data, error } = await supabase
    .from('khata_ledger')
    .select('*, invoices(invoice_no)')
    .eq('shop_id', shopId)
    .eq('party_id', partyId)
    .order('entry_date', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function addKhataEntry(shopId, entryData) {
  const amount = Number(entryData.amount || 0);
  if (amount <= 0) throw new Error('Amount 0 se zyada hona chahiye.');

  const payload = {
    id: entryData.id || generateUUID(),
    shop_id: shopId,
    party_id: entryData.party_id,
    invoice_id: entryData.invoice_id || null,
    entry_type: entryData.entry_type, // 'debit' | 'credit'
    amount,
    payment_mode: entryData.payment_mode || 'cash',
    note: entryData.note?.trim() || null,
    entry_date: entryData.entry_date || new Date().toISOString(),
  };

  const delta = payload.entry_type === 'debit' ? amount : -amount;

  const { data: existingEntry, error: existingErr } = await supabase
    .from('khata_ledger')
    .select('*')
    .eq('id', payload.id)
    .eq('shop_id', shopId)
    .maybeSingle();

  if (existingErr) throw existingErr;

  if (existingEntry) {
    return existingEntry;
  }

  const { data: inserted, error } = await supabase
    .from('khata_ledger')
    .upsert(payload, { onConflict: 'id' })
    .select()
    .single();

  if (error) throw error;

  // Update party current_balance
  const { data: partyRow, error: partyFetchErr } = await supabase
    .from('parties')
    .select('*')
    .eq('id', payload.party_id)
    .eq('shop_id', shopId)
    .single();

  if (partyFetchErr) throw partyFetchErr;

  if (partyRow) {
    const newBalance = Number(partyRow.current_balance || 0) + delta;
    const { error: partyUpErr } = await supabase
      .from('parties')
      .update({ current_balance: newBalance })
      .eq('id', payload.party_id)
      .eq('shop_id', shopId)
      .select()
      .single();

    if (partyUpErr) throw partyUpErr;
  }

  return inserted;
}

export async function recalculatePartyBalance(shopId, partyId) {
  const { data: entries, error } = await supabase
    .from('khata_ledger')
    .select('entry_type, amount')
    .eq('shop_id', shopId)
    .eq('party_id', partyId);

  if (error) throw error;

  let balance = 0;
  for (const e of entries || []) {
    if (e.entry_type === 'debit') balance += Number(e.amount || 0);
    else balance -= Number(e.amount || 0);
  }
  balance = Number(balance.toFixed(2));

  const { data: updatedParty, error: upErr } = await supabase
    .from('parties')
    .update({ current_balance: balance })
    .eq('id', partyId)
    .eq('shop_id', shopId)
    .select()
    .single();

  if (upErr) throw upErr;
  return updatedParty;
}

export async function getTodayCollectedAmount(shopId) {
  if (!shopId) return 0;
  const todayStr = new Date().toISOString().slice(0, 10);
  const { data, error } = await supabase
    .from('khata_ledger')
    .select('amount, entry_date')
    .eq('shop_id', shopId)
    .eq('entry_type', 'credit')
    .gte('entry_date', `${todayStr}T00:00:00`);

  if (error) throw error;
  return (data || []).reduce((sum, e) => sum + Number(e.amount || 0), 0);
}

export async function deleteKhataEntry(shopId, entry) {
  const { error } = await supabase
    .from('khata_ledger')
    .delete()
    .eq('id', entry.id)
    .eq('shop_id', shopId);

  if (error) throw error;
  return await recalculatePartyBalance(shopId, entry.party_id);
}

