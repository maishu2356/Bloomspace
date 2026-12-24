import React, { useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Calendar,
  CalendarHeart,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Droplets,
  HeartPulse,
  Lock,
  Moon,
  Plus,
  Sparkles,
  Stethoscope,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { AppState, DayRating, FlowLevel, PeriodDailyLog } from '../types';
import {
  addDays,
  diffDays,
  formatShortDate,
  getMonthGrid,
  getShortWeekdayLabel,
  getTodayKey,
  getWeekDates,
  parseDateKey,
} from '../utils/dateUtils';

interface PeriodTrackerPageProps {
  state: AppState;
  onLogPeriodStart: (startDate: string, endDate?: string) => void;
  onDeleteCycle: (cycleId: string) => void;
  onSaveDailyLog: (log: PeriodDailyLog) => void;
  onUpdateJournalTags: (tags: string[]) => void;
  onToast: (msg: string) => void;
}

const DEFAULT_JOURNAL_TAGS = ['💭 Note', '✨ Win', '🙏 Grateful', '🎯 Remember'];

const MOOD_OPTIONS = [
  { label: 'Calm', emoji: '😌' },
  { label: 'Happy', emoji: '😊' },
  { label: 'Focused', emoji: '🧠' },
  { label: 'Empowered', emoji: '✨' },
  { label: 'Sensitive', emoji: '🥺' },
  { label: 'Anxious', emoji: '💭' },
  { label: 'Tired', emoji: '😴' },
];

const SYMPTOM_OPTIONS = [
  { label: 'Everything is fine', emoji: '🌸' },
  { label: 'Cramps', emoji: '⚡' },
  { label: 'Bloating', emoji: '🫧' },
  { label: 'Headache', emoji: '🤕' },
  { label: 'Backache', emoji: '💆‍♀️' },
  { label: 'Cravings', emoji: '🍫' },
  { label: 'Acne', emoji: '✨' },
];

const FLOW_OPTIONS: { val: FlowLevel; label: string; drops: string }[] = [
  { val: 'none', label: 'None', drops: '○' },
  { val: 'spotting', label: 'Spotting', drops: '💧' },
  { val: 'light', label: 'Light', drops: '💧' },
  { val: 'medium', label: 'Medium', drops: '💧💧' },
  { val: 'heavy', label: 'Heavy', drops: '💧💧💧' },
];

const MONTHS_FULL = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

export const PeriodTrackerPage: React.FC<PeriodTrackerPageProps> = ({
  state,
  onLogPeriodStart,
  onDeleteCycle,
  onSaveDailyLog,
  onUpdateJournalTags,
  onToast,
}) => {
  const todayKey = getTodayKey();
  const [unlocked, setUnlocked] = useState(!state.period.pinEnabled);
  const [pinInput, setPinInput] = useState('');
  const [selectedDate, setSelectedDate] = useState(todayKey);

  // Modals
  const [showLogSheet, setShowLogSheet] = useState(false);
  const [showPeriodSheet, setShowPeriodSheet] = useState(false);
  const [showFullCalendar, setShowFullCalendar] = useState(false);
  const [fullCalTab, setFullCalTab] = useState<'month' | 'year'>('month');
  const [calYear, setCalYear] = useState(() => parseDateKey(todayKey).getFullYear());
  const [calMonth, setCalMonth] = useState(() => parseDateKey(todayKey).getMonth());

  // Interactive Health Assistant Self-Assessment
  const [showAssessment, setShowAssessment] = useState(false);
  const [assessStress, setAssessStress] = useState<'low' | 'high'>('high');
  const [assessSleep, setAssessSleep] = useState<'good' | 'irregular'>('irregular');
  const [assessDiet, setAssessDiet] = useState<'stable' | 'changed'>('stable');
  const [assessSymptoms, setAssessSymptoms] = useState<'mild' | 'strong'>('mild');
  const [assessDone, setAssessDone] = useState(false);

  // Add/Edit period dates
  const [periodStartInput, setPeriodStartInput] = useState(todayKey);
  const [periodEndInput, setPeriodEndInput] = useState(todayKey);
  const [periodDateError, setPeriodDateError] = useState<string | null>(null);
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
    const existing = state.period.dailyLogs[todayKey] ?? {
      date: todayKey,
      flow: 'none' as FlowLevel,
      mood: ['Calm'],
      energy: 3,
      sleepHours: 7.5,
      symptoms: ['Everything is fine'],
      dayRating: 'good' as DayRating,
      notes: '',
    };
    const line = `${quickJournalTag}: ${clean}`;
    const mergedNotes = existing.notes ? `${existing.notes}\n${line}` : line;
    onSaveDailyLog({ ...existing, notes: mergedNotes });
    setQuickJournalText('');
    onToast('Saved to your Private Journal 📓');
  };

  // Daily check-in form state
  const existingLog: PeriodDailyLog = state.period.dailyLogs[selectedDate] ?? {
    date: selectedDate,
    flow: 'none',
    mood: ['Calm'],
    energy: 3,
    sleepHours: 7.5,
    symptoms: ['Everything is fine'],
    dayRating: 'good',
    notes: '',
  };

  const [flow, setFlow] = useState<FlowLevel>(existingLog.flow);
  const [mood, setMood] = useState<string[]>(existingLog.mood);
  const [energy, setEnergy] = useState<number>(existingLog.energy);
  const [sleepHours, setSleepHours] = useState<number>(existingLog.sleepHours);
  const [symptoms, setSymptoms] = useState<string[]>(existingLog.symptoms);
  const [dayRating, setDayRating] = useState<DayRating>(existingLog.dayRating);
  const [notes, setNotes] = useState<string>(existingLog.notes ?? '');

  const openLogSheetFor = (dKey: string) => {
    const log = state.period.dailyLogs[dKey] ?? {
      date: dKey,
      flow: 'none',
      mood: ['Calm'],
      energy: 3,
      sleepHours: 7.5,
      symptoms: ['Everything is fine'],
      dayRating: 'good',
      notes: '',
    };
    setSelectedDate(dKey);
    setFlow(log.flow);
    setMood(log.mood);
    setEnergy(log.energy);
    setSleepHours(log.sleepHours);
    setSymptoms(log.symptoms);
    setDayRating(log.dayRating);
    setNotes(log.notes ?? '');
    setShowLogSheet(true);
  };

  // Accurate Cycle Engine (supports normal 21-35d AND long/irregular 40-150d cycles!)
  const cycleData = useMemo(() => {
    const sorted = [...state.period.cycles].sort((a, b) => (a.startDate > b.startDate ? 1 : -1));
    const latest = sorted[sorted.length - 1];

    const completedCycles: {
      id: string;
      startDate: string;
      endDate: string;
      nextStart: string;
      cycleLength: number;
      periodLength: number;
      isNormal: boolean;
    }[] = [];

    for (let i = 0; i < sorted.length - 1; i++) {
      const c = sorted[i];
      const next = sorted[i + 1];
      const len = diffDays(c.startDate, next.startDate);
      const pLen = Math.max(1, diffDays(c.startDate, c.endDate) + 1);
      if (len >= 14 && len <= 220) {
        completedCycles.push({
          id: c.id,
          startDate: c.startDate,
          endDate: c.endDate,
          nextStart: addDays(next.startDate, -1),
          cycleLength: len,
          periodLength: pLen,
          isNormal: len >= 21 && len <= 35,
        });
      }
    }

    const lengths = completedCycles.map((c) => c.cycleLength);
    // Use typical baseline (28d or average of normal cycles, or overall average capped reasonably for prediction)
    const avgCycle =
      lengths.length > 0
        ? Math.round(lengths.reduce((a, b) => a + b, 0) / lengths.length)
        : state.period.averageCycleLength;

    const prevCycleLen = lengths.length > 0 ? lengths[lengths.length - 1] : null;
    const prevPeriodLen = latest
      ? Math.max(1, diffDays(latest.startDate, latest.endDate) + 1)
      : state.period.averagePeriodLength;

    const minLen = lengths.length > 0 ? Math.min(...lengths) : avgCycle;
    const maxLen = lengths.length > 0 ? Math.max(...lengths) : avgCycle;
    const variation = maxLen - minLen;
    const isIrregular = variation > 9 || (prevCycleLen !== null && (prevCycleLen < 21 || prevCycleLen > 35));

    const lastStart = latest ? latest.startDate : addDays(todayKey, -18);
    const currentCycleDay = Math.max(1, diffDays(lastStart, todayKey) + 1);

    // Expected date based on normal/typical cycle length (use 28–35 or avg if regular, so late days show accurately!)
    const predictionSpan = Math.min(35, Math.max(21, avgCycle));
    const nextPeriodDate = addDays(lastStart, predictionSpan);
    const nextPeriodEnd = addDays(nextPeriodDate, prevPeriodLen - 1);
    const daysUntilNext = diffDays(todayKey, nextPeriodDate);
    const daysLate = daysUntilNext < 0 ? Math.abs(daysUntilNext) : 0;

    const ovulationDate = addDays(nextPeriodDate, -14);
    const fertileStart = addDays(ovulationDate, -4);
    const fertileEnd = addDays(ovulationDate, 1);
    const inFertile = todayKey >= fertileStart && todayKey <= fertileEnd;
    const isPeriodNow = latest
      ? todayKey >= latest.startDate && todayKey <= latest.endDate
      : false;

    let phase: 'Menstrual' | 'Follicular' | 'Ovulation' | 'Luteal' | 'Late' = 'Follicular';
    let studyTip = 'Rising estrogen sharpens memory — ideal for aptitude drills & new topics.';
    let bodyTip = 'Great week for Pilates, ab circuits, and balanced protein-rich meals.';

    if (daysLate > 0) {
      phase = 'Late';
      studyTip = 'Be gentle with yourself — stress and sleep shifts are the #1 reason cycles run late.';
      bodyTip = 'Prioritize rest, hydration, and consider logging symptoms or checking in with a gynecologist.';
    } else if (isPeriodNow) {
      phase = 'Menstrual';
      studyTip = 'Keep study blocks gentle (25m Pomodoro) and avoid guilt over a slower pace.';
      bodyTip = 'Warm tea, iron-rich foods, and light stretching help ease cramps.';
    } else if (inFertile) {
      phase = 'Ovulation';
      studyTip = 'Peak verbal clarity & confidence — crush tough problem sets and projects!';
      bodyTip = 'High stamina window: enjoy movement and stay hydrated.';
    } else if (currentCycleDay > predictionSpan - 12) {
      phase = 'Luteal';
      studyTip = 'Detail-oriented phase: great for organizing notes, revision & wrapping projects.';
      bodyTip = 'Prioritize 8h sleep, magnesium-rich snacks, and cozy evening wind-downs.';
    }

    const longCyclesCount = completedCycles.slice(-6).filter((c) => c.cycleLength > 35).length;

    // Top logged symptom pattern
    const symptomCounts = new Map<string, number>();
    Object.values(state.period.dailyLogs).forEach((l) => {
      l.symptoms.forEach((s) => {
        if (s !== 'Everything is fine' && s !== 'Clear') {
          symptomCounts.set(s, (symptomCounts.get(s) ?? 0) + 1);
        }
      });
    });
    const topSymptom = Array.from(symptomCounts.entries()).sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'Cramps';

    return {
      sorted,
      latest,
      completedCycles,
      avgCycle,
      prevCycleLen,
      prevPeriodLen,
      minLen,
      maxLen,
      isIrregular,
      lastStart,
      currentCycleDay,
      nextPeriodDate,
      nextPeriodEnd,
      daysUntilNext,
      daysLate,
      ovulationDate,
      fertileStart,
      fertileEnd,
      inFertile,
      isPeriodNow,
      phase,
      studyTip,
      bodyTip,
      longCyclesCount,
      topSymptom,
    };
  }, [state.period, todayKey]);

  const weekDates = useMemo(() => getWeekDates(todayKey), [todayKey]);
  const monthGrid = useMemo(() => getMonthGrid(calYear, calMonth), [calYear, calMonth]);
  const calMonthLabel = useMemo(
    () => new Date(calYear, calMonth, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    [calYear, calMonth]
  );

  const getDateCycleType = (dKey: string): 'period' | 'predicted' | 'fertile' | 'late' | 'normal' => {
    const isLoggedPeriod = state.period.cycles.some(
      (c) => dKey >= c.startDate && dKey <= c.endDate
    );
    if (isLoggedPeriod) return 'period';

    // Late days (between expected period date and today)
    if (cycleData.daysLate > 0 && dKey >= cycleData.nextPeriodDate && dKey <= todayKey) {
      return 'late';
    }

    if (cycleData.daysLate === 0 && dKey >= cycleData.nextPeriodDate && dKey <= cycleData.nextPeriodEnd) {
      return 'predicted';
    }

    if (dKey >= cycleData.fertileStart && dKey <= cycleData.fertileEnd) {
      return 'fertile';
    }

    return 'normal';
  };

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    if (pinInput === state.period.pinCode) {
      setUnlocked(true);
      setPinInput('');
    } else {
      onToast('Incorrect PIN (default is 1234)');
    }
  };

  const toggleItem = (list: string[], item: string, setter: (v: string[]) => void) => {
    setter(list.includes(item) ? list.filter((x) => x !== item) : [...list, item]);
  };

  const handleSaveLog = () => {
    onSaveDailyLog({
      date: selectedDate,
      flow,
      mood,
      energy,
      sleepHours,
      symptoms,
      dayRating,
      notes: notes.trim() || undefined,
    });
    setShowLogSheet(false);
    onToast('Check-in saved 🌸');
  };

  const handleCopyDoctorSummary = async () => {
    const summary = [
      'BloomSpace Cycle Report (for Gynecologist)',
      `Current Status: ${cycleData.daysLate > 0 ? `Late by ${cycleData.daysLate} days (Cycle Day ${cycleData.currentCycleDay})` : `Cycle Day ${cycleData.currentCycleDay}`}`,
      `Last Period Started: ${cycleData.lastStart}`,
      `Previous Cycle Length: ${cycleData.prevCycleLen ? `${cycleData.prevCycleLen} days` : 'N/A'}`,
      `Cycle Length Variation: ${cycleData.minLen}–${cycleData.maxLen} days (${cycleData.isIrregular ? 'Irregular' : 'Regular'})`,
      `Period Duration: ${cycleData.prevPeriodLen} days`,
      `Recent Cycles: ${cycleData.completedCycles.slice(-4).map((c) => `${formatShortDate(c.startDate)} (${c.cycleLength}d)`).join(', ') || 'None yet'}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      onToast('Gynecologist report copied to clipboard 🩺');
    } catch {
      onToast('Doctor summary ready');
    }
  };

  // PIN LOCK GATE
  if (state.period.pinEnabled && !unlocked) {
    return (
      <div className="card" style={{ textAlign: 'center', padding: '36px 20px', marginTop: 28 }}>
        <Lock size={34} style={{ color: '#f43f5e', marginBottom: 10 }} />
        <h3 style={{ margin: '0 0 6px' }}>Private Wellness Space</h3>
        <p style={{ margin: '0 0 16px', fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
          Enter your 4-digit PIN to open your Cycle Tracker.
        </p>
        <form onSubmit={handleUnlock} style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 220, margin: '0 auto' }}>
          <input
            type="password"
            maxLength={4}
            className="input-field"
            style={{ textAlign: 'center', fontSize: '1.2rem', letterSpacing: '0.35em' }}
            placeholder="••••"
            value={pinInput}
            onChange={(e) => setPinInput(e.target.value)}
          />
          <button type="submit" className="btn-primary">
            Unlock
          </button>
        </form>
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* FLO-STYLE TOP DATE BAR + 7-DAY STRIP */}
      <div className="card" style={{ padding: '12px 10px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10, padding: '0 4px' }}>
          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--text-primary)' }}>
            {parseDateKey(todayKey).toLocaleDateString('en-US', { day: 'numeric', month: 'long' })}
          </span>
          <button
            className="btn-soft"
            style={{ padding: '5px 10px', fontSize: '0.72rem', borderRadius: 999 }}
            onClick={() => {
              setFullCalTab('month');
              setShowFullCalendar(true);
            }}
          >
            <Calendar size={13} /> Month / Year
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, textAlign: 'center' }}>
          {weekDates.map((dKey) => {
            const cType = getDateCycleType(dKey);
            const dNum = parseDateKey(dKey).getDate();
            const isToday = dKey === todayKey;
            const hasLog = Boolean(state.period.dailyLogs[dKey]);

            return (
              <button
                key={dKey}
                onClick={() => openLogSheetFor(dKey)}
                style={{
                  border: 'none',
                  background: 'transparent',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 4,
                  padding: '2px 0',
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                }}
              >
                <span style={{ fontSize: '0.62rem', fontWeight: 700, color: isToday ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                  {isToday ? 'TODAY' : getShortWeekdayLabel(dKey)}
                </span>
                <div
                  style={{
                    width: 32,
                    height: 32,
                    borderRadius: '50%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontSize: '0.78rem',
                    fontWeight: isToday ? 800 : 600,
                    background:
                      cType === 'period'
                        ? '#f43f5e'
                        : cType === 'late'
                        ? '#475569'
                        : isToday
                        ? 'var(--accent-soft)'
                        : 'transparent',
                    color:
                      cType === 'period' || cType === 'late'
                        ? '#ffffff'
                        : cType === 'fertile'
                        ? '#0d9488'
                        : 'var(--text-primary)',
                    border:
                      cType === 'predicted'
                        ? '1.6px dashed #f43f5e'
                        : cType === 'fertile'
                        ? '1.6px solid #14b8a6'
                        : isToday && cType === 'normal'
                        ? '1.6px solid #f43f5e'
                        : '1.5px solid transparent',
                  }}
                >
                  {dNum}
                </div>
                <span
                  style={{
                    width: 4.5,
                    height: 4.5,
                    borderRadius: '50%',
                    background: hasLog ? '#f43f5e' : 'transparent',
                  }}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* FLO HERO STATUS + 3 CIRCULAR QUICK ACTIONS */}
      <div
        className="card"
        style={{
          padding: '24px 16px 20px',
          textAlign: 'center',
          background:
            cycleData.daysLate > 0
              ? 'linear-gradient(160deg, var(--bg-surface) 0%, rgba(100, 116, 139, 0.14) 100%)'
              : 'linear-gradient(160deg, var(--bg-surface) 0%, rgba(244, 114, 182, 0.14) 100%)',
        }}
      >
        <div style={{ fontSize: '0.84rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
          {!cycleData.latest
            ? 'Cycle Tracker'
            : cycleData.daysLate > 0
            ? 'Late for'
            : cycleData.isPeriodNow
            ? 'Period'
            : 'Period in'}
        </div>
        <div
          style={{
            fontSize: !cycleData.latest ? '1.55rem' : '2.35rem',
            fontWeight: 800,
            letterSpacing: '-0.02em',
            margin: '4px 0 4px',
            color: 'var(--text-primary)',
          }}
        >
          {!cycleData.latest
            ? 'Log your last period'
            : cycleData.daysLate > 0
            ? `${cycleData.daysLate} days`
            : cycleData.isPeriodNow
            ? `Day ${cycleData.currentCycleDay}`
            : `${cycleData.daysUntilNext} days`}
        </div>
        <div style={{ fontSize: '0.73rem', color: 'var(--text-muted)', marginBottom: 20 }}>
          {!cycleData.latest
            ? 'Tap Log period below to start tracking your exact cycle'
            : cycleData.daysLate > 0
            ? `Current cycle: Day ${cycleData.currentCycleDay}`
            : cycleData.inFertile
            ? 'Fertile window · High chance'
            : `Expected ${formatShortDate(cycleData.nextPeriodDate)} · ${cycleData.phase} phase`}
        </div>

        {/* 3 Flo Circular Action Buttons */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 24 }}>
          <button
            onClick={() => {
              setPeriodStartInput(todayKey);
              setPeriodEndInput(todayKey);
              setPeriodDateError(null);
              setShowPeriodSheet(true);
            }}
            style={{
              border: 'none',
              background: 'transparent',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
              fontFamily: 'inherit',
              color: 'var(--text-primary)',
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                background: '#f43f5e',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 8px 18px rgba(244, 63, 94, 0.32)',
              }}
            >
              <Droplets size={21} />
            </div>
            <span style={{ fontSize: '0.72rem', fontWeight: 600 }}>Log period</span>
          </button>

          <button
            onClick={() => openLogSheetFor(todayKey)}
            style={{
              border: 'none',
              background: 'transparent',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              gap: 6,
              cursor: 'pointer',
              fontFamily: 'inherit',
              color: 'var(--text-primary)',
            }}
          >
            <div
              style={{
                width: 48,
                height: 48,
                borderRadius: '50%',
                background: 'var(--bg-surface)',
                color: 'var(--text-primary)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: 'var(--shadow-soft)',
              }}
            >
              <Plus size={22} />
            </div>
            <span style={{ fontSize: '0.72rem', fontWeight: 600 }}>Symptoms</span>
          </button>
        </div>
      </div>

      {/* FLO "MY CYCLES" STATUS + HEALTH ASSISTANT (Screenshot 4) */}
      <div className="card" style={{ padding: '16px 15px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ fontWeight: 800, fontSize: '0.96rem' }}>My cycles</div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 9, borderBottom: '1px solid var(--border-subtle)' }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Previous cycle length</div>
              <div style={{ fontSize: '1rem', fontWeight: 800, marginTop: 2 }}>
                {cycleData.prevCycleLen ? `${cycleData.prevCycleLen} days` : `${cycleData.avgCycle} days`}
              </div>
            </div>
            {cycleData.prevCycleLen !== null && (cycleData.prevCycleLen < 21 || cycleData.prevCycleLen > 35) ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.7rem', fontWeight: 800, color: '#d97706' }}>
                <AlertTriangle size={14} /> ABNORMAL
              </span>
            ) : (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.7rem', fontWeight: 800, color: '#10b981' }}>
                <CheckCircle2 size={14} /> NORMAL
              </span>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingBottom: 9, borderBottom: '1px solid var(--border-subtle)' }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Previous period length</div>
              <div style={{ fontSize: '1rem', fontWeight: 800, marginTop: 2 }}>
                {cycleData.prevPeriodLen} days
              </div>
            </div>
            {cycleData.prevPeriodLen >= 2 && cycleData.prevPeriodLen <= 7 ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.7rem', fontWeight: 800, color: '#10b981' }}>
                <CheckCircle2 size={14} /> NORMAL
              </span>
            ) : (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.7rem', fontWeight: 800, color: '#d97706' }}>
                <AlertTriangle size={14} /> CHECK
              </span>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>Cycle length variation</div>
              <div style={{ fontSize: '1rem', fontWeight: 800, marginTop: 2 }}>
                {cycleData.minLen === cycleData.maxLen
                  ? `${cycleData.minLen} days`
                  : `${cycleData.minLen}–${cycleData.maxLen} days`}
              </div>
            </div>
            {cycleData.isIrregular ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.7rem', fontWeight: 800, color: '#d97706' }}>
                <AlertTriangle size={14} /> IRREGULAR
              </span>
            ) : (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: '0.7rem', fontWeight: 800, color: '#10b981' }}>
                <CheckCircle2 size={14} /> REGULAR
              </span>
            )}
          </div>
        </div>

        {/* Bloom Health Assistant Callout */}
        <div
          style={{
            marginTop: 4,
            background: 'var(--bg-surface-soft)',
            borderRadius: 16,
            padding: '12px 13px',
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ fontWeight: 700, fontSize: '0.84rem' }}>Cycle Health Assistant</div>
          <div style={{ fontSize: '0.77rem', color: 'var(--text-secondary)', lineHeight: 1.45 }}>
            {cycleData.isIrregular || cycleData.daysLate > 3
              ? 'Are your periods difficult to predict or delayed? Take a quick self-assessment to see possible causes & whether to visit a gynecologist.'
              : 'Understand how stress, sleep, and lifestyle affect your cycle rhythm.'}
          </div>
          <button
            className="btn-primary"
            style={{ background: '#f43f5e', borderRadius: 999, padding: '10px 14px', fontSize: '0.8rem' }}
            onClick={() => {
              setAssessDone(false);
              setShowAssessment(true);
            }}
          >
            Start self-assessment
          </button>
          <div style={{ fontSize: '0.66rem', color: 'var(--text-muted)', textAlign: 'center' }}>
            NOTE: BloomSpace is not a medical diagnostic tool
          </div>
        </div>
      </div>

      {/* FLO "CYCLE HISTORY" WITH DOT TIMELINES (Screenshot 5) */}
      <div className="card" style={{ padding: '15px 15px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontWeight: 800, fontSize: '0.94rem' }}>Cycle history</span>
          <button
            className="btn-soft"
            style={{ padding: '5px 10px', fontSize: '0.72rem', borderRadius: 999 }}
            onClick={() => {
              setPeriodStartInput(todayKey);
              setPeriodEndInput(todayKey);
              setPeriodDateError(null);
              setShowPeriodSheet(true);
            }}
          >
            <Plus size={12} /> Add past cycle
          </button>
        </div>

        {/* Current ongoing cycle */}
        {cycleData.latest && (
          <div style={{ paddingBottom: 10, borderBottom: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                  Current cycle: {cycleData.currentCycleDay} days
                </div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                  Started {formatShortDate(cycleData.latest.startDate)}
                </div>
              </div>
              <button
                className="icon-btn"
                title="Remove cycle"
                style={{ width: 28, height: 28, color: 'var(--text-muted)' }}
                onClick={() => {
                  onDeleteCycle(cycleData.latest!.id);
                  onToast('Cycle removed');
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
            <div style={{ display: 'flex', gap: 3, marginTop: 8, flexWrap: 'wrap' }}>
              {Array.from({ length: Math.min(28, cycleData.currentCycleDay) }, (_, idx) => {
                const isPeriodDot = idx < cycleData.prevPeriodLen;
                const isFertileDot = idx >= 11 && idx <= 16;
                return (
                  <span
                    key={idx}
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: '50%',
                      background: isPeriodDot ? '#f43f5e' : isFertileDot ? '#14b8a6' : 'var(--border-subtle)',
                    }}
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Completed past cycles */}
        {cycleData.completedCycles.slice(-4).reverse().map((cyc) => (
          <div key={cyc.id} style={{ paddingBottom: 10, borderBottom: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{cyc.cycleLength} days</div>
                <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                  {formatShortDate(cyc.startDate)} – {formatShortDate(cyc.nextStart)}
                </div>
              </div>
              <button
                className="icon-btn"
                title="Remove cycle"
                style={{ width: 28, height: 28, color: 'var(--text-muted)' }}
                onClick={() => {
                  onDeleteCycle(cyc.id);
                  onToast('Cycle removed');
                }}
              >
                <Trash2 size={14} />
              </button>
            </div>
            <div style={{ display: 'flex', gap: 3, marginTop: 7, flexWrap: 'wrap' }}>
              {Array.from({ length: Math.min(28, cyc.cycleLength) }, (_, idx) => (
                <span
                  key={idx}
                  style={{
                    width: 7,
                    height: 7,
                    borderRadius: '50%',
                    background: idx < cyc.periodLength ? '#f43f5e' : 'var(--border-subtle)',
                  }}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* FLO "CYCLE TRENDS" LINE GRAPH WITH NORMAL RANGE BAND (Screenshot 6) */}
      {cycleData.completedCycles.length >= 2 && (
        <div className="card" style={{ padding: '15px 14px' }}>
          <div style={{ fontWeight: 800, fontSize: '0.94rem', marginBottom: 4 }}>Cycle trends</div>
          <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)', marginBottom: 12 }}>
            {cycleData.longCyclesCount > 0
              ? `${cycleData.longCyclesCount} of your last ${Math.min(6, cycleData.completedCycles.length)} complete cycles were long (>35 days).`
              : 'Your recent cycles are within the typical 21–35 day range.'}
          </div>

          {(() => {
            const pts = cycleData.completedCycles.slice(-6);
            const maxY = Math.max(45, ...pts.map((p) => p.cycleLength) ) + 10;
            const minY = 15;
            const w = 320;
            const h = 128;
            const padX = 24;
            const padY = 16;
            const toY = (val: number) => h - padY - ((val - minY) / (maxY - minY)) * (h - padY * 2);
            const stepX = pts.length > 1 ? (w - padX * 2) / (pts.length - 1) : 0;
            const coords = pts.map((p, idx) => ({
              x: padX + idx * stepX,
              y: toY(p.cycleLength),
              val: p.cycleLength,
              label: formatShortDate(p.startDate),
            }));
            const bandTop = toY(35);
            const bandHeight = Math.max(8, toY(21) - bandTop);

            return (
              <>
                <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 136, overflow: 'visible' }}>
                  {/* Shaded Normal Range (21–35 days) */}
                  <rect
                    x={padX - 10}
                    y={bandTop}
                    width={w - (padX - 10) * 2}
                    height={bandHeight}
                    fill="rgba(148, 163, 184, 0.16)"
                    rx="4"
                  />
                  <polyline
                    fill="none"
                    stroke="#64748b"
                    strokeWidth="2.4"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={coords.map((c) => `${c.x},${c.y}`).join(' ')}
                  />
                  {coords.map((c, idx) => (
                    <g key={idx}>
                      <circle cx={c.x} cy={c.y} r={4.2} fill="#475569" stroke="var(--bg-surface)" strokeWidth="2" />
                      <text
                        x={c.x}
                        y={c.y - 9}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight="700"
                        fill="var(--text-primary)"
                      >
                        {c.val}
                      </text>
                      <text
                        x={c.x}
                        y={h - 1}
                        textAnchor="middle"
                        fontSize="8.5"
                        fill="var(--text-muted)"
                      >
                        {c.label}
                      </text>
                    </g>
                  ))}
                </svg>
                <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 4 }}>
                  ▬ Shaded band: Within a normal range (21–35 days)
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* MOOD VS SLEEP CORRELATION + PRIVATE JOURNAL HISTORY */}
      {(() => {
        const allLogs = Object.values(state.period.dailyLogs).sort((a, b) => (a.date < b.date ? 1 : -1));
        const ratingGroups: { key: DayRating; label: string; emoji: string; color: string }[] = [
          { key: 'great', label: 'Great', emoji: '✨', color: '#10b981' },
          { key: 'good', label: 'Good', emoji: '🌸', color: '#38bdf8' },
          { key: 'okay', label: 'Okay', emoji: '☁️', color: '#f59e0b' },
          { key: 'low', label: 'Low', emoji: '🌧️', color: '#f43f5e' },
        ];
        const sleepStats = ratingGroups.map((g) => {
          const matched = allLogs.filter((l) => l.dayRating === g.key);
          const avg = matched.length
            ? Number((matched.reduce((s, l) => s + l.sleepHours, 0) / matched.length).toFixed(1))
            : 0;
          return { ...g, avg, count: matched.length };
        });
        const journalEntries = allLogs.filter((l) => Boolean(l.notes?.trim()));

        return (
          <>
            <div className="card" style={{ padding: '15px 15px', display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontWeight: 800, fontSize: '0.92rem' }}>🌙 Mood vs. Sleep Correlation</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)' }}>
                Compare your average sleep hours across how your day felt (personal tracking — not medical advice).
              </div>
              {allLogs.length === 0 ? (
                <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', padding: '6px 0' }}>
                  Log a few daily check-ins (Symptoms / Mood) to see your Mood vs. Sleep chart!
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {sleepStats.map((row) => (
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

            <div className="card" style={{ padding: '15px 15px', display: 'flex', flexDirection: 'column', gap: 9 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={{ fontWeight: 800, fontSize: '0.92rem' }}>📓 Private Journal</span>
                <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>
                  {journalEntries.length} {journalEntries.length === 1 ? 'day' : 'days'}
                </span>
              </div>

              {/* Daily Note / Achievement / Reflection Composer */}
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
                      style={{ padding: '6px 11px', fontSize: '0.74rem' }}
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
                  style={{ padding: '8px 12px', fontSize: '0.78rem', borderRadius: 12 }}
                >
                  Save Today's Entry 📓
                </button>
              </form>

              {journalEntries.length > 0 && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7, maxHeight: 220, overflowY: 'auto', marginTop: 2 }}>
                  {journalEntries.slice(0, 15).map((entry) => (
                    <div
                      key={entry.date}
                      onClick={() => openLogSheetFor(entry.date)}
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
          </>
        );
      })()}

      {/* MEDICAL & CONTRACEPTIVE DISCLAIMER (TC-014) */}
      <div
        className="card"
        style={{
          padding: '12px 14px',
          background: 'rgba(245, 158, 11, 0.08)',
          border: '1px solid rgba(245, 158, 11, 0.35)',
          fontSize: '0.73rem',
          lineHeight: 1.48,
          color: 'var(--text-secondary)',
          display: 'flex',
          alignItems: 'flex-start',
          gap: 9,
        }}
      >
        <AlertTriangle size={16} style={{ color: '#d97706', flexShrink: 0, marginTop: 1 }} />
        <div>
          <strong style={{ color: 'var(--text-primary)' }}>Medical &amp; Contraceptive Disclaimer:</strong>{' '}
          Cycle, period, and fertile/ovulation predictions are estimates only based on your logged dates. Do <b>not</b> use BloomSpace as medical advice, diagnosis, or contraception/birth control. Consult a qualified healthcare professional for medical concerns.
        </div>
      </div>

      {/* MY DAILY INSIGHTS CAROUSEL */}
      <div>
        <div className="section-title" style={{ marginTop: 2 }}>
          My daily insights · Today
        </div>
        <div className="h-scroll" style={{ gap: 10 }}>
          <div className="card" style={{ minWidth: 195, maxWidth: 195, padding: 14, background: 'linear-gradient(145deg, var(--bg-surface), rgba(244, 114, 182, 0.12))' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#e11d48', textTransform: 'uppercase' }}>
              <Sparkles size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
              Study Match
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', margin: '6px 0 4px' }}>{cycleData.phase} Phase</div>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>{cycleData.studyTip}</div>
          </div>

          <div className="card" style={{ minWidth: 195, maxWidth: 195, padding: 14, background: 'linear-gradient(145deg, var(--bg-surface), rgba(20, 184, 166, 0.12))' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0d9488', textTransform: 'uppercase' }}>
              <HeartPulse size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
              Body Care
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', margin: '6px 0 4px' }}>Wellness Tip</div>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>{cycleData.bodyTip}</div>
          </div>

          <div className="card" style={{ minWidth: 185, maxWidth: 185, padding: 14, background: 'linear-gradient(145deg, var(--bg-surface), rgba(139, 92, 246, 0.12))' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#7c3aed', textTransform: 'uppercase' }}>
              <Activity size={12} style={{ verticalAlign: -2, marginRight: 4 }} />
              Top Pattern
            </div>
            <div style={{ fontWeight: 700, fontSize: '0.85rem', margin: '6px 0 4px' }}>{cycleData.topSymptom}</div>
            <div style={{ fontSize: '0.73rem', color: 'var(--text-secondary)', lineHeight: 1.4 }}>
              Keep logging symptoms to uncover your personal monthly patterns.
            </div>
          </div>
        </div>
      </div>

      {/* FULL MONTH & 12-MONTH YEAR CALENDAR MODAL (Screenshots 2 & 3) */}
      {showFullCalendar && (
        <div className="sheet-backdrop" onClick={() => setShowFullCalendar(false)}>
          <div className="sheet-panel" style={{ maxHeight: '90%' }} onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <div style={{ display: 'inline-flex', background: 'var(--bg-surface-soft)', borderRadius: 999, padding: 3 }}>
                {(['month', 'year'] as const).map((tab) => (
                  <button
                    key={tab}
                    onClick={() => setFullCalTab(tab)}
                    style={{
                      border: 'none',
                      borderRadius: 999,
                      padding: '5px 16px',
                      fontSize: '0.78rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      fontFamily: 'inherit',
                      background: fullCalTab === tab ? 'var(--bg-surface)' : 'transparent',
                      color: 'var(--text-primary)',
                      boxShadow: fullCalTab === tab ? 'var(--shadow-soft)' : 'none',
                    }}
                  >
                    {tab === 'month' ? 'Month' : 'Year'}
                  </button>
                ))}
              </div>
              <button className="icon-btn" onClick={() => setShowFullCalendar(false)}>
                <X size={20} />
              </button>
            </div>

            {fullCalTab === 'month' ? (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <button
                    className="icon-btn"
                    onClick={() => {
                      if (calMonth === 0) {
                        setCalYear((y) => y - 1);
                        setCalMonth(11);
                      } else {
                        setCalMonth((m) => m - 1);
                      }
                    }}
                  >
                    <ChevronLeft size={18} />
                  </button>
                  <span style={{ fontWeight: 800, fontSize: '0.96rem' }}>{calMonthLabel}</span>
                  <button
                    className="icon-btn"
                    onClick={() => {
                      if (calMonth === 11) {
                        setCalYear((y) => y + 1);
                        setCalMonth(0);
                      } else {
                        setCalMonth((m) => m + 1);
                      }
                    }}
                  >
                    <ChevronRight size={18} />
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', textAlign: 'center', marginBottom: 6 }}>
                  {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((w, i) => (
                    <span key={i} style={{ fontSize: '0.68rem', fontWeight: 700, color: 'var(--text-muted)' }}>
                      {w}
                    </span>
                  ))}
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: 7, textAlign: 'center' }}>
                  {monthGrid.map((cell) => {
                    const cType = getDateCycleType(cell.dateKey);
                    const dNum = parseDateKey(cell.dateKey).getDate();
                    const isToday = cell.dateKey === todayKey;
                    const hasLog = Boolean(state.period.dailyLogs[cell.dateKey]);
                    return (
                      <button
                        key={cell.dateKey}
                        onClick={() => {
                          setShowFullCalendar(false);
                          openLogSheetFor(cell.dateKey);
                        }}
                        style={{
                          border: 'none',
                          background: 'transparent',
                          opacity: cell.inMonth ? 1 : 0.22,
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 2,
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                        }}
                      >
                        <div
                          style={{
                            width: 34,
                            height: 34,
                            borderRadius: '50%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontSize: '0.78rem',
                            fontWeight: isToday ? 800 : 600,
                            background:
                              cType === 'period'
                                ? '#f43f5e'
                                : cType === 'late'
                                ? '#475569'
                                : isToday
                                ? 'var(--accent-soft)'
                                : 'transparent',
                            color:
                              cType === 'period' || cType === 'late'
                                ? '#ffffff'
                                : cType === 'fertile'
                                ? '#0d9488'
                                : 'var(--text-primary)',
                            border:
                              cType === 'predicted'
                                ? '1.6px dashed #f43f5e'
                                : cType === 'fertile'
                                ? '1.6px solid #14b8a6'
                                : '1.5px solid transparent',
                          }}
                        >
                          {dNum}
                        </div>
                        <span style={{ width: 4, height: 4, borderRadius: '50%', background: hasLog ? '#8b5cf6' : 'transparent' }} />
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              /* 12-MONTH YEAR OVERVIEW (Screenshot 3!) */
              <div>
                <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 16, marginBottom: 12 }}>
                  <button className="icon-btn" onClick={() => setCalYear((y) => y - 1)}>
                    <ChevronLeft size={18} />
                  </button>
                  <span style={{ fontWeight: 800, fontSize: '1.05rem' }}>{calYear}</span>
                  <button className="icon-btn" onClick={() => setCalYear((y) => y + 1)}>
                    <ChevronRight size={18} />
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 10 }}>
                  {MONTHS_FULL.map((mName, mIdx) => {
                    const daysInM = new Date(calYear, mIdx + 1, 0).getDate();
                    const firstDow = new Date(calYear, mIdx, 1).getDay();
                    const offset = firstDow === 0 ? 6 : firstDow - 1;
                    return (
                      <div
                        key={mName}
                        onClick={() => {
                          setCalMonth(mIdx);
                          setFullCalTab('month');
                        }}
                        style={{
                          background: 'var(--bg-surface-soft)',
                          borderRadius: 12,
                          padding: '7px 5px',
                          cursor: 'pointer',
                        }}
                      >
                        <div style={{ fontSize: '0.68rem', fontWeight: 800, textAlign: 'center', marginBottom: 5 }}>
                          {mName}
                        </div>
                        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 1.5, textAlign: 'center' }}>
                          {Array.from({ length: offset }, (_, idx) => (
                            <span key={`e-${idx}`} />
                          ))}
                          {Array.from({ length: daysInM }, (_, dIdx) => {
                            const dKey = `${calYear}-${String(mIdx + 1).padStart(2, '0')}-${String(dIdx + 1).padStart(2, '0')}`;
                            const cType = getDateCycleType(dKey);
                            return (
                              <span
                                key={dKey}
                                style={{
                                  fontSize: '0.5rem',
                                  lineHeight: '13px',
                                  borderRadius: '50%',
                                  fontWeight: cType !== 'normal' ? 800 : 500,
                                  background:
                                    cType === 'period'
                                      ? '#f43f5e'
                                      : cType === 'late'
                                      ? '#475569'
                                      : 'transparent',
                                  color:
                                    cType === 'period' || cType === 'late'
                                      ? '#ffffff'
                                      : cType === 'fertile'
                                      ? '#0d9488'
                                      : 'var(--text-secondary)',
                                }}
                              >
                                {dIdx + 1}
                              </span>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Calendar Indicator Legend & Disclaimer (TC-014) */}
            <div
              style={{
                display: 'flex',
                flexWrap: 'wrap',
                gap: '6px 12px',
                marginTop: 12,
                padding: '9px 11px',
                borderRadius: 12,
                background: 'var(--bg-surface-soft)',
                fontSize: '0.68rem',
                color: 'var(--text-secondary)',
              }}
            >
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#f43f5e' }} /> Logged Period
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', border: '1.5px dashed #f43f5e' }} /> Predicted Period
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', border: '1.5px solid #14b8a6' }} /> Fertile / Ovulation Est.
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, borderRadius: '50%', background: '#475569' }} /> Late Day
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 6, height: 6, borderRadius: '50%', background: '#8b5cf6' }} /> Logged Symptom
              </span>
            </div>

            <div style={{ fontSize: '0.67rem', color: 'var(--text-muted)', marginTop: 8, lineHeight: 1.4, textAlign: 'center' }}>
              ⚠️ Estimates only — not for medical diagnosis or contraception.
            </div>

            <button
              className="btn-primary"
              style={{ width: '100%', marginTop: 10, background: '#f43f5e', borderRadius: 999 }}
              onClick={() => {
                setShowFullCalendar(false);
                setPeriodDateError(null);
                setShowPeriodSheet(true);
              }}
            >
              Edit period dates
            </button>
          </div>
        </div>
      )}

      {/* INTERACTIVE HEALTH ASSISTANT SELF-ASSESSMENT MODAL */}
      {showAssessment && (
        <div className="sheet-backdrop" onClick={() => setShowAssessment(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>Cycle Self-Assessment 🩺</h3>
              <button className="icon-btn" onClick={() => setShowAssessment(false)}>
                <X size={20} />
              </button>
            </div>

            {!assessDone ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>1. Have you been under academic or emotional stress lately?</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className={`pill-chip ${assessStress === 'high' ? 'active' : ''}`} onClick={() => setAssessStress('high')}>Yes, high stress</button>
                    <button className={`pill-chip ${assessStress === 'low' ? 'active' : ''}`} onClick={() => setAssessStress('low')}>Not really</button>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>2. Has your sleep schedule been irregular?</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className={`pill-chip ${assessSleep === 'irregular' ? 'active' : ''}`} onClick={() => setAssessSleep('irregular')}>Yes, late nights</button>
                    <button className={`pill-chip ${assessSleep === 'good' ? 'active' : ''}`} onClick={() => setAssessSleep('good')}>Mostly 7–8h</button>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>3. Any recent weight, diet, or intense workout changes?</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className={`pill-chip ${assessDiet === 'changed' ? 'active' : ''}`} onClick={() => setAssessDiet('changed')}>Yes</button>
                    <button className={`pill-chip ${assessDiet === 'stable' ? 'active' : ''}`} onClick={() => setAssessDiet('stable')}>Stable</button>
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, marginBottom: 6 }}>4. Experiencing severe cramps, persistent acne, or fatigue?</div>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className={`pill-chip ${assessSymptoms === 'strong' ? 'active' : ''}`} onClick={() => setAssessSymptoms('strong')}>Yes</button>
                    <button className={`pill-chip ${assessSymptoms === 'mild' ? 'active' : ''}`} onClick={() => setAssessSymptoms('mild')}>Mild / None</button>
                  </div>
                </div>
                <button className="btn-primary" style={{ background: '#f43f5e' }} onClick={() => setAssessDone(true)}>
                  See My Guidance
                </button>
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
                <div className="card" style={{ background: 'var(--bg-surface-soft)', padding: 12, fontSize: '0.79rem', lineHeight: 1.5 }}>
                  <b>Possible Contributing Factors:</b>
                  <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
                    {assessStress === 'high' && <li>Elevated stress hormones (cortisol) can delay ovulation.</li>}
                    {assessSleep === 'irregular' && <li>Irregular sleep shifts melatonin & reproductive rhythms.</li>}
                    {assessDiet === 'changed' && <li>Sudden diet or workout intensity shifts can lengthen cycles.</li>}
                    {(cycleData.isIrregular || cycleData.daysLate >= 7 || assessSymptoms === 'strong') && (
                      <li>Persistent long cycles (&gt;35 days) or irregular variations can be linked to hormonal patterns like PCOS or thyroid imbalance.</li>
                    )}
                  </ul>
                </div>
                <div style={{ background: 'rgba(244, 63, 94, 0.1)', padding: 12, borderRadius: 14, fontSize: '0.78rem', lineHeight: 1.45 }}>
                  <b>Gynecologist Recommendation:</b> Because your cycle history shows {cycleData.daysLate >= 7 ? `a ${cycleData.daysLate}-day delay` : cycleData.isIrregular ? 'irregular cycle lengths' : 'patterns worth tracking'}, consulting a qualified gynecologist for a simple hormone/ultrasound check is the safest next step.
                </div>
                <button className="btn-primary" style={{ background: '#f43f5e' }} onClick={handleCopyDoctorSummary}>
                  <Stethoscope size={15} /> Copy Cycle Report for Gynecologist
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* LOG / EDIT PERIOD DATES SHEET */}
      {showPeriodSheet && (
        <div className="sheet-backdrop" onClick={() => setShowPeriodSheet(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>Log Period Dates 🩸</h3>
              <button className="icon-btn" aria-label="Close" onClick={() => setShowPeriodSheet(false)}>
                <X size={20} />
              </button>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>Start Date</label>
                  <input
                    type="date"
                    className="input-field"
                    value={periodStartInput}
                    max={todayKey}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPeriodStartInput(val);
                      setPeriodDateError(null);
                      const suggestedEnd = addDays(val, 4);
                      setPeriodEndInput(suggestedEnd > todayKey ? todayKey : suggestedEnd);
                    }}
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', fontWeight: 700, color: 'var(--text-secondary)' }}>End Date</label>
                  <input
                    type="date"
                    className="input-field"
                    value={periodEndInput}
                    min={periodStartInput}
                    max={todayKey}
                    onChange={(e) => {
                      setPeriodEndInput(e.target.value);
                      setPeriodDateError(null);
                    }}
                  />
                </div>
              </div>
              {periodDateError && (
                <div
                  role="alert"
                  style={{
                    background: 'rgba(225, 29, 72, 0.1)',
                    color: '#e11d48',
                    padding: '8px 11px',
                    borderRadius: 11,
                    fontSize: '0.75rem',
                    fontWeight: 600,
                  }}
                >
                  {periodDateError}
                </div>
              )}
              <button
                className="btn-primary"
                style={{ background: '#f43f5e' }}
                onClick={() => {
                  if (!periodStartInput) {
                    setPeriodDateError('Please choose a period start date.');
                    return;
                  }
                  if (periodStartInput > todayKey) {
                    setPeriodDateError('Period start date cannot be in the future.');
                    return;
                  }
                  if (!periodEndInput) {
                    setPeriodDateError('Please choose a period end date.');
                    return;
                  }
                  if (periodEndInput < periodStartInput) {
                    setPeriodDateError('End date cannot be earlier than start date.');
                    return;
                  }
                  if (periodEndInput > todayKey) {
                    setPeriodDateError('Period end date cannot be in the future.');
                    return;
                  }
                  setPeriodDateError(null);
                  onLogPeriodStart(periodStartInput, periodEndInput);
                  setShowPeriodSheet(false);
                  onToast(`Period logged (${formatShortDate(periodStartInput)} – ${formatShortDate(periodEndInput)}) 🩸`);
                }}
              >
                <Droplets size={16} /> Save Period Dates
              </button>
            </div>
          </div>
        </div>
      )}

      {/* SYMPTOMS, MOOD & SLEEP CHECK-IN SHEET */}
      {showLogSheet && (
        <div className="sheet-backdrop" onClick={() => setShowLogSheet(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>
                <CalendarHeart size={16} style={{ verticalAlign: -3, marginRight: 6, color: '#f43f5e' }} />
                Check-in · {formatShortDate(selectedDate)}
              </h3>
              <button className="icon-btn" onClick={() => setShowLogSheet(false)}>
                <X size={20} />
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>Menstrual Flow</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {FLOW_OPTIONS.map((f) => (
                    <button
                      key={f.val}
                      className={`pill-chip ${flow === f.val ? 'active' : ''}`}
                      style={{ padding: '6px 11px', fontSize: '0.74rem' }}
                      onClick={() => setFlow(f.val)}
                    >
                      {f.drops} {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>Mood</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {MOOD_OPTIONS.map((m) => (
                    <button
                      key={m.label}
                      className={`pill-chip ${mood.includes(m.label) ? 'active' : ''}`}
                      style={{ padding: '6px 11px', fontSize: '0.74rem' }}
                      onClick={() => toggleItem(mood, m.label, setMood)}
                    >
                      {m.emoji} {m.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>Symptoms</div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {SYMPTOM_OPTIONS.map((s) => (
                    <button
                      key={s.label}
                      className={`pill-chip ${symptoms.includes(s.label) ? 'active' : ''}`}
                      style={{ padding: '6px 11px', fontSize: '0.74rem' }}
                      onClick={() => {
                        if (s.label === 'Everything is fine') {
                          setSymptoms(['Everything is fine']);
                        } else {
                          const withoutFine = symptoms.filter((x) => x !== 'Everything is fine');
                          if (withoutFine.includes(s.label)) {
                            const next = withoutFine.filter((x) => x !== s.label);
                            setSymptoms(next.length ? next : ['Everything is fine']);
                          } else {
                            setSymptoms([...withoutFine, s.label]);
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
                      ['good', '🌸 Good'],
                      ['okay', '☁️ Okay'],
                      ['low', '🌧️ Low'],
                    ] as [DayRating, string][]
                  ).map(([val, lbl]) => (
                    <button
                      key={val}
                      className={`pill-chip ${dayRating === val ? 'active' : ''}`}
                      style={{ padding: '7px 4px', fontSize: '0.73rem' }}
                      onClick={() => setDayRating(val)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              <input className="input-field" placeholder="Optional note..." value={notes} onChange={(e) => setNotes(e.target.value)} />

              <button className="btn-primary" style={{ background: '#f43f5e' }} onClick={handleSaveLog}>
                <Check size={16} /> Apply & Save
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
