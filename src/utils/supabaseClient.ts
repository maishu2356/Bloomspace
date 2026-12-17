import { createClient } from '@supabase/supabase-js';
import { AppState } from '../types';

export const SUPABASE_URL = 'https://mfnwxrpynzdbdbjgcdus.supabase.co';
export const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_wh3XSwgv_ncnwsPsVG9k8g_WcJ_fOWe';
const DEVICE_ID_KEY = 'bloomspace_device_id_v1';
const GEO_CACHE_KEY = 'bloomspace_geo_v1';

// Detect password recovery redirect BEFORE createClient() consumes/clears the URL hash
export const INITIAL_IS_RECOVERY =
  typeof window !== 'undefined' &&
  (window.location.hash.includes('type=recovery') ||
    window.location.search.includes('type=recovery'));

export const supabase = createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);

export function getOrCreateDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = 'dev_' + Math.random().toString(36).slice(2) + '_' + Date.now().toString(36);
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'dev_anonymous';
  }
}

interface GeoInfo {
  city: string | null;
  country: string | null;
  timezone: string;
}

async function detectApproximateLocation(): Promise<GeoInfo> {
  const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Unknown';
  try {
    const cached = sessionStorage.getItem(GEO_CACHE_KEY);
    if (cached) return JSON.parse(cached) as GeoInfo;
  } catch {
    // ignore
  }

  try {
    const res = await fetch('https://ipwho.is/');
    if (res.ok) {
      const data = await res.json();
      if (data && data.success !== false) {
        const geo: GeoInfo = {
          city: data.city ? `${data.city}${data.region ? `, ${data.region}` : ''}` : null,
          country: data.country || null,
          timezone,
        };
        try {
          sessionStorage.setItem(GEO_CACHE_KEY, JSON.stringify(geo));
        } catch {
          // ignore
        }
        return geo;
      }
    }
  } catch {
    // ignore
  }
  return { city: null, country: null, timezone };
}

export interface SupabaseUserPayload {
  name: string;
  gender?: string;
  email?: string;
  theme?: string;
}

export async function syncUserToSupabase(user: SupabaseUserPayload): Promise<void> {
  const deviceId = getOrCreateDeviceId();
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const geo = await detectApproximateLocation();

  try {
    await supabase.from('bloomspace_users').upsert(
      {
        device_id: deviceId,
        name: user.name || 'Guest',
        gender: user.gender || 'unspecified',
        email: user.email || null,
        theme: user.theme || 'misty-blush',
        platform: isMobile ? 'mobile' : 'desktop',
        city: geo.city,
        country: geo.country,
        timezone: geo.timezone,
        last_seen_at: new Date().toISOString(),
      },
      { onConflict: 'device_id' }
    );
  } catch {
    // Keep app functional offline
  }
}

export interface AuthResult {
  ok: boolean;
  userId?: string;
  email?: string;
  needsEmailConfirm?: boolean;
  message: string;
}

export async function signUpWithCloud(params: {
  email: string;
  password: string;
  name: string;
  gender: string;
}): Promise<AuthResult> {
  const { data, error } = await supabase.auth.signUp({
    email: params.email.trim(),
    password: params.password,
    options: {
      data: {
        name: params.name.trim(),
        gender: params.gender,
      },
    },
  });

  if (error) {
    return { ok: false, message: error.message };
  }

  const user = data.user;
  if (!user) {
    return { ok: false, message: 'Could not create account. Please try again.' };
  }

  // If email confirmation is enabled in Supabase, session will be null until confirmed
  if (!data.session) {
    return {
      ok: true,
      userId: user.id,
      email: user.email,
      needsEmailConfirm: true,
      message: 'Account created! Please check your email to confirm, or sign in once confirmed.',
    };
  }

  return {
    ok: true,
    userId: user.id,
    email: user.email,
    message: 'Account created & cloud sync enabled ☁️',
  };
}

export async function signInWithCloud(email: string, password: string): Promise<AuthResult> {
  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password,
  });

  if (error) {
    return { ok: false, message: error.message };
  }

  return {
    ok: true,
    userId: data.user?.id,
    email: data.user?.email,
    message: 'Signed in! Restoring your BloomSpace data...',
  };
}

export async function signOutCloud(): Promise<void> {
  await supabase.auth.signOut();
}

export async function sendPasswordResetEmail(
  email: string
): Promise<{ ok: boolean; message: string }> {
  const clean = email.trim();
  if (!clean) {
    return { ok: false, message: 'Please enter your email address first.' };
  }
  const redirectTo = `${window.location.origin}${window.location.pathname}`;
  const { error } = await supabase.auth.resetPasswordForEmail(clean, { redirectTo });
  if (error) {
    return { ok: false, message: error.message };
  }
  return {
    ok: true,
    message:
      'Reset link sent! Check your email inbox (or spam folder) and tap the link to set a new password.',
  };
}

export async function updateCloudPassword(
  newPassword: string
): Promise<{ ok: boolean; message: string }> {
  if (newPassword.length < 6) {
    return { ok: false, message: 'Password must be at least 6 characters.' };
  }
  const { error } = await supabase.auth.updateUser({ password: newPassword });
  if (error) {
    return { ok: false, message: error.message };
  }
  return { ok: true, message: 'Password updated! Welcome back 🌸' };
}

export async function saveCloudState(
  userId: string,
  state: AppState
): Promise<{ ok: boolean; error?: string }> {
  try {
    // Strip GitHub personal token before saving to cloud for extra safety
    const sanitized: AppState = {
      ...state,
      settings: {
        ...state.settings,
        githubSync: {
          ...state.settings.githubSync,
          token: '',
        },
      },
    };

    const { error } = await supabase.from('bloomspace_user_data').upsert(
      {
        user_id: userId,
        app_state: sanitized,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );
    if (error) {
      return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return { ok: false, error: (err as Error).message };
  }
}

export async function loadCloudState(userId: string): Promise<AppState | null> {
  try {
    const { data, error } = await supabase
      .from('bloomspace_user_data')
      .select('app_state')
      .eq('user_id', userId)
      .maybeSingle();

    if (error || !data?.app_state) return null;
    return data.app_state as AppState;
  } catch {
    return null;
  }
}
