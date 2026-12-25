import React, { useEffect, useRef, useState } from 'react';
import { AlarmClock, Bell, Eye, EyeOff, KeyRound, Lock, Menu, Moon, Sun, X } from 'lucide-react';
import {
  AppSettings,
  AppState,
  CalendarEvent,
  Habit,
  HabitStatus,
  PageId,
  PeriodDailyLog,
  QuoteItem,
  StudyAlarm,
  StudySession,
} from './types';
import { createInitialState, CURATED_QUOTES } from './data/initialData';
import { addDays, diffDays, getTodayKey, isHabitScheduledOnDate, parseDateKey } from './utils/dateUtils';
import {
  CalendarNavIcon,
  HabitNavIcon,
  HomeNavIcon,
  PeriodFeatherNavIcon,
  SettingsNavIcon,
  StudyBookNavIcon,
  WellnessPulseNavIcon,
} from './components/NavIcons';
import { QuotesPage } from './pages/QuotesPage';
import { CalendarPage } from './pages/CalendarPage';
import { HabitsPage } from './pages/HabitsPage';
import { StudyRoomPage } from './pages/StudyRoomPage';
import { PeriodTrackerPage } from './pages/PeriodTrackerPage';
import { MensWellnessPage } from './pages/MensWellnessPage';
import { SettingsPage } from './pages/SettingsPage';
import { OnboardingModal } from './components/OnboardingModal';
import {
  deleteCloudUserData,
  INITIAL_IS_RECOVERY,
  loadCloudState,
  saveCloudState,
  signOutCloud,
  supabase,
  syncUserToSupabase,
  updateCloudPassword,
} from './utils/supabaseClient';
import { ALARM_TONES, playAlarmTone, playNotificationPing } from './utils/alarmSounds';
import { initNativeAlarms, syncNativeAlarms } from './utils/nativeAlarms';

const STORAGE_KEY = 'bloomspace_state_v3';
const ONBOARDING_KEY = 'bloomspace_onboarded_v3';

const PAGE_TITLES: Record<PageId, string> = {
  quotes: '',
  calendar: 'Calendar',
  habits: 'Habit Tracker',
  study: 'Study',
  period: 'Cycle & Wellness',
  settings: 'Settings',
};

function loadInitialState(): AppState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AppState;
      if (parsed && parsed.habits && parsed.settings) {
        // Keep user's custom quotes while refreshing built-in curated quotes
        const customQuotes = (parsed.quotes || []).filter((q) => q.isCustom);
        return {
          ...parsed,
          quotes: [...customQuotes, ...CURATED_QUOTES],
        };
      }
    }
  } catch {
    // fallback to default
  }
  return createInitialState();
}

const VALID_PAGES: PageId[] = ['quotes', 'calendar', 'habits', 'study', 'period', 'settings'];

function getPageFromLocation(): PageId {
  if (typeof window === 'undefined') return 'quotes';
  const params = new URLSearchParams(window.location.search);
  if (params.get('room')) return 'study';
  const hashMatch = window.location.hash.match(/^#\/(quotes|calendar|habits|study|period|settings)$/);
  if (hashMatch) return hashMatch[1] as PageId;
  const tab = params.get('tab');
  if (tab && VALID_PAGES.includes(tab as PageId)) return tab as PageId;
  return 'quotes';
}

export const App: React.FC = () => {
  const [state, setState] = useState<AppState>(loadInitialState);
  const [page, setPageState] = useState<PageId>(getPageFromLocation);
  const mainRef = useRef<HTMLElement | null>(null);

  const setPage = (next: PageId) => {
    setPageState(next);
    if (typeof window !== 'undefined' && !window.location.hash.includes('access_token=')) {
      const targetHash = `#/${next}`;
      if (window.location.hash !== targetHash) {
        window.history.pushState(null, '', targetHash);
      }
    }
  };

  // Sync Browser Back / Forward with active module (TC-004)
  useEffect(() => {
    const syncFromHash = () => {
      const hashMatch = window.location.hash.match(/^#\/(quotes|calendar|habits|study|period|settings)$/);
      if (hashMatch) {
        setPageState(hashMatch[1] as PageId);
      }
    };
    window.addEventListener('hashchange', syncFromHash);
    window.addEventListener('popstate', syncFromHash);
    return () => {
      window.removeEventListener('hashchange', syncFromHash);
      window.removeEventListener('popstate', syncFromHash);
    };
  }, []);

  // Reset scroll position on tab switch so scroll never bleeds across modules (TC-004)
  useEffect(() => {
    if (mainRef.current) {
      mainRef.current.scrollTop = 0;
    }
  }, [page]);
  const [showDrawer, setShowDrawer] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    if (INITIAL_IS_RECOVERY) return false;
    try {
      return !localStorage.getItem(ONBOARDING_KEY);
    } catch {
      return true;
    }
  });

  const [cloudUserId, setCloudUserId] = useState<string | null>(null);
  const [cloudEmail, setCloudEmail] = useState<string | null>(null);
  const [cloudSyncStatus, setCloudSyncStatus] = useState<'idle' | 'syncing' | 'synced' | 'error'>('idle');
  const [showResetPassword, setShowResetPassword] = useState(INITIAL_IS_RECOVERY);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);
  const [resetError, setResetError] = useState<string | null>(null);
  const [resetBusy, setResetBusy] = useState(false);
  const [activeBanner, setActiveBanner] = useState<{
    title: string;
    body: string;
    page: PageId;
    time: string;
  } | null>(null);
  const [dismissedAlignedKeys, setDismissedAlignedKeys] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(`bloom_dismissed_aligned_${getTodayKey()}`);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const dismissAlignedKey = (key: string) => {
    setDismissedAlignedKeys((prev) => {
      const next = prev.includes(key) ? prev : [...prev, key];
      try {
        localStorage.setItem(`bloom_dismissed_aligned_${getTodayKey()}`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };
  const dismissAllAligned = (keys: string[]) => {
    setDismissedAlignedKeys((prev) => {
      const next = Array.from(new Set([...prev, ...keys]));
      try {
        localStorage.setItem(`bloom_dismissed_aligned_${getTodayKey()}`, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };
  const bannerTimerRef = useRef<number | null>(null);
  const [ringingAlarm, setRingingAlarm] = useState<{
    id: string;
    title: string;
    subtitle: string;
    page: PageId;
  } | null>(null);
  const snoozeTimerRef = useRef<number | null>(null);
  const syncTimerRef = useRef<number | null>(null);
  const skipNextCloudPushRef = useRef<boolean>(false);
  const firedRemindersRef = useRef<Set<string>>(new Set());
  const stateRef = useRef<AppState>(state);
  stateRef.current = state;

  const showNotificationBanner = (title: string, body: string, targetPage: PageId) => {
    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    setActiveBanner({ title, body, page: targetPage, time });
    if (bannerTimerRef.current) window.clearTimeout(bannerTimerRef.current);
    bannerTimerRef.current = window.setTimeout(() => {
      setActiveBanner(null);
    }, 6000);
  };

  // Looping attention-grabbing ringtone with a natural pause between rings until stopped
  useEffect(() => {
    if (!ringingAlarm) return;
    const tone = stateRef.current.settings.alarmTone ?? 'bloom-chime';
    playAlarmTone(tone);
    if ('vibrate' in navigator) {
      try {
        navigator.vibrate([400, 200, 400]);
      } catch {
        // ignore
      }
    }
    const id = window.setInterval(() => {
      playAlarmTone(stateRef.current.settings.alarmTone ?? 'bloom-chime');
      if ('vibrate' in navigator) {
        try {
          navigator.vibrate([350, 180, 350]);
        } catch {
          // ignore
        }
      }
    }, 4200);
    return () => window.clearInterval(id);
  }, [ringingAlarm]);

  // Initialize native Android OS alarm channels & listeners when running inside the APK
  useEffect(() => {
    initNativeAlarms(({ title, subtitle, isAlarm }) => {
      if (isAlarm) {
        setRingingAlarm({
          id: 'native-' + Date.now(),
          title,
          subtitle,
          page: 'calendar',
        });
      }
    });
  }, []);

  // Keep native Android exact alarms & pop-over reminders synced whenever Calendar, Habits, or Study alarms change
  useEffect(() => {
    syncNativeAlarms(state);
  }, [state.events, state.habits, state.study.alarms, state.settings.notificationsEnabled, state.settings.discreetNotifications]);

  // Listen for Stop / Snooze taps from OS heads-up alarm notification over other apps
  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    const handler = (event: MessageEvent) => {
      if (event.data?.type === 'BLOOM_ALARM_ACTION') {
        if (event.data.action === 'stop') {
          setRingingAlarm(null);
        } else if (event.data.action === 'snooze') {
          setRingingAlarm((cur) => {
            if (!cur) return null;
            if (snoozeTimerRef.current) window.clearTimeout(snoozeTimerRef.current);
            snoozeTimerRef.current = window.setTimeout(() => {
              setRingingAlarm(cur);
            }, 5 * 60 * 1000);
            return null;
          });
          triggerToast('Snoozed for 5 minutes ⏰');
        }
      }
    };
    navigator.serviceWorker.addEventListener('message', handler);
    return () => navigator.serviceWorker.removeEventListener('message', handler);
  }, []);

  const handleDismissAlarm = () => {
    setRingingAlarm(null);
  };

  const handleSnoozeAlarm = () => {
    if (!ringingAlarm) return;
    const saved = ringingAlarm;
    setRingingAlarm(null);
    triggerToast('Snoozed for 5 minutes ⏰');
    if (snoozeTimerRef.current) window.clearTimeout(snoozeTimerRef.current);
    snoozeTimerRef.current = window.setTimeout(() => {
      setRingingAlarm(saved);
    }, 5 * 60 * 1000);
  };

  // Live Reminder & Alarm Engine (checks every 20s for Calendar, Study Alarms & Habits)
  useEffect(() => {
    const playGentleChime = () => {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(587.33, ctx.currentTime); // soft D5 bell
        osc.frequency.exponentialRampToValueAtTime(880, ctx.currentTime + 0.18);
        gain.gain.setValueAtTime(0.08, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.55);
      } catch {
        // ignore audio block
      }
    };

    const fireReminder = (
      key: string,
      title: string,
      body: string,
      targetPage: PageId,
      isAlarm = false
    ) => {
      if (firedRemindersRef.current.has(key)) return;
      firedRemindersRef.current.add(key);

      const notifsOn = stateRef.current.settings.notificationsEnabled;

      if (!isAlarm && notifsOn) {
        playNotificationPing();
        showNotificationBanner(title, body, targetPage);
      }

      setState((prev) => ({
        ...prev,
        notifications: [
          {
            id: 'rem-' + Date.now() + Math.random().toString(36).slice(2, 5),
            title,
            body,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            read: false,
            page: targetPage,
          },
          ...prev.notifications.slice(0, 19),
        ],
      }));

      if ((notifsOn || isAlarm) && 'Notification' in window && Notification.permission === 'granted') {
        const discreet = Boolean(stateRef.current.settings.discreetNotifications);
        const osTitle = discreet ? 'BloomSpace Reminder 🌸' : title;
        const osBody = discreet ? 'Open BloomSpace to view your alert.' : body;
        const notifOptions = isAlarm
          ? ({
              body: osBody,
              icon: './icon-192.png',
              badge: './icon-192.png',
              tag: 'bloomspace-alarm',
              renotify: true,
              requireInteraction: true,
              vibrate: [400, 200, 400, 200, 600],
              actions: [
                { action: 'stop', title: 'Stop Alarm' },
                { action: 'snooze', title: 'Snooze 5m' },
              ],
            } as NotificationOptions)
          : ({
              body: osBody,
              icon: './icon-192.png',
              badge: './icon-192.png',
            } as NotificationOptions);

        if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
          navigator.serviceWorker.ready
            .then((reg) => reg.showNotification(osTitle, notifOptions))
            .catch(() => new Notification(osTitle, { body: osBody, icon: './icon-192.png' }));
        } else {
          new Notification(osTitle, { body: osBody, icon: './icon-192.png', requireInteraction: isAlarm });
        }
      }
    };

    const eventMatchesToday = (ev: CalendarEvent, today: string): boolean => {
      const rep = ev.repeat ?? (ev.type === 'birthday' ? 'yearly' : 'none');
      if (today < ev.date && rep !== 'yearly') return false;
      const effectiveEnd = ev.endDate || ev.repeatUntil;
      if (effectiveEnd && today > effectiveEnd) return false;
      if (ev.endDate && rep === 'none') return today >= ev.date && today <= ev.endDate;
      if (rep === 'none') return today === ev.date;
      const s = parseDateKey(ev.date);
      const c = parseDateKey(today);
      if (rep === 'daily') return true;
      if (rep === 'weekdays') return c.getDay() >= 1 && c.getDay() <= 5;
      if (rep === 'weekly') return c.getDay() === s.getDay();
      if (rep === 'monthly') return c.getDate() === s.getDate();
      if (rep === 'yearly') return c.getMonth() === s.getMonth() && c.getDate() === s.getDate();
      if (rep === 'custom') return (ev.repeatDays ?? []).includes(c.getDay());
      if (rep === 'interval') {
        const step = Math.max(1, ev.repeatIntervalDays ?? 2);
        const delta = diffDays(ev.date, today);
        return delta >= 0 && delta % step === 0;
      }
      return false;
    };

    const checkReminders = () => {
      const now = new Date();
      const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
      const today = getTodayKey();
      const cur = stateRef.current;

      // 1. Calendar Events, Alarms & Repeating Reminders
      for (const ev of cur.events) {
        if (!ev.completed && ev.startTime === hhmm && eventMatchesToday(ev, today)) {
          const evKey = `ev-${ev.id}-${today}-${hhmm}`;
          if (ev.alertType === 'alarm') {
            if (!firedRemindersRef.current.has(evKey)) {
              setRingingAlarm({
                id: evKey,
                title: ev.title,
                subtitle: ev.notes || `Calendar Alarm · ${hhmm}`,
                page: 'calendar',
              });
            }
          }
          fireReminder(
            evKey,
            `${ev.alertType === 'alarm' ? 'Alarm: ' : ''}${ev.title}`,
            ev.notes || `Scheduled for ${hhmm}`,
            'calendar',
            ev.alertType === 'alarm'
          );
        }
      }

      // 2. Study Space Alarms (always ring with attention-grabbing sound)
      for (const alm of cur.study.alarms ?? []) {
        if (alm.enabled && alm.time === hhmm) {
          const almKey = `salm-${alm.id}-${today}-${hhmm}`;
          if (!firedRemindersRef.current.has(almKey)) {
            setRingingAlarm({
              id: almKey,
              title: alm.label || 'Study Alarm',
              subtitle: `Study Alarm · ${hhmm}`,
              page: 'study',
            });
          }
          fireReminder(almKey, `Study Alarm: ${alm.label}`, `Set for ${hhmm}`, 'study', true);
        }
      }

      // 3. Morning / Opening Daily Digest for Today's Aligned Events (e.g., Bestie's Birthday)
      const digestKey = `bloom_daily_digest_${today}`;
      let alreadyDigested = false;
      try {
        alreadyDigested = localStorage.getItem(digestKey) === '1';
      } catch {
        // ignore
      }
      if (!alreadyDigested) {
        const todaysEvents = cur.events.filter((ev) => !ev.completed && eventMatchesToday(ev, today));
        if (todaysEvents.length > 0) {
          try {
            localStorage.setItem(digestKey, '1');
          } catch {
            // ignore
          }
          const summary = todaysEvents.map((e) => e.title).slice(0, 3).join(', ');
          fireReminder(
            `digest-${today}`,
            `Today's Reminders (${todaysEvents.length})`,
            summary + (todaysEvents.length > 3 ? ` +${todaysEvents.length - 3} more` : ''),
            'calendar'
          );
        }
      }

      // 4. Habit Reminders & Time Blocks
      for (const h of cur.habits) {
        if (h.archived || h.logs[today] === 'done') continue;
        if (!isHabitScheduledOnDate(h, today)) continue;
        const times = [
          ...(h.reminderTimes ?? []),
          ...(h.durationStart ? [h.durationStart] : []),
        ];
        if (times.includes(hhmm)) {
          fireReminder(
            `hab-${h.id}-${today}-${hhmm}`,
            `${h.icon} ${h.title}`,
            `Time for your habit (${hhmm})`,
            'habits'
          );
        }
      }
    };

    checkReminders();
    const id = window.setInterval(checkReminders, 20000);
    return () => window.clearInterval(id);
  }, []);

  const handleCompleteOnboarding = () => {
    setShowOnboarding(false);
    try {
      localStorage.setItem(ONBOARDING_KEY, 'true');
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // ignore storage quota errors
    }

    // Automatic debounced cloud sync whenever signed in
    if (!cloudUserId) return;
    if (skipNextCloudPushRef.current) {
      skipNextCloudPushRef.current = false;
      return;
    }
    if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    setCloudSyncStatus('syncing');
    syncTimerRef.current = window.setTimeout(async () => {
      const res = await saveCloudState(cloudUserId, state);
      setCloudSyncStatus(res.ok ? 'synced' : 'error');
    }, 1400);
  }, [state, cloudUserId]);

  // Restore Supabase Auth session & cloud data on app load + listen for PASSWORD_RECOVERY
  useEffect(() => {
    let mounted = true;

    const { data: authSub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === 'PASSWORD_RECOVERY') {
        setShowOnboarding(false);
        setShowResetPassword(true);
        if (session?.user) {
          setCloudUserId(session.user.id);
          setCloudEmail(session.user.email ?? null);
        }
      }
    });

    supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      const user = data.session?.user;
      if (user) {
        setCloudUserId(user.id);
        setCloudEmail(user.email ?? null);
        const restored = await loadCloudState(user.id);
        if (restored && mounted) {
          const customQuotes = (restored.quotes || []).filter((q) => q.isCustom);
          skipNextCloudPushRef.current = true;
          setState({
            ...restored,
            quotes: [...customQuotes, ...CURATED_QUOTES],
          });
          setCloudSyncStatus('synced');
        }
        syncUserToSupabase({
          name: (user.user_metadata?.name as string) || state.settings.profile.name || 'User',
          gender: (user.user_metadata?.gender as string) || state.settings.profile.gender,
          email: user.email,
          theme: state.settings.theme,
        });
      }
    });
    return () => {
      mounted = false;
      authSub.subscription.unsubscribe();
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, []);

  const handleSaveNewPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError(null);
    if (newPassword.length < 6) {
      setResetError('Password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError('Passwords do not match. Please re-enter.');
      return;
    }
    setResetBusy(true);
    const res = await updateCloudPassword(newPassword);
    setResetBusy(false);
    if (!res.ok) {
      setResetError(res.message);
      return;
    }
    setNewPassword('');
    setConfirmPassword('');
    setShowResetPassword(false);
    handleCompleteOnboarding();
    try {
      window.history.replaceState(null, '', window.location.pathname);
    } catch {
      // ignore
    }
    triggerToast(res.message);
  };

  const handleManualCloudSync = async () => {
    if (!cloudUserId) {
      setShowOnboarding(true);
      return;
    }
    setCloudSyncStatus('syncing');
    const res = await saveCloudState(cloudUserId, state);
    setCloudSyncStatus(res.ok ? 'synced' : 'error');
    triggerToast(
      res.ok ? 'All data synced to cloud ☁️' : `Sync error: ${res.error || 'Check Supabase table'}`
    );
  };

  const handleSignOut = async () => {
    await signOutCloud();
    setCloudUserId(null);
    setCloudEmail(null);
    setCloudSyncStatus('idle');
    setShowOnboarding(true);
    triggerToast('Signed out cleanly');
  };

  const handleDeleteCloudData = async () => {
    if (!cloudUserId) return;
    const res = await deleteCloudUserData(cloudUserId);
    if (res.ok) {
      setCloudUserId(null);
      setCloudEmail(null);
      setCloudSyncStatus('idle');
    }
    triggerToast(res.message);
  };

  const handleUpdateWater = (dateKey: string, delta: number) => {
    setState((prev) => {
      const cur = prev.waterIntake?.[dateKey] ?? 0;
      const next = Math.max(0, Math.min(20, cur + delta));
      return {
        ...prev,
        waterIntake: { ...(prev.waterIntake ?? {}), [dateKey]: next },
      };
    });
  };

  const triggerToast = (msg: string) => {
    setToast(msg);
    window.clearTimeout((window as unknown as { __bloomToast?: number }).__bloomToast);
    (window as unknown as { __bloomToast?: number }).__bloomToast = window.setTimeout(() => {
      setToast(null);
    }, 2600);
  };

  const unreadCount = state.notifications.filter((n) => !n.read).length;

  const updateSettings = (patch: Partial<AppSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  };

  const toggleDarkMode = () => {
    updateSettings({ darkMode: !state.settings.darkMode });
  };

  // Quote handlers
  const handleLikeQuote = (id: string) => {
    setState((prev) => ({
      ...prev,
      likedQuoteIds: prev.likedQuoteIds.includes(id) ? prev.likedQuoteIds : [...prev.likedQuoteIds, id],
    }));
  };

  const handleToggleLikeQuote = (id: string) => {
    setState((prev) => ({
      ...prev,
      likedQuoteIds: prev.likedQuoteIds.includes(id)
        ? prev.likedQuoteIds.filter((q) => q !== id)
        : [...prev.likedQuoteIds, id],
    }));
  };

  const handleDislikeQuote = (id: string) => {
    setState((prev) => ({
      ...prev,
      dislikedQuoteIds: prev.dislikedQuoteIds.includes(id)
        ? prev.dislikedQuoteIds
        : [...prev.dislikedQuoteIds, id],
    }));
  };

  const handleToggleSaveQuote = (id: string) => {
    setState((prev) => ({
      ...prev,
      savedQuoteIds: prev.savedQuoteIds.includes(id)
        ? prev.savedQuoteIds.filter((q) => q !== id)
        : [...prev.savedQuoteIds, id],
    }));
  };

  const handleAddQuote = (quote: QuoteItem) => {
    setState((prev) => ({ ...prev, quotes: [quote, ...prev.quotes] }));
  };

  const handleToggleCategory = (cat: string) => {
    setState((prev) => {
      const exists = prev.settings.followedCategories.includes(cat);
      const next = exists
        ? prev.settings.followedCategories.filter((c) => c !== cat)
        : [...prev.settings.followedCategories, cat];
      if (next.length === 0) return prev;
      return {
        ...prev,
        settings: { ...prev.settings, followedCategories: next },
      };
    });
  };

  const handleAddCustomCategory = (cat: string) => {
    setState((prev) => {
      const custom = prev.settings.customCategories ?? [];
      const followed = prev.settings.followedCategories;
      return {
        ...prev,
        settings: {
          ...prev.settings,
          customCategories: custom.includes(cat) ? custom : [...custom, cat],
          followedCategories: followed.includes(cat) ? followed : [...followed, cat],
        },
      };
    });
  };

  const handleRemoveCustomCategory = (cat: string) => {
    setState((prev) => {
      const nextFollowed = prev.settings.followedCategories.filter((c) => c !== cat);
      return {
        ...prev,
        settings: {
          ...prev.settings,
          customCategories: (prev.settings.customCategories ?? []).filter((c) => c !== cat),
          followedCategories: nextFollowed.length ? nextFollowed : ['Study'],
        },
      };
    });
  };

  // Calendar handlers
  const handleAddEvent = (ev: CalendarEvent) => {
    setState((prev) => ({ ...prev, events: [ev, ...prev.events] }));
  };

  const handleUpdateEvent = (updated: CalendarEvent) => {
    setState((prev) => ({
      ...prev,
      events: prev.events.map((e) => (e.id === updated.id ? updated : e)),
    }));
  };

  const handleToggleEventDone = (id: string) => {
    setState((prev) => ({
      ...prev,
      events: prev.events.map((e) => (e.id === id ? { ...e, completed: !e.completed } : e)),
    }));
  };

  const handleDeleteEvent = (id: string) => {
    setState((prev) => ({
      ...prev,
      events: prev.events.filter((e) => e.id !== id),
    }));
  };

  // Habit handlers
  const handleSetHabitStatus = (
    habitId: string,
    dateKey: string,
    status: HabitStatus | undefined
  ) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => {
        if (h.id !== habitId) return h;
        const nextLogs = { ...h.logs };
        if (!status) delete nextLogs[dateKey];
        else nextLogs[dateKey] = status;
        return { ...h, logs: nextLogs };
      }),
    }));
  };

  const handleAddHabit = (habit: Habit) => {
    setState((prev) => ({ ...prev, habits: [...prev.habits, habit] }));
  };

  const handleDeleteHabit = (habitId: string) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.filter((h) => h.id !== habitId),
    }));
  };

  const handleUpdateHabit = (habitId: string, patch: Partial<Habit>) => {
    setState((prev) => ({
      ...prev,
      habits: prev.habits.map((h) => (h.id === habitId ? { ...h, ...patch } : h)),
    }));
  };

  // Study handlers
  const handleLogStudySession = (session: StudySession) => {
    const today = getTodayKey();
    setState((prev) => {
      const alreadyToday = prev.study.lastStudiedDate === today;
      const nextStreak = alreadyToday ? prev.study.dailyStreak : prev.study.dailyStreak + 1;
      return {
        ...prev,
        study: {
          ...prev.study,
          dailyStreak: nextStreak,
          bestStreak: Math.max(prev.study.bestStreak, nextStreak),
          totalMinutes: prev.study.totalMinutes + session.minutes,
          lastStudiedDate: today,
          sessions: [session, ...prev.study.sessions],
        },
      };
    });
  };

  const handleUseStreakFreeze = () => {
    setState((prev) => ({
      ...prev,
      study: {
        ...prev.study,
        streakFreezesLeft: Math.max(0, prev.study.streakFreezesLeft - 1),
        lastStudiedDate: getTodayKey(),
      },
    }));
  };

  const handleAddStudySubject = (subject: string) => {
    const clean = subject.trim();
    if (!clean) return;
    setState((prev) => {
      const existing = prev.study.customSubjects ?? [];
      if (existing.includes(clean)) return prev;
      return {
        ...prev,
        study: {
          ...prev.study,
          customSubjects: [...existing, clean],
        },
      };
    });
  };

  const handleRemoveStudySubject = (subject: string) => {
    setState((prev) => ({
      ...prev,
      study: {
        ...prev.study,
        customSubjects: (prev.study.customSubjects ?? []).filter((s) => s !== subject),
      },
    }));
  };

  const handleAddStudyAlarm = (alarm: StudyAlarm) => {
    setState((prev) => ({
      ...prev,
      study: {
        ...prev.study,
        alarms: [...(prev.study.alarms ?? []), alarm],
      },
    }));
  };

  const handleToggleStudyAlarm = (id: string) => {
    setState((prev) => ({
      ...prev,
      study: {
        ...prev.study,
        alarms: (prev.study.alarms ?? []).map((a) =>
          a.id === id ? { ...a, enabled: !a.enabled } : a
        ),
      },
    }));
  };

  const handleDeleteStudyAlarm = (id: string) => {
    setState((prev) => ({
      ...prev,
      study: {
        ...prev.study,
        alarms: (prev.study.alarms ?? []).filter((a) => a.id !== id),
      },
    }));
  };

  // Period handlers
  const handleLogPeriodStart = (dateKey: string, endDateKey?: string) => {
    setState((prev) => {
      const exists = prev.period.cycles.some((c) => c.startDate === dateKey);
      if (exists) return prev;
      const computedEnd =
        endDateKey && endDateKey >= dateKey
          ? endDateKey
          : addDays(dateKey, prev.period.averagePeriodLength - 1);
      const newCycle = {
        id: 'cyc-' + Date.now(),
        startDate: dateKey,
        endDate: computedEnd,
      };
      return {
        ...prev,
        period: {
          ...prev.period,
          cycles: [...prev.period.cycles, newCycle].sort((a, b) =>
            a.startDate > b.startDate ? 1 : -1
          ),
        },
      };
    });
  };

  const handleDeletePeriodCycle = (cycleId: string) => {
    setState((prev) => ({
      ...prev,
      period: {
        ...prev.period,
        cycles: prev.period.cycles.filter((c) => c.id !== cycleId),
      },
    }));
  };

  const handleSavePeriodLog = (log: PeriodDailyLog) => {
    setState((prev) => ({
      ...prev,
      period: {
        ...prev.period,
        dailyLogs: {
          ...prev.period.dailyLogs,
          [log.date]: log,
        },
      },
    }));
  };

  const handleUpdatePeriodPin = (enabled: boolean, pinCode: string) => {
    setState((prev) => ({
      ...prev,
      period: { ...prev.period, pinEnabled: enabled, pinCode },
    }));
  };

  const markAllNotifsRead = () => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  };

  const markNotifRead = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }));
  };

  const dismissNotif = (id: string) => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.filter((n) => n.id !== id),
    }));
  };

  const clearAllNotifs = () => {
    setState((prev) => ({ ...prev, notifications: [] }));
    triggerToast('Notifications cleared ✨');
  };

  return (
    <div
      className="app-outer"
      data-theme={state.settings.theme}
      data-dark={String(state.settings.darkMode)}
      data-font={state.settings.font}
    >
      <div className="phone-shell">
        {/* Top Bar matching mockups */}
        <header className="top-bar">
          <div className="top-bar-left">
            <button className="icon-btn" aria-label="Menu" onClick={() => setShowDrawer(true)}>
              <Menu size={22} />
            </button>
            {PAGE_TITLES[page] && (
              <span className="top-bar-title">
                {page === 'period' && state.settings.profile.gender === 'male'
                  ? 'Wellness & Vitality'
                  : PAGE_TITLES[page]}
              </span>
            )}
          </div>

          <div className="top-bar-right">
            <button
              className="icon-btn"
              aria-label="Notifications"
              onClick={() => setShowNotifs(true)}
            >
              <Bell size={20} />
              {unreadCount > 0 && <span className="notif-dot" />}
            </button>

            <button
              aria-label="Toggle dark mode"
              className={`mode-toggle ${state.settings.darkMode ? 'dark' : ''}`}
              onClick={toggleDarkMode}
            >
              <span className="mode-toggle-thumb">
                {state.settings.darkMode ? <Sun size={11} /> : <Moon size={11} />}
              </span>
            </button>
          </div>
        </header>

        {/* Offline Status Banner */}
        {isOffline && (
          <div
            role="status"
            style={{
              background: '#f59e0b',
              color: '#111827',
              fontSize: '0.72rem',
              fontWeight: 700,
              textAlign: 'center',
              padding: '5px 10px',
              flexShrink: 0,
            }}
          >
            Offline Mode — changes saved locally &amp; will sync when back online
          </div>
        )}

        {/* Main Page Area */}
        <main className="page-content" ref={mainRef}>
          {page === 'quotes' && (
            <QuotesPage
              state={state}
              onLike={handleLikeQuote}
              onToggleLike={handleToggleLikeQuote}
              onDislike={handleDislikeQuote}
              onToggleSave={handleToggleSaveQuote}
              onAddQuote={handleAddQuote}
              onToggleCategory={handleToggleCategory}
              onAddCustomCategory={handleAddCustomCategory}
              onRemoveCustomCategory={handleRemoveCustomCategory}
              onUpdateWater={handleUpdateWater}
              onToggleCycleOnDashboard={() =>
                updateSettings({ showCycleOnDashboard: !state.settings.showCycleOnDashboard })
              }
              onNavigate={setPage}
              onToast={triggerToast}
            />
          )}
          {page === 'calendar' && (
            <CalendarPage
              state={state}
              onAddEvent={handleAddEvent}
              onUpdateEvent={handleUpdateEvent}
              onToggleEventDone={handleToggleEventDone}
              onDeleteEvent={handleDeleteEvent}
              onUpdateCalendarTypes={(calendarTypes) => updateSettings({ calendarTypes })}
              onToast={triggerToast}
            />
          )}
          {page === 'habits' && (
            <HabitsPage
              state={state}
              onSetHabitStatus={handleSetHabitStatus}
              onAddHabit={handleAddHabit}
              onUpdateHabit={handleUpdateHabit}
              onDeleteHabit={handleDeleteHabit}
              onUpdateHabitCategories={(habitCategories) => updateSettings({ habitCategories })}
              onToast={triggerToast}
            />
          )}
          {page === 'study' && (
            <StudyRoomPage
              state={state}
              onLogSession={handleLogStudySession}
              onUseStreakFreeze={handleUseStreakFreeze}
              onAddSubject={handleAddStudySubject}
              onRemoveSubject={handleRemoveStudySubject}
              onAddAlarm={handleAddStudyAlarm}
              onToggleAlarm={handleToggleStudyAlarm}
              onDeleteAlarm={handleDeleteStudyAlarm}
              onToast={triggerToast}
            />
          )}
          {page === 'period' &&
            (state.settings.profile.gender === 'male' ? (
              <MensWellnessPage
                state={state}
                onSaveDailyLog={handleSavePeriodLog}
                onUpdateWater={handleUpdateWater}
                onUpdateJournalTags={(journalTags) => updateSettings({ journalTags })}
                onToast={triggerToast}
              />
            ) : (
              <PeriodTrackerPage
                state={state}
                onLogPeriodStart={handleLogPeriodStart}
                onDeleteCycle={handleDeletePeriodCycle}
                onSaveDailyLog={handleSavePeriodLog}
                onUpdateJournalTags={(journalTags) => updateSettings({ journalTags })}
                onToast={triggerToast}
              />
            ))}
          {page === 'settings' && (
            <SettingsPage
              state={state}
              cloudEmail={cloudEmail}
              cloudSyncStatus={cloudSyncStatus}
              onManualCloudSync={handleManualCloudSync}
              onSignOutCloud={handleSignOut}
              onDeleteCloudData={handleDeleteCloudData}
              onOpenCloudAuth={() => setShowOnboarding(true)}
              onTriggerTestNotif={() => {
                playNotificationPing();
                showNotificationBanner(
                  "Bestie's Birthday 🎂",
                  'Sample reminder popup — tap to open Calendar',
                  'calendar'
                );
                if ('Notification' in window && Notification.permission === 'granted') {
                  new Notification("BloomSpace · Bestie's Birthday 🎂", {
                    body: 'Your notifications are working!',
                  });
                }
              }}
              onTriggerTestAlarm={() => {
                setRingingAlarm({
                  id: 'test-alarm',
                  title: 'Weekly GMeet Call',
                  subtitle: 'Calendar Alarm · Sample Preview',
                  page: 'calendar',
                });
              }}
              onUpdateSettings={updateSettings}
              onUpdatePeriodPin={handleUpdatePeriodPin}
              onReplaceState={setState}
              onResetDemo={() => setState(createInitialState())}
              onToast={triggerToast}
            />
          )}
        </main>

        {/* Bottom Navigation Bar (6 tabs: Cycle for Female/Other, Wellness for Male) */}
        <nav
          className="bottom-nav"
          aria-label="Primary Navigation"
          style={{ gridTemplateColumns: 'repeat(6, 1fr)' }}
        >
          <button className={`nav-item ${page === 'quotes' ? 'active' : ''}`} onClick={() => setPage('quotes')}>
            <HomeNavIcon />
            <span>Bloom</span>
          </button>
          <button className={`nav-item ${page === 'calendar' ? 'active' : ''}`} onClick={() => setPage('calendar')}>
            <CalendarNavIcon />
            <span>Calendar</span>
          </button>
          <button className={`nav-item ${page === 'habits' ? 'active' : ''}`} onClick={() => setPage('habits')}>
            <HabitNavIcon />
            <span>Habits</span>
          </button>
          <button className={`nav-item ${page === 'study' ? 'active' : ''}`} onClick={() => setPage('study')}>
            <StudyBookNavIcon />
            <span>Study</span>
          </button>
          <button className={`nav-item ${page === 'period' ? 'active' : ''}`} onClick={() => setPage('period')}>
            {state.settings.profile.gender === 'male' ? (
              <>
                <WellnessPulseNavIcon />
                <span>Wellness</span>
              </>
            ) : (
              <>
                <PeriodFeatherNavIcon />
                <span>Cycle</span>
              </>
            )}
          </button>
          <button className={`nav-item ${page === 'settings' ? 'active' : ''}`} onClick={() => setPage('settings')}>
            <SettingsNavIcon />
            <span>Settings</span>
          </button>
        </nav>

        {/* Side Menu Drawer */}
        {showDrawer && (
          <div className="drawer-backdrop" onClick={() => setShowDrawer(false)}>
            <div className="drawer-panel" onClick={(e) => e.stopPropagation()}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 800 }}>
                  BloomSpace
                </span>
                <button className="icon-btn" onClick={() => setShowDrawer(false)}>
                  <X size={20} />
                </button>
              </div>

              <div className="card" style={{ padding: 12, background: 'var(--bg-surface-soft)' }}>
                <div style={{ fontSize: '1.5rem' }}>{state.settings.profile.avatarEmoji}</div>
                <div style={{ fontWeight: 700, marginTop: 4 }}>{state.settings.profile.name}</div>
                <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                  {state.settings.profile.tagline}
                </div>
              </div>

              {(
                [
                  ['quotes', '✨ Bloom Quotes'],
                  ['calendar', '📅 Smart Calendar'],
                  ['habits', '✅ Habit Tracker'],
                  ['study', '📖 Study Rooms'],
                  [
                    'period',
                    state.settings.profile.gender === 'male'
                      ? '⚡ Wellness & Vitality'
                      : '🪶 Period & Wellness',
                  ],
                  ['settings', '⚙️ Settings & GitHub Sync'],
                ] as [PageId, string][]
              ).map(([id, label]) => (
                <button
                  key={id}
                  className="btn-soft"
                  style={{
                    justifyContent: 'flex-start',
                    background: page === id ? 'var(--accent-soft)' : 'transparent',
                    border: 'none',
                  }}
                  onClick={() => {
                    setPage(id);
                    setShowDrawer(false);
                  }}
                >
                  {label}
                </button>
              ))}
              <button
                className="btn-soft"
                style={{
                  justifyContent: 'flex-start',
                  marginTop: 'auto',
                  border: '1px dashed var(--border-subtle)',
                }}
                onClick={() => {
                  setShowDrawer(false);
                  setShowOnboarding(true);
                }}
              >
                ✨ Replay App Guide
              </button>
            </div>
          </div>
        )}

        {/* Notifications Sheet (Today's Aligned Tasks + Recent Alerts) */}
        {showNotifs && (() => {
          const today = getTodayKey();
          const todayDateObj = parseDateKey(today);
          const alignedEvents = state.events.filter((ev) => {
            if (ev.completed) return false;
            const rep = ev.repeat ?? (ev.type === 'birthday' ? 'yearly' : 'none');
            if (today < ev.date && rep !== 'yearly') return false;
            const effEnd = ev.endDate || ev.repeatUntil;
            if (effEnd && today > effEnd) return false;
            if (ev.endDate && rep === 'none') return today >= ev.date && today <= ev.endDate;
            if (rep === 'none') return today === ev.date;
            const s = parseDateKey(ev.date);
            if (rep === 'daily') return true;
            if (rep === 'weekdays') return todayDateObj.getDay() >= 1 && todayDateObj.getDay() <= 5;
            if (rep === 'weekly') return todayDateObj.getDay() === s.getDay();
            if (rep === 'monthly') return todayDateObj.getDate() === s.getDate();
            if (rep === 'yearly') return todayDateObj.getMonth() === s.getMonth() && todayDateObj.getDate() === s.getDate();
            if (rep === 'custom') return (ev.repeatDays ?? []).includes(todayDateObj.getDay());
            if (rep === 'interval') {
              const step = Math.max(1, ev.repeatIntervalDays ?? 2);
              const delta = diffDays(ev.date, today);
              return delta >= 0 && delta % step === 0;
            }
            return false;
          });
          const pendingTodayHabits = state.habits.filter(
            (h) => !h.archived && isHabitScheduledOnDate(h, today) && h.logs[today] !== 'done'
          );

          const visibleAlignedEvents = alignedEvents.filter(
            (ev) => !dismissedAlignedKeys.includes(`ev-${ev.id}`)
          );
          const showHabitsAligned =
            pendingTodayHabits.length > 0 && !dismissedAlignedKeys.includes('habits-today');
          const allVisibleAlignedKeys = [
            ...visibleAlignedEvents.map((ev) => `ev-${ev.id}`),
            ...(showHabitsAligned ? ['habits-today'] : []),
          ];

          return (
            <div className="sheet-backdrop" onClick={() => setShowNotifs(false)}>
              <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
                <div className="sheet-header">
                  <h3>Notifications & Today's Tasks</h3>
                  <button className="icon-btn" onClick={() => setShowNotifs(false)}>
                    <X size={20} />
                  </button>
                </div>

                {/* Today's Aligned Tasks & Reminders */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, marginBottom: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--accent-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Today's Aligned Tasks & Reminders
                    </span>
                    {allVisibleAlignedKeys.length > 0 && (
                      <button
                        type="button"
                        onClick={() => dismissAllAligned(allVisibleAlignedKeys)}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: '#e11d48',
                          fontSize: '0.71rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                          padding: 0,
                          fontFamily: 'inherit',
                        }}
                      >
                        Clear
                      </button>
                    )}
                  </div>
                  {visibleAlignedEvents.length === 0 && !showHabitsAligned ? (
                    <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', padding: '6px 2px' }}>
                      You're all caught up for today 🌸
                    </div>
                  ) : (
                    <>
                      {visibleAlignedEvents.map((ev) => (
                        <div
                          key={ev.id}
                          onClick={() => {
                            setPage('calendar');
                            setShowNotifs(false);
                          }}
                          style={{
                            textAlign: 'left',
                            background: 'var(--bg-surface-soft)',
                            border: '1px solid var(--border-subtle)',
                            borderLeft: `3.5px solid ${ev.color}`,
                            borderRadius: 14,
                            padding: '10px 10px 10px 12px',
                            cursor: 'pointer',
                            color: 'var(--text-primary)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <div style={{ fontWeight: 700, fontSize: '0.83rem', flex: 1, minWidth: 0 }}>
                            {ev.alertType === 'alarm' ? '⏰ ' : '🔔 '}
                            {ev.title}
                          </div>
                          <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', fontWeight: 600, flexShrink: 0 }}>
                            {ev.startTime || 'All day'}
                          </span>
                          <button
                            type="button"
                            aria-label={`Clear ${ev.title}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              dismissAlignedKey(`ev-${ev.id}`);
                            }}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: 'var(--text-muted)',
                              padding: 2,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              flexShrink: 0,
                            }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      ))}
                      {showHabitsAligned && (
                        <div
                          onClick={() => {
                            setPage('habits');
                            setShowNotifs(false);
                          }}
                          style={{
                            textAlign: 'left',
                            background: 'var(--bg-surface-soft)',
                            border: '1px solid var(--border-subtle)',
                            borderRadius: 14,
                            padding: '10px 10px 10px 12px',
                            cursor: 'pointer',
                            color: 'var(--text-primary)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 8,
                          }}
                        >
                          <span style={{ fontWeight: 700, fontSize: '0.82rem', flex: 1 }}>
                            ✅ {pendingTodayHabits.length} habit{pendingTodayHabits.length > 1 ? 's' : ''} left today
                          </span>
                          <span style={{ fontSize: '0.7rem', color: 'var(--accent-primary)', fontWeight: 700 }}>
                            Open →
                          </span>
                          <button
                            type="button"
                            aria-label="Clear habits reminder"
                            onClick={(e) => {
                              e.stopPropagation();
                              dismissAlignedKey('habits-today');
                            }}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: 'var(--text-muted)',
                              padding: 2,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                            }}
                          >
                            <X size={14} />
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>

                {/* New & Earlier Notifications with Mark Read & Clear Controls */}
                {(() => {
                  const newNotifs = state.notifications.filter((n) => !n.read);
                  const oldNotifs = state.notifications.filter((n) => n.read);
                  const renderNotifRow = (n: (typeof state.notifications)[number], isNew: boolean) => (
                    <div
                      key={n.id}
                      onClick={() => {
                        markNotifRead(n.id);
                        setPage(n.page);
                        setShowNotifs(false);
                      }}
                      style={{
                        display: 'flex',
                        alignItems: 'flex-start',
                        justifyContent: 'space-between',
                        gap: 8,
                        background: isNew ? 'var(--accent-soft)' : 'var(--bg-surface-soft)',
                        border: isNew
                          ? '1.5px solid var(--accent-primary)'
                          : '1px solid var(--border-subtle)',
                        borderRadius: 16,
                        padding: '11px 12px',
                        cursor: 'pointer',
                        opacity: isNew ? 1 : 0.78,
                      }}
                    >
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <span style={{ fontWeight: 700, fontSize: '0.82rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            {isNew && (
                              <span
                                style={{
                                  width: 7,
                                  height: 7,
                                  borderRadius: '50%',
                                  background: 'var(--accent-primary)',
                                  flexShrink: 0,
                                }}
                              />
                            )}
                            {n.title}
                          </span>
                          <span style={{ fontSize: '0.67rem', color: 'var(--text-muted)', flexShrink: 0 }}>
                            {n.time}
                          </span>
                        </div>
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                          {n.body}
                        </div>
                      </div>
                      <button
                        type="button"
                        aria-label="Clear notification"
                        onClick={(e) => {
                          e.stopPropagation();
                          dismissNotif(n.id);
                        }}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          color: 'var(--text-muted)',
                          padding: 2,
                          cursor: 'pointer',
                          flexShrink: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                        }}
                      >
                        <X size={14} />
                      </button>
                    </div>
                  );

                  return (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                      {state.notifications.length > 0 && (
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                          <span style={{ fontSize: '0.72rem', fontWeight: 800, color: 'var(--text-secondary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            Alerts ({state.notifications.length})
                          </span>
                          <div style={{ display: 'flex', gap: 10 }}>
                            {newNotifs.length > 0 && (
                              <button
                                type="button"
                                onClick={markAllNotifsRead}
                                style={{
                                  border: 'none',
                                  background: 'transparent',
                                  color: 'var(--accent-primary)',
                                  fontSize: '0.72rem',
                                  fontWeight: 700,
                                  cursor: 'pointer',
                                  padding: 0,
                                  fontFamily: 'inherit',
                                }}
                              >
                                Mark all read
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={clearAllNotifs}
                              style={{
                                border: 'none',
                                background: 'transparent',
                                color: '#e11d48',
                                fontSize: '0.72rem',
                                fontWeight: 700,
                                cursor: 'pointer',
                                padding: 0,
                                fontFamily: 'inherit',
                              }}
                            >
                              Clear all
                            </button>
                          </div>
                        </div>
                      )}

                      {newNotifs.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                          <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--accent-primary)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            New · {newNotifs.length}
                          </div>
                          {newNotifs.map((n) => renderNotifRow(n, true))}
                        </div>
                      )}

                      {oldNotifs.length > 0 && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                          <div style={{ fontSize: '0.68rem', fontWeight: 800, color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                            Earlier · {oldNotifs.length}
                          </div>
                          {oldNotifs.map((n) => renderNotifRow(n, false))}
                        </div>
                      )}

                      {state.notifications.length === 0 && (
                        <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', textAlign: 'center', padding: '10px 0' }}>
                          No alerts right now ✨
                        </div>
                      )}
                    </div>
                  );
                })()}

                <button
                  className="btn-soft"
                  style={{
                    justifyContent: 'flex-start',
                    marginTop: 12,
                    border: '1px dashed var(--border-subtle)',
                  }}
                  onClick={() => {
                    setShowNotifs(false);
                    setShowOnboarding(true);
                  }}
                >
                  ✨ Replay App Guide
                </button>
              </div>
            </div>
          );
        })()}

        {/* Realistic Slide-Down Phone Notification Banner */}
        {activeBanner && (
          <div
            onClick={() => {
              setPage(activeBanner.page);
              setActiveBanner(null);
            }}
            style={{
              position: 'absolute',
              top: 12,
              left: 12,
              right: 12,
              zIndex: 97,
              background: 'rgba(24, 30, 44, 0.94)',
              backdropFilter: 'blur(14px)',
              color: '#ffffff',
              borderRadius: 20,
              padding: '12px 14px',
              boxShadow: '0 14px 36px rgba(0, 0, 0, 0.35)',
              border: '1px solid rgba(255, 255, 255, 0.14)',
              display: 'flex',
              alignItems: 'flex-start',
              gap: 11,
              cursor: 'pointer',
              animation: 'fadeIn 0.22s ease',
            }}
          >
            <img
              src="./icon-192.png"
              alt="BloomSpace"
              style={{ width: 34, height: 34, borderRadius: 10, flexShrink: 0 }}
            />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.66rem', color: 'rgba(255,255,255,0.68)', fontWeight: 700, letterSpacing: '0.04em' }}>
                <span>BLOOMSPACE · REMINDER</span>
                <span>{activeBanner.time}</span>
              </div>
              <div style={{ fontWeight: 800, fontSize: '0.86rem', marginTop: 2 }}>{activeBanner.title}</div>
              <div style={{ fontSize: '0.75rem', color: 'rgba(255,255,255,0.82)', marginTop: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {activeBanner.body}
              </div>
            </div>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                setActiveBanner(null);
              }}
              style={{
                border: 'none',
                background: 'rgba(255,255,255,0.12)',
                color: '#fff',
                width: 24,
                height: 24,
                borderRadius: '50%',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                flexShrink: 0,
              }}
            >
              <X size={13} />
            </button>
          </div>
        )}

        {/* Realistic Phone-Style Ringing Alarm Overlay */}
        {ringingAlarm && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 99,
              background: 'linear-gradient(170deg, rgba(15, 23, 42, 0.94) 0%, rgba(45, 22, 48, 0.95) 100%)',
              backdropFilter: 'blur(12px)',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '54px 24px 36px',
              color: '#ffffff',
              textAlign: 'center',
            }}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
              <span
                style={{
                  fontSize: '0.7rem',
                  fontWeight: 800,
                  letterSpacing: '0.14em',
                  textTransform: 'uppercase',
                  color: '#f9a8d4',
                  background: 'rgba(244, 114, 182, 0.16)',
                  padding: '5px 12px',
                  borderRadius: 999,
                }}
              >
                ⏰ BloomSpace Alarm
              </span>
              <div style={{ fontSize: '3.2rem', fontWeight: 800, letterSpacing: '0.02em', fontVariantNumeric: 'tabular-nums', marginTop: 6 }}>
                {new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </div>
              <div style={{ fontSize: '0.76rem', color: 'rgba(255,255,255,0.68)' }}>
                Tone: {ALARM_TONES.find((t) => t.id === (state.settings.alarmTone ?? 'bloom-chime'))?.name}
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 }}>
              <div
                style={{
                  width: 96,
                  height: 96,
                  borderRadius: '50%',
                  background: 'rgba(232, 127, 165, 0.22)',
                  boxShadow: '0 0 0 14px rgba(232, 127, 165, 0.10), 0 0 0 28px rgba(232, 127, 165, 0.05)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#f9a8d4',
                }}
              >
                <AlarmClock size={42} />
              </div>
              <div>
                <h2 style={{ margin: 0, fontSize: '1.45rem', fontWeight: 800, color: '#ffffff' }}>
                  {ringingAlarm.title}
                </h2>
                <p style={{ margin: '6px 0 0', fontSize: '0.84rem', color: 'rgba(255,255,255,0.76)' }}>
                  {ringingAlarm.subtitle}
                </p>
              </div>
            </div>

            <div style={{ width: '100%', maxWidth: 300, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                className="btn-primary"
                onClick={handleDismissAlarm}
                style={{
                  padding: '14px 18px',
                  borderRadius: 999,
                  fontSize: '0.95rem',
                  fontWeight: 800,
                  boxShadow: '0 10px 28px rgba(232, 127, 165, 0.45)',
                }}
              >
                Stop Alarm
              </button>
              <button
                className="btn-soft"
                onClick={handleSnoozeAlarm}
                style={{
                  padding: '12px 18px',
                  borderRadius: 999,
                  background: 'rgba(255,255,255,0.12)',
                  color: '#ffffff',
                  border: '1px solid rgba(255,255,255,0.2)',
                  fontSize: '0.86rem',
                }}
              >
                Snooze 5 minutes
              </button>
            </div>
          </div>
        )}

        {/* First-Time Cloud Account Setup & Onboarding Walkthrough */}
        {showOnboarding && (
          <OnboardingModal
            initialName={state.settings.profile.name}
            initialGender={state.settings.profile.gender}
            initialEmail={state.settings.profile.email}
            onSaveProfile={(info) => {
              const nextState: AppState = {
                ...state,
                settings: {
                  ...state.settings,
                  profile: {
                    ...state.settings.profile,
                    name: info.name,
                    gender: info.gender,
                    email: info.email,
                  },
                },
              };
              setState(nextState);
              if (info.cloudUserId) {
                setCloudUserId(info.cloudUserId);
                setCloudEmail(info.email ?? null);
                saveCloudState(info.cloudUserId, nextState).then((res) => {
                  setCloudSyncStatus(res.ok ? 'synced' : 'error');
                });
              }
              syncUserToSupabase({
                name: info.name,
                gender: info.gender,
                email: info.email,
                theme: state.settings.theme,
              });
            }}
            onRestoreCloudState={(restored, uid, email) => {
              const customQuotes = (restored.quotes || []).filter((q) => q.isCustom);
              skipNextCloudPushRef.current = true;
              setCloudUserId(uid);
              setCloudEmail(email ?? restored.settings?.profile?.email ?? null);
              setCloudSyncStatus('synced');
              setState({
                ...restored,
                quotes: [...customQuotes, ...CURATED_QUOTES],
              });
              syncUserToSupabase({
                name: restored.settings?.profile?.name || 'User',
                gender: restored.settings?.profile?.gender,
                email: email ?? restored.settings?.profile?.email,
                theme: restored.settings?.theme,
              });
              triggerToast('Welcome back! Cloud data restored ☁️');
            }}
            onComplete={handleCompleteOnboarding}
          />
        )}

        {/* Set New Password Modal (after clicking email reset link) */}
        {showResetPassword && (
          <div
            style={{
              position: 'absolute',
              inset: 0,
              zIndex: 98,
              background: 'rgba(12, 18, 28, 0.68)',
              backdropFilter: 'blur(6px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: 16,
            }}
          >
            <form
              onSubmit={handleSaveNewPassword}
              className="card"
              style={{
                width: '100%',
                maxWidth: 350,
                borderRadius: 26,
                padding: '22px 18px 18px',
                display: 'flex',
                flexDirection: 'column',
                gap: 11,
                boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
              }}
            >
              <div style={{ textAlign: 'center' }}>
                <div
                  style={{
                    width: 48,
                    height: 48,
                    borderRadius: 15,
                    margin: '0 auto 8px',
                    background: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <KeyRound size={22} />
                </div>
                <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800 }}>
                  Set New Password 🔑
                </h2>
                <p style={{ margin: '4px 0 0', fontSize: '0.74rem', color: 'var(--text-secondary)' }}>
                  Choose a fresh password for your BloomSpace account.
                </p>
              </div>

              <div>
                <label style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Lock size={12} /> New Password (min 6 characters)
                </label>
                <div style={{ position: 'relative', marginTop: 3 }}>
                  <input
                    type={showResetPw ? 'text' : 'password'}
                    className="input-field"
                    placeholder="Enter new password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={6}
                    required
                    style={{ paddingRight: 42 }}
                  />
                  <button
                    type="button"
                    aria-label={showResetPw ? 'Hide password' : 'Show password'}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setShowResetPw((s) => !s)}
                    style={{
                      position: 'absolute',
                      right: 6,
                      top: '50%',
                      transform: 'translateY(-50%)',
                      zIndex: 2,
                      width: 32,
                      height: 32,
                      border: 'none',
                      background: 'transparent',
                      color: showResetPw ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {showResetPw ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.71rem', fontWeight: 700, color: 'var(--text-secondary)', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Lock size={12} /> Confirm New Password
                </label>
                <input
                  type={showResetPw ? 'text' : 'password'}
                  className="input-field"
                  placeholder="Re-enter new password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={6}
                  required
                  style={{ marginTop: 3 }}
                />
              </div>

              {resetError && (
                <div style={{ background: 'rgba(225, 29, 72, 0.1)', color: '#e11d48', padding: '8px 10px', borderRadius: 10, fontSize: '0.74rem', fontWeight: 600 }}>
                  {resetError}
                </div>
              )}

              <button type="submit" className="btn-primary" disabled={resetBusy} style={{ opacity: resetBusy ? 0.65 : 1 }}>
                {resetBusy ? 'Updating...' : 'Save New Password 🌸'}
              </button>
              <button
                type="button"
                className="btn-soft"
                onClick={() => setShowResetPassword(false)}
                style={{ fontSize: '0.76rem' }}
              >
                Cancel
              </button>
            </form>
          </div>
        )}

        {/* Toast Notification */}
        {toast && <div className="toast">{toast}</div>}
      </div>
    </div>
  );
};

export default App;
