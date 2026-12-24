import React, { useMemo, useState } from 'react';
import {
  Activity,
  Check,
  Droplets,
  Flame,
  HeartPulse,
  Lock,
  Minus,
  Moon,
  Plus,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { AppState, DayRating, PeriodDailyLog } from '../types';
import { addDays, formatShortDate, getShortWeekdayLabel, getTodayKey } from '../utils/dateUtils';

interface MensWellnessPageProps {
  state: AppState;
  onSaveDailyLog: (log: PeriodDailyLog) => void;
  onUpdateWater: (dateKey: string, delta: number) => void;
  onUpdateJournalTags: (tags: string[]) => void;
  onToast: (msg: string) => void;
}

const DEFAULT_JOURNAL_TAGS = ['💭 Note', '✨ Win', '🙏 Grateful', '🎯 Remember'];

const MOOD_OPTIONS = [
  { label: 'Focused', emoji: '🧠' },
  { label: 'Calm', emoji: '😌' },
  { label: 'Driven', emoji: '🔥' },
  { label: 'Happy', emoji: '😊' },
  { label: 'Stressed', emoji: '💭' },
  { label: 'Tired', emoji: '😴' },
  { label: 'Low', emoji: '🌧️' },
];

const BODY_STATE_OPTIONS = [
  { label: 'Feeling great', emoji: '💪' },
  { label: 'Muscle soreness', emoji: '🏋️' },
  { label: 'Eye strain', emoji: '👀' },
  { label: 'Headache', emoji: '🤕' },
  { label: 'Low focus', emoji: '⚡' },
  { label: 'Back stiffness', emoji: '🧘' },
  { label: 'Poor sleep', emoji: '🌙' },
];

export const MensWellnessPage: React.FC<MensWellnessPageProps> = ({
  state,
  onSaveDailyLog,
  onUpdateWater,
  onUpdateJournalTags,
  onToast,
}) => {
  const todayKey = getTodayKey();
  const [unlocked, setUnlocked] = useState(!state.period.pinEnabled);
  const [pinInput, setPinInput] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [showLogSheet, setShowLogSheet] = useState(false);
  const [quickJournalText, setQuickJournalText] = useState('');
  const journalTags = useMemo(
    () => (state.settings.journalTags && state.settings.journalTags.length > 0 ? state.settings.journalTags : DEFAULT_JOURNAL_TAGS),
    [state.settings.journalTags]
  );
  const [quickJournalTag, setQuickJournalTag] = useState<string>(DEFAULT_JOURNAL_TAGS[0]);
  const [showAddJournalTag, setShowAddJournalTag] = useState(false);
  const [newJournalTagInput, setNewJournalTagInput] = useState('');

  const handleAddJournalTag = () => {
    const clean = newJournalTagInput.trim();
    if (!clean) return;
    if (!journalTags.includes(clean)) {
      onUpdateJournalTags([...journalTags, clean]);
    }
    setQuickJournalTag(clean);
    setNewJournalTagInput('');
    onToast(`Added "${clean}" ✨`);
  };

  const handleDeleteJournalTag = (tag: string) => {
    if (journalTags.length <= 1) {
      onToast('Keep at least 1 label 🌸');
      return;
    }
    const next = journalTags.filter((t) => t !== tag);
    onUpdateJournalTags(next);
    if (quickJournalTag === tag) setQuickJournalTag(next[0]);
  };

  const handleSaveQuickJournal = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = quickJournalText.trim();
    if (!clean) return;
    const existing = state.period.dailyLogs[todayKey] ?? defaultLogFor(todayKey);
    const line = `${quickJournalTag}: ${clean}`;
    const mergedNotes = existing.notes ? `${existing.notes}\n${line}` : line;
    onSaveDailyLog({ ...existing, notes: mergedNotes });
    setQuickJournalText('');
    onToast('Saved to your Private Journal 📓');
  };

  const defaultLogFor = (dKey: string): PeriodDailyLog => ({
    date: dKey,
    flow: 'none',
    mood: ['Focused'],
    energy: 4,
    sleepHours: 7.5,
    symptoms: ['Feeling great'],
    dayRating: 'good',
    notes: '',
  });

  const todayLog = state.period.dailyLogs[todayKey];
  const [mood, setMood] = useState<string[]>(todayLog?.mood ?? ['Focused']);
  const [energy, setEnergy] = useState<number>(todayLog?.energy ?? 4);
  const [sleepHours, setSleepHours] = useState<number>(todayLog?.sleepHours ?? 7.5);
  const [bodyStates, setBodyStates] = useState<string[]>(todayLog?.symptoms ?? ['Feeling great']);
  const [dayRating, setDayRating] = useState<DayRating>(todayLog?.dayRating ?? 'good');
  const [notes, setNotes] = useState<string>(todayLog?.notes ?? '');

  const openCheckInFor = (dKey: string) => {
    const existing = state.period.dailyLogs[dKey] ?? defaultLogFor(dKey);
    setSelectedDate(dKey);
    setMood(existing.mood);
    setEnergy(existing.energy);
    setSleepHours(existing.sleepHours);
    setBodyStates(existing.symptoms.length ? existing.symptoms : ['Feeling great']);
    setDayRating(existing.dayRating);
    setNotes(existing.notes ?? '');
    setShowLogSheet(true);
  };

  const handleSaveCheckIn = () => {
    onSaveDailyLog({
      date: selectedDate,
      flow: 'none',
      mood: mood.length ? mood : ['Focused'],
      energy,
      sleepHours,
      symptoms: bodyStates.length ? bodyStates : ['Feeling great'],
      dayRating,
      notes: notes.trim() || undefined,
    });
    setShowLogSheet(false);
    onToast('Daily wellness check-in saved ✨');
  };

  const toggleMood = (lbl: string) => {
    setMood((prev) =>
      prev.includes(lbl) ? (prev.length > 1 ? prev.filter((x) => x !== lbl) : prev) : [...prev, lbl]
    );
  };

  const waterGlasses = state.waterIntake?.[todayKey] ?? 0;
  const waterGoal = state.settings.waterGoal ?? 8;
  const waterPct = Math.min(100, Math.round((waterGlasses / Math.max(1, waterGoal)) * 100));

  // Compute Readiness / Vitality Score (sleep + energy + hydration)
  const vitality = useMemo(() => {
    const s = todayLog?.sleepHours ?? 7;
    const e = todayLog?.energy ?? 3;
    const sleepScore = Math.min(45, Math.round((s / 8) * 45));
    const energyScore = Math.round((e / 5) * 35);
    const hydrationScore = Math.min(20, Math.round((waterGlasses / Math.max(1, waterGoal)) * 20));
    const score = Math.min(100, sleepScore + energyScore + hydrationScore);
    let label = 'Steady Momentum';
    let tip = 'Great baseline for deep work blocks and moderate movement today.';
    if (score >= 80) {
      label = 'Peak Focus & Training Day';
      tip = 'High sleep & energy — tackle your hardest study/work tasks and intense workout today.';
    } else if (score < 55) {
      label = 'Recovery & Rest Priority';
      tip = 'Keep sessions shorter (25m Pomodoro), hydrate well, and aim for an earlier bedtime tonight.';
    }
    return { score, label, tip };
  }, [todayLog, waterGlasses, waterGoal]);

  // Last 7 days sleep & energy bars
  const last7Days = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const dKey = addDays(todayKey, i - 6);
      const log = state.period.dailyLogs[dKey];
      return {
        key: dKey,
        label: getShortWeekdayLabel(dKey),
        isToday: dKey === todayKey,
        sleep: log?.sleepHours ?? 0,
        energy: log?.energy ?? 0,
        hasLog: Boolean(log),
      };
    });
  }, [state.period.dailyLogs, todayKey]);

  const allLogs = useMemo(
    () => Object.values(state.period.dailyLogs).sort((a, b) => (a.date < b.date ? 1 : -1)),
    [state.period.dailyLogs]
  );

  const sleepCorrelation = useMemo(() => {
    const groups: { key: DayRating; label: string; emoji: string; color: string }[] = [
      { key: 'great', label: 'Great', emoji: '✨', color: '#10b981' },
      { key: 'good', label: 'Good', emoji: '🔥', color: '#38bdf8' },
      { key: 'okay', label: 'Okay', emoji: '☁️', color: '#f59e0b' },
      { key: 'low', label: 'Low', emoji: '🌧️', color: '#f43f5e' },
    ];
    return groups.map((g) => {
      const matched = allLogs.filter((l) => l.dayRating === g.key);
      const avg = matched.length
        ? Number((matched.reduce((acc, l) => acc + l.sleepHours, 0) / matched.length).toFixed(1))
        : 0;
      return { ...g, avg, count: matched.length };
    });
  }, [allLogs]);

  const journalEntries = useMemo(
    () => allLogs.filter((l) => Boolean(l.notes?.trim())),
    [allLogs]
  );

  if (!unlocked) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '28px 18px', marginTop: 20 }}>
        <Lock size={30} style={{ color: 'var(--accent-primary)', marginBottom: 10 }} />
        <h3 style={{ margin: '0 0 6px' }}>Wellness &amp; Journal Locked</h3>
        <p style={{ fontSize: '0.8rem', color: 'var(--text-secondary)', margin: '0 0 14px' }}>
          Enter your 4-digit privacy PIN to access your wellness logs.
        </p>
        <input
          type="password"
          maxLength={4}
          className="input-field"
          style={{ textAlign: 'center', letterSpacing: '0.4em', fontSize: '1.2rem', maxWidth: 160, margin: '0 auto 12px' }}
          value={pinInput}
          onChange={(e) => {
            const val = e.target.value.replace(/\D/g, '');
            setPinInput(val);
            if (val === state.period.pinCode) {
              setUnlocked(true);
              setPinInput('');
            }
          }}
          placeholder="••••"
        />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
      {/* HERO: DAILY VITALITY & READINESS SCORE */}
      <div
        className="card"
        style={{
          padding: '18px 16px',
          background: 'linear-gradient(145deg, var(--bg-surface) 0%, rgba(56, 189, 248, 0.14) 100%)',
          display: 'flex',
          flexDirection: 'column',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          <div>
            <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#0284c7', textTransform: 'uppercase', letterSpacing: '0.06em', display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <HeartPulse size={13} /> Vitality &amp; Readiness
            </div>
            <h2 style={{ margin: '4px 0 2px', fontSize: '1.15rem', fontWeight: 800 }}>
              {vitality.label}
            </h2>
            <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              {vitality.tip}
            </div>
          </div>
          <div
            style={{
              width: 62,
              height: 62,
              borderRadius: '50%',
              background: `conic-gradient(#0ea5e9 ${vitality.score * 3.6}deg, var(--border-subtle) 0deg)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              flexShrink: 0,
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                background: 'var(--bg-surface)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '0.86rem',
              }}
            >
              {vitality.score}%
            </div>
          </div>
        </div>

        {/* Today's 3 Snapshot Pills */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 7 }}>
          <div style={{ background: 'var(--bg-surface)', borderRadius: 13, padding: '8px 10px', textAlign: 'center', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', fontWeight: 700 }}>🌙 SLEEP</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 800, marginTop: 2 }}>
              {todayLog ? `${todayLog.sleepHours}h` : '—'}
            </div>
          </div>
          <div style={{ background: 'var(--bg-surface)', borderRadius: 13, padding: '8px 10px', textAlign: 'center', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', fontWeight: 700 }}>⚡ ENERGY</div>
            <div style={{ fontSize: '0.95rem', fontWeight: 800, marginTop: 2 }}>
              {todayLog ? `${todayLog.energy}/5` : '—'}
            </div>
          </div>
          <div style={{ background: 'var(--bg-surface)', borderRadius: 13, padding: '8px 10px', textAlign: 'center', border: '1px solid var(--border-subtle)' }}>
            <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', fontWeight: 700 }}>🧠 MOOD</div>
            <div style={{ fontSize: '0.84rem', fontWeight: 800, marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {todayLog ? todayLog.mood[0] : '—'}
            </div>
          </div>
        </div>

        <button
          className="btn-primary"
          style={{ background: '#0ea5e9', borderRadius: 999 }}
          onClick={() => openCheckInFor(todayKey)}
        >
          <Sparkles size={15} /> {todayLog ? "Update Today's Check-In" : 'Log Mood, Sleep & Energy'}
        </button>
      </div>

      {/* DAILY WATER INTAKE TRACKER */}
      <div className="card" style={{ padding: '14px 15px', display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 800, fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Droplets size={16} style={{ color: '#0ea5e9' }} /> Hydration Goal
          </span>
          <span style={{ fontSize: '0.76rem', fontWeight: 800, color: '#0284c7' }}>
            {waterGlasses} / {waterGoal} glasses ({waterGlasses * 250} ml)
          </span>
        </div>
        <div style={{ height: 8, borderRadius: 999, background: 'var(--bg-surface-soft)', overflow: 'hidden' }}>
          <div
            style={{
              width: `${waterPct}%`,
              height: '100%',
              borderRadius: 999,
              background: 'linear-gradient(90deg, #38bdf8, #0284c7)',
              transition: 'width 0.25s ease',
            }}
          />
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            className="btn-soft"
            aria-label="Remove water glass"
            style={{ padding: '7px 13px' }}
            onClick={() => onUpdateWater(todayKey, -1)}
          >
            <Minus size={14} />
          </button>
          <button
            type="button"
            className="btn-primary"
            style={{ flex: 1, background: '#0ea5e9', fontSize: '0.78rem', padding: '7px 12px' }}
            onClick={() => {
              onUpdateWater(todayKey, 1);
              onToast('Hydration logged 💧');
            }}
          >
            <Plus size={14} /> Add 1 Glass (250ml)
          </button>
        </div>
      </div>

      {/* 7-DAY SLEEP & RECOVERY CONSISTENCY */}
      <div className="card" style={{ padding: '14px 15px', display: 'flex', flexDirection: 'column', gap: 10 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 800, fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <Activity size={15} style={{ color: '#6366f1' }} /> 7-Day Sleep Consistency
          </span>
          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>Tap any day to log</span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, alignItems: 'end', height: 92 }}>
          {last7Days.map((d) => {
            const barH = d.hasLog ? Math.max(14, Math.min(64, Math.round((d.sleep / 10) * 64))) : 8;
            return (
              <button
                key={d.key}
                type="button"
                onClick={() => openCheckInFor(d.key)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'flex-end',
                  gap: 4,
                  cursor: 'pointer',
                  padding: 0,
                  fontFamily: 'inherit',
                }}
              >
                <span style={{ fontSize: '0.62rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  {d.hasLog ? `${d.sleep}h` : ''}
                </span>
                <div
                  style={{
                    width: '72%',
                    height: barH,
                    borderRadius: 8,
                    background: d.hasLog
                      ? d.sleep >= 7
                        ? '#0ea5e9'
                        : '#f59e0b'
                      : 'var(--bg-surface-soft)',
                    border: d.isToday ? '1.5px solid var(--accent-primary)' : 'none',
                  }}
                />
                <span style={{ fontSize: '0.66rem', fontWeight: d.isToday ? 800 : 600, color: d.isToday ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                  {d.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* MOOD VS SLEEP CORRELATION */}
      <div className="card" style={{ padding: '14px 15px', display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ fontWeight: 800, fontSize: '0.9rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Flame size={15} style={{ color: '#f59e0b' }} /> Mood vs. Sleep Correlation
        </div>
        <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
          See how your sleep hours relate to your mood &amp; focus (personal tracking — not medical advice).
        </div>
        {allLogs.length === 0 ? (
          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', padding: '4px 0' }}>
            Log a few daily check-ins to unlock your Mood vs. Sleep breakdown.
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {sleepCorrelation.map((row) => (
              <div key={row.key} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ width: 64, fontSize: '0.74rem', fontWeight: 700 }}>
                  {row.emoji} {row.label}
                </span>
                <div style={{ flex: 1, height: 10, borderRadius: 999, background: 'var(--bg-surface-soft)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.min(100, Math.round((row.avg / 10) * 100))}%`,
                      height: '100%',
                      borderRadius: 999,
                      background: row.color,
                    }}
                  />
                </div>
                <span style={{ width: 58, textAlign: 'right', fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>
                  {row.count > 0 ? `${row.avg}h (${row.count})` : '—'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* PRIVATE JOURNAL (DAILY COMPOSER + ENTRIES) */}
      <div className="card" style={{ padding: '14px 15px', display: 'flex', flexDirection: 'column', gap: 9 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 800, fontSize: '0.9rem' }}>📓 Private Journal</span>
          <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
            {journalEntries.length} {journalEntries.length === 1 ? 'day' : 'days'}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 5, flexWrap: 'wrap', alignItems: 'center' }}>
          {journalTags.map((tag) => {
            const isActive = quickJournalTag === tag;
            return (
              <div
                key={tag}
                className={`pill-chip ${isActive ? 'active' : ''}`}
                style={{
                  padding: '4px 7px 4px 10px',
                  fontSize: '0.7rem',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  cursor: 'pointer',
                }}
                onClick={() => setQuickJournalTag(tag)}
              >
                <span>{tag}</span>
                {journalTags.length > 1 && (
                  <button
                    type="button"
                    aria-label={`Remove ${tag}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteJournalTag(tag);
                    }}
                    style={{
                      border: 'none',
                      background: isActive ? 'rgba(255,255,255,0.22)' : 'rgba(100,116,139,0.14)',
                      color: 'inherit',
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: 0,
                      cursor: 'pointer',
                    }}
                  >
                    <X size={9} />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            title="Add custom journal label"
            className="pill-chip"
            style={{
              padding: '4px 9px',
              fontSize: '0.7rem',
              border: '1.5px dashed var(--accent-primary)',
              color: 'var(--accent-primary)',
              display: 'inline-flex',
              alignItems: 'center',
            }}
            onClick={() => setShowAddJournalTag((s) => !s)}
          >
            <Plus size={12} />
          </button>
        </div>
        {showAddJournalTag && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              <input
                className="input-field"
                style={{ padding: '6px 10px', fontSize: '0.76rem' }}
                placeholder="New label (e.g., 💡 Idea, 🏆 Goal)..."
                value={newJournalTagInput}
                onChange={(e) => setNewJournalTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && newJournalTagInput.trim()) {
                    e.preventDefault();
                    handleAddJournalTag();
                  }
                }}
              />
              <button
                type="button"
                className="btn-primary"
                style={{ background: '#0ea5e9', padding: '6px 11px', fontSize: '0.74rem' }}
                onClick={handleAddJournalTag}
              >
                Add
              </button>
              <button
                type="button"
                className="btn-soft"
                style={{ padding: '6px 9px', fontSize: '0.74rem' }}
                onClick={() => {
                  setNewJournalTagInput('');
                  setShowAddJournalTag(false);
                }}
              >
                Cancel
              </button>
            </div>
            {DEFAULT_JOURNAL_TAGS.some((d) => !journalTags.includes(d)) && (
              <button
                type="button"
                onClick={() => {
                  onUpdateJournalTags(Array.from(new Set([...DEFAULT_JOURNAL_TAGS, ...journalTags])));
                  onToast('Default labels restored ✨');
                }}
                style={{
                  alignSelf: 'flex-start',
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--accent-primary)',
                  fontSize: '0.7rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  padding: 0,
                  fontFamily: 'inherit',
                }}
              >
                ↺ Restore default labels
              </button>
            )}
          </div>
        )}
        <form onSubmit={handleSaveQuickJournal} style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
          <textarea
            className="input-field"
            rows={2}
            style={{ padding: '8px 11px', fontSize: '0.8rem', resize: 'none' }}
            placeholder="Write a small note, today's achievement, or something to remember..."
            value={quickJournalText}
            onChange={(e) => setQuickJournalText(e.target.value)}
          />
          <button
            type="submit"
            className="btn-primary"
            style={{ background: '#0ea5e9', padding: '8px 12px', fontSize: '0.78rem', borderRadius: 12 }}
          >
            Save Today's Entry 📓
          </button>
        </form>

        {journalEntries.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 230, overflowY: 'auto', marginTop: 2 }}>
            {journalEntries.slice(0, 15).map((entry) => (
              <div
                key={entry.date}
                onClick={() => openCheckInFor(entry.date)}
                style={{
                  padding: '9px 11px',
                  borderRadius: 13,
                  background: 'var(--bg-surface-soft)',
                  border: '1px solid var(--border-subtle)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', fontWeight: 700 }}>
                  <span>{formatShortDate(entry.date)}</span>
                  <span style={{ color: 'var(--text-muted)' }}>Tap to edit</span>
                </div>
                <div style={{ fontSize: '0.77rem', color: 'var(--text-primary)', marginTop: 4, lineHeight: 1.45, whiteSpace: 'pre-line' }}>
                  {entry.notes}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* DAILY WELLNESS CHECK-IN SHEET */}
      {showLogSheet && (
        <div className="sheet-backdrop" onClick={() => setShowLogSheet(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>Wellness Check-In · {formatShortDate(selectedDate)}</h3>
              <button className="icon-btn" aria-label="Close" onClick={() => setShowLogSheet(false)}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>Mood &amp; Mindset</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {MOOD_OPTIONS.map((m) => (
                    <button
                      key={m.label}
                      type="button"
                      className={`pill-chip ${mood.includes(m.label) ? 'active' : ''}`}
                      style={{ padding: '6px 11px', fontSize: '0.74rem' }}
                      onClick={() => toggleMood(m.label)}
                    >
                      {m.emoji} {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>Body &amp; Recovery</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {BODY_STATE_OPTIONS.map((s) => (
                    <button
                      key={s.label}
                      type="button"
                      className={`pill-chip ${bodyStates.includes(s.label) ? 'active' : ''}`}
                      style={{ padding: '6px 11px', fontSize: '0.74rem' }}
                      onClick={() => {
                        if (s.label === 'Feeling great') {
                          setBodyStates(['Feeling great']);
                        } else {
                          const withoutGreat = bodyStates.filter((x) => x !== 'Feeling great');
                          if (withoutGreat.includes(s.label)) {
                            const next = withoutGreat.filter((x) => x !== s.label);
                            setBodyStates(next.length ? next : ['Feeling great']);
                          } else {
                            setBodyStates([...withoutGreat, s.label]);
                          }
                        }
                      }}
                    >
                      {s.emoji} {s.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div style={{ background: 'var(--bg-surface-soft)', padding: 10, borderRadius: 14 }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                    <span><Moon size={12} style={{ verticalAlign: -2 }} /> Sleep</span>
                    <span>{sleepHours}h</span>
                  </div>
                  <input type="range" min={3} max={12} step={0.5} value={sleepHours} onChange={(e) => setSleepHours(Number(e.target.value))} style={{ width: '100%', marginTop: 6 }} />
                </div>
                <div style={{ background: 'var(--bg-surface-soft)', padding: 10, borderRadius: 14 }}>
                  <div style={{ fontSize: '0.72rem', fontWeight: 700, display: 'flex', justifyContent: 'space-between' }}>
                    <span><Sun size={12} style={{ verticalAlign: -2 }} /> Energy</span>
                    <span>{energy}/5</span>
                  </div>
                  <input type="range" min={1} max={5} step={1} value={energy} onChange={(e) => setEnergy(Number(e.target.value))} style={{ width: '100%', marginTop: 6 }} />
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>How was your day?</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                  {(
                    [
                      ['great', '✨ Great'],
                      ['good', '🔥 Good'],
                      ['okay', '☁️ Okay'],
                      ['low', '🌧️ Low'],
                    ] as [DayRating, string][]
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      type="button"
                      className={`pill-chip ${dayRating === val ? 'active' : ''}`}
                      style={{ padding: '7px 4px', fontSize: '0.73rem' }}
                      onClick={() => setDayRating(val)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <textarea
                className="input-field"
                rows={2}
                placeholder="Private journal reflection (wins, gratitude, workout notes)..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />

              <button className="btn-primary" style={{ background: '#0ea5e9' }} onClick={handleSaveCheckIn}>
                <Check size={16} /> Save Check-In
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
