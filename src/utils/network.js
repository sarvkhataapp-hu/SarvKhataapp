const CACHE_TTL_MS = 5000;
const TIMEOUT_MS = 5000;

let cachedStatus = null;
let cachedAt = 0;

export async function isOnline(skipCache = false) {
  if (!navigator.onLine) {
    cachedStatus = false;
    cachedAt = Date.now();
    return false;
  }

  const now = Date.now();
  if (!skipCache && cachedStatus !== null && now - cachedAt < CACHE_TTL_MS) {
    return cachedStatus;
  }

  const baseUrl = import.meta.env.VITE_SUPABASE_URL;
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;
  if (!baseUrl) {
    return true;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);

  try {
    await fetch(`${baseUrl}/auth/v1/health`, {
      method: 'GET',
      headers: anonKey ? { apikey: anonKey } : {},
      cache: 'no-store',
      signal: controller.signal,
    });
    cachedStatus = true;
  } catch {
    cachedStatus = false;
  } finally {
    clearTimeout(timer);
    cachedAt = Date.now();
  }

  return cachedStatus;
}

