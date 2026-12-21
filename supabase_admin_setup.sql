-- Run this once in your Supabase Dashboard -> SQL Editor
-- Replace 'admin@yourdomain.com' with YOUR exact login email address.

-- 1. Make sure subscription_status, blocked_message, support_phone columns exist on shops
ALTER TABLE public.shops
  ADD COLUMN IF NOT EXISTS subscription_status text DEFAULT 'active',
  ADD COLUMN IF NOT EXISTS blocked_message text,
  ADD COLUMN IF NOT EXISTS support_phone text;

-- 2. Allow ONLY your admin email to VIEW all shops
DROP POLICY IF EXISTS "Admin can view all shops" ON public.shops;
CREATE POLICY "Admin can view all shops"
  ON public.shops
  FOR SELECT
  TO authenticated
  USING (
    auth.uid() = owner_id
    OR lower(auth.jwt() ->> 'email') = lower('sarvkhata.app@gmail.com')
  );

-- 3. Allow ONLY your admin email to UPDATE (block / unblock) any shop
DROP POLICY IF EXISTS "Admin can update all shops" ON public.shops;
CREATE POLICY "Admin can update all shops"
  ON public.shops
  FOR UPDATE
  TO authenticated
  USING (
    auth.uid() = owner_id
    OR lower(auth.jwt() ->> 'email') = lower('sarvkhata.app@gmail.com')
  )
  WITH CHECK (
    auth.uid() = owner_id
    OR lower(auth.jwt() ->> 'email') = lower('sarvkhata.app@gmail.com')
  );

