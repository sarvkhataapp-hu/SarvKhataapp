import { supabase } from './supabaseClient';
import {
  cacheInvoices,
  getCachedInvoices,
  upsertCachedInvoice,
  upsertCachedItem,
  upsertCachedParty,
  enqueueOfflineAction,
  offlineDb,
} from '../db/offlineDb';
import { saveParty } from './partyService';
import { addKhataEntry } from './khataService';
import { generateUUID } from '../utils/formatters';

export async function generateInvoiceNo(shopId) {
  const now = new Date();
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`;
  const prefix = `INV-${ym}-`;

  try {
    if (!navigator.onLine) {
      const cached = await getCachedInvoices(shopId);
      const count = cached.filter((i) => i.invoice_no?.startsWith(prefix)).length;
      return `${prefix}${String(count + 1).padStart(3, '0')}`;
    }

    const { count, error } = await supabase
      .from('invoices')
      .select('id', { count: 'exact', head: true })
      .eq('shop_id', shopId)
      .ilike('invoice_no', `${prefix}%`);

    if (error) throw error;
    return `${prefix}${String((count || 0) + 1).padStart(3, '0')}`;
  } catch {
    return `${prefix}${String(Math.floor(100 + Math.random() * 900))}`;
  }
}

export async function getShopInvoices(shopId) {
  if (!shopId) return [];

  try {
    const { data, error } = await supabase
      .from('invoices')
      .select('*, invoice_items(*)')
      .eq('shop_id', shopId)
      .order('invoice_date', { ascending: false })
      .limit(100);

    if (error) throw error;
    await cacheInvoices(shopId, data || []);
    return data || [];
  } catch (err) {
    if (!navigator.onLine) {
      return await getCachedInvoices(shopId);
    }
    throw err;
  }
}

export async function createInvoice(shopId, invoicePayload, cartItems) {
  if (!cartItems || cartItems.length === 0) {
    throw new Error('Cart khali hai. Kam se kam 1 item add karein.');
  }

  const invoiceId = invoicePayload.id || generateUUID();
  let resolvedPartyId = invoicePayload.party_id || null;
  const grandTotal = Number(invoicePayload.grand_total || 0);
  const paidAmount = Number(invoicePayload.paid_amount || 0);
  const dueAmount = Math.max(0, Number((grandTotal - paidAmount).toFixed(2)));
  const paymentStatus =
    paidAmount >= grandTotal
      ? 'paid'
      : paidAmount > 0
      ? 'partial'
      : 'unpaid';

  // Offline handling
  if (!navigator.onLine) {
    const offlineInvId = invoiceId;
    const invRow = {
      id: offlineInvId,
      shop_id: shopId,
      party_id: resolvedPartyId,
      invoice_no: invoicePayload.invoice_no,
      invoice_type: 'sale',
      customer_name: invoicePayload.customer_name || 'Walk-in Customer',
      customer_phone: invoicePayload.customer_phone || null,
      subtotal: Number(invoicePayload.subtotal || 0),
      discount_amount: Number(invoicePayload.discount_amount || 0),
      tax_amount: Number(invoicePayload.tax_amount || 0),
      grand_total: grandTotal,
      paid_amount: paidAmount,
      payment_mode: invoicePayload.payment_mode || 'cash',
      payment_split: invoicePayload.payment_split || null,
      payment_status: paymentStatus,
      notes: invoicePayload.notes || null,
      doctor_name: invoicePayload.doctor_name || null,
      patient_name: invoicePayload.patient_name || null,
      patient_age: invoicePayload.patient_age || null,
      invoice_date: invoicePayload.invoice_date || new Date().toISOString(),
    };

    const itemRows = cartItems.map((c, idx) => ({
      id: `offline-item-${Date.now()}-${idx}`,
      shop_id: shopId,
      invoice_id: offlineInvId,
      item_id: c.item_id || null,
      item_name: c.item_name,
      batch_no: c.batch_no || null,
      expiry_date: c.expiry_date || null,
      qty: Number(c.qty),
      unit: c.unit || 'pcs',
      sell_mode: c.sell_mode || 'strip',
      pack_size: parseInt(c.pack_size || 1, 10),
      mrp: Number(c.mrp || 0),
      rate: Number(c.rate),
      gst_rate: Number(c.gst_rate || 0),
      tax_amount: Number(c.tax_amount || 0),
      total: Number(c.total),
    }));

    await upsertCachedInvoice(invRow, itemRows);

    // Deduct stock locally
    for (const c of cartItems) {
      if (c.item_id) {
        const localItem = await offlineDb.items.get(c.item_id);
        if (localItem) {
          const pack = Math.max(1, parseInt(c.pack_size || 1, 10));
          const deductQty =
            c.sell_mode === 'loose' && pack > 1
              ? Number(c.qty) / pack
              : Number(c.qty);
          await upsertCachedItem({
            ...localItem,
            stock_qty: Math.max(
              0,
              Number((Number(localItem.stock_qty || 0) - deductQty).toFixed(3))
            ),
          });
        }
      }
    }

    await enqueueOfflineAction(shopId, 'create_invoice', {
      invoicePayload: { ...invoicePayload, id: invoiceId },
      cartItems,
    });

    return { ...invRow, invoice_items: itemRows };
  }

  // Online atomic flow:
  // 1. Auto-create customer party if Udhaar/partial payment and name+phone given without party_id
  if (
    dueAmount > 0 &&
    !resolvedPartyId &&
    invoicePayload.customer_name?.trim() &&
    invoicePayload.customer_phone?.trim()
  ) {
    const newParty = await saveParty(shopId, {
      name: invoicePayload.customer_name.trim(),
      phone: invoicePayload.customer_phone.trim(),
      party_type: 'customer',
      current_balance: 0,
    });
    resolvedPartyId = newParty.id;
  }

  // 2. Insert invoice (idempotent upsert)
  const { data: insertedInvoice, error: invError } = await supabase
    .from('invoices')
    .upsert({
      id: invoiceId,
      shop_id: shopId,
      party_id: resolvedPartyId,
      invoice_no: invoicePayload.invoice_no,
      invoice_type: 'sale',
      customer_name: invoicePayload.customer_name?.trim() || 'Walk-in Customer',
      customer_phone: invoicePayload.customer_phone?.trim() || null,
      subtotal: Number(invoicePayload.subtotal || 0),
      discount_amount: Number(invoicePayload.discount_amount || 0),
      tax_amount: Number(invoicePayload.tax_amount || 0),
      grand_total: grandTotal,
      paid_amount: paidAmount,
      payment_mode: invoicePayload.payment_mode || 'cash',
      payment_split: invoicePayload.payment_split || null,
      payment_status: paymentStatus,
      notes: invoicePayload.notes || null,
      doctor_name: invoicePayload.doctor_name?.trim() || null,
      patient_name: invoicePayload.patient_name?.trim() || null,
      patient_age: invoicePayload.patient_age?.trim() || null,
      invoice_date: invoicePayload.invoice_date || new Date().toISOString(),
    })
    .select()
    .single();

  if (invError) throw invError;

  // 3. Insert invoice_items
  const itemsPayload = cartItems.map((c) => ({
    shop_id: shopId,
    invoice_id: insertedInvoice.id,
    item_id: c.item_id || null,
    item_name: c.item_name,
    batch_no: c.batch_no || null,
    expiry_date: c.expiry_date || null,
    qty: Number(c.qty),
    unit: c.unit || 'pcs',
    sell_mode: c.sell_mode || 'strip',
    pack_size: parseInt(c.pack_size || 1, 10),
    mrp: Number(c.mrp || 0),
    rate: Number(c.rate),
    gst_rate: Number(c.gst_rate || 0),
    tax_amount: Number(c.tax_amount || 0),
    total: Number(c.total),
  }));

  const { data: insertedItems, error: itemsError } = await supabase
    .from('invoice_items')
    .insert(itemsPayload)
    .select();

  if (itemsError) throw itemsError;

  // 4. Deduct sold qty from items.stock_qty & item_batches
  for (const c of cartItems) {
    if (!c.item_id) continue;
    const isManualBatch =
      c.batch_no === 'MANUAL' || c.batch_no === 'N/A';
    if (isManualBatch) continue;

    const pack = Math.max(1, parseInt(c.pack_size || 1, 10));
    const deductQty =
      c.sell_mode === 'loose' && pack > 1
        ? Number(c.qty) / pack
        : Number(c.qty);

    if (c.batch_id) {
      const { data: batchRow } = await supabase
        .from('item_batches')
        .select('*')
        .eq('id', c.batch_id)
        .eq('shop_id', shopId)
        .single();
      if (batchRow) {
        await supabase
          .from('item_batches')
          .update({
            stock_qty: Math.max(
              0,
              Number((Number(batchRow.stock_qty || 0) - deductQty).toFixed(3))
            ),
          })
          .eq('id', batchRow.id);
      }
    }

    const { data: itemRow } = await supabase
      .from('items')
      .select('*')
      .eq('id', c.item_id)
      .eq('shop_id', shopId)
      .single();

    if (itemRow) {
      const nextStock = Math.max(
        0,
        Number((Number(itemRow.stock_qty || 0) - deductQty).toFixed(3))
      );
      const { data: updatedItem } = await supabase
        .from('items')
        .update({ stock_qty: nextStock })
        .eq('id', c.item_id)
        .eq('shop_id', shopId)
        .select()
        .single();
      if (updatedItem) {
        await upsertCachedItem(updatedItem);
      }
    }
  }

  // 5. If paid_amount < grand_total and party_id exists, add debit entry in khata_ledger
  if (dueAmount > 0 && resolvedPartyId) {
    await addKhataEntry(shopId, {
      party_id: resolvedPartyId,
      invoice_id: insertedInvoice.id,
      entry_type: 'debit',
      amount: dueAmount,
      payment_mode: invoicePayload.payment_mode || 'udhaar',
      note: `Bill ${insertedInvoice.invoice_no} (Paid: ₹${paidAmount.toFixed(2)}, Udhaar: ₹${dueAmount.toFixed(2)})`,
      entry_date: insertedInvoice.invoice_date,
    });
  }

  await upsertCachedInvoice(insertedInvoice, insertedItems || []);
  return { ...insertedInvoice, invoice_items: insertedItems || [] };
}

export async function cancelSaleInvoice(shopId, invoiceId, reason = '') {
  const { data: inv, error: fetchErr } = await supabase
    .from('invoices')
    .select('*, invoice_items(*)')
    .eq('id', invoiceId)
    .eq('shop_id', shopId)
    .single();

  if (fetchErr) throw fetchErr;
  if (inv.status === 'cancelled') {
    throw new Error('Yeh bill pehle se cancelled hai.');
  }

  // 1. Restore stock for every line item
  for (const c of inv.invoice_items || []) {
    if (!c.item_id) continue;
    if (c.batch_no === 'MANUAL' || c.batch_no === 'N/A') continue;

    const pack = Math.max(1, parseInt(c.pack_size || 1, 10));
    const restoreQty =
      c.sell_mode === 'loose' && pack > 1
        ? Number(c.qty) / pack
        : Number(c.qty);

    if (c.batch_no) {
      const { data: batchRow } = await supabase
        .from('item_batches')
        .select('*')
        .eq('shop_id', shopId)
        .eq('item_id', c.item_id)
        .eq('batch_no', c.batch_no)
        .maybeSingle();
      if (batchRow) {
        await supabase
          .from('item_batches')
          .update({
            stock_qty: Number(
              (Number(batchRow.stock_qty || 0) + restoreQty).toFixed(3)
            ),
          })
          .eq('id', batchRow.id);
      }
    }

    const { data: itemRow } = await supabase
      .from('items')
      .select('*')
      .eq('id', c.item_id)
      .eq('shop_id', shopId)
      .single();

    if (itemRow) {
      const { data: updatedItem } = await supabase
        .from('items')
        .update({
          stock_qty: Number(
            (Number(itemRow.stock_qty || 0) + restoreQty).toFixed(3)
          ),
        })
        .eq('id', c.item_id)
        .eq('shop_id', shopId)
        .select()
        .single();
      if (updatedItem) await upsertCachedItem(updatedItem);
    }
  }

  // 2. Reverse unpaid udhaar in khata_ledger
  const dueAmount = Math.max(
    0,
    Number((Number(inv.grand_total || 0) - Number(inv.paid_amount || 0)).toFixed(2))
  );
  if (inv.party_id && dueAmount > 0) {
    await addKhataEntry(shopId, {
      party_id: inv.party_id,
      invoice_id: inv.id,
      entry_type: 'credit',
      amount: dueAmount,
      payment_mode: 'reversal',
      note: `Bill Cancelled: ${inv.invoice_no}`,
      entry_date: new Date().toISOString(),
    });
  }

  // 3. Mark invoice cancelled
  const { data: cancelledInv, error: upErr } = await supabase
    .from('invoices')
    .update({
      status: 'cancelled',
      cancel_reason: reason?.trim() || 'Cancelled by user',
      cancelled_at: new Date().toISOString(),
    })
    .eq('id', invoiceId)
    .eq('shop_id', shopId)
    .select('*, invoice_items(*)')
    .single();

  if (upErr) throw upErr;
  await upsertCachedInvoice(cancelledInv, cancelledInv.invoice_items || []);
  return cancelledInv;
}

export async function updateSaleInvoice(shopId, invoiceId, invoicePayload, cartItems) {
  // Reverse old invoice stock & khata first
  await cancelSaleInvoice(shopId, invoiceId, 'Edited & Replaced');

  // Create updated invoice with a fresh ID or update in place
  const updated = await createInvoice(
    shopId,
    { ...invoicePayload, id: generateUUID(), status: 'active' },
    cartItems
  );
  return updated;
}

