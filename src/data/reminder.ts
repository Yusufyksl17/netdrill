import { reminderIcs } from '@/core/reminder/ics';

/** Saves the reminder file; the phone offers to add it to the calendar. */
export function downloadReminder(time: string): void {
  const blob = new Blob([reminderIcs(time)], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'netdrill-reminder.ics';
  document.body.append(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
