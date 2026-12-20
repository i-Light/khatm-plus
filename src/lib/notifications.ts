import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { AppState, QueuedAlarmItem } from '../types';
import {
  addCairoDays,
  buildDaySchedule,
  formatCairoTime,
  formatPageRange,
} from './prayers';

let webTimers: Array<ReturnType<typeof setTimeout>> = [];

export function build48HourAlarmPlan(
  state: AppState,
  now: Date = new Date()
): QueuedAlarmItem[] {
  const tz = state.location.tz;
  const todayBuild = buildDaySchedule(state, now, state.cursorPage, now);
  const tomorrowBuild = buildDaySchedule(
    state,
    addCairoDays(now, 1, tz),
    todayBuild.nextCursorPage,
    now
  );

  const items: QueuedAlarmItem[] = [];
  let nextId = 4100;

  for (const day of [todayBuild.schedule, tomorrowBuild.schedule]) {
    if (day.extraSlot.enabled && !day.extraSlot.done) {
      if (day.extraSlot.readingTime.getTime() > now.getTime()) {
        items.push({
          id: nextId++,
          slotLabel: 'Pre-Fajr Extra Reading',
          dateKey: day.dateKey,
          fireAt: day.extraSlot.readingTime,
          pagesLabel: 'Bonus Wird (Fajr window)',
        });
      }
    }
    for (const slot of day.slots) {
      if (
        !slot.done &&
        !slot.coveredByExtra &&
        slot.assignedPages.length > 0 &&
        slot.readingTime.getTime() > now.getTime()
      ) {
        items.push({
          id: nextId++,
          slotLabel: `${slot.nameEn} Wird`,
          dateKey: day.dateKey,
          fireAt: slot.readingTime,
          pagesLabel: formatPageRange(slot.assignedPages),
        });
      }
    }
  }

  return items.sort((a, b) => a.fireAt.getTime() - b.fireAt.getTime());
}

export async function getNotificationPermissionStatus(): Promise<
  'granted' | 'denied' | 'prompt' | 'unsupported'
> {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted') return 'granted';
      if (perm.display === 'denied') return 'denied';
      return 'prompt';
    } catch {
      return 'prompt';
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  if (Notification.permission === 'granted') return 'granted';
  if (Notification.permission === 'denied') return 'denied';
  return 'prompt';
}

export async function requestNotificationPermissions(): Promise<
  'granted' | 'denied' | 'prompt' | 'unsupported'
> {
  if (Capacitor.isNativePlatform()) {
    try {
      const res = await LocalNotifications.requestPermissions();
      return res.display === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'denied';
    }
  }
  if (typeof Notification === 'undefined') return 'unsupported';
  try {
    const res = await Notification.requestPermission();
    return res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'prompt';
  } catch {
    return 'denied';
  }
}

/**
 * Cancels pending reading notification IDs and queues the next 48 hours
 * (today + tomorrow) whenever the app opens, midnight ticks, or spacing changes.
 */
export async function reschedule48HourNotifications(
  state: AppState,
  onInAppReminder?: (title: string, body: string) => void,
  now: Date = new Date()
): Promise<QueuedAlarmItem[]> {
  const plan = build48HourAlarmPlan(state, now);

  // Clear existing browser timers
  for (const t of webTimers) clearTimeout(t);
  webTimers = [];

  if (Capacitor.isNativePlatform()) {
    try {
      const pending = await LocalNotifications.getPending();
      if (pending.notifications.length > 0) {
        await LocalNotifications.cancel({
          notifications: pending.notifications.map((n) => ({ id: n.id })),
        });
      }
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display === 'granted' && plan.length > 0) {
        await LocalNotifications.schedule({
          notifications: plan.map((item) => ({
            id: item.id,
            title: `${item.slotLabel} • ${item.pagesLabel}`,
            body: `Time for your Madani Mushaf reading (${formatCairoTime(
              item.fireAt,
              false,
              state.location.tz
            )}).`,
            schedule: {
              at: item.fireAt,
              allowWhileIdle: true,
            },
          })),
        });
      }
    } catch {
      // Safe fallback if native plugin unavailable
    }
    return plan;
  }

  // Browser / PWA live timer scheduling for active sessions
  for (const item of plan) {
    const delayMs = item.fireAt.getTime() - now.getTime();
    if (delayMs > 0 && delayMs <= 48 * 3600_000) {
      const timer = setTimeout(() => {
        const title = `${item.slotLabel} • ${item.pagesLabel}`;
        const body = `Open your Mushaf wird (${formatCairoTime(
          item.fireAt,
          false,
          state.location.tz
        )}).`;
        onInAppReminder?.(title, body);
        if (
          typeof Notification !== 'undefined' &&
          Notification.permission === 'granted'
        ) {
          try {
            new Notification(title, { body, icon: '/assets/khatma-icon.png' });
          } catch {
            // ignore
          }
        }
      }, delayMs);
      webTimers.push(timer);
    }
  }

  return plan;
}
