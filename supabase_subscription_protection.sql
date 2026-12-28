create or replace function public.protect_shop_subscription()
returns trigger language plpgsql as $$
begin
  -- SQL Editor and admin are allowed
  if auth.uid() is null
     or lower(coalesce(auth.jwt() ->> 'email', '')) = 'sarvkhata.app@gmail.com' then
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.subscription_status := 'active';
    new.blocked_message := null;
    new.support_phone := null;
  elsif new.subscription_status is distinct from old.subscription_status
     or new.blocked_message is distinct from old.blocked_message
     or new.support_phone is distinct from old.support_phone then
    raise exception 'Subscription sirf admin badal sakta hai';
  end if;

  return new;
end $$;

drop trigger if exists protect_shop_subscription on public.shops;
create trigger protect_shop_subscription
  before insert or update on public.shops
  for each row execute function public.protect_shop_subscription();

-- Owners cannot delete their shop and create a new one
drop policy if exists "Owners manage own shops" on public.shops;
drop policy if exists "Owners insert own shop" on public.shops;
create policy "Owners insert own shop" on public.shops
  for insert to authenticated with check (auth.uid() = owner_id);
