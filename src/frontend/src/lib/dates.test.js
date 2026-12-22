import { describe, expect, it } from 'vitest';
import { dateInputToIso, isFutureDateInput, parseApiDate, toDateInputValue } from './dates';

describe('dates', () => {
  it('parses backend timestamps with microseconds', () => {
    expect(parseApiDate('2026-12-10T08:30:00.123456Z').toISOString()).toBe('2026-12-10T08:30:00.123Z');
    expect(parseApiDate('not a date')).toBeNull();
  });

  it('sends local midnight, so "today" is never in the future for a UTC server', () => {
    const iso = dateInputToIso('2026-12-22');
    expect(new Date(iso).getTime()).toBe(new Date(2026, 11, 22).getTime());
    expect(toDateInputValue(iso)).toBe('2026-12-22');
    expect(dateInputToIso('22/12/2026')).toBeNull();
  });

  it('detects future dates in local time', () => {
    const now = new Date(2026, 11, 22, 23, 59);
    expect(isFutureDateInput('2026-12-22', now)).toBe(false);
    expect(isFutureDateInput('2026-12-23', now)).toBe(true);
  });
});
