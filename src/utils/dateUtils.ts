import { Habit } from '../types';

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function parseDateKey(key: string): Date {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(dateKey: string, delta: number): string {
  const d = parseDateKey(dateKey);
  d.setDate(d.getDate() + delta);
  return toDateKey(d);
}

export function diffDays(fromKey: string, toKey: string): number {
  const a = parseDateKey(fromKey).getTime();
  const b = parseDateKey(toKey).getTime();
  return Math.round((b - a) / (1000 * 60 * 60 * 24));
}

export function getTodayKey(): string {
  return toDateKey(new Date());
}

export function getWeekDates(anchorKey: string): string[] {
  const anchor = parseDateKey(anchorKey);
  // Start week on Monday (matching user's Habit Tracker mockup: M Tu W Th F Sa Su)
  const day = anchor.getDay(); // 0=Sun..6=Sat
  const diffToMonday = day === 0 ? -6 : 1 - day;
  const monday = new Date(anchor);
  monday.setDate(anchor.getDate() + diffToMonday);
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return toDateKey(d);
  });
}

export function getMonthGrid(year: number, monthIndex: number): { dateKey: string; inMonth: boolean }[] {
  const firstOfMonth = new Date(year, monthIndex, 1);
  const startDay = firstOfMonth.getDay(); // 0=Sun..6=Sat
  const offset = startDay === 0 ? 6 : startDay - 1; // Monday first
  const startDate = new Date(year, monthIndex, 1 - offset);
  const cells: { dateKey: string; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i++) {
    const d = new Date(startDate);
    d.setDate(startDate.getDate() + i);
    cells.push({
      dateKey: toDateKey(d),
      inMonth: d.getMonth() === monthIndex,
    });
  }
  return cells;
}

export function formatShortDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatFullDate(dateKey: string): string {
  const d = parseDateKey(dateKey);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' });
}

export function getShortWeekdayLabel(dateKey: string): string {
  const labels = ['Su', 'M', 'Tu', 'W', 'Th', 'F', 'Sa'];
  return labels[parseDateKey(dateKey).getDay()];
}

export function isHabitScheduledOnDate(habit: Habit, dateKey: string): boolean {
  if (dateKey < habit.startDate) return false;
  if (habit.endDate && dateKey > habit.endDate) return false;

  const dow = parseDateKey(dateKey).getDay(); // 0=Sun..6=Sat
  if (habit.skipWeekends && (dow === 0 || dow === 6)) return false;

  switch (habit.scheduleType) {
    case 'daily':
      return true;
    case 'weekdays':
      return dow >= 1 && dow <= 5;
    case 'weekends':
      return dow === 0 || dow === 6;
    case 'custom':
      return (habit.customDays ?? []).includes(dow);
    case 'interval': {
      const interval = Math.max(1, habit.repeatIntervalDays ?? 2);
      const delta = diffDays(habit.startDate, dateKey);
      return delta >= 0 && delta % interval === 0;
    }
    default:
      return true;
  }
}

export function getScheduleLabel(habit: Habit): string {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  let base = 'Every day';
  if (habit.scheduleType === 'weekdays') base = 'Weekdays (Mon–Fri)';
  else if (habit.scheduleType === 'weekends') base = 'Weekends (Sat–Sun)';
  else if (habit.scheduleType === 'interval') {
    const n = habit.repeatIntervalDays ?? 2;
    base = `Every ${n} days${habit.skipWeekends ? ' (no wknd)' : ''}`;
  } else if (habit.scheduleType === 'custom') {
    const list = (habit.customDays ?? []).map((d) => dayNames[d]);
    base = list.length ? list.join(', ') : 'Custom days';
  }
  if (habit.durationStart && habit.durationEnd) {
    base += ` · ${habit.durationStart}–${habit.durationEnd}`;
  } else if (habit.reminderTimes && habit.reminderTimes.length > 0) {
    base += ` · ⏰ ${habit.reminderTimes[0]}${habit.reminderTimes.length > 1 ? ` +${habit.reminderTimes.length - 1}` : ''}`;
  }
  if (habit.endDate) {
    const d = parseDateKey(habit.endDate);
    const until = d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' });
    return `${base} · Until ${until}`;
  }
  return base;
}
