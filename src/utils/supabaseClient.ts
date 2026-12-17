const SUPABASE_URL = 'https://mfnwxrpynzdbdbjgcdus.supabase.co';
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_wh3XSwgv_ncnwsPsVG9k8g_WcJ_fOWe';
const DEVICE_ID_KEY = 'bloomspace_device_id_v1';
const GEO_CACHE_KEY = 'bloomspace_geo_v1';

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

  // Reuse cached location for this session/device so we don't spam free IP APIs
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
    // fallback silently to timezone only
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
  if (!SUPABASE_URL || !SUPABASE_PUBLISHABLE_KEY) return;

  const deviceId = getOrCreateDeviceId();
  const isMobile = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);
  const geo = await detectApproximateLocation();

  try {
    await fetch(`${SUPABASE_URL}/rest/v1/bloomspace_users?on_conflict=device_id`, {
      method: 'POST',
      headers: {
        apikey: SUPABASE_PUBLISHABLE_KEY,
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
        city: geo.city,
        country: geo.country,
        timezone: geo.timezone,
        last_seen_at: new Date().toISOString(),
      }),
    });
  } catch {
    // Keep app 100% functional offline
  }
}
