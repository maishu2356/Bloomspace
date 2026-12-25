import React, { useMemo, useRef, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Droplets,
  Gem,
  Heart,
  Minus,
  Pause,
  Play,
  Plus,
  Send,
  SlidersHorizontal,
  Sparkles,
  ThumbsDown,
  X,
} from 'lucide-react';
import { AppState, PageId, QuoteCategory, QuoteItem } from '../types';
import { ALL_QUOTE_CATEGORIES, BONUS_QUOTE_CATEGORIES } from '../data/initialData';
import { diffDays, getTodayKey, isHabitScheduledOnDate } from '../utils/dateUtils';

interface QuotesPageProps {
  state: AppState;
  onLike: (id: string) => void;
  onToggleLike: (id: string) => void;
  onDislike: (id: string) => void;
  onToggleSave: (id: string) => void;
  onAddQuote: (quote: QuoteItem) => void;
  onToggleCategory: (cat: string) => void;
  onAddCustomCategory: (cat: string) => void;
  onRemoveCustomCategory: (cat: string) => void;
  onUpdateWater: (dateKey: string, delta: number) => void;
  onToggleCycleOnDashboard: () => void;
  onNavigate: (page: PageId) => void;
  onToast: (msg: string) => void;
}

const LOGO_LETTERS = [
  { ch: 'B', color: '#e95d8f' },
  { ch: 'l', color: '#f07b67' },
  { ch: 'o', color: '#e6a64d' },
  { ch: 'o', color: '#9c6848' },
  { ch: 'm', color: '#6b3b5b' },
  { ch: 'z', color: '#e95d8f' },
];

export const QuotesPage: React.FC<QuotesPageProps> = ({
  state,
  onLike,
  onToggleLike,
  onDislike,
  onToggleSave,
  onAddQuote,
  onToggleCategory,
  onAddCustomCategory,
  onRemoveCustomCategory,
  onUpdateWater,
  onToggleCycleOnDashboard,
  onNavigate,
  onToast,
}) => {
  const [homeMode, setHomeMode] = useState<'feed' | 'dashboard'>('feed');
  const [activeTab, setActiveTab] = useState<QuoteCategory | 'Saved' | 'Liked'>('All');
  const [cardIndex, setCardIndex] = useState(0);
  const [swipeOffset, setSwipeOffset] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [flyOutDir, setFlyOutDir] = useState<'left' | 'right' | null>(null);
  const [isPlayingClip, setIsPlayingClip] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showTopicsModal, setShowTopicsModal] = useState(false);
  const [customTopicInput, setCustomTopicInput] = useState('');
  const [heartBurstKey, setHeartBurstKey] = useState(0);

  // Add quote form
  const [newText, setNewText] = useState('');
  const [newAuthor, setNewAuthor] = useState('');
  const [newCategory, setNewCategory] = useState<string>('Study');
  const [newKind, setNewKind] = useState<'quote' | 'reminder' | 'study-clip'>('reminder');

  const allAvailableCategories = useMemo(() => {
    const custom = state.settings.customCategories ?? [];
    const hidden = state.settings.hiddenQuoteCategories ?? [];
    return Array.from(new Set([...ALL_QUOTE_CATEGORIES, ...BONUS_QUOTE_CATEGORIES, ...custom])).filter(
      (cat) => !hidden.includes(cat)
    );
  }, [state.settings.customCategories, state.settings.hiddenQuoteCategories]);

  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const lastTapTimeRef = useRef<number>(0);

  const visibleTabs: (QuoteCategory | 'Saved' | 'Liked')[] = useMemo(() => {
    const followed = state.settings.followedCategories.length
      ? state.settings.followedCategories
      : ALL_QUOTE_CATEGORIES;
    return ['All', ...followed, 'Liked', 'Saved'];
  }, [state.settings.followedCategories]);

  const filteredQuotes = useMemo(() => {
    const nonDisliked = state.quotes.filter((q) => !state.dislikedQuoteIds.includes(q.id));
    if (activeTab === 'Liked') {
      return state.quotes.filter((q) => state.likedQuoteIds.includes(q.id));
    }
    if (activeTab === 'Saved') {
      return state.quotes.filter((q) => state.savedQuoteIds.includes(q.id));
    }
    if (activeTab === 'All') {
      const followedSet = new Set(state.settings.followedCategories);
      const pool = nonDisliked.filter((q) => followedSet.has(q.category));
      // Boost categories the user swiped right on
      const likedCategories = new Set(
        state.quotes
          .filter((q) => state.likedQuoteIds.includes(q.id))
          .map((q) => q.category)
      );
      return [...pool].sort((a, b) => {
        const aBoost = likedCategories.has(a.category) ? 1 : 0;
        const bBoost = likedCategories.has(b.category) ? 1 : 0;
        return bBoost - aBoost;
      });
    }
    return nonDisliked.filter((q) => q.category === activeTab);
  }, [
    state.quotes,
    state.dislikedQuoteIds,
    state.savedQuoteIds,
    state.likedQuoteIds,
    state.settings.followedCategories,
    activeTab,
  ]);

  const safeIndex = filteredQuotes.length ? cardIndex % filteredQuotes.length : 0;
  const currentQuote = filteredQuotes[safeIndex];

  const handleNext = () => {
    if (!filteredQuotes.length) return;
    setCardIndex((prev) => (prev + 1) % filteredQuotes.length);
  };

  const handlePrev = () => {
    if (!filteredQuotes.length) return;
    setCardIndex((prev) => (prev - 1 + filteredQuotes.length) % filteredQuotes.length);
  };

  const handleSwipeRight = () => {
    if (!currentQuote || flyOutDir) return;
    setFlyOutDir('right');
    window.setTimeout(() => {
      onLike(currentQuote.id);
      onToast(`More ${currentQuote.category} content boosted ✨`);
      setFlyOutDir(null);
      setSwipeOffset({ x: 0, y: 0 });
      setCardIndex((prev) => (prev + 1) % Math.max(1, filteredQuotes.length));
    }, 240);
  };

  const handleSwipeLeft = () => {
    if (!currentQuote || flyOutDir) return;
    setFlyOutDir('left');
    window.setTimeout(() => {
      onDislike(currentQuote.id);
      onToast('Got it — showing less like this');
      setFlyOutDir(null);
      setSwipeOffset({ x: 0, y: 0 });
    }, 240);
  };

  const handlePointerDown = (e: React.PointerEvent) => {
    if (flyOutDir) return;
    touchStartRef.current = { x: e.clientX, y: e.clientY };
    setIsDragging(true);
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!touchStartRef.current) return;
    const dx = e.clientX - touchStartRef.current.x;
    const dy = (e.clientY - touchStartRef.current.y) * 0.25;
    setSwipeOffset({
      x: Math.max(-220, Math.min(220, dx)),
      y: Math.max(-36, Math.min(36, dy)),
    });
  };

  const triggerDoubleTapLike = () => {
    if (!currentQuote) return;
    if (!state.likedQuoteIds.includes(currentQuote.id)) {
      onLike(currentQuote.id);
    }
    setHeartBurstKey((k) => k + 1);
    onToast(`Liked ❤️ (${currentQuote.category})`);
  };

  const handlePointerUp = () => {
    if (!touchStartRef.current) return;
    const dx = swipeOffset.x;
    const moved = Math.abs(dx);
    touchStartRef.current = null;
    setIsDragging(false);

    if (dx > 80) {
      handleSwipeRight();
    } else if (dx < -80) {
      handleSwipeLeft();
    } else {
      setSwipeOffset({ x: 0, y: 0 });
      if (moved < 10) {
        const now = Date.now();
        if (now - lastTapTimeRef.current < 320) {
          triggerDoubleTapLike();
          lastTapTimeRef.current = 0;
        } else {
          lastTapTimeRef.current = now;
        }
      }
    }
  };

  const handleDownloadCard = (quote: QuoteItem) => {
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1200;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const grad = ctx.createLinearGradient(0, 0, 900, 1200);
    grad.addColorStop(0, '#d8e7ef');
    grad.addColorStop(0.55, '#f6e7ec');
    grad.addColorStop(1, '#ede3d7');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 900, 1200);

    // Center white card
    ctx.fillStyle = 'rgba(255,255,255,0.92)';
    ctx.beginPath();
    ctx.roundRect(90, 340, 720, 460, 36);
    ctx.fill();

    ctx.fillStyle = '#7a8d9c';
    ctx.font = '600 28px sans-serif';
    ctx.fillText(quote.category.toUpperCase() + '  ·  BLOOMSPACE', 145, 420);

    ctx.fillStyle = '#1a2632';
    ctx.font = '700 44px Georgia, serif';
    const words = quote.text.split(' ');
    let line = '';
    let y = 510;
    for (const w of words) {
      const test = line + w + ' ';
      if (ctx.measureText(test).width > 610 && line) {
        ctx.fillText(line.trim(), 145, y);
        line = w + ' ';
        y += 58;
      } else {
        line = test;
      }
    }
    ctx.fillText(line.trim(), 145, y);

    ctx.fillStyle = '#e87fa5';
    ctx.font = '600 26px sans-serif';
    ctx.fillText('— ' + quote.author, 145, 745);

    const link = document.createElement('a');
    link.download = `bloomspace-${quote.category.toLowerCase().replace(/\s+/g, '-')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
    onToast('Quote card downloaded as PNG 📥');
  };

  const handleShareCard = async (quote: QuoteItem) => {
    const shareText = `"${quote.text}" — ${quote.author} (via BloomSpace 🌸)`;
    if (navigator.share) {
      try {
        await navigator.share({ title: 'BloomSpace Quote', text: shareText });
        return;
      } catch {
        // Fallback to clipboard
      }
    }
    try {
      await navigator.clipboard.writeText(shareText);
      onToast('Quote copied to clipboard to share 💌');
    } catch {
      onToast('Ready to share: ' + quote.text.slice(0, 32) + '...');
    }
  };

  const handleCreateQuote = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newText.trim()) return;
    onAddQuote({
      id: 'q-custom-' + Date.now(),
      text: newText.trim(),
      author: newAuthor.trim() || 'My Bloom Note',
      category: newCategory,
      kind: newKind,
      tag: newCategory,
      backdrop: 'linear-gradient(150deg, #f6e2ea 0%, #e5eef5 55%, #f4efe6 100%)',
      accentColor: '#e87fa5',
      isCustom: true,
    });
    setNewText('');
    setNewAuthor('');
    setShowAddModal(false);
    setActiveTab(newCategory);
    setCardIndex(0);
    onToast('Added to your Bloom feed 🌸');
  };

  const isSaved = currentQuote ? state.savedQuoteIds.includes(currentQuote.id) : false;
  const isLiked = currentQuote ? state.likedQuoteIds.includes(currentQuote.id) : false;

  // Unified "My Day" Dashboard Metrics & Daily Bloom Score
  const todayKey = getTodayKey();
  const dashboardData = useMemo(() => {
    const hr = new Date().getHours();
    const greeting = hr < 12 ? 'Good Morning' : hr < 17 ? 'Good Afternoon' : 'Good Evening';
    const scheduledHabits = state.habits.filter((h) => !h.archived && isHabitScheduledOnDate(h, todayKey));
    const doneHabits = scheduledHabits.filter((h) => h.logs[todayKey] === 'done').length;
    const habitPct = scheduledHabits.length > 0 ? doneHabits / scheduledHabits.length : 0;

    const waterGlasses = state.waterIntake?.[todayKey] ?? 0;
    const waterGoal = state.settings.waterGoal ?? 8;
    const waterPct = Math.min(1, waterGlasses / Math.max(1, waterGoal));

    const studyTodayMins = state.study.sessions
      .filter((s) => s.date === todayKey)
      .reduce((acc, s) => acc + s.minutes, 0);
    const studyGoal = Math.max(15, state.study.dailyGoalMinutes || 60);
    const studyPct = Math.min(1, studyTodayMins / studyGoal);

    const todayMoodLog = state.period.dailyLogs[todayKey];
    const moodPct = todayMoodLog ? 1 : 0;

    const bloomScore = Math.round(habitPct * 45 + waterPct * 25 + studyPct * 20 + moodPct * 10);

    const todayEvents = state.events.filter((ev) => !ev.completed && ev.date === todayKey);

    const sortedCycles = [...state.period.cycles].sort((a, b) => (a.startDate > b.startDate ? 1 : -1));
    const latestCycle = sortedCycles[sortedCycles.length - 1];
    const cycleDay = latestCycle ? Math.max(1, diffDays(latestCycle.startDate, todayKey) + 1) : null;

    return {
      greeting,
      scheduledHabits: scheduledHabits.length,
      doneHabits,
      waterGlasses,
      waterGoal,
      studyTodayMins,
      studyStreak: state.study.dailyStreak,
      todayMoodLog,
      bloomScore,
      todayEvents,
      cycleDay,
    };
  }, [state.habits, state.waterIntake, state.settings.waterGoal, state.study, state.period, state.events, todayKey]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Brand Row */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
          <div style={{ fontFamily: 'var(--font-display)', fontSize: '2rem', fontWeight: 800, letterSpacing: '-0.02em', lineHeight: 1 }}>
            {LOGO_LETTERS.map((l, idx) => (
              <span key={idx} style={{ color: l.color }}>
                {l.ch}
              </span>
            ))}
          </div>
          <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            {homeMode === 'feed' ? 'Daily Motivation · Bloom scrolling ✨' : 'Your Unified Daily Dashboard 🌸'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 6 }}>
          {homeMode === 'feed' && (
            <>
              <button
                className="btn-soft"
                style={{ padding: '6px 10px', fontSize: '0.75rem', borderRadius: 999 }}
                onClick={() => setShowTopicsModal(true)}
              >
                <SlidersHorizontal size={13} /> Topics
              </button>
              <button
                className="btn-soft"
                style={{ padding: '6px 10px', fontSize: '0.75rem', borderRadius: 999 }}
                onClick={() => setShowAddModal(true)}
              >
                <Plus size={14} /> Quote
              </button>
            </>
          )}
        </div>
      </div>

      {/* Home Mode Switcher: Bloom Feed | My Day Dashboard */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 4,
          padding: 3,
          borderRadius: 14,
          background: 'var(--bg-surface)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => setHomeMode('feed')}
          style={{
            border: 'none',
            borderRadius: 11,
            padding: '7px 8px',
            fontSize: '0.77rem',
            fontWeight: 700,
            cursor: 'pointer',
            fontFamily: 'inherit',
            background: homeMode === 'feed' ? 'var(--accent-primary)' : 'transparent',
            color: homeMode === 'feed' ? '#fff' : 'var(--text-secondary)',
          }}
        >
          ✨ Bloom Feed
        </button>
        <button
          type="button"
          onClick={() => setHomeMode('dashboard')}
          style={{
            border: 'none',
            borderRadius: 11,
            padding: '7px 8px',
            fontSize: '0.77rem',
            fontWeight: 700,
            cursor: 'pointer',
            fontFamily: 'inherit',
            background: homeMode === 'dashboard' ? 'var(--accent-primary)' : 'transparent',
            color: homeMode === 'dashboard' ? '#fff' : 'var(--text-secondary)',
          }}
        >
          🌸 My Day ({dashboardData.bloomScore}%)
        </button>
      </div>

      {homeMode === 'dashboard' ? (
        /* UNIFIED MY DAY DASHBOARD + DAILY BLOOM SCORE + WATER TRACKER */
        <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          {/* Hero Greeting + Daily Bloom Score */}
          <div
            className="card"
            style={{
              padding: '16px 16px',
              background: 'linear-gradient(145deg, var(--bg-surface) 0%, var(--accent-soft) 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
            }}
          >
            <div>
              <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--accent-primary)' }}>
                {dashboardData.greeting}, {state.settings.profile.name || 'Friend'} 🌸
              </div>
              <div style={{ fontSize: '1.15rem', fontWeight: 800, marginTop: 2 }}>
                Daily Bloom Score
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                Habits · Hydration · Study · Mood
              </div>
            </div>
            <div
              style={{
                width: 64,
                height: 64,
                borderRadius: '50%',
                background: `conic-gradient(var(--accent-primary) ${dashboardData.bloomScore * 3.6}deg, var(--border-subtle) 0deg)`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  width: 50,
                  height: 50,
                  borderRadius: '50%',
                  background: 'var(--bg-surface)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontWeight: 800,
                  fontSize: '0.88rem',
                }}
              >
                {dashboardData.bloomScore}%
              </div>
            </div>
          </div>

          {/* Daily Water Intake Tracker */}
          <div className="card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: 9 }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontWeight: 700, fontSize: '0.88rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <Droplets size={16} style={{ color: '#38bdf8' }} /> Daily Water Intake
              </span>
              <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#0284c7' }}>
                {dashboardData.waterGlasses} / {dashboardData.waterGoal} glasses ({dashboardData.waterGlasses * 250} ml)
              </span>
            </div>
            <div style={{ height: 7, borderRadius: 999, background: 'var(--bg-surface-soft)', overflow: 'hidden' }}>
              <div
                style={{
                  width: `${Math.min(100, Math.round((dashboardData.waterGlasses / dashboardData.waterGoal) * 100))}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: 'linear-gradient(90deg, #38bdf8, #0ea5e9)',
                  transition: 'width 0.25s ease',
                }}
              />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn-soft"
                aria-label="Remove glass of water"
                style={{ padding: '7px 12px', fontSize: '0.76rem' }}
                onClick={() => onUpdateWater(todayKey, -1)}
              >
                <Minus size={14} />
              </button>
              <button
                type="button"
                className="btn-primary"
                style={{ flex: 1, padding: '7px 12px', fontSize: '0.78rem', background: '#0ea5e9' }}
                onClick={() => {
                  onUpdateWater(todayKey, 1);
                  onToast('Hydration logged 💧');
                }}
              >
                <Plus size={14} /> Add 1 Glass (250ml)
              </button>
            </div>
          </div>

          {/* 2-Column Quick Stats Grid */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button
              type="button"
              className="card"
              onClick={() => onNavigate('habits')}
              style={{ textAlign: 'left', padding: '13px 13px', cursor: 'pointer', fontFamily: 'inherit', color: 'var(--text-primary)' }}
            >
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#10b981' }}>✅ HABITS TODAY</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: 4 }}>
                {dashboardData.doneHabits}/{dashboardData.scheduledHabits}
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                Tap to check off →
              </div>
            </button>

            <button
              type="button"
              className="card"
              onClick={() => onNavigate('study')}
              style={{ textAlign: 'left', padding: '13px 13px', cursor: 'pointer', fontFamily: 'inherit', color: 'var(--text-primary)' }}
            >
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#6366f1' }}>📖 STUDY FOCUS</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: 4 }}>
                {dashboardData.studyTodayMins}m
              </div>
              <div style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', marginTop: 2 }}>
                🔥 {dashboardData.studyStreak}d streak →
              </div>
            </button>
          </div>

          {/* Upcoming Calendar Events Today */}
          <div className="card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: 7 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>📅 Today's Events</span>
              <button
                type="button"
                onClick={() => onNavigate('calendar')}
                style={{ border: 'none', background: 'transparent', color: 'var(--accent-primary)', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                Open Calendar →
              </button>
            </div>
            {dashboardData.todayEvents.length === 0 ? (
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>No events scheduled today.</div>
            ) : (
              dashboardData.todayEvents.slice(0, 3).map((ev) => (
                <div key={ev.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', borderLeft: `3px solid ${ev.color}`, paddingLeft: 8 }}>
                  <span style={{ fontWeight: 600 }}>{ev.title}</span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>{ev.startTime || 'All day'}</span>
                </div>
              ))
            )}
          </div>

          {/* Mood & Sleep Summary + Gender-Adapted Wellness/Cycle Row */}
          <div className="card" style={{ padding: '13px 14px', display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>
                {state.settings.profile.gender === 'male' ? '⚡ Vitality, Mood & Sleep' : '🌙 Mood & Sleep'}
              </span>
              <button
                type="button"
                onClick={() => onNavigate('period')}
                style={{ border: 'none', background: 'transparent', color: 'var(--accent-primary)', fontSize: '0.72rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
              >
                {state.settings.profile.gender === 'male' ? 'Open Wellness →' : 'Log Check-in →'}
              </button>
            </div>
            {dashboardData.todayMoodLog ? (
              <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                Mood: <b>{dashboardData.todayMoodLog.mood.join(', ')}</b> · Sleep: <b>{dashboardData.todayMoodLog.sleepHours}h</b> · Energy: <b>{dashboardData.todayMoodLog.energy}/5</b>
              </div>
            ) : (
              <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                No mood or sleep check-in logged yet today.
              </div>
            )}

            {state.settings.profile.gender === 'male' ? (
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
                💪 Track sleep consistency, recovery readiness &amp; private journal in your <b>Wellness</b> tab.
              </div>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
                <span style={{ fontSize: '0.75rem', color: 'var(--text-secondary)' }}>
                  {state.settings.showCycleOnDashboard
                    ? dashboardData.cycleDay
                      ? `🪶 Cycle Day ${dashboardData.cycleDay}`
                      : '🪶 No cycle logged yet'
                    : '🪶 Cycle info hidden for privacy'}
                </span>
                <button
                  type="button"
                  onClick={onToggleCycleOnDashboard}
                  style={{ border: 'none', background: 'transparent', color: 'var(--accent-primary)', fontSize: '0.71rem', fontWeight: 700, cursor: 'pointer', fontFamily: 'inherit' }}
                >
                  {state.settings.showCycleOnDashboard ? 'Hide' : 'Show'}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* Category Tabs + Customize Topics Button */}
          <div className="h-scroll" style={{ alignItems: 'center' }}>
        {visibleTabs.map((tab) => (
          <button
            key={tab}
            className={`pill-chip ${activeTab === tab ? 'active' : ''}`}
            onClick={() => {
              setActiveTab(tab);
              setCardIndex(0);
            }}
          >
            {tab === 'All'
              ? '✨ Daily Motivation'
              : tab === 'Liked'
              ? `❤️ Liked (${state.likedQuoteIds.length})`
              : tab === 'Saved'
              ? `💎 Saved (${state.savedQuoteIds.length})`
              : tab}
          </button>
        ))}
        <button
          className="pill-chip"
          onClick={() => setShowTopicsModal(true)}
          style={{
            border: '1.5px dashed var(--accent-primary)',
            color: 'var(--accent-primary)',
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
          }}
        >
          <SlidersHorizontal size={12} /> + Topics
        </button>
      </div>

      {/* Real Tinder/Hinge 3-Card Piled Deck */}
      {currentQuote ? (
        <div style={{ position: 'relative', display: 'flex', alignItems: 'center', justifyContent: 'center', marginTop: 10, padding: '16px 0 22px' }}>
          {/* Left Arrow */}
          <button
            aria-label="Previous card"
            onClick={handlePrev}
            className="icon-btn"
            style={{ position: 'absolute', left: -6, zIndex: 15 }}
          >
            <ChevronLeft size={26} />
          </button>

          {/* 3-Card Physical Stack Container */}
          <div style={{ position: 'relative', width: '84%', maxWidth: 316, height: 386 }}>
            {(() => {
              const stackCount = Math.min(3, filteredQuotes.length);
              const dragProgress = Math.min(1, Math.abs(flyOutDir ? 180 : swipeOffset.x) / 140);

              // Render back-to-front so top card sits cleanly on top
              return Array.from({ length: stackCount }, (_, idx) => stackCount - 1 - idx).map((depth) => {
                const quote = filteredQuotes[(safeIndex + depth) % filteredQuotes.length];
                const isTop = depth === 0;
                const cardSaved = state.savedQuoteIds.includes(quote.id);
                const cardLiked = state.likedQuoteIds.includes(quote.id);

                // Dynamic Tinder/Hinge physics: back cards rise & scale up smoothly as top card is dragged!
                let transform = '';
                let opacity = 1;
                let transition = 'transform 0.28s cubic-bezier(0.22, 1, 0.36, 1), opacity 0.25s ease';

                if (isTop) {
                  if (flyOutDir === 'right') {
                    transform = 'translate3d(420px, -24px, 0) rotate(22deg)';
                    opacity = 0;
                    transition = 'transform 0.26s ease-out, opacity 0.24s ease-out';
                  } else if (flyOutDir === 'left') {
                    transform = 'translate3d(-420px, -24px, 0) rotate(-22deg)';
                    opacity = 0;
                    transition = 'transform 0.26s ease-out, opacity 0.24s ease-out';
                  } else {
                    const rot = swipeOffset.x * 0.085;
                    transform = `translate3d(${swipeOffset.x}px, ${swipeOffset.y}px, 0) rotate(${rot}deg)`;
                    if (isDragging) transition = 'none';
                  }
                } else if (depth === 1) {
                  const scale = 0.94 + dragProgress * 0.06;
                  const ty = -14 + dragProgress * 14;
                  transform = `translate3d(0, ${ty}px, 0) scale(${scale})`;
                  opacity = 0.88 + dragProgress * 0.12;
                } else {
                  const scale = 0.88 + dragProgress * 0.06;
                  const ty = -26 + dragProgress * 12;
                  transform = `translate3d(0, ${ty}px, 0) scale(${scale})`;
                  opacity = 0.65 + dragProgress * 0.23;
                }

                const rightStampOpacity = isTop && !flyOutDir ? Math.min(1, Math.max(0, (swipeOffset.x - 24) / 70)) : 0;
                const leftStampOpacity = isTop && !flyOutDir ? Math.min(1, Math.max(0, (-swipeOffset.x - 24) / 70)) : 0;

                return (
                  <div
                    key={`${quote.id}-${depth}`}
                    onPointerDown={isTop ? handlePointerDown : undefined}
                    onPointerMove={isTop ? handlePointerMove : undefined}
                    onPointerUp={isTop ? handlePointerUp : undefined}
                    onPointerCancel={isTop ? handlePointerUp : undefined}
                    style={{
                      position: 'absolute',
                      inset: 0,
                      borderRadius: 22,
                      background: quote.backdrop,
                      boxShadow: isTop
                        ? '0 18px 40px rgba(15, 23, 42, 0.26)'
                        : '0 10px 24px rgba(15, 23, 42, 0.16)',
                      border: '1px solid rgba(255, 255, 255, 0.55)',
                      padding: '20px 18px 66px',
                      display: 'flex',
                      flexDirection: 'column',
                      justifyContent: 'space-between',
                      transform,
                      opacity,
                      transition,
                      zIndex: 10 - depth,
                      touchAction: 'pan-y',
                      userSelect: 'none',
                      overflow: 'hidden',
                      pointerEvents: isTop ? 'auto' : 'none',
                    }}
                  >
                    {/* Tinder/Hinge LIKE / SKIP Stamp Overlays */}
                    {isTop && rightStampOpacity > 0.02 && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 24,
                          left: 18,
                          zIndex: 25,
                          opacity: rightStampOpacity,
                          transform: 'rotate(-14deg)',
                          border: '3px solid #10b981',
                          background: 'rgba(255,255,255,0.9)',
                          color: '#059669',
                          padding: '4px 12px',
                          borderRadius: 10,
                          fontWeight: 900,
                          fontSize: '0.88rem',
                          letterSpacing: '0.06em',
                          pointerEvents: 'none',
                        }}
                      >
                        BLOOM ✨
                      </div>
                    )}
                    {isTop && leftStampOpacity > 0.02 && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 24,
                          right: 18,
                          zIndex: 25,
                          opacity: leftStampOpacity,
                          transform: 'rotate(14deg)',
                          border: '3px solid #f43f5e',
                          background: 'rgba(255,255,255,0.9)',
                          color: '#e11d48',
                          padding: '4px 12px',
                          borderRadius: 10,
                          fontWeight: 900,
                          fontSize: '0.88rem',
                          letterSpacing: '0.06em',
                          pointerEvents: 'none',
                        }}
                      >
                        SKIP
                      </div>
                    )}

                    {/* Subtle Aesthetic Soft Circles */}
                    <div
                      style={{
                        position: 'absolute',
                        width: 140,
                        height: 140,
                        borderRadius: '50%',
                        background: 'rgba(255,255,255,0.35)',
                        top: -35,
                        right: -35,
                        pointerEvents: 'none',
                      }}
                    />
                    <div
                      style={{
                        position: 'absolute',
                        width: 110,
                        height: 110,
                        borderRadius: '50%',
                        background: 'rgba(255,255,255,0.28)',
                        bottom: 24,
                        left: -30,
                        pointerEvents: 'none',
                      }}
                    />

                    {/* Top Tag + Study Clip Badge */}
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', position: 'relative', zIndex: 2 }}>
                      <span
                        style={{
                          background: 'rgba(255,255,255,0.86)',
                          color: '#22303d',
                          padding: '4px 10px',
                          borderRadius: 999,
                          fontSize: '0.72rem',
                          fontWeight: 700,
                        }}
                      >
                        {quote.tag}
                      </span>
                      {quote.kind === 'study-clip' && (
                        <button
                          onPointerDown={(e) => e.stopPropagation()}
                          onClick={(e) => {
                            e.stopPropagation();
                            setIsPlayingClip((p) => !p);
                          }}
                          style={{
                            border: 'none',
                            background: 'rgba(26,38,50,0.78)',
                            color: '#fff',
                            borderRadius: 999,
                            padding: '4px 10px',
                            fontSize: '0.7rem',
                            fontWeight: 600,
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: 5,
                            cursor: 'pointer',
                          }}
                        >
                          {isPlayingClip ? <Pause size={11} /> : <Play size={11} />}
                          {quote.durationLabel || 'Study Clip'}
                        </button>
                      )}
                    </div>

                    {/* Center Quote / Reminder Card */}
                    <div
                      style={{
                        position: 'relative',
                        zIndex: 2,
                        background: 'rgba(255, 255, 255, 0.92)',
                        backdropFilter: 'blur(8px)',
                        borderRadius: 16,
                        padding: '18px 18px 20px',
                        boxShadow: '0 8px 24px rgba(34, 50, 68, 0.08)',
                        margin: '18px 0',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          marginBottom: 12,
                          fontSize: '0.7rem',
                          color: '#6b7b8a',
                          fontWeight: 600,
                        }}
                      >
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                          <span
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              background: quote.accentColor,
                              display: 'inline-block',
                            }}
                          />
                          {quote.kind === 'reminder' ? 'DAILY REMINDER' : `${quote.category.toUpperCase()} QUOTE`}
                        </span>
                        <span>{quote.kind === 'reminder' ? 'Just now' : 'Daily Bloom'}</span>
                      </div>

                      {quote.kind === 'quote' && (
                        <div
                          style={{
                            fontFamily: 'var(--font-display)',
                            fontSize: '2.1rem',
                            lineHeight: 0.7,
                            color: quote.accentColor,
                            opacity: 0.5,
                            marginBottom: 4,
                          }}
                        >
                          &ldquo;
                        </div>
                      )}

                      <p
                        style={{
                          margin: 0,
                          fontSize: quote.text.length < 40 ? '1.28rem' : '1.02rem',
                          lineHeight: 1.5,
                          fontWeight: 600,
                          color: '#182430',
                          textAlign: quote.text.length < 40 ? 'center' : 'left',
                          fontFamily: quote.kind === 'quote' ? 'var(--font-display)' : 'var(--font-body)',
                        }}
                      >
                        {quote.text}
                      </p>

                      {quote.kind !== 'reminder' && (
                        <div style={{ marginTop: 12, fontSize: '0.75rem', fontWeight: 600, color: '#647687' }}>
                          — {quote.author}
                        </div>
                      )}
                    </div>

                    {/* Study Clip Progress Bar */}
                    {quote.kind === 'study-clip' && (
                      <div style={{ position: 'relative', zIndex: 2, height: 4, borderRadius: 4, background: 'rgba(255,255,255,0.55)', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: isPlayingClip ? '68%' : '38%',
                            height: '100%',
                            background: quote.accentColor,
                            transition: 'width 0.8s ease',
                          }}
                        />
                      </div>
                    )}

                    {/* Animated Double-Tap Heart Burst (only on top card) */}
                    {isTop && heartBurstKey > 0 && (
                      <div key={heartBurstKey} className="double-tap-heart">
                        <Heart size={88} fill="#ff4d7d" stroke="#ffffff" strokeWidth={1.6} />
                      </div>
                    )}

                    {/* Bottom-Left Liked Status Pill */}
                    <button
                      title={cardLiked ? 'Unlike quote' : 'Like quote'}
                      onPointerDown={(e) => e.stopPropagation()}
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleLike(quote.id);
                        if (!cardLiked) {
                          setHeartBurstKey((k) => k + 1);
                          onToast('Liked ❤️');
                        } else {
                          onToast('Removed like');
                        }
                      }}
                      style={{
                        position: 'absolute',
                        left: 12,
                        bottom: 14,
                        zIndex: 5,
                        border: 'none',
                        borderRadius: 999,
                        padding: '6px 11px',
                        background: cardLiked ? 'rgba(255, 77, 125, 0.92)' : 'rgba(255, 255, 255, 0.86)',
                        color: cardLiked ? '#ffffff' : '#22303d',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        fontSize: '0.74rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        boxShadow: '0 4px 12px rgba(34, 50, 68, 0.14)',
                      }}
                    >
                      <Heart size={14} fill={cardLiked ? '#ffffff' : 'none'} />
                      {cardLiked ? 'Liked' : 'Like'}
                    </button>

                    {/* Bottom-Right Floating Pink Action Buttons */}
                    <div
                      onPointerDown={(e) => e.stopPropagation()}
                      style={{
                        position: 'absolute',
                        right: 12,
                        bottom: 12,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 8,
                        zIndex: 5,
                      }}
                    >
                      <button
                        title="Download card"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDownloadCard(quote);
                        }}
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: '50%',
                          border: 'none',
                          background: '#f282ae',
                          color: '#1b1d22',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          boxShadow: '0 4px 12px rgba(233, 93, 143, 0.35)',
                        }}
                      >
                        <Download size={17} />
                      </button>
                      <button
                        title="Send / Share"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleShareCard(quote);
                        }}
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: '50%',
                          border: 'none',
                          background: '#f282ae',
                          color: '#1b1d22',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          boxShadow: '0 4px 12px rgba(233, 93, 143, 0.35)',
                        }}
                      >
                        <Send size={17} />
                      </button>
                      <button
                        title={cardSaved ? 'Saved' : 'Save quote'}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleSave(quote.id);
                          onToast(cardSaved ? 'Removed from Saved' : 'Saved to your Gems 💎');
                        }}
                        style={{
                          width: 44,
                          height: 44,
                          borderRadius: '50%',
                          border: cardSaved ? '2px solid #ffffff' : 'none',
                          background: cardSaved ? '#d94884' : '#f282ae',
                          color: cardSaved ? '#ffffff' : '#1b1d22',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          cursor: 'pointer',
                          boxShadow: '0 6px 16px rgba(233, 93, 143, 0.42)',
                        }}
                      >
                        <Gem size={20} />
                      </button>
                    </div>
                  </div>
                );
              });
            })()}
          </div>

          {/* Right Arrow */}
          <button
            aria-label="Next card"
            onClick={handleNext}
            className="icon-btn"
            style={{ position: 'absolute', right: -6, zIndex: 15 }}
          >
            <ChevronRight size={26} />
          </button>
        </div>
      ) : (
        <div className="card" style={{ textAlign: 'center', padding: 30 }}>
          <p style={{ margin: '0 0 12px', fontWeight: 600 }}>
            No cards in <b>{activeTab}</b> yet 🌸
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            {activeTab !== 'All' && activeTab !== 'Saved' && activeTab !== 'Liked' && (
              <button
                className="btn-primary"
                onClick={() => {
                  setNewCategory(activeTab);
                  setShowAddModal(true);
                }}
              >
                <Plus size={15} /> Add Quote to {activeTab}
              </button>
            )}
            <button className="btn-soft" onClick={() => setActiveTab('All')}>
              Explore All Topics
            </button>
          </div>
        </div>
      )}

      {/* Quick Swipe-Left / Swipe-Right Action Buttons for Accessibility & Desktop */}
      {currentQuote && activeTab !== 'Saved' && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 12 }}>
          <button
            className="btn-soft"
            style={{ flex: 1, maxWidth: 165, borderRadius: 999 }}
            onClick={handleSwipeLeft}
          >
            <ThumbsDown size={15} /> Avoid this
          </button>
          <button
            className="btn-primary"
            style={{ flex: 1, maxWidth: 165, borderRadius: 999 }}
            onClick={handleSwipeRight}
          >
            <Heart size={15} /> More like this
          </button>
        </div>
      )}
        </>
      )}

      {/* Add Custom Quote Modal */}
      {showAddModal && (
        <div className="sheet-backdrop" onClick={() => setShowAddModal(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>Add Your Pinterest / Bloom Quote</h3>
              <button className="icon-btn" onClick={() => setShowAddModal(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateQuote} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <textarea
                className="input-field"
                rows={3}
                placeholder="Write a quote, reminder, or ab workout mini-routine..."
                value={newText}
                onChange={(e) => setNewText(e.target.value)}
                required
              />
              <input
                className="input-field"
                placeholder="Source / Author (optional)"
                value={newAuthor}
                onChange={(e) => setNewAuthor(e.target.value)}
              />
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <select
                  className="input-field"
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value)}
                >
                  {allAvailableCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  className="input-field"
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as 'quote' | 'reminder' | 'study-clip')}
                >
                  <option value="reminder">Reminder Card</option>
                  <option value="quote">Aesthetic Quote</option>
                  <option value="study-clip">Study / Workout Clip</option>
                </select>
              </div>
              <button type="submit" className="btn-primary">
                Save to Feed ✨
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Customize & Create Unlimited Topics Sheet */}
      {showTopicsModal && (
        <div className="sheet-backdrop" onClick={() => setShowTopicsModal(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>Your Feed Topics (Unlimited ✨)</h3>
              <button className="icon-btn" onClick={() => setShowTopicsModal(false)}>
                <X size={20} />
              </button>
            </div>

            <p style={{ margin: '0 0 12px', fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
              Pick any topics you love or create your own custom categories — your feed is 100% yours.
            </p>

            {/* Create Custom Topic Input */}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const clean = customTopicInput.trim();
                if (!clean) return;
                onAddCustomCategory(clean);
                setCustomTopicInput('');
                onToast(`Added "${clean}" to your feed ✨`);
              }}
              style={{ display: 'flex', gap: 8, marginBottom: 14 }}
            >
              <input
                className="input-field"
                placeholder="Create any topic (e.g., Pilates, Exams, Travel)..."
                value={customTopicInput}
                onChange={(e) => setCustomTopicInput(e.target.value)}
              />
              <button type="submit" className="btn-primary" style={{ flexShrink: 0, padding: '10px 14px' }}>
                <Plus size={15} /> Add
              </button>
            </form>

            {/* User's Custom Topics */}
            {(state.settings.customCategories ?? []).length > 0 && (
              <div style={{ marginBottom: 14 }}>
                <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6, textTransform: 'uppercase' }}>
                  Your Custom Topics
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {(state.settings.customCategories ?? []).map((cat) => {
                    const followed = state.settings.followedCategories.includes(cat);
                    return (
                      <span
                        key={cat}
                        className={`pill-chip ${followed ? 'active' : ''}`}
                        style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
                        onClick={() => onToggleCategory(cat)}
                      >
                        {cat}
                        <X
                          size={12}
                          onClick={(e) => {
                            e.stopPropagation();
                            onRemoveCustomCategory(cat);
                            if (activeTab === cat) setActiveTab('All');
                            onToast(`Removed "${cat}"`);
                          }}
                        />
                      </span>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Core Topics */}
            <div style={{ marginBottom: 14 }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6, textTransform: 'uppercase' }}>
                Core Topics
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {ALL_QUOTE_CATEGORIES.map((cat) => {
                  const followed = state.settings.followedCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      className={`pill-chip ${followed ? 'active' : ''}`}
                      onClick={() => onToggleCategory(cat)}
                    >
                      {followed ? '✓ ' : '+ '}
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* More Choices / Explore Topics */}
            <div>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6, textTransform: 'uppercase' }}>
                More Choices to Explore
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                {BONUS_QUOTE_CATEGORIES.map((cat) => {
                  const followed = state.settings.followedCategories.includes(cat);
                  return (
                    <button
                      key={cat}
                      className={`pill-chip ${followed ? 'active' : ''}`}
                      onClick={() => onToggleCategory(cat)}
                    >
                      {followed ? '✓ ' : '+ '}
                      {cat}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
