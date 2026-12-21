import { supabase } from './supabaseClient';
import {
  getCachedInvoices,
  upsertCachedInvoice,
  upsertCachedItem,
  enqueueOfflineAction,
  offlineDb,
} from '../db/offlineDb';
import { addKhataEntry } from './khataService';
import { saveItem } from './itemService';
import { generateUUID } from '../utils/formatters';

export async function getPurchaseInvoices(shopId) {
  if (!shopId) return [];

  try {
    const { data, error } = await supabase
      .from('invoices')
      .select('*, invoice_items(*)')
      .eq('shop_id', shopId)
      .eq('invoice_type', 'purchase')
      .order('invoice_date', { ascending: false })
      .limit(100);

    if (error) throw error;
    return data || [];
  } catch (err) {
    if (!navigator.onLine) {
      const all = await getCachedInvoices(shopId);
      return all.filter((inv) => inv.invoice_type === 'purchase');
    }
    throw err;
  }
}

export async function createPurchaseInvoice(shopId, purchasePayload, lineItems) {
  if (!lineItems || lineItems.length === 0) {
    throw new Error('Kam se kam 1 item add karein.');
  }

  const invoiceId = purchasePayload.id || generateUUID();
  const grandTotal = Number(purchasePayload.grand_total || 0);
  const paidAmount = Number(purchasePayload.paid_amount || 0);
  const dueAmount = Math.max(0, Number((grandTotal - paidAmount).toFixed(2)));
  const paymentStatus =
    paidAmount >= grandTotal
      ? 'paid'
      : paidAmount > 0
      ? 'partial'
      : 'unpaid';

  if (!navigator.onLine) {
    const offlineId = invoiceId;
    const invRow = {
      id: offlineId,
      shop_id: shopId,
      party_id: purchasePayload.party_id || null,
      invoice_no: purchasePayload.supplier_invoice_no || `PUR-${Date.now()}`,
      supplier_invoice_no: purchasePayload.supplier_invoice_no || null,
      invoice_type: 'purchase',
      customer_name: purchasePayload.supplier_name || 'Supplier',
      subtotal: Number(purchasePayload.subtotal || 0),
      discount_amount: Number(purchasePayload.discount_amount || 0),
      tax_amount: Number(purchasePayload.tax_amount || 0),
      cgst_amount: Number(purchasePayload.cgst_amount || 0),
      sgst_amount: Number(purchasePayload.sgst_amount || 0),
      round_off: Number(purchasePayload.round_off || 0),
      grand_total: grandTotal,
      paid_amount: paidAmount,
      payment_mode: purchasePayload.payment_mode || 'cash',
      payment_status: paymentStatus,
      invoice_date: purchasePayload.invoice_date || new Date().toISOString(),
      due_date: purchasePayload.due_date || null,
    };

    const itemRows = lineItems.map((it, idx) => ({
      id: `offline-pur-it-${Date.now()}-${idx}`,
      shop_id: shopId,
      invoice_id: offlineId,
      item_id: it.item_id || null,
      item_name: it.item_name,
      batch_no: it.batch_no || null,
      expiry_date: it.expiry_date || null,
      qty: Number(it.qty || 0),
      free_qty: Number(it.free_qty || 0),
      pack_size: parseInt(it.pack_size || 1, 10),
      unit: it.unit || 'pcs',
      rate: Number(it.purchase_rate || 0),
      mrp: Number(it.mrp || 0),
      gst_rate: Number(it.gst_rate || 0),
      tax_amount: Number(it.tax_amount || 0),
      total: Number(it.total || 0),
    }));

    await upsertCachedInvoice(invRow, itemRows);

    for (const it of lineItems) {
      if (it.item_id) {
        const localItem = await offlineDb.items.get(it.item_id);
        if (localItem) {
          const addQty = Number(it.qty || 0) + Number(it.free_qty || 0);
          await upsertCachedItem({
            ...localItem,
            stock_qty: Number(localItem.stock_qty || 0) + addQty,
            batch_no: it.batch_no || localItem.batch_no,
            expiry_date: it.expiry_date || localItem.expiry_date,
            purchase_price: Number(it.purchase_rate || localItem.purchase_price),
            mrp: Number(it.mrp || localItem.mrp),
            selling_price: Number(it.selling_rate || localItem.selling_price),
          });
        }
      }
    }

    await enqueueOfflineAction(shopId, 'create_purchase', {
      purchasePayload: { ...purchasePayload, id: invoiceId },
      lineItems,
    });

    return { ...invRow, invoice_items: itemRows };
  }

  // 1. Insert purchase invoice header
  const { data: insertedInv, error: invErr } = await supabase
    .from('invoices')
    .upsert({
      id: invoiceId,
      shop_id: shopId,
      party_id: purchasePayload.party_id || null,
      invoice_no: purchasePayload.supplier_invoice_no || `PUR-${Date.now()}`,
      supplier_invoice_no: purchasePayload.supplier_invoice_no || null,
      invoice_type: 'purchase',
      customer_name: purchasePayload.supplier_name || 'Supplier',
      subtotal: Number(purchasePayload.subtotal || 0),
      discount_amount: Number(purchasePayload.discount_amount || 0),
      tax_amount: Number(purchasePayload.tax_amount || 0),
      cgst_amount: Number(purchasePayload.cgst_amount || 0),
      sgst_amount: Number(purchasePayload.sgst_amount || 0),
      round_off: Number(purchasePayload.round_off || 0),
      grand_total: grandTotal,
      paid_amount: paidAmount,
      payment_mode: purchasePayload.payment_mode || 'cash',
      payment_status: paymentStatus,
      invoice_date: purchasePayload.invoice_date || new Date().toISOString(),
      due_date: purchasePayload.due_date || null,
    })
    .select()
    .single();

  if (invErr) throw invErr;

  // 1b. Auto-create any newly typed items that don't have an item_id yet
  const resolvedLineItems = [];
  for (const it of lineItems) {
    let resolvedItemId = it.item_id || null;
    if (!resolvedItemId && it.item_name?.trim()) {
      const createdItem = await saveItem(shopId, {
        name: it.item_name.trim(),
        hsn_code: it.hsn_code || null,
        pack_label: it.pack_label || null,
        pack_size: parseInt(it.pack_size || 1, 10),
        unit: it.unit || 'pcs',
        gst_rate: Number(it.gst_rate || 0),
        purchase_price: Number(it.purchase_rate || 0),
        mrp: Number(it.mrp || 0),
        selling_price: Number(it.selling_rate || 0),
        stock_qty: 0,
      });
      resolvedItemId = createdItem.id;
    }
    resolvedLineItems.push({ ...it, item_id: resolvedItemId });
  }

  // 2. Insert purchase line items
  const itemsPayload = resolvedLineItems.map((it) => ({
    shop_id: shopId,
    invoice_id: insertedInv.id,
    item_id: it.item_id || null,
    item_name: it.item_name,
    batch_no: it.batch_no || null,
    expiry_date: it.expiry_date || null,
    pack_label: it.pack_label || null,
    hsn_code: it.hsn_code || null,
    qty: Number(it.qty || 0),
    free_qty: Number(it.free_qty || 0),
    pack_size: parseInt(it.pack_size || 1, 10),
    unit: it.unit || 'pcs',
    rate: Number(it.purchase_rate || 0),
    mrp: Number(it.mrp || 0),
    scheme_pct: Number(it.scheme_pct || 0),
    discount_pct: Number(it.discount_pct || 0),
    taxable_amount: Number(it.taxable_amount || 0),
    gst_rate: Number(it.gst_rate || 0),
    tax_amount: Number(it.tax_amount || 0),
    total: Number(it.total || 0),
  }));

  const { data: insertedItems, error: itemsErr } = await supabase
    .from('invoice_items')
    .insert(itemsPayload)
    .select();

  if (itemsErr) throw itemsErr;

  // 3. Upsert item_batches & update items.stock_qty as sum of batches
  for (const it of resolvedLineItems) {
    if (!it.item_id) continue;
    const addQty = Number(it.qty || 0) + Number(it.free_qty || 0);
    const batchNo = it.batch_no?.trim() || 'DEFAULT';
    const effectiveNetRate =
      addQty > 0 ? Number((Number(it.total || 0) / addQty).toFixed(2)) : Number(it.purchase_rate || 0);

    // Upsert into item_batches
    const { data: existingBatch } = await supabase
      .from('item_batches')
      .select('*')
      .eq('shop_id', shopId)
      .eq('item_id', it.item_id)
      .eq('batch_no', batchNo)
      .maybeSingle();

    if (existingBatch) {
      await supabase
        .from('item_batches')
        .update({
          stock_qty: Number(existingBatch.stock_qty || 0) + addQty,
          expiry_date: it.expiry_date || existingBatch.expiry_date,
          hsn_code: it.hsn_code || existingBatch.hsn_code,
          pack_label: it.pack_label || existingBatch.pack_label,
          purchase_price: effectiveNetRate || existingBatch.purchase_price,
          mrp: Number(it.mrp || existingBatch.mrp),
          selling_price: Number(it.selling_rate || existingBatch.selling_price),
        })
        .eq('id', existingBatch.id);
    } else {
      await supabase.from('item_batches').insert({
        shop_id: shopId,
        item_id: it.item_id,
        batch_no: batchNo,
        expiry_date: it.expiry_date || null,
        hsn_code: it.hsn_code || null,
        pack_label: it.pack_label || null,
        purchase_price: effectiveNetRate,
        selling_price: Number(it.selling_rate || 0),
        mrp: Number(it.mrp || 0),
        stock_qty: addQty,
      });
    }

    // Recompute item stock_qty from all batches
    const { data: allBatches } = await supabase
      .from('item_batches')
      .select('stock_qty')
      .eq('shop_id', shopId)
      .eq('item_id', it.item_id);

    const totalBatchStock = (allBatches || []).reduce(
      (sum, b) => sum + Number(b.stock_qty || 0),
      0
    );

    const { data: itemRow } = await supabase
      .from('items')
      .select('*')
      .eq('id', it.item_id)
      .eq('shop_id', shopId)
      .single();

    if (itemRow) {
      const { data: updatedItem } = await supabase
        .from('items')
        .update({
          stock_qty: totalBatchStock > 0 ? totalBatchStock : Number(itemRow.stock_qty || 0) + addQty,
          batch_no: it.batch_no || itemRow.batch_no,
          expiry_date: it.expiry_date || itemRow.expiry_date,
          purchase_price:
            Number(it.purchase_rate || 0) > 0
              ? Number(it.purchase_rate)
              : itemRow.purchase_price,
          mrp: Number(it.mrp || 0) > 0 ? Number(it.mrp) : itemRow.mrp,
          selling_price:
            Number(it.selling_rate || 0) > 0
              ? Number(it.selling_rate)
              : itemRow.selling_price,
        })
        .eq('id', it.item_id)
        .eq('shop_id', shopId)
        .select()
        .single();

      if (updatedItem) {
        await upsertCachedItem(updatedItem);
      }
    }
  }

  // 4. If paid_amount < grand_total, log credit (payable to supplier) in khata_ledger
  if (dueAmount > 0 && purchasePayload.party_id) {
    await addKhataEntry(shopId, {
      party_id: purchasePayload.party_id,
      invoice_id: insertedInv.id,
      entry_type: 'credit',
      amount: dueAmount,
      payment_mode: purchasePayload.payment_mode || 'udhaar',
      note: `Purchase Bill ${insertedInv.invoice_no} Payable`,
      entry_date: insertedInv.invoice_date,
    });
  }

  await upsertCachedInvoice(insertedInv, insertedItems || []);
  return { ...insertedInv, invoice_items: insertedItems || [] };
}

export async function cancelPurchaseInvoice(shopId, invoiceId, reason = '') {
  const { data: inv, error: fetchErr } = await supabase
    .from('invoices')
    .select('*, invoice_items(*)')
    .eq('id', invoiceId)
    .eq('shop_id', shopId)
    .single();

  if (fetchErr) throw fetchErr;
  if (inv.status === 'cancelled') {
    throw new Error('Yeh purchase bill pehle se cancelled hai.');
  }

  // 1. Deduct (qty + free_qty) from item_batches & items
  for (const it of inv.invoice_items || []) {
    if (!it.item_id) continue;
    const deductQty = Number(it.qty || 0) + Number(it.free_qty || 0);
    const batchNo = it.batch_no?.trim() || 'DEFAULT';

    const { data: batchRow } = await supabase
      .from('item_batches')
      .select('*')
      .eq('shop_id', shopId)
      .eq('item_id', it.item_id)
      .eq('batch_no', batchNo)
      .maybeSingle();

    if (batchRow) {
      await supabase
        .from('item_batches')
        .update({
          stock_qty: Math.max(0, Number(batchRow.stock_qty || 0) - deductQty),
        })
        .eq('id', batchRow.id);
    }

    const { data: itemRow } = await supabase
      .from('items')
      .select('*')
      .eq('id', it.item_id)
      .eq('shop_id', shopId)
      .single();

    if (itemRow) {
      const { data: updatedItem } = await supabase
        .from('items')
        .update({
          stock_qty: Math.max(0, Number(itemRow.stock_qty || 0) - deductQty),
        })
        .eq('id', it.item_id)
        .eq('shop_id', shopId)
        .select()
        .single();
      if (updatedItem) await upsertCachedItem(updatedItem);
    }
  }

  // 2. Reverse unpaid payable in khata_ledger
  const dueAmount = Math.max(
    0,
    Number((Number(inv.grand_total || 0) - Number(inv.paid_amount || 0)).toFixed(2))
  );
  if (inv.party_id && dueAmount > 0) {
    await addKhataEntry(shopId, {
      party_id: inv.party_id,
      invoice_id: inv.id,
      entry_type: 'debit',
      amount: dueAmount,
      payment_mode: 'reversal',
      note: `Purchase Cancelled: ${inv.supplier_invoice_no || inv.invoice_no}`,
      entry_date: new Date().toISOString(),
    });
  }

  // 3. Mark cancelled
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

