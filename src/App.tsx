import React, { useEffect, useState } from 'react';
import { Bell, Menu, Moon, Sun, X } from 'lucide-react';
import {
  AppSettings,
  AppState,
  CalendarEvent,
  Habit,
  HabitStatus,
  PageId,
  PeriodDailyLog,
  QuoteItem,
  StudySession,
} from './types';
import { createInitialState, CURATED_QUOTES } from './data/initialData';
import { addDays, getTodayKey } from './utils/dateUtils';
import {
  CalendarNavIcon,
  HabitNavIcon,
  HomeNavIcon,
  PeriodFeatherNavIcon,
  SettingsNavIcon,
  StudyBookNavIcon,
} from './components/NavIcons';
import { QuotesPage } from './pages/QuotesPage';
import { CalendarPage } from './pages/CalendarPage';
import { HabitsPage } from './pages/HabitsPage';
import { StudyRoomPage } from './pages/StudyRoomPage';
import { PeriodTrackerPage } from './pages/PeriodTrackerPage';
import { SettingsPage } from './pages/SettingsPage';
import { OnboardingModal } from './components/OnboardingModal';
import { syncUserToSupabase } from './utils/supabaseClient';

const STORAGE_KEY = 'bloomspace_state_v1';
const ONBOARDING_KEY = 'bloomspace_onboarded_v1';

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

export const App: React.FC = () => {
  const [state, setState] = useState<AppState>(loadInitialState);
  const [page, setPage] = useState<PageId>('quotes');
  const [showDrawer, setShowDrawer] = useState(false);
  const [showNotifs, setShowNotifs] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [showOnboarding, setShowOnboarding] = useState<boolean>(() => {
    try {
      return !localStorage.getItem(ONBOARDING_KEY);
    } catch {
      return true;
    }
  });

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
  }, [state]);

  // Update user's last_seen_at in Supabase when returning to the app
  useEffect(() => {
    if (!showOnboarding) {
      syncUserToSupabase({
        name: state.settings.profile.name,
        gender: state.settings.profile.gender,
        email: state.settings.profile.email,
        theme: state.settings.theme,
      });
    }
  }, []);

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
            {PAGE_TITLES[page] && <span className="top-bar-title">{PAGE_TITLES[page]}</span>}
          </div>

          <div className="top-bar-right">
            <button
              className="icon-btn"
              aria-label="Notifications"
              onClick={() => {
                setShowNotifs(true);
                markAllNotifsRead();
              }}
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

        {/* Main Page Area */}
        <main className="page-content">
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
              onToast={triggerToast}
            />
          )}
          {page === 'period' && (
            <PeriodTrackerPage
              state={state}
              onLogPeriodStart={handleLogPeriodStart}
              onDeleteCycle={handleDeletePeriodCycle}
              onSaveDailyLog={handleSavePeriodLog}
              onToast={triggerToast}
            />
          )}
          {page === 'settings' && (
            <SettingsPage
              state={state}
              onUpdateSettings={updateSettings}
              onUpdatePeriodPin={handleUpdatePeriodPin}
              onReplaceState={setState}
              onResetDemo={() => setState(createInitialState())}
              onToast={triggerToast}
            />
          )}
        </main>

        {/* Bottom Navigation Bar (5 icons if Male, 6 icons with Cycle for Female/Other) */}
        <nav
          className="bottom-nav"
          aria-label="Primary Navigation"
          style={{
            gridTemplateColumns:
              state.settings.profile.gender === 'male' ? 'repeat(5, 1fr)' : 'repeat(6, 1fr)',
          }}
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
          {state.settings.profile.gender !== 'male' && (
            <button className={`nav-item ${page === 'period' ? 'active' : ''}`} onClick={() => setPage('period')}>
              <PeriodFeatherNavIcon />
              <span>Cycle</span>
            </button>
          )}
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
                  ['period', '🪶 Period & Wellness'],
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

        {/* Notifications Sheet */}
        {showNotifs && (
          <div className="sheet-backdrop" onClick={() => setShowNotifs(false)}>
            <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
              <div className="sheet-header">
                <h3>Notifications</h3>
                <button className="icon-btn" onClick={() => setShowNotifs(false)}>
                  <X size={20} />
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {state.notifications.map((n) => (
                  <button
                    key={n.id}
                    onClick={() => {
                      setPage(n.page);
                      setShowNotifs(false);
                    }}
                    style={{
                      textAlign: 'left',
                      background: 'var(--bg-surface-soft)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 16,
                      padding: '12px 14px',
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: '0.84rem' }}>
                      <span>{n.title}</span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{n.time}</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginTop: 4 }}>{n.body}</div>
                  </button>
                ))}
              </div>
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

        {/* First-Time Profile Setup & Onboarding Walkthrough */}
        {showOnboarding && (
          <OnboardingModal
            initialName={state.settings.profile.name}
            initialGender={state.settings.profile.gender}
            initialEmail={state.settings.profile.email}
            onSaveProfile={(info) => {
              updateSettings({
                profile: {
                  ...state.settings.profile,
                  name: info.name,
                  gender: info.gender,
                  email: info.email,
                },
              });
              syncUserToSupabase({
                name: info.name,
                gender: info.gender,
                email: info.email,
                theme: state.settings.theme,
              });
              if (info.gender === 'male' && page === 'period') {
                setPage('quotes');
              }
            }}
            onComplete={handleCompleteOnboarding}
          />
        )}

        {/* Toast Notification */}
        {toast && <div className="toast">{toast}</div>}
      </div>
    </div>
  );
};

export default App;
