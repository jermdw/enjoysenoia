/**
 * How the home page's "Coming up" list dates an event.
 *
 * Senoia time, whatever the visitor's own clock says: a Saturday morning event
 * must not show as Friday to someone browsing from the west coast.
 */
const TZ = 'America/New_York';
const part = (date, options) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...options }).format(date);

const startOf = (event) => {
  const date = new Date(event.start || event.date_time);
  return Number.isNaN(date.getTime()) ? null : date;
};

/** "Every Saturday" for the market, "Monthly" for the rest: the data has no rule field. */
export const recurrenceLabel = (event) =>
  event.recurrence_label || (/farmers/i.test(event.title || '') ? 'Every Saturday' : 'Monthly');

/**
 * The two lines of an event's date block: `{ top, big }`. A recurring event
 * whose stored date has passed shows its rhythm instead of a stale date, and an
 * event that has started but not ended shows as on now.
 */
export function eventBadge(event, now = new Date()) {
  const start = startOf(event);
  const end = new Date(event.end || event.start || event.date_time);
  if (event.is_recurring && (!start || start < now)) {
    return /farmers/i.test(event.title || '') ? { top: 'Every', big: 'Sat' } : { top: 'Every', big: 'Month' };
  }
  if (!start) return { top: 'Date', big: 'TBA' };
  if (start <= now && end >= now) return { top: 'On', big: 'Now' };
  return { top: part(start, { month: 'short' }), big: part(start, { day: 'numeric' }) };
}

/** One line of when: the listing's own wording, or the rhythm for a stale recurring date. */
export function eventWhen(event, now = new Date()) {
  const start = startOf(event);
  if (event.is_recurring && (!start || start < now)) {
    const time = start ? part(start, { hour: 'numeric', minute: '2-digit' }) : '';
    return [recurrenceLabel(event), time].filter(Boolean).join(', ');
  }
  return event.date_time || 'Check details for schedule';
}

/** Upcoming events, dated ones soonest first, then the recurring ones. */
export function sortComingUp(events) {
  const time = (e) => startOf(e)?.getTime() ?? Infinity;
  const dated = events.filter((e) => !e.is_recurring).sort((a, b) => time(a) - time(b));
  return [...dated, ...events.filter((e) => e.is_recurring)];
}
