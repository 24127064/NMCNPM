// Date helpers. The backend stores ISO-8601 UTC strings with microseconds
// ("2026-12-10T08:30:00.000000Z"); the forms use <input type="date"> (local "YYYY-MM-DD").

const pad = (n) => String(n).padStart(2, '0');

/** Parses a backend timestamp. Trims fractional seconds to milliseconds so every browser accepts it. */
export function parseApiDate(value) {
  if (!value) return null;
  if (value instanceof Date) return value;
  const normalized = String(value).replace(/(\.\d{3})\d+/, '$1');
  const date = new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Today's local date as "YYYY-MM-DD" (used as the max of the date picker). */
export function todayInputValue(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Backend timestamp → "YYYY-MM-DD" in local time, for pre-filling a date picker. */
export function toDateInputValue(value) {
  const date = parseApiDate(value);
  if (!date) return '';
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * "YYYY-MM-DD" from the date picker → ISO string for the API.
 * Local midnight is used, so "today" is never in the future for the server, whatever
 * the time zone (PA4 test risk: Render runs on UTC, users on UTC+7).
 */
export function dateInputToIso(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value || '');
  if (!match) return null;
  const [, y, m, d] = match.map(Number);
  return new Date(y, m - 1, d, 0, 0, 0, 0).toISOString();
}

/** True when the picked "YYYY-MM-DD" is after today (local). */
export function isFutureDateInput(value, now = new Date()) {
  return Boolean(value) && value > todayInputValue(now);
}

export function formatDate(value) {
  const date = parseApiDate(value);
  if (!date) return '—';
  return date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTime(value) {
  const date = parseApiDate(value);
  if (!date) return '—';
  return date.toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
