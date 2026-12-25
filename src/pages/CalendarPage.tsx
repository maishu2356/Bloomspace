import React, { useMemo, useState } from 'react';
import {
  Bell,
  Cake,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  GraduationCap,
  Plus,
  Repeat,
  Target,
  Trash2,
  X,
} from 'lucide-react';
import { AppState, CalendarEvent, CalendarEventType, CalendarRepeatType, CalendarTypeSpec } from '../types';
import {
  addDays,
  diffDays,
  formatShortDate,
  getMonthGrid,
  getShortWeekdayLabel,
  getTodayKey,
  getWeekDates,
  isHabitScheduledOnDate,
  parseDateKey,
} from '../utils/dateUtils';

interface CalendarPageProps {
  state: AppState;
  onAddEvent: (ev: CalendarEvent) => void;
  onUpdateEvent: (ev: CalendarEvent) => void;
  onToggleEventDone: (id: string) => void;
  onDeleteEvent: (id: string) => void;
  onUpdateCalendarTypes: (types: CalendarTypeSpec[]) => void;
  onToast: (msg: string) => void;
}

type CalViewMode = 'month' | 'week' | 'schedule';

const COLOR_SWATCHES = ['#667eea', '#e87fa5', '#58b4ec', '#22c55e', '#f59e0b', '#e06449', '#64748b'];

const DEFAULT_CAL_TYPES: { id: string; label: string; emoji: string }[] = [
  { id: 'event', label: 'Event', emoji: '📅' },
];

const EVENT_DEFAULT_COLORS: Record<string, string> = {
  event: '#58b4ec',
  course: '#667eea',
  birthday: '#f59e0b',
  goal: '#e87fa5',
  reminder: '#22c55e',
};

const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];
const REPEAT_DAY_BUTTONS = [
  { label: 'M', val: 1 },
  { label: 'Tu', val: 2 },
  { label: 'W', val: 3 },
  { label: 'Th', val: 4 },
  { label: 'F', val: 5 },
  { label: 'Sa', val: 6 },
  { label: 'Su', val: 0 },
];

function doesEventOccurOnDate(ev: CalendarEvent, dateKey: string): boolean {
  if (dateKey < ev.date) {
    // Yearly events can still match future/past years if explicitly yearly
    if ((ev.repeat ?? (ev.type === 'birthday' ? 'yearly' : 'none')) !== 'yearly') return false;
  }
  const effectiveEnd = ev.endDate || ev.repeatUntil;
  if (effectiveEnd && dateKey > effectiveEnd) return false;

  const rep = ev.repeat ?? (ev.type === 'birthday' ? 'yearly' : 'none');

  // Continuous multi-day span with no custom repeat filter
  if (ev.endDate && rep === 'none') {
    return dateKey >= ev.date && dateKey <= ev.endDate;
  }

  if (rep === 'none') return dateKey === ev.date;

  const startObj = parseDateKey(ev.date);
  const curObj = parseDateKey(dateKey);

  switch (rep) {
    case 'daily':
      return true;
    case 'weekdays': {
      const dow = curObj.getDay();
      return dow >= 1 && dow <= 5;
    }
    case 'weekly':
      return curObj.getDay() === startObj.getDay();
    case 'monthly':
      return curObj.getDate() === startObj.getDate();
    case 'yearly':
      return curObj.getMonth() === startObj.getMonth() && curObj.getDate() === startObj.getDate();
    case 'custom':
      return (ev.repeatDays ?? []).includes(curObj.getDay());
    case 'interval': {
      const step = Math.max(1, ev.repeatIntervalDays ?? 2);
      const delta = diffDays(ev.date, dateKey);
      return delta >= 0 && delta % step === 0;
    }
    default:
      return false;
  }
}

export const CalendarPage: React.FC<CalendarPageProps> = ({
  state,
  onAddEvent,
  onUpdateEvent,
  onToggleEventDone,
  onDeleteEvent,
  onUpdateCalendarTypes,
  onToast,
}) => {
  const todayKey = getTodayKey();
  const todayDate = parseDateKey(todayKey);

  const [viewMode, setViewMode] = useState<CalViewMode>('month');
  const [viewYear, setViewYear] = useState(todayDate.getFullYear());
  const [viewMonth, setViewMonth] = useState(todayDate.getMonth());
  const [selectedDate, setSelectedDate] = useState(todayKey);
  // Unified multi-select filter: empty = show all (except Cycle which is private until tapped);
  // tapping 1 or more chips shows ALL selected categories simultaneously below!
  const [selectedFilters, setSelectedFilters] = useState<string[]>([]);
  const [showAddType, setShowAddType] = useState(false);
  const [newTypeInput, setNewTypeInput] = useState('');
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const calTypes: CalendarTypeSpec[] = useMemo(() => {
    if (state.settings.calendarTypes && state.settings.calendarTypes.length > 0) {
      return state.settings.calendarTypes;
    }
    return DEFAULT_CAL_TYPES;
  }, [state.settings.calendarTypes]);

  const handleAddCalType = () => {
    const clean = newTypeInput.trim();
    if (!clean) return;
    const exists = calTypes.some((t) => t.label.toLowerCase() === clean.toLowerCase() || t.id.toLowerCase() === clean.toLowerCase());
    if (!exists) {
      const next = [...calTypes, { id: clean, label: clean, emoji: '✨' }];
      onUpdateCalendarTypes(next);
      onToast(`Added "${clean}" ✨`);
    }
    setType(clean);
    setNewTypeInput('');
  };

  const handleDeleteCalType = (idToDelete: string) => {
    if (calTypes.length <= 1) {
      onToast('Keep at least 1 label 🌸');
      return;
    }
    const next = calTypes.filter((t) => t.id !== idToDelete);
    onUpdateCalendarTypes(next);
    setSelectedFilters((prev) => prev.filter((f) => f !== idToDelete));
    if (type === idToDelete) {
      setType(next[0].id);
    }
    onToast('Label removed');
  };

  // Add event form
  const [title, setTitle] = useState('');
  const [type, setType] = useState<CalendarEventType>('course');
  const [date, setDate] = useState(todayKey);
  const [endDate, setEndDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [repeat, setRepeat] = useState<CalendarRepeatType>('none');
  const [repeatDays, setRepeatDays] = useState<number[]>([1, 3, 5]);
  const [repeatIntervalDays, setRepeatIntervalDays] = useState<number>(2);
  const [alertType, setAlertType] = useState<'notification' | 'alarm'>('notification');
  const [color, setColor] = useState(EVENT_DEFAULT_COLORS.course);
  const [notes, setNotes] = useState('');

  const eventTypeFilters = useMemo(
    () => selectedFilters.filter((f) => f !== '__habits__' && f !== '__study__' && f !== '__cycle__'),
    [selectedFilters]
  );
  const isAllMode = selectedFilters.length === 0;
  const showEventsSection = isAllMode || eventTypeFilters.length > 0;
  const showHabitsLayer = isAllMode || selectedFilters.includes('__habits__');
  const showStudyLayer = isAllMode || selectedFilters.includes('__study__');
  const showCycleLayer = selectedFilters.includes('__cycle__');

  const filteredEvents = useMemo(() => {
    if (isAllMode) return state.events;
    if (eventTypeFilters.length === 0) return [];
    return state.events.filter((ev) => {
      const normalizedType = ev.type === 'birthday' ? 'event' : ev.type;
      return eventTypeFilters.includes(normalizedType);
    });
  }, [state.events, isAllMode, eventTypeFilters]);

  const monthCells = useMemo(() => getMonthGrid(viewYear, viewMonth), [viewYear, viewMonth]);
  const weekDates = useMemo(() => getWeekDates(selectedDate), [selectedDate]);

  const monthTitle = useMemo(() => {
    return new Date(viewYear, viewMonth, 1).toLocaleDateString('en-US', {
      month: 'long',
      year: 'numeric',
    });
  }, [viewYear, viewMonth]);

  const toggleLayer = (layer: CalendarEventType) => {
    setSelectedFilters((prev) =>
      prev.includes(layer) ? prev.filter((l) => l !== layer) : [...prev, layer]
    );
  };

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const getEventsOnDate = (dateKey: string) =>
    filteredEvents.filter((ev) => doesEventOccurOnDate(ev, dateKey));

  const selectedDayEvents = useMemo(
    () => getEventsOnDate(selectedDate),
    [filteredEvents, selectedDate]
  );

  // Cross-module data for any date (TC-015)
  const getHabitsOnDate = (dKey: string) =>
    showHabitsLayer
      ? state.habits.filter((h) => !h.archived && isHabitScheduledOnDate(h, dKey))
      : [];

  const getStudyOnDate = (dKey: string) =>
    showStudyLayer ? state.study.sessions.filter((s) => s.date === dKey) : [];

  const isPeriodOnDate = (dKey: string) => {
    if (!showCycleLayer || state.settings.profile.gender === 'male') return false;
    return state.period.cycles.some((c) => dKey >= c.startDate && dKey <= c.endDate);
  };

  const selectedDayHabits = useMemo(
    () => getHabitsOnDate(selectedDate),
    [state.habits, selectedDate, showHabitsLayer]
  );
  const selectedDayStudy = useMemo(
    () => getStudyOnDate(selectedDate),
    [state.study.sessions, selectedDate, showStudyLayer]
  );
  const selectedDayIsPeriod = useMemo(
    () => isPeriodOnDate(selectedDate),
    [state.period.cycles, selectedDate, showCycleLayer, state.settings.profile.gender]
  );

  // Active multi-day courses/timelines
  const activeTimelines = useMemo(() => {
    return filteredEvents
      .filter((ev) => ev.endDate && ev.endDate >= todayKey)
      .sort((a, b) => (a.endDate! > b.endDate! ? 1 : -1));
  }, [filteredEvents, todayKey]);

  // Multi-day spanning ribbon bars for the currently visible week (Google Calendar / Notion style)
  const weekSpanningBars = useMemo(() => {
    const wStart = weekDates[0];
    const wEnd = weekDates[6];
    return filteredEvents
      .filter((ev) => ev.endDate && ev.date <= wEnd && ev.endDate >= wStart)
      .map((ev) => {
        const clampedStart = ev.date < wStart ? wStart : ev.date;
        const clampedEnd = ev.endDate! > wEnd ? wEnd : ev.endDate!;
        const startCol = Math.max(0, diffDays(wStart, clampedStart)); // 0..6
        const endCol = Math.min(6, diffDays(wStart, clampedEnd)); // 0..6
        const daysLeft = Math.max(0, diffDays(todayKey, ev.endDate!));
        return { ev, startCol, spanCols: endCol - startCol + 1, daysLeft };
      });
  }, [filteredEvents, weekDates, todayKey]);

  // Schedule agenda (next 14 days)
  const upcomingSchedule = useMemo(() => {
    return Array.from({ length: 14 }, (_, i) => {
      const dKey = addDays(todayKey, i);
      const list = getEventsOnDate(dKey);
      return { dKey, list };
    }).filter((day) => day.list.length > 0);
  }, [filteredEvents, todayKey]);

  const handleOpenAdd = (presetType?: CalendarEventType) => {
    const nextType = presetType ?? calTypes[0]?.id ?? 'event';
    setEditingId(null);
    setType(nextType);
    setColor(EVENT_DEFAULT_COLORS[nextType] ?? '#667eea');
    setDate(selectedDate);
    setEndDate(nextType === 'course' ? addDays(selectedDate, 30) : '');
    setTitle('');
    setStartTime('');
    setRepeat('none');
    setRepeatDays([1, 3, 5]);
    setRepeatIntervalDays(2);
    setAlertType('notification');
    setNotes('');
    setShowAddModal(true);
  };

  const handleOpenEdit = (ev: CalendarEvent) => {
    setEditingId(ev.id);
    setTitle(ev.title);
    setType(ev.type === 'birthday' ? 'event' : ev.type);
    setDate(ev.date);
    setEndDate(ev.endDate ?? ev.repeatUntil ?? '');
    setStartTime(ev.startTime ?? '');
    setRepeat(ev.repeat ?? (ev.type === 'birthday' ? 'yearly' : 'none'));
    setRepeatDays(ev.repeatDays ?? [1, 3, 5]);
    setRepeatIntervalDays(ev.repeatIntervalDays ?? 2);
    setAlertType(ev.alertType ?? 'notification');
    setColor(ev.color);
    setNotes(ev.notes ?? '');
    setShowAddModal(true);
  };

  const handleCreateOrSave = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    const hasEndDate = Boolean(endDate && endDate > date);
    const effectiveRepeat: CalendarRepeatType = repeat;

    const payload: CalendarEvent = {
      id: editingId ?? 'ev-' + Date.now(),
      title: title.trim(),
      date,
      endDate: effectiveRepeat === 'none' && hasEndDate ? endDate : undefined,
      startTime: startTime || undefined,
      type,
      repeat: effectiveRepeat,
      repeatDays: effectiveRepeat === 'custom' ? repeatDays : undefined,
      repeatIntervalDays: effectiveRepeat === 'interval' ? repeatIntervalDays : undefined,
      repeatUntil: effectiveRepeat !== 'none' && hasEndDate ? endDate : undefined,
      color,
      notes: notes.trim() || undefined,
      alertType,
      completed: editingId
        ? state.events.find((x) => x.id === editingId)?.completed ?? false
        : false,
    };

    if (startTime && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }

    if (editingId) {
      onUpdateEvent(payload);
      onToast('Event updated ✨');
    } else {
      onAddEvent(payload);
      onToast(
        hasEndDate
          ? `Timeline tracked (${formatShortDate(date)} → ${formatShortDate(endDate)}) 🎓`
          : effectiveRepeat !== 'none'
          ? `Repeating ${effectiveRepeat} event saved 🔁`
          : 'Added to your Calendar 📅'
      );
    }
    setShowAddModal(false);
    setEditingId(null);
  };

  const renderTypeIcon = (t: CalendarEventType) => {
    switch (t) {
      case 'course':
        return <GraduationCap size={14} />;
      case 'birthday':
        return <Cake size={14} />;
      case 'goal':
        return <Target size={14} />;
      case 'reminder':
        return <Bell size={14} />;
      default:
        return <Clock size={14} />;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {/* Top View Switcher (Month | Week | Schedule) + Today Jump */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div
          style={{
            flex: 1,
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: 3,
            padding: 3.5,
            borderRadius: 14,
            background: 'var(--bg-chip)',
            border: '1px solid var(--border-subtle)',
          }}
        >
          {(
            [
              ['month', 'Month'],
              ['week', 'Week'],
              ['schedule', 'Schedule'],
            ] as [CalViewMode, string][]
          ).map(([mode, lbl]) => {
            const active = viewMode === mode;
            return (
              <button
                key={mode}
                onClick={() => setViewMode(mode)}
                style={{
                  border: 'none',
                  borderRadius: 11,
                  padding: '7px 4px',
                  background: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
                  boxShadow: active ? 'var(--shadow-soft)' : 'none',
                  fontFamily: 'inherit',
                  fontSize: '0.76rem',
                  fontWeight: active ? 700 : 600,
                  cursor: 'pointer',
                }}
              >
                {lbl}
              </button>
            );
          })}
        </div>

        <button
          className="btn-soft"
          style={{ padding: '8px 11px', fontSize: '0.74rem', borderRadius: 12 }}
          onClick={() => {
            setSelectedDate(todayKey);
            setViewYear(todayDate.getFullYear());
            setViewMonth(todayDate.getMonth());
          }}
        >
          Today
        </button>
      </div>

      {/* Unified Multi-Select Calendar Filters (none selected = All; tap 1 or more to show simultaneously!) */}
      <div className="h-scroll">
        {calTypes.map((item) => {
          const on = selectedFilters.includes(item.id);
          return (
            <button
              key={item.id}
              className={`pill-chip ${on ? 'active' : ''}`}
              style={{ padding: '5px 11px', fontSize: '0.72rem' }}
              onClick={() => toggleLayer(item.id)}
            >
              {item.emoji ? `${item.emoji} ` : ''}{item.label}
            </button>
          );
        })}
        <button
          className={`pill-chip ${selectedFilters.includes('__habits__') ? 'active' : ''}`}
          style={{ padding: '5px 11px', fontSize: '0.72rem' }}
          onClick={() => toggleLayer('__habits__')}
        >
          ✅ Habits
        </button>
        <button
          className={`pill-chip ${selectedFilters.includes('__study__') ? 'active' : ''}`}
          style={{ padding: '5px 11px', fontSize: '0.72rem' }}
          onClick={() => toggleLayer('__study__')}
        >
          📖 Study
        </button>
        {state.settings.profile.gender !== 'male' && (
          <button
            className={`pill-chip ${selectedFilters.includes('__cycle__') ? 'active' : ''}`}
            style={{ padding: '5px 11px', fontSize: '0.72rem' }}
            onClick={() => toggleLayer('__cycle__')}
            title="Privacy toggle for showing logged period days on Calendar"
          >
            🪶 Cycle
          </button>
        )}
      </div>

      {/* VIEW 1: MONTH VIEW */}
      {viewMode === 'month' && (
        <div
          className="card"
          style={{
            borderRadius: 24,
            padding: '15px 12px 14px',
            boxShadow: 'var(--shadow-card)',
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              marginBottom: 12,
              paddingBottom: 10,
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            <button className="icon-btn" aria-label="Previous month" style={{ width: 34, height: 34 }} onClick={prevMonth}>
              <ChevronLeft size={18} />
            </button>
            <div style={{ fontSize: '1rem', fontWeight: 700 }}>{monthTitle}</div>
            <button className="icon-btn" aria-label="Next month" style={{ width: 34, height: 34 }} onClick={nextMonth}>
              <ChevronRight size={18} />
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', textAlign: 'center', marginBottom: 6 }}>
            {WEEKDAYS.map((w) => (
              <div key={w} style={{ fontSize: '0.7rem', fontWeight: 600, color: 'var(--text-muted)' }}>
                {w}
              </div>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: 5 }}>
            {monthCells.map((cell) => {
              const dayNum = parseDateKey(cell.dateKey).getDate();
              const isSelected = cell.dateKey === selectedDate;
              const isToday = cell.dateKey === todayKey;
              const dayEvents = getEventsOnDate(cell.dateKey);
              const dayHabits = getHabitsOnDate(cell.dateKey);
              const dayStudy = getStudyOnDate(cell.dateKey);
              const dayPeriod = isPeriodOnDate(cell.dateKey);
              const dots: string[] = [
                ...dayEvents.slice(0, 2).map((e) => e.color),
                ...(dayPeriod ? ['#f43f5e'] : []),
                ...(dayStudy.length > 0 ? ['#6366f1'] : []),
                ...(dayHabits.length > 0 && dayEvents.length < 2 ? ['#10b981'] : []),
              ].slice(0, 3);

              return (
                <button
                  key={cell.dateKey}
                  onClick={() => setSelectedDate(cell.dateKey)}
                  style={{
                    border: isSelected ? '1.8px solid var(--accent-ring)' : '1.8px solid transparent',
                    background: isToday && !isSelected ? 'var(--accent-soft)' : 'transparent',
                    borderRadius: 11,
                    height: 38,
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 2,
                    cursor: 'pointer',
                    color: cell.inMonth ? 'var(--text-primary)' : 'var(--text-muted)',
                    opacity: cell.inMonth ? 1 : 0.35,
                    fontWeight: isSelected || isToday ? 700 : 500,
                    fontSize: '0.82rem',
                    fontFamily: 'inherit',
                  }}
                >
                  <span>{dayNum}</span>
                  {dots.length > 0 && (
                    <div style={{ display: 'flex', gap: 2 }}>
                      {dots.map((dotColor, idx) => (
                        <span
                          key={idx}
                          style={{
                            width: 4.5,
                            height: 4.5,
                            borderRadius: '50%',
                            background: dotColor,
                          }}
                        />
                      ))}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 2: GOOGLE CALENDAR / NOTION WEEK VIEW WITH SPANNING RIBBON BARS */}
      {viewMode === 'week' && (
        <div className="card" style={{ padding: '14px 10px', display: 'flex', flexDirection: 'column', gap: 10 }}>
          {/* Week Navigation */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <button
              className="icon-btn"
              style={{ width: 30, height: 30 }}
              onClick={() => setSelectedDate(addDays(selectedDate, -7))}
            >
              <ChevronLeft size={17} />
            </button>
            <span style={{ fontWeight: 700, fontSize: '0.86rem' }}>
              {formatShortDate(weekDates[0])} – {formatShortDate(weekDates[6])}
            </span>
            <button
              className="icon-btn"
              style={{ width: 30, height: 30 }}
              onClick={() => setSelectedDate(addDays(selectedDate, 7))}
            >
              <ChevronRight size={17} />
            </button>
          </div>

          {/* 7-Day Column Headers */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', textAlign: 'center', gap: 3 }}>
            {weekDates.map((dKey) => {
              const isSelected = dKey === selectedDate;
              const isToday = dKey === todayKey;
              return (
                <button
                  key={dKey}
                  onClick={() => setSelectedDate(dKey)}
                  style={{
                    border: 'none',
                    background: isSelected ? 'var(--accent-soft)' : 'transparent',
                    borderRadius: 10,
                    padding: '5px 2px',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                  }}
                >
                  <div style={{ fontSize: '0.64rem', fontWeight: 700, color: isToday ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                    {getShortWeekdayLabel(dKey)}
                  </div>
                  <div style={{ fontSize: '0.82rem', fontWeight: 800, color: 'var(--text-primary)', marginTop: 2 }}>
                    {parseDateKey(dKey).getDate()}
                  </div>
                </button>
              );
            })}
          </div>

          {/* Continuous Spanning Multi-Day Course / Project Ribbon Bars (like Google Calendar!) */}
          {weekSpanningBars.length > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5 }}>
              {weekSpanningBars.map(({ ev, startCol, spanCols, daysLeft }) => (
                <div
                  key={ev.id}
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(7, 1fr)',
                    gap: 2,
                  }}
                >
                  <div
                    onClick={() => handleOpenEdit(ev)}
                    style={{
                      gridColumn: `${startCol + 1} / span ${spanCols}`,
                      background: ev.color,
                      color: '#ffffff',
                      borderRadius: 7,
                      padding: '4px 8px',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6,
                      overflow: 'hidden',
                      cursor: 'pointer',
                    }}
                  >
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {ev.title}
                    </span>
                    <span style={{ fontSize: '0.62rem', opacity: 0.9, flexShrink: 0 }}>
                      {daysLeft === 0 ? 'Ends today' : `${daysLeft}d left`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Per-Day Repeating / Single Event Chips */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 3, borderTop: '1px solid var(--border-subtle)', paddingTop: 8 }}>
            {weekDates.map((dKey) => {
              const singleItems = getEventsOnDate(dKey).filter((e) => !e.endDate);
              return (
                <div key={dKey} style={{ display: 'flex', flexDirection: 'column', gap: 4, minHeight: 54 }}>
                  {singleItems.slice(0, 3).map((ev) => (
                    <div
                      key={ev.id}
                      onClick={() => handleOpenEdit(ev)}
                      style={{
                        background: ev.color,
                        color: '#ffffff',
                        borderRadius: 6,
                        padding: '3px 4px',
                        fontSize: '0.58rem',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        cursor: 'pointer',
                      }}
                      title={ev.title}
                    >
                      {ev.title}
                    </div>
                  ))}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* VIEW 3: SCHEDULE / NOTION AGENDA */}
      {viewMode === 'schedule' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 9 }}>
          {upcomingSchedule.length === 0 ? (
            <div className="card" style={{ textAlign: 'center', padding: 24, fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
              No upcoming events in the next 14 days.
            </div>
          ) : (
            upcomingSchedule.map(({ dKey, list }) => (
              <div key={dKey} className="card" style={{ padding: '11px 13px' }}>
                <div style={{ fontSize: '0.74rem', fontWeight: 800, color: dKey === todayKey ? 'var(--accent-primary)' : 'var(--text-secondary)', marginBottom: 7 }}>
                  {dKey === todayKey ? 'TODAY · ' : ''}
                  {formatShortDate(dKey)} ({getShortWeekdayLabel(dKey)})
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {list.map((ev) => (
                    <div
                      key={ev.id}
                      onClick={() => handleOpenEdit(ev)}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        borderLeft: `3.5px solid ${ev.color}`,
                        paddingLeft: 9,
                        cursor: 'pointer',
                      }}
                    >
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>{ev.title}</div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--text-muted)' }}>
                          {ev.endDate
                            ? `${formatShortDate(ev.date)} → ${formatShortDate(ev.endDate)}`
                            : ev.repeat && ev.repeat !== 'none'
                            ? `Repeats ${ev.repeat}`
                            : ev.startTime || ev.type}
                        </div>
                      </div>
                      {ev.endDate && (
                        <span style={{ fontSize: '0.66rem', fontWeight: 700, color: ev.color, flexShrink: 0 }}>
                          {Math.max(0, diffDays(todayKey, ev.endDate))}d left
                        </span>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ACTIVE COURSE & PROJECT TIMELINES (Always visible in Month & Week) */}
      {viewMode !== 'schedule' && activeTimelines.length > 0 && (
        <div>
          <div className="section-title" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 2 }}>
            <span>Course & Project Timelines</span>
            <span style={{ fontSize: '0.7rem' }}>{activeTimelines.length} active</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {activeTimelines.map((tl) => {
              const total = Math.max(1, diffDays(tl.date, tl.endDate!));
              const elapsed = Math.max(0, Math.min(total, diffDays(tl.date, todayKey)));
              const left = Math.max(0, diffDays(todayKey, tl.endDate!));
              const pct = Math.round((elapsed / total) * 100);

              return (
                <div
                  key={tl.id}
                  className="card"
                  onClick={() => handleOpenEdit(tl)}
                  style={{ padding: '12px 14px', borderRadius: 18, cursor: 'pointer' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: '0.86rem' }}>
                      <span style={{ color: tl.color }}>{renderTypeIcon(tl.type)}</span>
                      <span>{tl.title}</span>
                    </div>
                    <span
                      style={{
                        background: left <= 5 ? 'rgba(244,63,94,0.14)' : 'var(--accent-soft)',
                        color: left <= 5 ? '#e11d48' : 'var(--accent-primary)',
                        padding: '3px 8px',
                        borderRadius: 999,
                        fontSize: '0.68rem',
                        fontWeight: 700,
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {left === 0 ? 'Ends Today!' : `${left}d left`}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', margin: '5px 0 7px' }}>
                    {formatShortDate(tl.date)} → {formatShortDate(tl.endDate!)} · {pct}% elapsed
                  </div>
                  <div style={{ height: 6, borderRadius: 999, background: 'var(--bg-surface-soft)', overflow: 'hidden' }}>
                    <div style={{ width: `${pct}%`, height: '100%', background: tl.color, borderRadius: 999 }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* SELECTED DAY EVENTS + ADD BUTTON */}
      {viewMode !== 'schedule' && (
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <div className="section-title" style={{ margin: 0 }}>
              {selectedDate === todayKey ? 'Today · ' : ''}
              {formatShortDate(selectedDate)}
            </div>
            <button
              className="btn-primary"
              style={{ padding: '7px 12px', fontSize: '0.76rem', borderRadius: 999 }}
              onClick={() => handleOpenAdd()}
            >
              <Plus size={14} /> Add Event / Course
            </button>
          </div>

          {showEventsSection && (
            selectedDayEvents.length === 0 ? (
              (isAllMode && selectedDayHabits.length === 0 && selectedDayStudy.length === 0) ||
              eventTypeFilters.length > 0 ? (
                <div className="card" style={{ textAlign: 'center', padding: '14px 14px', color: 'var(--text-secondary)', fontSize: '0.8rem' }}>
                  No {eventTypeFilters.length > 0 ? eventTypeFilters.join(' / ') : 'events'} for {formatShortDate(selectedDate)}.
                </div>
              ) : null
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {selectedDayEvents.map((ev) => (
                <div
                  key={ev.id}
                  className="card"
                  style={{
                    padding: '11px 13px',
                    borderRadius: 18,
                    borderLeft: `4px solid ${ev.color}`,
                    display: 'flex',
                    alignItems: 'flex-start',
                    justifyContent: 'space-between',
                    gap: 10,
                  }}
                >
                  <div style={{ display: 'flex', gap: 9, alignItems: 'flex-start', flex: 1 }}>
                    <button
                      onClick={() => onToggleEventDone(ev.id)}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        padding: 2,
                        color: ev.completed ? '#10b981' : 'var(--text-muted)',
                        cursor: 'pointer',
                      }}
                    >
                      <CheckCircle2 size={19} />
                    </button>
                    <div
                      onClick={() => handleOpenEdit(ev)}
                      style={{ flex: 1, minWidth: 0, cursor: 'pointer' }}
                    >
                      <div
                        style={{
                          fontWeight: 700,
                          fontSize: '0.88rem',
                          textDecoration: ev.completed ? 'line-through' : 'none',
                          opacity: ev.completed ? 0.6 : 1,
                          overflowWrap: 'anywhere',
                        }}
                      >
                        {ev.title}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', marginTop: 2, display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                        {ev.startTime && (
                          <span>
                            {ev.alertType === 'alarm' ? '⏰ ' : '🔔 '}
                            {ev.startTime}
                          </span>
                        )}
                        {ev.endDate && (
                          <span>
                            {formatShortDate(ev.date)} – {formatShortDate(ev.endDate)}
                          </span>
                        )}
                        {((ev.repeat && ev.repeat !== 'none') || ev.type === 'birthday') && (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, color: ev.color, fontWeight: 700 }}>
                            <Repeat size={11} /> {ev.repeat && ev.repeat !== 'none' ? ev.repeat : 'yearly'}
                          </span>
                        )}
                      </div>
                      {ev.notes && (
                        <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: 3 }}>{ev.notes}</div>
                      )}
                    </div>
                  </div>
                  <button
                    className="icon-btn"
                    aria-label={`Delete ${ev.title}`}
                    style={{ width: 28, height: 28, color: 'var(--text-muted)' }}
                    onClick={() => {
                      onDeleteEvent(ev.id);
                      onToast('Event removed');
                    }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              </div>
            )
          )}

          {/* Unified Cross-Module Day Sections (every pressed category appears simultaneously below!) */}
          {(selectedFilters.includes('__cycle__') ||
            selectedFilters.includes('__study__') ||
            selectedFilters.includes('__habits__') ||
            selectedDayHabits.length > 0 ||
            selectedDayStudy.length > 0 ||
            selectedDayIsPeriod) && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 9 }}>
              {(selectedFilters.includes('__cycle__') || selectedDayIsPeriod) && (
                <div
                  className="card"
                  style={{
                    padding: '10px 13px',
                    borderRadius: 16,
                    borderLeft: '4px solid #f43f5e',
                    fontSize: '0.8rem',
                    fontWeight: 700,
                    color: selectedDayIsPeriod ? 'var(--text-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {selectedDayIsPeriod
                    ? '🪶 Logged Period Day'
                    : `🪶 Cycle · No period logged on ${formatShortDate(selectedDate)}`}
                </div>
              )}
              {(selectedFilters.includes('__study__') || selectedDayStudy.length > 0) && (
                <div
                  className="card"
                  style={{
                    padding: '10px 13px',
                    borderRadius: 16,
                    borderLeft: '4px solid #6366f1',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                    fontSize: '0.8rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span style={{ fontWeight: 700 }}>
                      📖 Study {selectedDayStudy.length > 0 ? `(${selectedDayStudy.length} session${selectedDayStudy.length > 1 ? 's' : ''})` : ''}
                    </span>
                    {selectedDayStudy.length > 0 ? (
                      <span style={{ fontWeight: 700, color: '#6366f1', fontSize: '0.75rem' }}>
                        {selectedDayStudy.reduce((sum, s) => sum + s.minutes, 0)}m total
                      </span>
                    ) : (
                      <span style={{ fontSize: '0.73rem', color: 'var(--text-muted)' }}>
                        No sessions on {formatShortDate(selectedDate)}
                      </span>
                    )}
                  </div>
                  {selectedDayStudy.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 2 }}>
                      {selectedDayStudy.map((s) => (
                        <span
                          key={s.id}
                          style={{
                            fontSize: '0.7rem',
                            padding: '3px 8px',
                            borderRadius: 999,
                            background: 'rgba(99, 102, 241, 0.12)',
                            color: '#6366f1',
                            fontWeight: 600,
                          }}
                        >
                          {s.goal} · {s.minutes}m
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
              {(selectedFilters.includes('__habits__') || selectedDayHabits.length > 0) && (
                <div
                  className="card"
                  style={{
                    padding: '10px 13px',
                    borderRadius: 16,
                    borderLeft: '4px solid #10b981',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 4,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 700 }}>
                    <span>
                      ✅ Habits{' '}
                      {selectedDayHabits.length > 0
                        ? `(${selectedDayHabits.filter((h) => h.logs[selectedDate] === 'done').length}/${selectedDayHabits.length} done)`
                        : ''}
                    </span>
                    {selectedDayHabits.length === 0 && (
                      <span style={{ fontSize: '0.73rem', fontWeight: 500, color: 'var(--text-muted)' }}>
                        None on {formatShortDate(selectedDate)}
                      </span>
                    )}
                  </div>
                  {selectedDayHabits.length > 0 && (
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5, marginTop: 2 }}>
                      {selectedDayHabits.slice(0, 6).map((h) => {
                        const done = h.logs[selectedDate] === 'done';
                        return (
                          <span
                            key={h.id}
                            style={{
                              fontSize: '0.7rem',
                              padding: '3px 8px',
                              borderRadius: 999,
                              background: done ? 'rgba(16, 185, 129, 0.14)' : 'var(--bg-surface-soft)',
                              color: done ? '#059669' : 'var(--text-secondary)',
                              textDecoration: done ? 'line-through' : 'none',
                              fontWeight: 600,
                            }}
                          >
                            {h.icon} {h.title}
                          </span>
                        );
                      })}
                      {selectedDayHabits.length > 6 && (
                        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)', padding: '3px 4px' }}>
                          +{selectedDayHabits.length - 6} more
                        </span>
                      )}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ADD / EDIT EVENT, REPEATING REMINDER OR COURSE TIMELINE SHEET */}
      {showAddModal && (
        <div className="sheet-backdrop" onClick={() => setShowAddModal(false)}>
          <div className="sheet-panel" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-header">
              <h3>{editingId ? 'Edit Event / Course' : 'New Event, Course or Repeat'}</h3>
              <button className="icon-btn" onClick={() => setShowAddModal(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCreateOrSave} style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
              <input
                className="input-field"
                placeholder="Add title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                required
              />

              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                {calTypes.map((item) => {
                  const isActive = type === item.id;
                  return (
                    <div
                      key={item.id}
                      className={`pill-chip ${isActive ? 'active' : ''}`}
                      style={{
                        fontSize: '0.75rem',
                        padding: '5px 8px 5px 11px',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 5,
                        cursor: 'pointer',
                      }}
                      onClick={() => {
                        setType(item.id);
                        if (EVENT_DEFAULT_COLORS[item.id]) {
                          setColor(EVENT_DEFAULT_COLORS[item.id]);
                        }
                      }}
                    >
                      <span>{item.label}</span>
                      {calTypes.length > 1 && (
                        <button
                          type="button"
                          aria-label={`Remove ${item.label}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDeleteCalType(item.id);
                          }}
                          style={{
                            border: 'none',
                            background: isActive ? 'rgba(255,255,255,0.22)' : 'rgba(100,116,139,0.14)',
                            color: 'inherit',
                            width: 16,
                            height: 16,
                            borderRadius: '50%',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            padding: 0,
                            cursor: 'pointer',
                          }}
                        >
                          <X size={10} />
                        </button>
                      )}
                    </div>
                  );
                })}
                <button
                  type="button"
                  title="Add custom label"
                  className="pill-chip"
                  style={{
                    fontSize: '0.75rem',
                    padding: '6px 10px',
                    border: '1.5px dashed var(--accent-primary)',
                    color: 'var(--accent-primary)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: 3,
                  }}
                  onClick={() => setShowAddType((s) => !s)}
                >
                  <Plus size={13} />
                </button>
              </div>

              {showAddType && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <input
                      className="input-field"
                      style={{ padding: '7px 10px', fontSize: '0.8rem' }}
                      placeholder="Add label (e.g., Exam, Birthday, Travel)..."
                      value={newTypeInput}
                      onChange={(e) => setNewTypeInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newTypeInput.trim()) {
                          e.preventDefault();
                          handleAddCalType();
                        }
                      }}
                    />
                    <button
                      type="button"
                      className="btn-primary"
                      style={{ padding: '7px 12px', fontSize: '0.78rem' }}
                      onClick={handleAddCalType}
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      className="btn-soft"
                      style={{ padding: '7px 10px', fontSize: '0.78rem' }}
                      onClick={() => {
                        setNewTypeInput('');
                        setShowAddType(false);
                      }}
                    >
                      Cancel
                    </button>
                  </div>
                  {DEFAULT_CAL_TYPES.some((d) => !calTypes.some((c) => c.id === d.id)) && (
                    <button
                      type="button"
                      onClick={() => {
                        const merged = [
                          ...DEFAULT_CAL_TYPES,
                          ...calTypes.filter((c) => !DEFAULT_CAL_TYPES.some((d) => d.id === c.id)),
                        ];
                        onUpdateCalendarTypes(merged);
                        onToast('Default labels restored ✨');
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
                      ↺ Restore default labels
                    </button>
                  )}
                </div>
              )}

              {/* Start Date + End Date (works for any multi-day course or project!) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    Start Date
                  </label>
                  <input
                    type="date"
                    className="input-field"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    {repeat !== 'none' ? 'End Date / Repeat Until' : 'End Date (optional)'}
                  </label>
                  <input
                    type="date"
                    className="input-field"
                    value={endDate}
                    min={date}
                    onChange={(e) => setEndDate(e.target.value)}
                  />
                </div>
              </div>

              {/* Repeat + Reminder Time (ALWAYS visible even when End Date is set!) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    Repeat
                  </label>
                  <select
                    className="input-field"
                    value={repeat}
                    onChange={(e) => setRepeat(e.target.value as CalendarRepeatType)}
                  >
                    <option value="none">Does not repeat</option>
                    <option value="daily">Every Day</option>
                    <option value="weekdays">Weekdays (Mon–Fri)</option>
                    <option value="weekly">Weekly</option>
                    <option value="monthly">Monthly</option>
                    <option value="yearly">Yearly</option>
                    <option value="custom">Custom (Pick Days)</option>
                    <option value="interval">Every N Days</option>
                  </select>
                </div>
                <div>
                  <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                    Reminder Time
                  </label>
                  <input
                    type="time"
                    className="input-field"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                  />
                </div>
              </div>

              {/* Alert Type: Quiet Notification vs Attention-Grabbing Alarm */}
              <div>
                <label style={{ fontSize: '0.72rem', color: 'var(--text-secondary)', fontWeight: 600 }}>
                  Alert Mode
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 7, marginTop: 4 }}>
                  <button
                    type="button"
                    className={`pill-chip ${alertType === 'notification' ? 'active' : ''}`}
                    style={{ padding: '7px 8px', fontSize: '0.74rem', textAlign: 'center' }}
                    onClick={() => setAlertType('notification')}
                  >
                    🔔 Notification
                  </button>
                  <button
                    type="button"
                    className={`pill-chip ${alertType === 'alarm' ? 'active' : ''}`}
                    style={{ padding: '7px 8px', fontSize: '0.74rem', textAlign: 'center' }}
                    onClick={() => setAlertType('alarm')}
                  >
                    ⏰ Alarm Sound
                  </button>
                </div>
              </div>

              {/* Custom Days Picker */}
              {repeat === 'custom' && (
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: 4 }}>
                  {REPEAT_DAY_BUTTONS.map((d) => {
                    const on = repeatDays.includes(d.val);
                    return (
                      <button
                        type="button"
                        key={d.label}
                        onClick={() =>
                          setRepeatDays((prev) =>
                            prev.includes(d.val)
                              ? prev.length > 1
                                ? prev.filter((x) => x !== d.val)
                                : prev
                              : [...prev, d.val]
                          )
                        }
                        style={{
                          width: 36,
                          height: 36,
                          borderRadius: '50%',
                          border: 'none',
                          background: on ? 'var(--accent-primary)' : 'var(--bg-surface-soft)',
                          color: on ? '#fff' : 'var(--text-primary)',
                          fontWeight: 700,
                          fontSize: '0.75rem',
                          cursor: 'pointer',
                        }}
                      >
                        {d.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* Every N Days Interval Picker */}
              {repeat === 'interval' && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: 'var(--bg-surface-soft)', padding: '8px 12px', borderRadius: 12, fontSize: '0.8rem', fontWeight: 600 }}>
                  <span>Repeat every</span>
                  <input
                    type="number"
                    min={1}
                    max={90}
                    value={repeatIntervalDays}
                    onChange={(e) => setRepeatIntervalDays(Math.max(1, Number(e.target.value)))}
                    style={{ width: 52, padding: 5, borderRadius: 8, border: '1px solid var(--border-subtle)', textAlign: 'center', background: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                  />
                  <span>days</span>
                </div>
              )}

              {/* Color Swatches */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span style={{ fontSize: '0.72rem', fontWeight: 600, color: 'var(--text-secondary)' }}>Color:</span>
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    type="button"
                    key={hex}
                    onClick={() => setColor(hex)}
                    style={{
                      width: 24,
                      height: 24,
                      borderRadius: '50%',
                      background: hex,
                      border: color === hex ? '2.5px solid var(--text-primary)' : '2px solid transparent',
                      cursor: 'pointer',
                    }}
                  />
                ))}
              </div>

              <textarea
                className="input-field"
                rows={2}
                placeholder="Notes or course milestones..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
              <div style={{ display: 'flex', gap: 8 }}>
                {editingId && (
                  <button
                    type="button"
                    className="btn-soft"
                    style={{ color: '#e11d48' }}
                    onClick={() => {
                      onDeleteEvent(editingId);
                      setShowAddModal(false);
                      setEditingId(null);
                      onToast('Event deleted');
                    }}
                  >
                    <Trash2 size={15} />
                  </button>
                )}
                <button type="submit" className="btn-primary" style={{ flex: 1 }}>
                  {editingId ? 'Save Changes ✨' : 'Save to Calendar'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
