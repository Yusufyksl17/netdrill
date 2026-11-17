/**
 * A daily practice reminder as an iCalendar file (RFC 5545, D-P9-11). The phone's calendar
 * does the reminding, so it works on every device without a push server.
 */

export const REMINDER_URL = 'https://netdrill.vercel.app/review';

const pad = (n: number) => String(n).padStart(2, '0');

/** `20261117T190000`: a floating local time, so the event follows the device's time zone. */
function localStamp(d: Date): string {
  return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
}

function utcStamp(d: Date): string {
  return d
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}/, '');
}

/** The first reminder: today at `time` ("HH:MM") if that is still ahead, else tomorrow. */
export function firstReminder(time: string, now: Date): Date {
  const [h, m] = time.split(':').map(Number);
  const d = new Date(now);
  d.setHours(h ?? 19, m ?? 0, 0, 0);
  if (d.getTime() <= now.getTime()) d.setDate(d.getDate() + 1);
  return d;
}

/** A daily 10-minute event at `time` with an alert when it starts. Lines end in CRLF. */
export function reminderIcs(time: string, now: Date = new Date()): string {
  return [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//NetDrill//Daily reminder//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    'UID:daily-reminder@netdrill.vercel.app',
    `DTSTAMP:${utcStamp(now)}`,
    `DTSTART:${localStamp(firstReminder(time, now))}`,
    'DURATION:PT10M',
    'RRULE:FREQ=DAILY',
    'SUMMARY:NetDrill: 10 minutes of practice',
    `DESCRIPTION:Daily Review is waiting: ${REMINDER_URL}`,
    `URL:${REMINDER_URL}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:NetDrill: time to practice',
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
    '',
  ].join('\r\n');
}
