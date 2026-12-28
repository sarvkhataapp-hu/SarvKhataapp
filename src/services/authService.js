import { isAuthRetryableFetchError } from '@supabase/supabase-js';
import { supabase } from './supabaseClient';

export async function signInWithEmail(email, password) {
  const { data, error } = await supabase.auth.signInWithPassword({
    email,
    password,
  });
  if (error) throw error;
  return data;
}

export async function signUpWithEmail(email, password) {
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
  });
  if (error) throw error;
  return data;
}

export async function signInWithGoogle() {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
    },
  });
  if (error) throw error;
  return data;
}

export async function sendPasswordResetEmail(email) {
  const { data, error } = await supabase.auth.resetPasswordForEmail(email, {
    redirectTo: window.location.origin,
  });
  if (error) throw error;
  return data;
}

export async function updateUserPassword(newPassword) {
  const { data, error } = await supabase.auth.updateUser({
    password: newPassword,
  });
  if (error) throw error;
  return data;
}

export async function resendVerificationEmail(email) {
  const { data, error } = await supabase.auth.resend({
    type: 'signup',
    email,
  });
  if (error) throw error;
  return data;
}

export async function signOut() {
  const { error } = await supabase.auth.signOut();
  if (error) throw error;
}

export async function getCurrentSession() {
  const { data, error } = await supabase.auth.getSession();
  if (error) {
    if (!data?.session && isAuthRetryableFetchError(error)) {
      try {
        const raw = localStorage.getItem(supabase.auth.storageKey);
        if (raw) {
          const stored = JSON.parse(raw);
          if (stored?.user) return stored;
        }
      } catch {
        // Fall through to throwing the original error
      }
    }
    throw error;
  }
  return data.session;
}

export function onAuthStateChange(callback) {
  const { data } = supabase.auth.onAuthStateChange((event, session) => {
    callback(session, event);
  });
  return () => data.subscription.unsubscribe();
}

export function friendlyAuthError(err, lang = 'en') {
  const msg = String(err?.message || err || '').toLowerCase();
  const hi = lang === 'hi';

  if (msg.includes('invalid login credentials')) {
    return hi
      ? 'ईमेल या पासवर्ड गलत है। कृपया दोबारा जाँचें।'
      : 'Invalid email or password. Please check and try again.';
  }
  if (msg.includes('email not confirmed')) {
    return hi
      ? 'आपका ईमेल अभी सत्यापित नहीं हुआ है। कृपया इनबॉक्स चेक करें या रीसेंड करें।'
      : 'Your email is not verified yet. Please check your inbox or resend verification.';
  }
  if (msg.includes('user already registered') || msg.includes('already exists')) {
    return hi
      ? 'यह ईमेल पहले से पंजीकृत है। कृपया लॉगिन करें।'
      : 'This email is already registered. Please log in instead.';
  }
  if (msg.includes('password should be at least')) {
    return hi
      ? 'पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।'
      : 'Password must be at least 6 characters long.';
  }
  if (msg.includes('rate limit') || msg.includes('too many requests')) {
    return hi
      ? 'बहुत बार कोशिश की गई। कृपया 1 मिनट बाद दोबारा प्रयास करें।'
      : 'Too many attempts. Please wait a minute and try again.';
  }
  if (msg.includes('provider is not enabled') || msg.includes('unsupported provider')) {
    return hi
      ? 'Google लॉगिन अभी Supabase में चालू नहीं है। कृपया ईमेल से लॉगिन करें।'
      : 'Google sign-in is not enabled yet in Supabase. Please use email & password.';
  }
  if (msg.includes('network') || msg.includes('failed to fetch')) {
    return hi
      ? 'इंटरनेट कनेक्शन जाँचें और दोबारा प्रयास करें।'
      : 'Network error. Please check your internet connection.';
  }

  return err?.message || (hi ? 'कुछ गड़बड़ हो गई। दोबारा कोशिश करें।' : 'Something went wrong. Please try again.');
}
