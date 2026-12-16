const SUPABASE_URL = 'https://mfnwxrpynzdbdbjgcdus.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_wh3XSwgv_ncnwsPsVG9k8g_WcJ_fOWe';
const DEVICE_ID_KEY = 'bloomspace_device_id_v1';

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

export interface SupabaseUserPayload {
  name: string;
  gender?: string;
  email?: string;
  theme?: string;
}

export async function syncUserToSupabase(user: SupabaseUserPayload): Promise<void> {
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return;

  const deviceId = getOrCreateDeviceId();
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

  try {
    await fetch(`${SUPABASE_URL}/rest/v1/bloomspace_users?on_conflict=device_id`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
        Authorization: `Bearer ${SUPABASE_PUBLISHABLE_KEY}`,
        'Content-Type': 'application/json',
        Prefer: 'resolution=merge-duplicates,return=minimal',
      },
      body: JSON.stringify({
        device_id: deviceId,
        name: user.name || 'Guest',
        gender: user.gender || 'unspecified',
        email: user.email || null,
        theme: user.theme || 'misty-blush',
        platform: isMobile ? 'mobile' : 'desktop',
        last_seen_at: new Date().toISOString(),
      }),
    });
  } catch {
    // Keep app 100% functional offline
  }
}
