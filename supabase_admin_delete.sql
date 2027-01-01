-- Run this ONCE in Supabase Dashboard -> SQL Editor
-- Allows ONLY sarvkhata.app@gmail.com to permanently delete a shop,
-- all its backend data, and its auth user account (freeing storage).

create or replace function public.admin_delete_shop_and_user(target_shop_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_admin_email text := 'sarvkhata.app@gmail.com';
  v_caller_email text := lower(coalesce(auth.jwt() ->> 'email', ''));
  v_owner_id uuid;
  v_remaining_shops int;
  v_auth_deleted boolean := false;
begin
  -- Strict admin check
  if auth.uid() is null or v_caller_email <> lower(v_admin_email) then
    raise exception 'Permission denied: sirf admin user delete kar sakta hai';
  end if;

  -- Find shop owner
  select owner_id into v_owner_id
  from public.shops
  where id = target_shop_id;

  if not found then
    raise exception 'Shop nahi mili';
  end if;

  -- Safety: never let admin delete their own shop/account from here
  if v_owner_id = auth.uid() then
    raise exception 'Admin apna khud ka account yahan se delete nahi kar sakta';
  end if;

  -- Delete all related shop data (safe even if FK cascade is not configured)
  if to_regclass('public.khata_ledger') is not null then
    delete from public.khata_ledger where shop_id = target_shop_id;
  end if;
  if to_regclass('public.invoice_items') is not null then
    delete from public.invoice_items where shop_id = target_shop_id;
  end if;
  if to_regclass('public.invoices') is not null then
    delete from public.invoices where shop_id = target_shop_id;
  end if;
  if to_regclass('public.item_batches') is not null then
    delete from public.item_batches where shop_id = target_shop_id;
  end if;
  if to_regclass('public.items') is not null then
    delete from public.items where shop_id = target_shop_id;
  end if;
  if to_regclass('public.vouchers') is not null then
    delete from public.vouchers where shop_id = target_shop_id;
  end if;
  if to_regclass('public.milk_collections') is not null then
    delete from public.milk_collections where shop_id = target_shop_id;
  end if;
  if to_regclass('public.parties') is not null then
    delete from public.parties where shop_id = target_shop_id;
  end if;

  -- Delete shop row
  delete from public.shops where id = target_shop_id;

  -- If owner has no other shops left, permanently delete auth.users account too
  if v_owner_id is not null then
    select count(*) into v_remaining_shops
    from public.shops
    where owner_id = v_owner_id;

    if v_remaining_shops = 0 then
      delete from auth.users where id = v_owner_id;
      v_auth_deleted := true;
    end if;
  end if;

  return jsonb_build_object(
    'deleted_shop_id', target_shop_id,
    'auth_user_deleted', v_auth_deleted
  );
end;
$$;

revoke all on function public.admin_delete_shop_and_user(uuid) from public;
grant execute on function public.admin_delete_shop_and_user(uuid) to authenticated;

