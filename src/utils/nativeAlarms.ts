import { Capacitor } from '@capacitor/core';
import { LocalNotifications, LocalNotificationSchema } from '@capacitor/local-notifications';
import { AppState } from '../types';
import { addDays, getTodayKey, isHabitScheduledOnDate, parseDateKey } from './dateUtils';

const ALARM_CHANNEL_ID = 'bloomspace_alarms_v2';
const REMINDER_CHANNEL_ID = 'bloomspace_reminders_v2';

let channelReady = false;

export function isNativeAndroid(): boolean {
  return Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android';
}

export async function initNativeAlarms(
  onAlarmTriggered?: (payload: { title: string; subtitle: string; isAlarm: boolean }) => void
): Promise<void> {
  if (!isNativeAndroid()) return;

  try {
    const perm = await LocalNotifications.checkPermissions();
    if (perm.display !== 'granted') {
      await LocalNotifications.requestPermissions();
    }

    if (!channelReady) {
      await LocalNotifications.createChannel({
        id: ALARM_CHANNEL_ID,
        name: 'BloomSpace Alarms',
        description: 'High-priority alarms that pop over other apps until stopped',
        importance: 5, // MAX / High heads-up over other apps
        visibility: 1, // Public on lock screen
        vibration: true,
        lights: true,
        lightColor: '#e87fa5',
      });

      await LocalNotifications.createChannel({
        id: REMINDER_CHANNEL_ID,
        name: 'BloomSpace Reminders (Pop-Over)',
        description: 'High-priority Calendar, Habit & Birthday reminders that pop over other apps',
        importance: 5, // MAX / Heads-up pop-over banner over other apps
        visibility: 1, // Show on lock screen
        vibration: true,
        lights: true,
        lightColor: '#e87fa5',
      });

      await LocalNotifications.registerActionTypes({
        types: [
          {
            id: 'BLOOM_ALARM_ACTIONS',
            actions: [
              { id: 'stop', title: 'Stop Alarm', destructive: true },
              { id: 'snooze', title: 'Snooze 5m' },
            ],
          },
        ],
      });

      channelReady = true;
    }

    if (onAlarmTriggered) {
      LocalNotifications.addListener('localNotificationReceived', (notif) => {
        const isAlarm = notif.channelId === ALARM_CHANNEL_ID;
        onAlarmTriggered({
          title: notif.title || 'BloomSpace Alarm',
          subtitle: notif.body || 'Scheduled Alarm',
          isAlarm,
        });
      });

      LocalNotifications.addListener('localNotificationActionPerformed', (ev) => {
        if (ev.actionId === 'stop') return;
        const isAlarm = ev.notification.channelId === ALARM_CHANNEL_ID;
        onAlarmTriggered({
          title: ev.notification.title || 'BloomSpace Alarm',
          subtitle: ev.notification.body || 'Scheduled Alarm',
          isAlarm,
        });
      });
    }
  } catch {
    // Keep app functional if permissions are declined
  }
}

function buildDateTime(dateKey: string, hhmm: string): Date | null {
  const [hStr, mStr] = hhmm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const d = parseDateKey(dateKey);
  d.setHours(h, m, 0, 0);
  return d;
}

/**
 * Syncs upcoming Calendar Alarms/Reminders & Study Alarms into native Android OS exact alarms
 * so they fire reliably even when BloomSpace is closed or you're using another app.
 */
export async function syncNativeAlarms(state: AppState): Promise<void> {
  if (!isNativeAndroid()) return;

  try {
    const pending = await LocalNotifications.getPending();
    if (pending.notifications.length > 0) {
      await LocalNotifications.cancel({
        notifications: pending.notifications.map((n) => ({ id: n.id })),
      });
    }

    const now = new Date();
    const todayKey = getTodayKey();
    const discreet = Boolean(state.settings.discreetNotifications);
    const toSchedule: LocalNotificationSchema[] = [];
    let nextId = 1001;

    // 1. Study Alarms (schedule next upcoming occurrence within 24h)
    for (const alm of state.study.alarms ?? []) {
      if (!alm.enabled || !alm.time) continue;
      let dt = buildDateTime(todayKey, alm.time);
      if (!dt) continue;
      if (dt <= now) {
        dt = buildDateTime(addDays(todayKey, 1), alm.time);
      }
      if (!dt) continue;
      toSchedule.push({
        id: nextId++,
        title: discreet ? 'BloomSpace Alarm ⏰' : `⏰ ${alm.label || 'Study Alarm'}`,
        body: discreet ? 'Tap to open BloomSpace' : `Study Alarm · ${alm.time}`,
        channelId: ALARM_CHANNEL_ID,
        actionTypeId: 'BLOOM_ALARM_ACTIONS',
        ongoing: true,
        autoCancel: false,
        schedule: { at: dt, allowWhileIdle: true },
      });
    }

    // 2. Calendar Events, Birthdays & Alarms (pops over other apps)
    for (const ev of state.events) {
      if (ev.completed) continue;
      const isAlarm = ev.alertType === 'alarm';
      if (!isAlarm && !state.settings.notificationsEnabled) continue;

      // If no specific time (e.g., all-day Birthday), alert at 09:00 AM on that day
      const timeStr = ev.startTime || '09:00';
      const targetDate = ev.date >= todayKey ? ev.date : todayKey;
      const dt = buildDateTime(targetDate, timeStr);
      if (!dt || dt <= now) continue;

      toSchedule.push({
        id: nextId++,
        title: discreet
          ? isAlarm
            ? 'BloomSpace Alarm ⏰'
            : 'BloomSpace Reminder 🌸'
          : `${isAlarm ? '⏰ ' : '🔔 '}${ev.title}`,
        body: discreet
          ? 'Open BloomSpace to view your alert.'
          : ev.notes || (ev.startTime ? `Scheduled for ${ev.startTime}` : 'Today on your Calendar'),
        channelId: isAlarm ? ALARM_CHANNEL_ID : REMINDER_CHANNEL_ID,
        actionTypeId: isAlarm ? 'BLOOM_ALARM_ACTIONS' : undefined,
        ongoing: isAlarm,
        autoCancel: !isAlarm,
        schedule: { at: dt, allowWhileIdle: true },
      });
    }

    // 3. Habit Reminders & Time Blocks (today & tomorrow, pops over other apps)
    if (state.settings.notificationsEnabled) {
      const tomorrowKey = addDays(todayKey, 1);
      for (const h of state.habits) {
        if (h.archived) continue;
        const times = Array.from(
          new Set([...(h.reminderTimes ?? []), ...(h.durationStart ? [h.durationStart] : [])])
        );
        for (const t of times) {
          for (const dKey of [todayKey, tomorrowKey]) {
            if (dKey === todayKey && h.logs[todayKey] === 'done') continue;
            if (!isHabitScheduledOnDate(h, dKey)) continue;
            const dt = buildDateTime(dKey, t);
            if (!dt || dt <= now) continue;
            toSchedule.push({
              id: nextId++,
              title: discreet ? 'BloomSpace Reminder 🌸' : `${h.icon} ${h.title}`,
              body: discreet ? 'Open BloomSpace to view your alert.' : `Habit reminder · ${t}`,
              channelId: REMINDER_CHANNEL_ID,
              autoCancel: true,
              schedule: { at: dt, allowWhileIdle: true },
            });
          }
        }
      }
    }

    if (toSchedule.length > 0) {
      await LocalNotifications.schedule({ notifications: toSchedule.slice(0, 55) });
    }
  } catch {
    // Ignore scheduling errors when permissions aren't granted yet
  }
}
