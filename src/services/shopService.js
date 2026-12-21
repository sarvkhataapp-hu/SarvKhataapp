import { supabase } from './supabaseClient';
import { cacheShop, getCachedShopByOwner } from '../db/offlineDb';

export async function getUserShop(ownerId) {
  if (!ownerId) return null;

  try {
    const { data, error } = await supabase
      .from('shops')
      .select('*')
      .eq('owner_id', ownerId)
      .maybeSingle();

    if (error) throw error;
    if (data) {
      await cacheShop(data);
    }
    return data;
  } catch (err) {
    // Fallback to IndexedDB cache when offline
    if (!navigator.onLine) {
      return await getCachedShopByOwner(ownerId);
    }
    throw err;
  }
}

export async function createShop(ownerId, shopPayload) {
  const payload = {
    owner_id: ownerId,
    shop_name: shopPayload.shop_name.trim(),
    shop_type: shopPayload.shop_type,
    phone: shopPayload.phone.trim(),
    address: shopPayload.address.trim(),
    gstin: shopPayload.gstin?.trim() || null,
    drug_license_no:
      shopPayload.shop_type === 'medical'
        ? shopPayload.drug_license_no?.trim() || null
        : null,
    settings: shopPayload.settings || {},
  };

  const { data, error } = await supabase
    .from('shops')
    .insert(payload)
    .select()
    .single();

  if (error) throw error;
  await cacheShop(data);
  return data;
}

export async function updateShop(shopId, updates) {
  const { data, error } = await supabase
    .from('shops')
    .update(updates)
    .eq('id', shopId)
    .select()
    .single();

  if (error) throw error;
  await cacheShop(data);
  return data;
}

