// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { firstReminder, REMINDER_URL, reminderIcs } from '@/core/reminder/ics';

describe('daily calendar reminder (D-P9-11)', () => {
  const now = new Date(2026, 10, 16, 18, 30);

  it('starts today when the time is still ahead, else tomorrow', () => {
    expect(firstReminder('19:00', now)).toEqual(new Date(2026, 10, 16, 19, 0));
    expect(firstReminder('08:15', now)).toEqual(new Date(2026, 10, 17, 8, 15));
    expect(firstReminder('18:30', now)).toEqual(new Date(2026, 10, 17, 18, 30));
  });

  it('is a daily event in floating local time with an alert, CRLF line ends', () => {
    const ics = reminderIcs('19:00', now);
    const lines = ics.split('\r\n');
    expect(ics).not.toMatch(/[^\r]\n/);
    expect(lines[0]).toBe('BEGIN:VCALENDAR');
    expect(lines).toContain('DTSTART:20261116T190000');
    expect(lines).toContain('RRULE:FREQ=DAILY');
    expect(lines).toContain(`URL:${REMINDER_URL}`);
    expect(lines.filter((l) => l.startsWith('BEGIN:')).length).toBe(
      lines.filter((l) => l.startsWith('END:')).length,
    );
    expect(lines.find((l) => l.startsWith('DTSTAMP:'))).toMatch(/^DTSTAMP:\d{8}T\d{6}Z$/);
    // RFC 5545: content lines are at most 75 octets.
    for (const l of lines) expect(new TextEncoder().encode(l).length).toBeLessThanOrEqual(75);
  });
});
