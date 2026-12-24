import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  Ban,
  Bell,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Flag,
  Flame,
  ListChecks,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { AppState, Habit, HabitPriorityLevel, HabitScheduleType, HabitStatus } from '../types';
import {
  addDays,
  getMonthGrid,
  getScheduleLabel,
  getShortWeekdayLabel,
  getTodayKey,
  getWeekDates,
  isHabitScheduledOnDate,
  parseDateKey,
} from '../utils/dateUtils';

interface HabitsPageProps {
  state: AppState;
  onSetHabitStatus: (habitId: string, dateKey: string, status: HabitStatus | undefined) => void;
  onAddHabit: (habit: Habit) => void;
  onUpdateHabit: (habitId: string, patch: Partial<Habit>) => void;
  onDeleteHabit: (habitId: string) => void;
  onUpdateHabitCategories: (categories: string[]) => void;
  onToast: (msg: string) => void;
}

type HabitView = 'today' | 'calendar' | 'matrix' | 'insights';
type InsightsRange = 'weekly' | 'monthly' | 'yearly';

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

const DAY_BUTTONS = [
  { label: 'M', val: 1 },
  { label: 'Tu', val: 2 },
  { label: 'W', val: 3 },
  { label: 'Th', val: 4 },
  { label: 'F', val: 5 },
  { label: 'Sa', val: 6 },
  { label: 'Su', val: 0 },
];

const DEFAULT_HABIT_TABS = [
  'morning',
  'study',
  'fitness',
  'wellness',
  'self-care',
  'detox',
  'work',
  'night',
  'personal',
];

const PRIORITY_META: Record<HabitPriorityLevel, { color: string; label: string; rank: number }> = {
  high: { color: '#f43f5e', label: 'High', rank: 3 },
  medium: { color: '#f59e0b', label: 'Medium', rank: 2 },
  low: { color: '#3b82f6', label: 'Low', rank: 1 },
  none: { color: 'var(--text-muted)', label: 'None', rank: 0 },
};

const CATEGORY_ICON_BG: Record<string, string> = {
  morning: 'rgba(251, 191, 36, 0.16)',
  study: 'rgba(102, 126, 234, 0.15)',
  fitness: 'rgba(249, 115, 22, 0.15)',
  wellness: 'rgba(16, 185, 129, 0.15)',
  'self-care': 'rgba(244, 114, 182, 0.16)',
  detox: 'rgba(228, 114, 157, 0.16)',
  work: 'rgba(59, 130, 246, 0.15)',
  night: 'rgba(139, 92, 246, 0.16)',
  personal: 'rgba(20, 184, 166, 0.15)',
};

function getHabitPriority(h: Habit): HabitPriorityLevel {
  if (h.priorityLevel) return h.priorityLevel;
  return h.priority ? 'high' : 'none';
}

interface HabitTemplate {
  group: 'Daily Protocols & Rituals' | 'Weekend Rituals' | 'Health';
  icon: string;
  title: string;
  category: string;
  defaultReminders?: string[];
  defaultSchedule: HabitScheduleType;
}

const HABIT_TEMPLATES: HabitTemplate[] = [
  { group: 'Daily Protocols & Rituals', icon: '✨', title: 'Read Affirmation & Gratitude', category: 'wellness', defaultReminders: ['06:00'], defaultSchedule: 'daily' },
  { group: 'Daily Protocols & Rituals', icon: '🧴', title: 'Skincare & Haircare Routine', category: 'wellness', defaultReminders: ['21:30'], defaultSchedule: 'daily' },
  { group: 'Daily Protocols & Rituals', icon: '🪶', title: 'Daily Journal & Reflection', category: 'wellness', defaultReminders: ['21:45'], defaultSchedule: 'daily' },
  { group: 'Daily Protocols & Rituals', icon: '🌙', title: 'Sleep by 10 pm (No phone 15m)', category: 'detox', defaultReminders: ['21:45'], defaultSchedule: 'daily' },
  { group: 'Weekend Rituals', icon: '📧', title: 'Emails & LinkedIn Check', category: 'study', defaultReminders: ['10:00'], defaultSchedule: 'weekends' },
  { group: 'Weekend Rituals', icon: '🧺', title: 'Organize Clothes & Outfits for Week', category: 'morning', defaultReminders: ['17:00'], defaultSchedule: 'weekends' },
  { group: 'Weekend Rituals', icon: '🪴', title: 'Table Clean & Study Desk Reset', category: 'morning', defaultReminders: ['11:00'], defaultSchedule: 'weekends' },
  { group: 'Weekend Rituals', icon: '💅', title: 'Grooming + Deep Skincare & Haircare', category: 'wellness', defaultReminders: ['16:00'], defaultSchedule: 'weekends' },
  { group: 'Weekend Rituals', icon: '💻', title: 'Weekend 3 hrs Study & Project Work', category: 'study', defaultReminders: ['09:30'], defaultSchedule: 'weekends' },
  { group: 'Health', icon: '💧', title: 'Drink water, keep healthy', category: 'wellness', defaultReminders: ['08:00', '12:00', '16:00', '18:00'], defaultSchedule: 'daily' },
  { group: 'Health', icon: '🧘‍♀️', title: '15 min Yoga / Stretch', category: 'wellness', defaultReminders: ['07:00'], defaultSchedule: 'daily' },
];

export const HabitsPage: React.FC<HabitsPageProps> = ({
  state,
  onSetHabitStatus,
  onAddHabit,
  onUpdateHabit,
  onDeleteHabit,
  onUpdateHabitCategories,
  onToast,
}) => {
  const todayKey = getTodayKey();
  const [view, setView] = useState<HabitView>('today');
  const [insightsRange, setInsightsRange] = useState<InsightsRange>('weekly');
  const [selectedDate, setSelectedDate] = useState(todayKey);
  const [calYear, setCalYear] = useState(() => parseDateKey(todayKey).getFullYear());
  const [calMonth, setCalMonth] = useState(() => parseDateKey(todayKey).getMonth());
  const [ritualFilter, setRitualFilter] = useState<'all' | 'weekday' | 'weekend'>('all');
  const [activeCategory, setActiveCategory] = useState<string>('All');
  const [showQuickAddCat, setShowQuickAddCat] = useState(false);
  const [quickCatInput, setQuickCatInput] = useState('');
  const [expandedHabitId, setExpandedHabitId] = useState<string | null>(null);
  const [newSubtaskInput, setNewSubtaskInput] = useState('');
  const [showCompletedDrawer, setShowCompletedDrawer] = useState(true);
  const [showArchivedModal, setShowArchivedModal] = useState(false);
  // Keeps newly checked-off habits in place briefly so 2x/3x taps never miss!
  const [settlingIds, setSettlingIds] = useState<string[]>([]);
  const settleTimersRef = useRef<Record<string, number>>({});

  useEffect(() => {
    return () => {
      Object.values(settleTimersRef.current).forEach((t) => window.clearTimeout(t));
    };
  }, []);

  // Modals
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);
  const [showTemplatesModal, setShowTemplatesModal] = useState(false);

  // Add Habit form (Todoery + TickTick)
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('✨');
  const [category, setCategory] = useState('study');
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [showModalAddCat, setShowModalAddCat] = useState(false);
  const [scheduleType, setScheduleType] = useState<HabitScheduleType>('weekdays');
  const [customDays, setCustomDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [repeatIntervalDays, setRepeatIntervalDays] = useState<number>(2);
  const [skipWeekends, setSkipWeekends] = useState<boolean>(false);
  const [durationStart, setDurationStart] = useState('');
  const [durationEnd, setDurationEnd] = useState('');
  const [endDate, setEndDate] = useState('');
  const [priorityLevel, setPriorityLevel] = useState<HabitPriorityLevel>('none');
  const [reminderTimes, setReminderTimes] = useState<string[]>(['08:00']);
  const [newReminderTime, setNewReminderTime] = useState('12:00');
  const [draftSubtasks, setDraftSubtasks] = useState<string[]>([]);
  const [draftSubtaskInput, setDraftSubtaskInput] = useState('');

  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const activeHabits = useMemo(() => state.habits.filter((h) => !h.archived), [state.habits]);
  const archivedHabits = useMemo(() => state.habits.filter((h) => h.archived), [state.habits]);

  const habitTabs = useMemo(() => {
    if (state.settings.habitCategories && state.settings.habitCategories.length > 0) {
      return state.settings.habitCategories;
    }
    return DEFAULT_HABIT_TABS;
  }, [state.settings.habitCategories]);

  const availableCategories = useMemo(() => ['All', ...habitTabs], [habitTabs]);

  const handleAddHabitTab = (raw: string) => {
    const clean = raw.trim().toLowerCase();
    if (!clean || clean === 'all') return;
    if (!habitTabs.includes(clean)) {
      onUpdateHabitCategories([...habitTabs, clean]);
    }
    setActiveCategory(clean);
    setCategory(clean);
    onToast(`Tab "${formatCatLabel(clean)}" added ✨`);
  };

  const handleDeleteHabitTab = (tab: string) => {
    if (habitTabs.length <= 1) {
      onToast('Keep at least 1 tab 🌸');
      return;
    }
    const next = habitTabs.filter((c) => c !== tab);
    onUpdateHabitCategories(next);
    if (activeCategory === tab) setActiveCategory('All');
    if (category === tab) setCategory(next[0]);
    onToast(`Removed "${formatCatLabel(tab)}"`);
  };

  // Compute soft pastel ring style for a given date
  const getDayRingStyle = (dateKey: string) => {
    const scheduled = activeHabits.filter((h) => isHabitScheduledOnDate(h, dateKey));
    if (scheduled.length === 0) {
      return { background: 'var(--border-subtle)', innerBg: 'var(--bg-surface)', pct: 0 };
    }
    const effective = scheduled.filter((h) => h.logs[dateKey] !== 'skip');
    if (effective.length === 0) {
      return { background: 'rgba(96, 165, 250, 0.6)', innerBg: 'rgba(96, 165, 250, 0.10)', pct: 100 };
    }
    const doneCount = effective.filter((h) => h.logs[dateKey] === 'done').length;
    const missedCount = effective.filter((h) => h.logs[dateKey] === 'missed').length;
    const pct = Math.round((doneCount / effective.length) * 100);

    if (pct === 100) {
      return { background: '#34d399', innerBg: 'rgba(16, 185, 129, 0.11)', pct: 100 };
    }
    if (doneCount > 0) {
      const deg = Math.round((doneCount / effective.length) * 360);
      const restColor = dateKey > todayKey ? 'rgba(96, 165, 250, 0.55)' : 'rgba(251, 113, 133, 0.72)';
      return {
        background: `conic-gradient(#34d399 0deg ${deg}deg, ${restColor} ${deg}deg 360deg)`,
        innerBg: 'var(--bg-surface)',
        pct,
      };
    }
    if (dateKey > todayKey) {
      return { background: 'rgba(96, 165, 250, 0.45)', innerBg: 'var(--bg-surface)', pct: 0 };
    }
    if (dateKey === todayKey && missedCount === 0) {
      return { background: 'rgba(96, 165, 250, 0.55)', innerBg: 'var(--bg-surface)', pct: 0 };
    }
    return { background: 'rgba(251, 113, 133, 0.65)', innerBg: 'rgba(244, 63, 94, 0.08)', pct: 0 };
  };

  // Scheduled habits for selected date (sorted by 4-level priority)
  const scheduledForSelected = useMemo(() => {
    return activeHabits
      .filter((h) => isHabitScheduledOnDate(h, selectedDate))
      .filter((h) => activeCategory === 'All' || h.category === activeCategory)
      .sort((a, b) => PRIORITY_META[getHabitPriority(b)].rank - PRIORITY_META[getHabitPriority(a)].rank);
  }, [activeHabits, selectedDate, activeCategory]);

  // Split: unchecked + recently-tapped (settling) stay on top; settled completed move below
  const pendingHabits = useMemo(
    () =>
      scheduledForSelected.filter(
        (h) => h.logs[selectedDate] !== 'done' || settlingIds.includes(h.id)
      ),
    [scheduledForSelected, selectedDate, settlingIds]
  );
  const completedHabits = useMemo(
    () =>
      scheduledForSelected.filter(
        (h) => h.logs[selectedDate] === 'done' && !settlingIds.includes(h.id)
      ),
    [scheduledForSelected, selectedDate, settlingIds]
  );

  const totalCompletedCount = useMemo(
    () => scheduledForSelected.filter((h) => h.logs[selectedDate] === 'done').length,
    [scheduledForSelected, selectedDate]
  );

  const handleCycleHabitStatus = (habit: Habit) => {
    const current = habit.logs[selectedDate];
    const next: HabitStatus | undefined =
      !current ? 'done' : current === 'done' ? 'missed' : current === 'missed' ? 'skip' : undefined;

    // Clear any existing grace timer for this habit
    if (settleTimersRef.current[habit.id]) {
      window.clearTimeout(settleTimersRef.current[habit.id]);
      delete settleTimersRef.current[habit.id];
    }

    if (next === 'done') {
      // Hold habit in place for 1.8s so user can easily tap 2x (✕) or 3x (⊘) without it jumping!
      setSettlingIds((prev) => (prev.includes(habit.id) ? prev : [...prev, habit.id]));
      settleTimersRef.current[habit.id] = window.setTimeout(() => {
        setSettlingIds((prev) => prev.filter((id) => id !== habit.id));
        delete settleTimersRef.current[habit.id];
      }, 1800);
    } else {
      setSettlingIds((prev) => prev.filter((id) => id !== habit.id));
    }

    onSetHabitStatus(habit.id, selectedDate, next);
  };

  const handleCyclePriority = (habit: Habit) => {
    const cur = getHabitPriority(habit);
    const order: HabitPriorityLevel[] = ['none', 'high', 'medium', 'low'];
    const next = order[(order.indexOf(cur) + 1) % order.length];
    onUpdateHabit(habit.id, { priorityLevel: next, priority: next === 'high' });
    onToast(next === 'none' ? 'Priority cleared' : `${PRIORITY_META[next].label} Priority set 🚩`);
  };

  const handleToggleCustomDay = (dayNum: number) => {
    setCustomDays((prev) =>
      prev.includes(dayNum) ? prev.filter((d) => d !== dayNum) : [...prev, dayNum]
    );
  };

  const openEditHabit = (h: Habit) => {
    setEditingHabitId(h.id);
    setTitle(h.title);
    setDescription(h.description ?? '');
    setIcon(h.icon || '✨');
    setCategory(h.category);
    setCustomCategoryInput('');
    setScheduleType(h.scheduleType);
    setCustomDays(h.customDays ?? [1, 2, 3, 4, 5]);
    setRepeatIntervalDays(h.repeatIntervalDays ?? 2);
    setSkipWeekends(Boolean(h.skipWeekends));
    setDurationStart(h.durationStart ?? '');
    setDurationEnd(h.durationEnd ?? '');
    setEndDate(h.endDate ?? '');
    setPriorityLevel(getHabitPriority(h));
    setReminderTimes(h.reminderTimes ?? []);
    setDraftSubtasks((h.subtasks ?? []).map((s) => s.text));
    setDraftSubtaskInput('');
    setShowAddModal(true);
  };

  const openTemplateInCreator = (tpl: HabitTemplate) => {
    setEditingHabitId(null);
    setTitle(tpl.title);
    setDescription('');
    setIcon(tpl.icon);
    setCategory(tpl.category);
    setScheduleType(tpl.defaultSchedule);
    setReminderTimes(tpl.defaultReminders ?? []);
    setPriorityLevel('none');
    setDurationStart('');
    setDurationEnd('');
    setDraftSubtasks([]);
    setEndDate('');
    setShowTemplatesModal(false);
    setShowAddModal(true);
  };

  const handleCreateHabit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const finalCat = customCategoryInput.trim().toLowerCase() || category;
    if (customCategoryInput.trim() && !habitTabs.includes(finalCat)) {
      onUpdateHabitCategories([...habitTabs, finalCat]);
    }
    if (editingHabitId) {
      const existing = state.habits.find((x) => x.id === editingHabitId);
      const existingSubs = existing?.subtasks ?? [];
      onUpdateHabit(editingHabitId, {
        title: title.trim(),
        description: description.trim() || undefined,
        icon: icon.trim() || '✨',
        category: finalCat,
        scheduleType,
        customDays: scheduleType === 'custom' ? customDays : undefined,
        repeatIntervalDays: scheduleType === 'interval' ? repeatIntervalDays : undefined,
        skipWeekends: scheduleType === 'interval' ? skipWeekends : false,
        endDate: endDate || undefined,
        durationStart: durationStart || undefined,
        durationEnd: durationEnd || undefined,
        reminderTimes: reminderTimes.length ? reminderTimes : undefined,
        priority: priorityLevel === 'high',
        priorityLevel,
        subtasks: draftSubtasks.length
          ? draftSubtasks.map((txt, idx) => {
              const matched = existingSubs.find((s) => s.text === txt);
              return matched ?? { id: `st-${Date.now()}-${idx}`, text: txt, done: false };
            })
          : undefined,
      });
      setEditingHabitId(null);
      setShowAddModal(false);
      onToast('Habit updated ✨');
      return;
    }
    onAddHabit({
      id: 'h-' + Date.now(),
      title: title.trim(),
      description: description.trim() || undefined,
      icon: icon.trim() || '✨',
      category: finalCat,
      scheduleType,
      customDays: scheduleType === 'custom' ? customDays : undefined,
      repeatIntervalDays: scheduleType === 'interval' ? repeatIntervalDays : undefined,
      skipWeekends: scheduleType === 'interval' ? skipWeekends : false,
      startDate: todayKey,
      endDate: endDate || undefined,
      durationStart: durationStart || undefined,
      durationEnd: durationEnd || undefined,
      reminderTimes: reminderTimes.length ? reminderTimes : undefined,
      priority: priorityLevel === 'high',
      priorityLevel,
      subtasks: draftSubtasks.length
        ? draftSubtasks.map((txt, idx) => ({ id: `st-${Date.now()}-${idx}`, text: txt, done: false }))
        : undefined,
      logs: {},
    });
    setTitle('');
    setDescription('');
    setCustomCategoryInput('');
    setDurationStart('');
    setDurationEnd('');
    setEndDate('');
    setPriorityLevel('none');
    setDraftSubtasks([]);
    setDraftSubtaskInput('');
    setShowAddModal(false);
    onToast('Habit added to your list ✨');
  };

  const handleAddInlineSubtask = (habit: Habit) => {
    const clean = newSubtaskInput.trim();
    if (!clean) return;
    const next = [...(habit.subtasks ?? []), { id: 'sub-' + Date.now(), text: clean, done: false }];
    onUpdateHabit(habit.id, { subtasks: next });
    setNewSubtaskInput('');
  };

  const handleToggleInlineSubtask = (habit: Habit, subId: string) => {
    const next = (habit.subtasks ?? []).map((s) =>
      s.id === subId ? { ...s, done: !s.done } : s
    );
    onUpdateHabit(habit.id, { subtasks: next });
  };

  // Dynamic Insights Analytics (Weekly / Monthly / Yearly)
  const todayObj = parseDateKey(todayKey);
  const currentYear = todayObj.getFullYear();
  const currentMonth = todayObj.getMonth();
  const calGrid = useMemo(() => getMonthGrid(calYear, calMonth), [calYear, calMonth]);
  const calMonthTitle = useMemo(
    () => new Date(calYear, calMonth, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    [calYear, calMonth]
  );

  const weekendRituals = useMemo(
    () => activeHabits.filter((h) => h.scheduleType === 'weekends'),
    [activeHabits]
  );
  const weekdayRituals = useMemo(
    () => activeHabits.filter((h) => h.scheduleType === 'weekdays' || h.scheduleType === 'custom'),
    [activeHabits]
  );

  const insights = useMemo(() => {
    const getDayRatio = (dKey: string) => {
      if (dKey > todayKey) return { ratio: 0, scheduled: 0, done: 0, future: true };
      const scheduled = activeHabits.filter((h) => isHabitScheduledOnDate(h, dKey));
      const done = scheduled.filter((h) => h.logs[dKey] === 'done').length;
      return {
        ratio: scheduled.length > 0 ? done / scheduled.length : 0,
        scheduled: scheduled.length,
        done,
        future: false,
      };
    };

    if (insightsRange === 'weekly') {
      const days = getWeekDates(todayKey).map((dKey) => {
        const info = getDayRatio(dKey);
        return {
          key: dKey,
          label: getShortWeekdayLabel(dKey),
          subLabel: String(parseDateKey(dKey).getDate()),
          ...info,
        };
      });
      const totalSched = days.reduce((a, b) => a + b.scheduled, 0);
      const totalDone = days.reduce((a, b) => a + b.done, 0);
      const rate = totalSched > 0 ? Math.round((totalDone / totalSched) * 100) : 0;
      const best = days.reduce((b, c) => (c.done > b.done ? c : b), days[0]);
      return {
        title: 'Weekly Consistency',
        rateTitle: 'Weekly Habit Rate',
        rangeLabel: 'This Week',
        totalDone,
        totalPending: Math.max(0, totalSched - totalDone),
        rate,
        bestLabel: best && best.done > 0 ? best.label : '—',
        tiles: days,
        bars: days.map((d) => ({ key: d.key, label: d.label, done: d.done })),
      };
    }

    if (insightsRange === 'monthly') {
      const daysInMonth = new Date(currentYear, currentMonth + 1, 0).getDate();
      const days = Array.from({ length: daysInMonth }, (_, i) => {
        const dKey = `${currentYear}-${String(currentMonth + 1).padStart(2, '0')}-${String(i + 1).padStart(2, '0')}`;
        const info = getDayRatio(dKey);
        return {
          key: dKey,
          label: String(i + 1),
          subLabel: getShortWeekdayLabel(dKey),
          ...info,
        };
      });
      const totalSched = days.reduce((a, b) => a + b.scheduled, 0);
      const totalDone = days.reduce((a, b) => a + b.done, 0);
      const rate = totalSched > 0 ? Math.round((totalDone / totalSched) * 100) : 0;
      const best = days.reduce((b, c) => (c.done > b.done ? c : b), days[0]);
      const last7 = Array.from({ length: 7 }, (_, i) => {
        const dKey = addDays(todayKey, i - 6);
        return { key: dKey, label: getShortWeekdayLabel(dKey), done: getDayRatio(dKey).done };
      });
      return {
        title: `${todayObj.toLocaleDateString('en-US', { month: 'long' })} Consistency`,
        rateTitle: 'Monthly Habit Rate',
        rangeLabel: todayObj.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
        totalDone,
        totalPending: Math.max(0, totalSched - totalDone),
        rate,
        bestLabel: best && best.done > 0 ? `${todayObj.toLocaleDateString('en-US', { month: 'short' })} ${best.label}` : '—',
        tiles: days,
        bars: last7,
      };
    }

    // Yearly (12 months)
    const months = MONTHS_SHORT.map((mLabel, mIdx) => {
      const daysInM = new Date(currentYear, mIdx + 1, 0).getDate();
      let mSched = 0;
      let mDone = 0;
      for (let d = 1; d <= daysInM; d++) {
        const dKey = `${currentYear}-${String(mIdx + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        if (dKey > todayKey) break;
        const info = getDayRatio(dKey);
        mSched += info.scheduled;
        mDone += info.done;
      }
      return {
        key: `${currentYear}-${mIdx}`,
        label: mLabel,
        subLabel: '',
        scheduled: mSched,
        done: mDone,
        ratio: mSched > 0 ? mDone / mSched : 0,
        future: mIdx > currentMonth,
      };
    });
    const totalSched = months.reduce((a, b) => a + b.scheduled, 0);
    const totalDone = months.reduce((a, b) => a + b.done, 0);
    const rate = totalSched > 0 ? Math.round((totalDone / totalSched) * 100) : 0;
    const best = months.reduce((b, c) => (c.done > b.done ? c : b), months[0]);
    return {
      title: `${currentYear} Yearly Consistency`,
      rateTitle: 'Yearly Habit Rate',
      rangeLabel: String(currentYear),
      totalDone,
      totalPending: Math.max(0, totalSched - totalDone),
      rate,
      bestLabel: best && best.done > 0 ? best.label : '—',
      tiles: months,
      bars: months.slice(Math.max(0, currentMonth - 5), currentMonth + 1).map((m) => ({
        key: m.key,
        label: m.label,
        done: m.done,
      })),
    };
  }, [activeHabits, todayKey, insightsRange, currentYear, currentMonth]);

  const getHeatColor = (ratio: number) => {
    if (ratio <= 0) return 'var(--heat-0)';
    if (ratio < 0.4) return 'var(--heat-1)';
    if (ratio < 0.8) return 'var(--heat-2)';
    return 'var(--heat-3)';
  };

  const formatCatLabel = (c: string) =>
    c
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');

  const renderHabitPill = (habit: Habit) => {
    const status = habit.logs[selectedDate];
    const isExpanded = expandedHabitId === habit.id;
    const subCount = habit.subtasks?.length ?? 0;
    const subDone = habit.subtasks?.filter((s) => s.done).length ?? 0;
    const pLevel = getHabitPriority(habit);
    const pMeta = PRIORITY_META[pLevel];
    const iconBg = CATEGORY_ICON_BG[habit.category] ?? 'var(--accent-soft)';

    return (
      <div
        key={habit.id}
        style={{
          background: 'var(--bg-surface)',
          borderRadius: 20,
          padding: '11px 12px',
          border: '1px solid var(--border-subtle)',
          borderLeft: pLevel !== 'none' ? `3.5px solid ${pMeta.color}` : '1px solid var(--border-subtle)',
          boxShadow: 'var(--shadow-soft)',
          opacity: status === 'done' ? 0.78 : 1,
          transition: 'transform 0.16s ease, box-shadow 0.18s ease, opacity 0.2s ease',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
          {/* Soft Pastel Squircle Icon Badge (no strikethrough on emoji!) */}
          <div
            onClick={() => setExpandedHabitId(isExpanded ? null : habit.id)}
            style={{
              width: 40,
              height: 40,
              borderRadius: 14,
              background: iconBg,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: '1.15rem',
              flexShrink: 0,
              cursor: 'pointer',
            }}
          >
            {habit.icon}
          </div>

          {/* Crisp Habit Text & Schedule Pill */}
          <div
            onClick={() => setExpandedHabitId(isExpanded ? null : habit.id)}
            style={{ minWidth: 0, flex: 1, cursor: 'pointer' }}
          >
            <div
              style={{
                fontSize: '0.91rem',
                fontWeight: 700,
                color: status === 'done' ? 'var(--text-secondary)' : 'var(--text-primary)',
                display: 'flex',
                alignItems: 'center',
                gap: 5,
              }}
            >
              <span
                style={{
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  textDecoration: status === 'done' || status === 'skip' ? 'line-through' : 'none',
                }}
              >
                {habit.title}
              </span>
              {subCount > 0 && (
                <span
                  style={{
                    fontSize: '0.62rem',
                    fontWeight: 700,
                    background: 'var(--bg-surface-soft)',
                    color: 'var(--text-secondary)',
                    padding: '2px 6px',
                    borderRadius: 999,
                    flexShrink: 0,
                  }}
                >
                  {subDone}/{subCount}
                </span>
              )}
              {isExpanded ? (
                <ChevronUp size={13} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              ) : (
                <ChevronDown size={13} style={{ color: 'var(--text-muted)', opacity: 0.65, flexShrink: 0 }} />
              )}
            </div>
            <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)', marginTop: 2, fontWeight: 500 }}>
              {getScheduleLabel(habit)}
            </div>
          </div>

          {/* Refined Priority Flag */}
          <button
            title={`Priority: ${pMeta.label}`}
            onClick={() => handleCyclePriority(habit)}
            style={{
              border: 'none',
              background: 'transparent',
              padding: 4,
              cursor: 'pointer',
              color: pMeta.color,
              opacity: pLevel === 'none' ? 0.35 : 1,
              display: 'flex',
              alignItems: 'center',
            }}
          >
            <Flag size={15} fill={pLevel !== 'none' ? pMeta.color : 'none'} />
          </button>

          {/* Minimal Soft-Tinted Status Circle: 1x Done (✓), 2x Not done (✕), 3x Missed (⊘) */}
          <button
            onClick={() => handleCycleHabitStatus(habit)}
            style={{
              width: 26,
              height: 26,
              borderRadius: '50%',
              flexShrink: 0,
              border:
                status === 'done'
                  ? '1.6px solid rgba(16, 185, 129, 0.7)'
                  : status === 'missed'
                  ? '1.6px solid rgba(225, 29, 72, 0.45)'
                  : status === 'skip'
                  ? '1.6px solid rgba(59, 130, 246, 0.45)'
                  : '1.6px solid var(--text-muted)',
              background:
                status === 'done'
                  ? 'rgba(16, 185, 129, 0.14)'
                  : status === 'missed'
                  ? 'rgba(225, 29, 72, 0.09)'
                  : status === 'skip'
                  ? 'rgba(59, 130, 246, 0.10)'
                  : 'transparent',
              color:
                status === 'done'
                  ? '#059669'
                  : status === 'missed'
                  ? '#e11d48'
                  : status === 'skip'
                  ? '#3b82f6'
                  : 'transparent',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              opacity: status ? 1 : 0.45,
              transition: 'all 0.16s ease',
            }}
          >
            {status === 'done' && <Check size={14} strokeWidth={2.8} />}
            {status === 'missed' && <X size={14} strokeWidth={2.6} />}
            {status === 'skip' && <Ban size={13} strokeWidth={2.2} />}
          </button>
        </div>

        {/* Expanded Description, Subtasks, Archive & Delete */}
        {isExpanded && (
          <div
            style={{
              marginTop: 11,
              paddingTop: 11,
              borderTop: '1px solid var(--border-subtle)',
              display: 'flex',
              flexDirection: 'column',
              gap: 7,
            }}
          >
            {habit.description && (
              <div style={{ fontSize: '0.76rem', color: 'var(--text-secondary)' }}>
                {habit.description}
              </div>
            )}

            {(habit.subtasks ?? []).map((sub) => (
              <button
                key={sub.id}
                onClick={() => handleToggleInlineSubtask(habit, sub.id)}
                style={{
                  border: '1px solid var(--border-subtle)',
                  background: 'var(--bg-surface-soft)',
                  borderRadius: 11,
                  padding: '7px 10px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: '0.78rem',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                  textAlign: 'left',
                  fontFamily: 'inherit',
                  textDecoration: sub.done ? 'line-through' : 'none',
                  opacity: sub.done ? 0.6 : 1,
                }}
              >
                <span
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: '50%',
                    background: sub.done ? '#10b981' : 'transparent',
                    border: sub.done ? 'none' : '1.5px solid var(--text-muted)',
                    color: '#fff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  {sub.done && <Check size={10} strokeWidth={3} />}
                </span>
                <span>{sub.text}</span>
              </button>
            ))}

            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <input
                className="input-field"
                style={{ padding: '7px 10px', fontSize: '0.76rem' }}
                placeholder="Add a sub-task..."
                value={newSubtaskInput}
                onChange={(e) => setNewSubtaskInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddInlineSubtask(habit);
                  }
                }}
              />
              <button
                className="btn-soft"
                style={{ padding: '7px 10px', fontSize: '0.74rem' }}
                onClick={() => handleAddInlineSubtask(habit)}
              >
                <Plus size={13} />
              </button>
              <button
                className="btn-soft"
                title="Edit habit"
                aria-label="Edit habit"
                style={{ padding: '7px 9px' }}
                onClick={() => openEditHabit(habit)}
              >
                <Pencil size={13} />
              </button>
              <button
                className="btn-soft"
                title="Archive habit"
                style={{ padding: '7px 9px' }}
                onClick={() => {
                  onUpdateHabit(habit.id, { archived: true });
                  setExpandedHabitId(null);
                  onToast('Habit archived (restore anytime)');
                }}
              >
                <Archive size={13} />
              </button>
              <button
                className="btn-soft"
                title="Delete habit"
                style={{ padding: '7px 9px', color: '#e11d48' }}
                onClick={() => {
                  onDeleteHabit(habit.id);
                  setExpandedHabitId(null);
                  onToast('Habit removed');
                }}
              >
                <Trash2 size={13} />
              </button>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* 4 Clean Floating Pill Tabs: Today | Calendar | Matrix | Insights */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 4,
          padding: 4,
          borderRadius: 16,
          background: 'var(--bg-chip)',
          border: '1px solid var(--border-subtle)',
        }}
      >
        {(
          [
            ['today', 'Today'],
            ['calendar', 'Calendar'],
            ['matrix', 'Matrix'],
            ['insights', 'Insights'],
          ] as [HabitView, string][]
        ).map(([tab, label]) => {
          const active = view === tab;
          return (
            <button
              key={tab}
              onClick={() => setView(tab)}
              style={{
                border: 'none',
                borderRadius: 12,
                padding: '8px 4px',
                background: active ? 'var(--bg-surface)' : 'transparent',
                color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                boxShadow: active ? 'var(--shadow-soft)' : 'none',
                fontFamily: 'inherit',
                fontSize: '0.76rem',
                fontWeight: active ? 700 : 600,
                cursor: 'pointer',
                transition: 'all 0.18s ease',
              }}
            >
              {label}
            </button>
          );
        })}
      </div>

      {/* Delicate Minimalist 7-Day Status Strip */}
      <div
        className="card"
        style={{
          padding: '9px 6px',
          borderRadius: 20,
          display: 'grid',
          gridTemplateColumns: 'repeat(7, 1fr)',
          gap: 3,
        }}
      >
        {weekDates.map((dKey) => {
          const ring = getDayRingStyle(dKey);
          const dayNum = parseDateKey(dKey).getDate();
          const dayShort = getShortWeekdayLabel(dKey);
          const isSelected = dKey === selectedDate;
          const isToday = dKey === todayKey;

          return (
            <button
              key={dKey}
              onClick={() => setSelectedDate(dKey)}
              style={{
                border: 'none',
                background: isSelected ? 'var(--bg-surface-soft)' : 'transparent',
                borderRadius: 14,
                padding: '5px 2px',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 4,
                cursor: 'pointer',
                fontFamily: 'inherit',
                transition: 'background 0.16s ease',
              }}
            >
              <span
                style={{
                  fontSize: '0.64rem',
                  fontWeight: isSelected || isToday ? 700 : 600,
                  color: isSelected ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                {dayShort}
              </span>
              <div
                style={{
                  width: 32,
                  height: 32,
                  borderRadius: '50%',
                  padding: 2,
                  background: ring.background,
                }}
              >
                <div
                  style={{
                    width: '100%',
                    height: '100%',
                    borderRadius: '50%',
                    background: 'var(--bg-surface)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <div
                    style={{
                      width: '100%',
                      height: '100%',
                      borderRadius: '50%',
                      background: ring.innerBg,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.74rem',
                      fontWeight: isSelected || isToday ? 800 : 600,
                      color: 'var(--text-primary)',
                    }}
                  >
                    {dayNum}
                  </div>
                </div>
              </div>
              <span
                style={{
                  width: 4,
                  height: 4,
                  borderRadius: '50%',
                  background: isSelected ? 'var(--accent-primary)' : 'transparent',
                }}
              />
            </button>
          );
        })}
      </div>

      {/* TODAY VIEW */}
      {view === 'today' && (
        <>
          {/* Category Filter Bar + Add / Delete Custom Tabs */}
          <div className="h-scroll" style={{ alignItems: 'center' }}>
            {availableCategories.map((cat) => {
              const isAll = cat === 'All';
              const isActive = activeCategory === cat;
              return (
                <div
                  key={cat}
                  className={`pill-chip ${isActive ? 'active' : ''}`}
                  style={{
                    padding: isAll ? '5px 12px' : '4px 7px 4px 11px',
                    fontSize: '0.74rem',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 5,
                    cursor: 'pointer',
                    flexShrink: 0,
                  }}
                  onClick={() => setActiveCategory(cat)}
                >
                  <span>{formatCatLabel(cat)}</span>
                  {!isAll && habitTabs.length > 1 && (
                    <button
                      type="button"
                      aria-label={`Remove ${formatCatLabel(cat)} tab`}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleDeleteHabitTab(cat);
                      }}
                      style={{
                        border: 'none',
                        background: isActive ? 'rgba(255,255,255,0.22)' : 'rgba(100,116,139,0.14)',
                        color: 'inherit',
                        width: 15,
                        height: 15,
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
              title="Add custom tab"
              className="pill-chip"
              style={{
                padding: '4px 10px',
                fontSize: '0.74rem',
                border: '1.5px dashed var(--accent-primary)',
                color: 'var(--accent-primary)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
                flexShrink: 0,
              }}
              onClick={() => setShowQuickAddCat((s) => !s)}
            >
              <Plus size={12} /> Add
            </button>
          </div>

          {showQuickAddCat && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!quickCatInput.trim()) return;
                  handleAddHabitTab(quickCatInput);
                  setQuickCatInput('');
                }}
                style={{ display: 'flex', gap: 6 }}
              >
                <input
                  className="input-field"
                  style={{ padding: '7px 10px', fontSize: '0.78rem' }}
                  placeholder="New tab (e.g., Reading, Skincare, Coding)..."
                  value={quickCatInput}
                  onChange={(e) => setQuickCatInput(e.target.value)}
                />
                <button type="submit" className="btn-primary" style={{ padding: '7px 12px', fontSize: '0.76rem' }}>
                  Add
                </button>
                <button
                  type="button"
                  className="btn-soft"
                  style={{ padding: '7px 10px', fontSize: '0.76rem' }}
                  onClick={() => {
                    setQuickCatInput('');
                    setShowQuickAddCat(false);
                  }}
                >
                  Cancel
                </button>
              </form>
              {DEFAULT_HABIT_TABS.some((d) => !habitTabs.includes(d)) && (
                <button
                  type="button"
                  onClick={() => {
                    const merged = Array.from(new Set([...DEFAULT_HABIT_TABS, ...habitTabs]));
                    onUpdateHabitCategories(merged);
                    onToast('Default tabs restored ✨');
                  }}
                  style={{
                    alignSelf: 'flex-start',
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
                  ↺ Restore default tabs
                </button>
              )}
            </div>
          )}

          {/* Daily Progress Hero Card + Quick Actions */}
          {(() => {
            const totalCount = scheduledForSelected.length;
            const doneCount = totalCompletedCount;
            const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
            return (
              <div className="card" style={{ padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 9 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                  <div>
                    <div style={{ fontSize: '0.86rem', fontWeight: 800, color: 'var(--text-primary)' }}>
                      {pct === 100 && totalCount > 0
                        ? 'All habits bloomed today 🌸'
                        : pct >= 50
                        ? `Great momentum · ${pct}%`
                        : `${doneCount} of ${totalCount} completed`}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    {archivedHabits.length > 0 && (
                      <button
                        className="btn-soft"
                        style={{ padding: '6px 9px', fontSize: '0.72rem', borderRadius: 999 }}
                        onClick={() => setShowArchivedModal(true)}
                      >
                        <Archive size={12} /> {archivedHabits.length}
                      </button>
                    )}
                    <button
                      className="btn-soft"
                      style={{ padding: '6px 10px', fontSize: '0.73rem', borderRadius: 999 }}
                      onClick={() => setShowTemplatesModal(true)}
                    >
                      <Sparkles size={13} /> Templates
                    </button>
                    <button
                      className="btn-primary"
                      style={{ padding: '6px 12px', fontSize: '0.73rem', borderRadius: 999 }}
                      onClick={() => {
                        setEditingHabitId(null);
                        setTitle('');
                        setDescription('');
                        setShowAddModal(true);
                      }}
                    >
                      <Plus size={14} /> New
                    </button>
                  </div>
                </div>
                <div style={{ height: 6, borderRadius: 999, background: 'var(--bg-surface-soft)', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${pct}%`,
                      height: '100%',
                      borderRadius: 999,
                      background:
                        pct === 100
                          ? 'linear-gradient(90deg, #34d399, #10b981)'
                          : 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
                      transition: 'width 0.35s cubic-bezier(0.22, 1, 0.36, 1)',
                    }}
                  />
                </div>
              </div>
            );
          })()}

          {scheduledForSelected.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: 24, color: 'var(--text-secondary)', fontSize: '0.84rem' }}>
              You have a free day — every little bit counts ✨
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
              {/* Unchecked / Active Habits */}
              {pendingHabits.map(renderHabitPill)}

              {/* TickTick-style Collapsible Completed Drawer */}
              {completedHabits.length > 0 && (
                <div style={{ marginTop: 4 }}>
                  <button
                    onClick={() => setShowCompletedDrawer((s) => !s)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-secondary)',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      cursor: 'pointer',
                      padding: '4px 4px 8px',
                      fontFamily: 'inherit',
                    }}
                  >
                    Completed ({completedHabits.length})
                    {showCompletedDrawer ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                  </button>
                  {showCompletedDrawer && (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {completedHabits.map(renderHabitPill)}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* HABIT & RITUALS CALENDAR VIEW (Daily, Weekly & Weekend Rituals) */}
      {view === 'calendar' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {/* Month Calendar Card */}
          <div className="card" style={{ padding: '14px 12px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
              <button
                className="icon-btn"
                style={{ width: 32, height: 32 }}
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
              <div style={{ fontWeight: 700, fontSize: '0.94rem', display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                <CalendarDays size={15} style={{ color: 'var(--accent-primary)' }} />
                {calMonthTitle}
              </div>
              <button
                className="icon-btn"
                style={{ width: 32, height: 32 }}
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
              {['M', 'Tu', 'W', 'Th', 'F', 'Sa', 'Su'].map((w, idx) => (
                <div
                  key={w}
                  style={{
                    fontSize: '0.68rem',
                    fontWeight: 700,
                    color: idx >= 5 ? 'var(--accent-primary)' : 'var(--text-muted)',
                  }}
                >
                  {w}
                </div>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: 6 }}>
              {calGrid.map((c) => {
                const dObj = parseDateKey(c.dateKey);
                const dNum = dObj.getDate();
                const dow = dObj.getDay();
                const isWeekend = dow === 0 || dow === 6;
                const isSelected = c.dateKey === selectedDate;
                const ring = getDayRingStyle(c.dateKey);

                return (
                  <button
                    key={c.dateKey}
                    onClick={() => setSelectedDate(c.dateKey)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      opacity: c.inMonth ? 1 : 0.24,
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 2,
                      padding: 1,
                      cursor: 'pointer',
                    }}
                  >
                    <div
                      style={{
                        width: 30,
                        height: 30,
                        borderRadius: '50%',
                        padding: 2,
                        background: c.dateKey <= todayKey ? ring.background : 'var(--border-subtle)',
                      }}
                    >
                      <div
                        style={{
                          width: '100%',
                          height: '100%',
                          borderRadius: '50%',
                          background: isSelected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '0.7rem',
                          fontWeight: isSelected ? 800 : 600,
                          color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)',
                        }}
                      >
                        {dNum}
                      </div>
                    </div>
                    {/* Subtle dot showing Weekend Rituals on Sat/Sun */}
                    <span
                      style={{
                        width: 4.5,
                        height: 4.5,
                        borderRadius: '50%',
                        background: isWeekend && weekendRituals.length > 0 ? 'var(--accent-primary)' : 'transparent',
                      }}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Rituals Filter: Selected Day | Weekday Rituals | Weekend Rituals */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {(
                [
                  ['all', `On ${parseDateKey(selectedDate).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}`],
                  ['weekday', `Weekly (${weekdayRituals.length})`],
                  ['weekend', `Weekend (${weekendRituals.length})`],
                ] as ['all' | 'weekday' | 'weekend', string][]
              ).map(([k, lbl]) => (
                <button
                  key={k}
                  className={`pill-chip ${ritualFilter === k ? 'active' : ''}`}
                  style={{ padding: '6px 11px', fontSize: '0.72rem' }}
                  onClick={() => setRitualFilter(k)}
                >
                  {lbl}
                </button>
              ))}
            </div>
            <button
              className="btn-soft"
              style={{ padding: '6px 9px', fontSize: '0.72rem', borderRadius: 999 }}
              onClick={() => setShowTemplatesModal(true)}
            >
              <Plus size={13} /> Ritual
            </button>
          </div>

          {/* Rituals List for Calendar */}
          {(() => {
            const list =
              ritualFilter === 'weekend'
                ? weekendRituals
                : ritualFilter === 'weekday'
                ? weekdayRituals
                : scheduledForSelected;

            if (list.length === 0) {
              return (
                <div className="card" style={{ textAlign: 'center', padding: 20, fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
                  No {ritualFilter === 'weekend' ? 'Weekend Rituals' : 'rituals'} here yet — tap <b>+ Ritual</b> to add from templates!
                </div>
              );
            }
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {list.map(renderHabitPill)}
              </div>
            );
          })()}
        </div>
      )}

      {/* TICKTICK EISENHOWER MATRIX VIEW (2x2 Priority Quadrants) */}
      {view === 'matrix' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 9 }}>
          {(
            [
              { key: 'high', title: 'Urgent & Important', badge: 'I', color: '#ef4444' },
              { key: 'medium', title: 'Not Urgent & Important', badge: 'II', color: '#f59e0b' },
              { key: 'low', title: 'Urgent & Unimportant', badge: 'III', color: '#3b82f6' },
              { key: 'none', title: 'Everyday Routine', badge: 'IV', color: '#22c55e' },
            ] as { key: HabitPriorityLevel; title: string; badge: string; color: string }[]
          ).map((quad) => {
            const items = scheduledForSelected.filter((h) => getHabitPriority(h) === quad.key);
            return (
              <div
                key={quad.key}
                className="card"
                style={{
                  padding: '11px 10px',
                  minHeight: 165,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 7,
                  borderTop: `3px solid ${quad.color}`,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: '0.7rem', fontWeight: 800, color: quad.color }}>
                  <span
                    style={{
                      width: 17,
                      height: 17,
                      borderRadius: '50%',
                      background: quad.color,
                      color: '#fff',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '0.6rem',
                      flexShrink: 0,
                    }}
                  >
                    {quad.badge}
                  </span>
                  <span style={{ lineHeight: 1.15 }}>{quad.title}</span>
                </div>

                {items.length === 0 ? (
                  <div style={{ fontSize: '0.7rem', color: 'var(--text-muted)', marginTop: 18, textAlign: 'center' }}>
                    No habits
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
                    {items.map((h) => {
                      const done = h.logs[selectedDate] === 'done';
                      return (
                        <button
                          key={h.id}
                          onClick={() => handleCycleHabitStatus(h)}
                          style={{
                            border: 'none',
                            background: 'var(--bg-surface-soft)',
                            borderRadius: 9,
                            padding: '6px 7px',
                            display: 'flex',
                            alignItems: 'center',
                            gap: 6,
                            fontSize: '0.72rem',
                            fontWeight: 600,
                            color: 'var(--text-primary)',
                            cursor: 'pointer',
                            textAlign: 'left',
                            fontFamily: 'inherit',
                            textDecoration: done ? 'line-through' : 'none',
                            opacity: done ? 0.6 : 1,
                          }}
                        >
                          <span
                            style={{
                              width: 14,
                              height: 14,
                              borderRadius: '50%',
                              background: done ? '#22c55e' : 'transparent',
                              border: done ? 'none' : `1.5px solid ${quad.color}`,
                              color: '#fff',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {done && <Check size={9} strokeWidth={3} />}
                          </span>
                          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {h.icon} {h.title}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* UNIFIED INSIGHTS VIEW (Weekly / Monthly / Yearly Dropdown + Theme-Matched Heatmap) */}
      {view === 'insights' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          {/* Heatmap Card with Weekly / Monthly / Yearly Dropdown */}
          <div className="card" style={{ padding: '14px 14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, gap: 8 }}>
              <span style={{ fontWeight: 700, fontSize: '0.92rem' }}>{insights.title}</span>
              <select
                value={insightsRange}
                onChange={(e) => setInsightsRange(e.target.value as InsightsRange)}
                style={{
                  background: 'var(--bg-surface-soft)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 10,
                  padding: '5px 10px',
                  fontFamily: 'inherit',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  outline: 'none',
                }}
              >
                <option value="weekly">Weekly</option>
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
              </select>
            </div>

            {insightsRange === 'weekly' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6 }}>
                {insights.tiles.map((t) => {
                  const pct = Math.round(t.ratio * 100);
                  const darkText = t.ratio >= 0.8;
                  return (
                    <button
                      key={t.key}
                      onClick={() => {
                        setSelectedDate(t.key);
                        setView('today');
                      }}
                      style={{
                        border: t.key === todayKey ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                        borderRadius: 14,
                        padding: '10px 4px',
                        background: getHeatColor(t.ratio),
                        color: darkText ? '#ffffff' : 'var(--text-primary)',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 3,
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        opacity: t.future ? 0.45 : 1,
                      }}
                    >
                      <span style={{ fontSize: '0.68rem', fontWeight: 700 }}>{t.label}</span>
                      <span style={{ fontSize: '0.64rem', fontWeight: 600, opacity: 0.88 }}>
                        {t.future ? '—' : `${pct}%`}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {insightsRange === 'monthly' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 5 }}>
                {insights.tiles.map((t) => {
                  const darkText = t.ratio >= 0.8;
                  return (
                    <button
                      key={t.key}
                      title={`${t.key}: ${Math.round(t.ratio * 100)}%`}
                      onClick={() => {
                        setSelectedDate(t.key);
                        setView('today');
                      }}
                      style={{
                        aspectRatio: '1',
                        borderRadius: 9,
                        border: t.key === todayKey ? '2px solid var(--accent-primary)' : '1px solid var(--border-subtle)',
                        background: getHeatColor(t.ratio),
                        color: darkText ? '#ffffff' : 'var(--text-primary)',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        opacity: t.future ? 0.35 : 1,
                      }}
                    >
                      {t.label}
                    </button>
                  );
                })}
              </div>
            )}

            {insightsRange === 'yearly' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 7 }}>
                {insights.tiles.map((m) => {
                  const pct = Math.round(m.ratio * 100);
                  const darkText = m.ratio >= 0.8;
                  return (
                    <div
                      key={m.key}
                      style={{
                        borderRadius: 13,
                        padding: '10px 6px',
                        textAlign: 'center',
                        background: getHeatColor(m.ratio),
                        color: darkText ? '#ffffff' : 'var(--text-primary)',
                        border: '1px solid var(--border-subtle)',
                        opacity: m.future ? 0.4 : 1,
                      }}
                    >
                      <div style={{ fontSize: '0.74rem', fontWeight: 700 }}>{m.label}</div>
                      <div style={{ fontSize: '0.68rem', fontWeight: 600, marginTop: 2, opacity: 0.88 }}>
                        {m.future ? '—' : `${pct}%`}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Theme-Matched Intensity Scale */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: 5, marginTop: 10, fontSize: '0.66rem', color: 'var(--text-muted)' }}>
              <span>Less</span>
              {['var(--heat-0)', 'var(--heat-1)', 'var(--heat-2)', 'var(--heat-3)'].map((c, i) => (
                <span
                  key={i}
                  style={{
                    width: 11,
                    height: 11,
                    borderRadius: 3,
                    background: c,
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              ))}
              <span>More</span>
            </div>
          </div>

          {/* Dynamic Habit Rate Ring Card */}
          <div className="card" style={{ padding: '14px 14px', display: 'flex', alignItems: 'center', gap: 14 }}>
            <div
              style={{
                width: 78,
                height: 78,
                borderRadius: '50%',
                background: `conic-gradient(var(--heat-3) 0% ${insights.rate}%, var(--bg-surface-soft) ${insights.rate}% 100%)`,
                padding: 12,
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  width: '100%',
                  height: '100%',
                  borderRadius: '50%',
                  background: 'var(--bg-surface)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.82rem',
                  fontWeight: 800,
                }}
              >
                {insights.rate}%
              </div>
            </div>
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>{insights.rateTitle}</div>
              <div style={{ fontSize: '0.74rem', color: 'var(--text-secondary)', marginTop: 3 }}>
                Most Productive: <b>{insights.bestLabel}</b>
              </div>
              <div style={{ fontSize: '0.72rem', color: 'var(--accent-primary)', fontWeight: 600, marginTop: 3, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <Flame size={13} /> {activeHabits.length} Active · {archivedHabits.length} Archived
              </div>
            </div>
          </div>

          {/* Paper-Sheet Inspired "Getting 1% Better" Progress Line Graph */}
          <div className="card" style={{ padding: '14px 14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                Getting 1% Better ({insights.rangeLabel})
              </span>
              <span style={{ fontSize: '0.68rem', color: 'var(--text-muted)', fontWeight: 600 }}>0% → 100%</span>
            </div>
            {(() => {
              const pts = insights.tiles.filter((t) => !t.future);
              const sample = pts.length > 14 ? pts.slice(-14) : pts;
              const w = 320;
              const h = 92;
              const padX = 14;
              const padY = 12;
              const step = sample.length > 1 ? (w - padX * 2) / (sample.length - 1) : 0;
              const coords = sample.map((t, i) => ({
                x: padX + i * step,
                y: h - padY - t.ratio * (h - padY * 2),
                label: t.label,
                pct: Math.round(t.ratio * 100),
              }));
              const line = coords.map((c) => `${c.x},${c.y}`).join(' ');
              return (
                <svg viewBox={`0 0 ${w} ${h}`} style={{ width: '100%', height: 98, overflow: 'visible' }}>
                  {[0, 0.5, 1].map((lv) => {
                    const y = h - padY - lv * (h - padY * 2);
                    return (
                      <line
                        key={lv}
                        x1={padX}
                        y1={y}
                        x2={w - padX}
                        y2={y}
                        stroke="var(--border-subtle)"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />
                    );
                  })}
                  {coords.length > 1 && (
                    <polyline
                      fill="none"
                      stroke="var(--heat-3)"
                      strokeWidth="2.4"
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      points={line}
                    />
                  )}
                  {coords.map((c, idx) => (
                    <circle
                      key={idx}
                      cx={c.x}
                      cy={c.y}
                      r={3.4}
                      fill="var(--bg-surface)"
                      stroke="var(--heat-3)"
                      strokeWidth="2"
                    />
                  ))}
                </svg>
              );
            })()}
          </div>

          {/* Dynamic Completed vs Remaining Summary at Bottom */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="card" style={{ textAlign: 'center', padding: '12px 10px' }}>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--heat-3)' }}>{insights.totalDone}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                Completed ({insights.rangeLabel})
              </div>
            </div>
            <div className="card" style={{ textAlign: 'center', padding: '12px 10px' }}>
              <div style={{ fontSize: '1.3rem', fontWeight: 800, color: 'var(--text-secondary)' }}>{insights.totalPending}</div>
              <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                Remaining ({insights.rangeLabel})
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ARCHIVED HABITS SHEET (TickTick style) */}
      {showArchivedModal && (
        <div className="sheet-backdrop" onClick={() => setShowArchivedModal(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>Archived Habits ({archivedHabits.length})</h3>
              <button className="icon-btn" onClick={() => setShowArchivedModal(false)}>
                <X size={20} />
              </button>
            </div>
            {archivedHabits.length === 0 ? (
              <p style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>No archived habits yet.</p>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {archivedHabits.map((h) => (
                  <div
                    key={h.id}
                    className="card"
                    style={{ padding: '10px 12px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}
                  >
                    <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>
                      {h.icon} {h.title}
                    </span>
                    <button
                      className="btn-soft"
                      style={{ padding: '6px 10px', fontSize: '0.74rem' }}
                      onClick={() => {
                        onUpdateHabit(h.id, { archived: false });
                        onToast(`Restored "${h.title}" ✨`);
                      }}
                    >
                      <ArchiveRestore size={14} /> Restore
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* HABITS TEMPLATE LIBRARY SHEET */}
      {showTemplatesModal && (
        <div className="sheet-backdrop" onClick={() => setShowTemplatesModal(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>Habits List (Templates ✨)</h3>
              <button className="icon-btn" onClick={() => setShowTemplatesModal(false)}>
                <X size={20} />
              </button>
            </div>
            {(['Daily Protocols & Rituals', 'Weekend Rituals', 'Health'] as const).map((group) => (
              <div key={group} style={{ marginBottom: 14 }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  {group}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  {HABIT_TEMPLATES.filter((t) => t.group === group).map((tpl) => (
                    <button
                      key={tpl.title}
                      onClick={() => openTemplateInCreator(tpl)}
                      style={{
                        border: '1px solid var(--border-subtle)',
                        background: 'var(--bg-surface-soft)',
                        borderRadius: 14,
                        padding: '10px 12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        cursor: 'pointer',
                        fontFamily: 'inherit',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>
                        <span style={{ marginRight: 8 }}>{tpl.icon}</span>
                        {tpl.title}
                      </span>
                      <Plus size={16} style={{ color: 'var(--accent-primary)' }} />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ADD SMART HABIT SHEET (Todoery + TickTick) */}
      {showAddModal && (
        <div className="sheet-backdrop" onClick={() => setShowAddModal(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>{editingHabitId ? 'Edit Habit ✏️' : 'Create Smart Habit'}</h3>
              <button
                className="icon-btn"
                aria-label="Close"
                onClick={() => {
                  setEditingHabitId(null);
                  setShowAddModal(false);
                }}
              >
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateHabit} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <div style={{ display: 'grid', gridTemplateColumns: '60px 1fr', gap: 8 }}>
                <input
                  className="input-field"
                  style={{ textAlign: 'center', fontSize: '1.2rem' }}
                  value={icon}
                  onChange={(e) => setIcon(e.target.value)}
                  maxLength={4}
                />
                <input
                  className="input-field"
                  placeholder="What would you like to do?"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  required
                />
              </div>

              <input
                className="input-field"
                placeholder="Description / note (optional)"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
              />

              {/* 4-Level TickTick Priority Picker */}
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Priority Level (for Matrix & sorting)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                  {(['high', 'medium', 'low', 'none'] as HabitPriorityLevel[]).map((lvl) => {
                    const active = priorityLevel === lvl;
                    const meta = PRIORITY_META[lvl];
                    return (
                      <button
                        type="button"
                        key={lvl}
                        onClick={() => setPriorityLevel(lvl)}
                        style={{
                          border: active ? `2px solid ${meta.color}` : '1px solid var(--border-subtle)',
                          background: active ? 'var(--bg-surface-soft)' : 'transparent',
                          borderRadius: 11,
                          padding: '7px 4px',
                          fontSize: '0.72rem',
                          fontWeight: 700,
                          color: lvl === 'none' ? 'var(--text-secondary)' : meta.color,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: 4,
                          cursor: 'pointer',
                          fontFamily: 'inherit',
                        }}
                      >
                        <Flag size={12} fill={lvl !== 'none' && active ? meta.color : 'none'} />
                        {meta.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Category Chips (Add new or Delete existing!) */}
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Category
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                  {habitTabs.map((c) => {
                    const isActive = category === c;
                    return (
                      <div
                        key={c}
                        className={`pill-chip ${isActive ? 'active' : ''}`}
                        style={{
                          fontSize: '0.74rem',
                          padding: '5px 8px 5px 11px',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: 5,
                          cursor: 'pointer',
                        }}
                        onClick={() => setCategory(c)}
                      >
                        <span>{formatCatLabel(c)}</span>
                        {habitTabs.length > 1 && (
                          <button
                            type="button"
                            aria-label={`Remove ${formatCatLabel(c)}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeleteHabitTab(c);
                            }}
                            style={{
                              border: 'none',
                              background: isActive ? 'rgba(255,255,255,0.22)' : 'rgba(100,116,139,0.14)',
                              color: 'inherit',
                              width: 15,
                              height: 15,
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
                    title="Add new category"
                    className="pill-chip"
                    style={{
                      fontSize: '0.74rem',
                      padding: '5px 10px',
                      border: '1.5px dashed var(--accent-primary)',
                      color: 'var(--accent-primary)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 3,
                    }}
                    onClick={() => setShowModalAddCat((s) => !s)}
                  >
                    <Plus size={12} />
                  </button>
                </div>

                {showModalAddCat && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 8 }}>
                    <div style={{ display: 'flex', gap: 6 }}>
                      <input
                        className="input-field"
                        style={{ padding: '7px 10px', fontSize: '0.78rem' }}
                        placeholder="New category (e.g., Reading, Skincare)..."
                        value={customCategoryInput}
                        onChange={(e) => setCustomCategoryInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' && customCategoryInput.trim()) {
                            e.preventDefault();
                            handleAddHabitTab(customCategoryInput);
                            setCustomCategoryInput('');
                          }
                        }}
                      />
                      <button
                        type="button"
                        className="btn-primary"
                        style={{ padding: '7px 12px', fontSize: '0.76rem' }}
                        onClick={() => {
                          if (!customCategoryInput.trim()) return;
                          handleAddHabitTab(customCategoryInput);
                          setCustomCategoryInput('');
                        }}
                      >
                        Add
                      </button>
                      <button
                        type="button"
                        className="btn-soft"
                        style={{ padding: '7px 10px', fontSize: '0.76rem' }}
                        onClick={() => {
                          setCustomCategoryInput('');
                          setShowModalAddCat(false);
                        }}
                      >
                        Cancel
                      </button>
                    </div>
                    {DEFAULT_HABIT_TABS.some((d) => !habitTabs.includes(d)) && (
                      <button
                        type="button"
                        onClick={() => {
                          const merged = Array.from(new Set([...DEFAULT_HABIT_TABS, ...habitTabs]));
                          onUpdateHabitCategories(merged);
                          onToast('Default categories restored ✨');
                        }}
                        style={{
                          alignSelf: 'flex-start',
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
                        ↺ Restore default categories
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* TickTick Duration Time Block */}
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 5, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Clock size={13} /> Time Block / Duration (optional)
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                  <input type="time" className="input-field" value={durationStart} onChange={(e) => setDurationStart(e.target.value)} />
                  <input type="time" className="input-field" value={durationEnd} onChange={(e) => setDurationEnd(e.target.value)} />
                </div>
              </div>

              {/* Repeat Schedule */}
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6 }}>
                  Repeat Schedule
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
                  {(
                    [
                      ['daily', 'Daily'],
                      ['weekdays', 'Weekdays'],
                      ['weekends', 'Weekends'],
                      ['custom', 'Pick Days'],
                      ['interval', 'Every N Days'],
                    ] as [HabitScheduleType, string][]
                  ).map(([val, lbl]) => (
                    <button
                      type="button"
                      key={val}
                      className={`pill-chip ${scheduleType === val ? 'active' : ''}`}
                      style={{ borderRadius: 11, padding: '8px 6px', fontSize: '0.74rem' }}
                      onClick={() => setScheduleType(val)}
                    >
                      {lbl}
                    </button>
                  ))}
                </div>
              </div>

              {scheduleType === 'custom' && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                  {DAY_BUTTONS.map((d) => {
                    const on = customDays.includes(d.val);
                    return (
                      <button
                        type="button"
                        key={d.label}
                        onClick={() => handleToggleCustomDay(d.val)}
                        style={{
                          width: 38,
                          height: 38,
                          borderRadius: '50%',
                          border: 'none',
                          background: on ? 'var(--accent-primary)' : 'var(--bg-surface-soft)',
                          color: on ? '#fff' : 'var(--text-primary)',
                          fontWeight: 700,
                          fontSize: '0.78rem',
                          cursor: 'pointer',
                        }}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {scheduleType === 'interval' && (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, background: 'var(--bg-surface-soft)', padding: '8px 12px', borderRadius: 12 }}>
                  <label style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                    Every{' '}
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={repeatIntervalDays}
                      onChange={(e) => setRepeatIntervalDays(Math.max(1, Number(e.target.value)))}
                      style={{ width: 46, padding: 4, borderRadius: 8, border: '1px solid var(--border-subtle)', textAlign: 'center' }}
                    />{' '}
                    days
                  </label>
                  <label style={{ fontSize: '0.75rem', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <input
                      type="checkbox"
                      checked={skipWeekends}
                      onChange={(e) => setSkipWeekends(e.target.checked)}
                    />
                    Skip Weekends
                  </label>
                </div>
              )}

              {/* Multiple Reminder Times */}
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <Bell size={13} /> Reminder Times
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                  {reminderTimes.map((t) => (
                    <span
                      key={t}
                      className="pill-chip active"
                      style={{ fontSize: '0.72rem', display: 'inline-flex', alignItems: 'center', gap: 5 }}
                    >
                      {t}
                      <X
                        size={12}
                        style={{ cursor: 'pointer' }}
                        onClick={() => setReminderTimes((prev) => prev.filter((x) => x !== t))}
                      />
                    </span>
                  ))}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    type="time"
                    className="input-field"
                    style={{ padding: '7px 10px' }}
                    value={newReminderTime}
                    onChange={(e) => setNewReminderTime(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-soft"
                    onClick={() => {
                      if (newReminderTime && !reminderTimes.includes(newReminderTime)) {
                        setReminderTimes((p) => [...p, newReminderTime].sort());
                      }
                    }}
                  >
                    <Plus size={14} /> Add Time
                  </button>
                </div>
              </div>

              {/* Sub-tasks */}
              <div>
                <div style={{ fontSize: '0.74rem', fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 5, display: 'flex', alignItems: 'center', gap: 5 }}>
                  <ListChecks size={13} /> Sub-tasks (optional)
                </div>
                {draftSubtasks.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4, marginBottom: 6 }}>
                    {draftSubtasks.map((st, idx) => (
                      <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem', background: 'var(--bg-surface-soft)', padding: '5px 9px', borderRadius: 8 }}>
                        <span>• {st}</span>
                        <X
                          size={13}
                          style={{ cursor: 'pointer' }}
                          onClick={() => setDraftSubtasks((p) => p.filter((_, i) => i !== idx))}
                        />
                      </div>
                    ))}
                  </div>
                )}
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    className="input-field"
                    style={{ padding: '7px 10px', fontSize: '0.8rem' }}
                    placeholder="Input a sub-task..."
                    value={draftSubtaskInput}
                    onChange={(e) => setDraftSubtaskInput(e.target.value)}
                  />
                  <button
                    type="button"
                    className="btn-soft"
                    onClick={() => {
                      if (draftSubtaskInput.trim()) {
                        setDraftSubtasks((p) => [...p, draftSubtaskInput.trim()]);
                        setDraftSubtaskInput('');
                      }
                    }}
                  >
                    <Plus size={14} />
                  </button>
                </div>
              </div>

              <div>
                <label style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
                  Repeat ends at (leave blank for endlessly)
                </label>
                <input
                  type="date"
                  className="input-field"
                  value={endDate}
                  min={todayKey}
                  onChange={(e) => setEndDate(e.target.value)}
                  style={{ marginTop: 4 }}
                />
              </div>

              <button type="submit" className="btn-primary">
                {editingHabitId ? 'Save Changes ✨' : 'Add to My List ✨'}
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
