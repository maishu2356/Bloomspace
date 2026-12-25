export type PageId = 'quotes' | 'calendar' | 'habits' | 'study' | 'period' | 'settings';

export type ThemeId = 'misty-blush' | 'lavender-ivory' | 'matcha-cream' | 'midnight-dark';
export type FontId = 'dm-sans' | 'quicksand' | 'jakarta';

export type QuoteCategory = string;

export interface QuoteItem {
  id: string;
  text: string;
  author: string;
  category: string;
  kind: 'quote' | 'reminder' | 'study-clip';
  durationLabel?: string;
  tag: string;
  backdrop: string;
  accentColor: string;
  isCustom?: boolean;
}

export type CalendarEventType = string;
export type CalendarRepeatType =
  | 'none'
  | 'daily'
  | 'weekdays'
  | 'weekly'
  | 'monthly'
  | 'yearly'
  | 'custom'
  | 'interval';

export interface CalendarEvent {
  id: string;
  title: string;
  date: string; // YYYY-MM-DD
  endDate?: string; // YYYY-MM-DD for multi-day courses/timelines
  startTime?: string;
  type: CalendarEventType;
  repeat?: CalendarRepeatType;
  repeatDays?: number[]; // 0=Sun..6=Sat for custom day picker
  repeatIntervalDays?: number; // e.g., every 3 days
  repeatUntil?: string; // Optional YYYY-MM-DD
  color: string;
  notes?: string;
  alertType?: 'notification' | 'alarm';
  completed?: boolean;
}

export type HabitStatus = 'done' | 'skip' | 'missed';
export type HabitScheduleType = 'daily' | 'weekdays' | 'weekends' | 'custom' | 'interval';
export type HabitPriorityLevel = 'high' | 'medium' | 'low' | 'none';

export interface HabitSubtask {
  id: string;
  text: string;
  done: boolean;
}

export interface Habit {
  id: string;
  title: string;
  description?: string;
  icon: string;
  category: string;
  scheduleType: HabitScheduleType;
  customDays?: number[]; // 0 = Sun, 1 = Mon ... 6 = Sat
  repeatIntervalDays?: number; // e.g., every 2 or 3 days
  skipWeekends?: boolean;
  startDate: string; // YYYY-MM-DD
  endDate?: string; // Optional YYYY-MM-DD
  timeHint?: string;
  durationStart?: string; // e.g., '05:00'
  durationEnd?: string; // e.g., '06:00'
  reminderTimes?: string[]; // e.g., ['08:00', '12:00', '16:00']
  priority?: boolean;
  priorityLevel?: HabitPriorityLevel;
  archived?: boolean;
  subtasks?: HabitSubtask[];
  logs: Record<string, HabitStatus>; // key: YYYY-MM-DD
}

export interface StudySession {
  id: string;
  roomId: string;
  roomName: string;
  date: string; // YYYY-MM-DD
  minutes: number;
  goal: string;
  completedAt: string;
}

export interface StudyAlarm {
  id: string;
  time: string; // HH:MM
  label: string;
  enabled: boolean;
}

export interface StudyState {
  dailyStreak: number;
  bestStreak: number;
  streakFreezesLeft: number;
  totalMinutes: number;
  dailyGoalMinutes: number;
  lastStudiedDate: string;
  customSubjects?: string[];
  alarms?: StudyAlarm[];
  sessions: StudySession[];
}

export type FlowLevel = 'none' | 'spotting' | 'light' | 'medium' | 'heavy';
export type DayRating = 'great' | 'good' | 'okay' | 'low';

export interface PeriodDailyLog {
  date: string; // YYYY-MM-DD
  flow: FlowLevel;
  mood: string[];
  energy: number; // 1-5
  sleepHours: number;
  symptoms: string[];
  dayRating: DayRating;
  notes?: string;
}

export interface PeriodCycle {
  id: string;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD
}

export interface PeriodState {
  averageCycleLength: number;
  averagePeriodLength: number;
  cycles: PeriodCycle[];
  dailyLogs: Record<string, PeriodDailyLog>;
  pinEnabled: boolean;
  pinCode: string;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  time: string;
  read: boolean;
  page: PageId;
}

export interface UserProfile {
  name: string;
  email?: string;
  gender?: 'female' | 'male' | 'other';
  tagline: string;
  avatarEmoji: string;
  studyGoal: string;
}

export interface GitHubSyncConfig {
  token: string;
  gistId: string;
  lastSyncedAt?: string;
  autoSync: boolean;
}

export interface CalendarTypeSpec {
  id: string;
  label: string;
  emoji?: string;
}

export interface AppSettings {
  theme: ThemeId;
  darkMode: boolean;
  font: FontId;
  followedCategories: string[];
  customCategories?: string[];
  hiddenQuoteCategories?: string[];
  calendarTypes?: CalendarTypeSpec[];
  habitCategories?: string[];
  journalTags?: string[];
  alarmTone?: 'bloom-chime' | 'radar-classic' | 'soft-bell' | 'digital-beep' | 'zen-harp';
  notificationsEnabled: boolean;
  discreetNotifications?: boolean;
  showCycleOnDashboard?: boolean;
  waterGoal?: number;
  profile: UserProfile;
  githubSync: GitHubSyncConfig;
}

export interface AppState {
  quotes: QuoteItem[];
  likedQuoteIds: string[];
  dislikedQuoteIds: string[];
  savedQuoteIds: string[];
  events: CalendarEvent[];
  habits: Habit[];
  study: StudyState;
  period: PeriodState;
  waterIntake?: Record<string, number>; // key: YYYY-MM-DD -> glasses
  notifications: NotificationItem[];
  settings: AppSettings;
}
