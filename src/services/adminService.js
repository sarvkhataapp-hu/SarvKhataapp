import { supabase } from './supabaseClient';

/**
 * Checks whether the given user email is listed in VITE_ADMIN_EMAIL
 * (supports comma-separated emails in .env, e.g. VITE_ADMIN_EMAIL=you@gmail.com).
 */
export function isAdminEmail(email) {
  if (!email) return false;
  const raw = import.meta.env.VITE_ADMIN_EMAIL || '';
  const list = raw
    .split(',')
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (list.length === 0) return false;
  return list.includes(email.trim().toLowerCase());
}

export async function fetchAllShops() {
  const { data, error } = await supabase
    .from('shops')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return data || [];
}

export async function updateShopSubscription(
  shopId,
  { status, blocked_message = null, support_phone = null }
) {
  const payload = {
    subscription_status: status, // 'active' | 'suspended'
  };
  if (blocked_message !== null) {
    payload.blocked_message = blocked_message.trim() || null;
  }
  if (support_phone !== null) {
    payload.support_phone = support_phone.trim() || null;
  }

  const { data, error } = await supabase
    .from('shops')
    .update(payload)
    .eq('id', shopId)
    .select()
    .single();

  if (error) throw error;
  return data;
}

export async function deleteShopAndUser(shopId) {
  const { data, error } = await supabase.rpc('admin_delete_shop_and_user', {
    target_shop_id: shopId,
  });

  if (error) throw error;
  return data;
}

