import { supabase } from './supabaseClient';
import {
  cacheItems,
  getCachedItems,
  upsertCachedItem,
  removeCachedItem,
  cacheItemBatches,
  getCachedItemBatches,
} from '../db/offlineDb';

export async function getShopItems(shopId) {
  if (!shopId) return [];

  try {
    const { data, error } = await supabase
      .from('items')
      .select('*')
      .eq('shop_id', shopId)
      .eq('is_active', true)
      .order('name', { ascending: true });

    if (error) throw error;
    await cacheItems(shopId, data || []);
    return data || [];
  } catch (err) {
    if (!navigator.onLine) {
      return await getCachedItems(shopId);
    }
    throw err;
  }
}

export async function saveItem(shopId, itemData, itemId = null) {
  const payload = {
    shop_id: shopId,
    name: itemData.name.trim(),
    sku_barcode: itemData.sku_barcode?.trim() || null,
    category: itemData.category?.trim() || null,
    unit: itemData.unit || 'pcs',
    purchase_price: Number(itemData.purchase_price || 0),
    selling_price: Number(itemData.selling_price || 0),
    mrp: Number(itemData.mrp || 0),
    gst_rate: Number(itemData.gst_rate || 0),
    stock_qty: Number(itemData.stock_qty || 0),
    min_stock_alert: Number(itemData.min_stock_alert || 5),
    batch_no: itemData.batch_no?.trim() || null,
    expiry_date: itemData.expiry_date || null,
    manufacturer: itemData.manufacturer?.trim() || null,
    salt_composition: itemData.salt_composition?.trim() || null,
    pack_size: Math.max(1, parseInt(itemData.pack_size || 1, 10)),
    schedule_type: itemData.schedule_type || 'General',
    rack_no: itemData.rack_no?.trim() || null,
    hsn_code: itemData.hsn_code?.trim() || null,
    pack_label: itemData.pack_label?.trim() || null,
    is_active: true,
  };

  let result;
  if (itemId) {
    const { data, error } = await supabase
      .from('items')
      .update(payload)
      .eq('id', itemId)
      .eq('shop_id', shopId)
      .select()
      .single();
    if (error) throw error;
    result = data;
  } else {
    const { data, error } = await supabase
      .from('items')
      .insert(payload)
      .select()
      .single();
    if (error) throw error;
    result = data;
  }

  await upsertCachedItem(result);
  return result;
}

export async function adjustItemStock(shopId, itemId, newQty) {
  const safeQty = Math.max(0, Number(newQty || 0));
  const { data, error } = await supabase
    .from('items')
    .update({ stock_qty: safeQty })
    .eq('id', itemId)
    .eq('shop_id', shopId)
    .select()
    .single();

  if (error) throw error;
  await upsertCachedItem(data);
  return data;
}

export async function softDeleteItem(shopId, itemId) {
  const { error } = await supabase
    .from('items')
    .update({ is_active: false })
    .eq('id', itemId)
    .eq('shop_id', shopId);

  if (error) throw error;
  await removeCachedItem(itemId);
}

export async function getShopBatches(shopId, itemId = null) {
  if (!shopId) return [];
  try {
    let query = supabase
      .from('item_batches')
      .select('*')
      .eq('shop_id', shopId)
      .order('expiry_date', { ascending: true });
    if (itemId) query = query.eq('item_id', itemId);

    const { data, error } = await query;
    if (error) throw error;
    if (!itemId) {
      await cacheItemBatches(shopId, data || []);
    }
    return data || [];
  } catch (err) {
    if (!navigator.onLine) {
      return await getCachedItemBatches(shopId, itemId);
    }
    throw err;
  }
}

