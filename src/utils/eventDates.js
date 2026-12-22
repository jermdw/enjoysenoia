/**
 * How the home page's "Coming up" list dates an event.
 *
 * Senoia time, whatever the visitor's own clock says: a Saturday morning event
 * must not show as Friday to someone browsing from the west coast.
 */
import { YEAR_ROUND_EVENTS } from '../config/site';

const TZ = 'America/New_York';
const part = (date, options) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, ...options }).format(date);

const DAY = { year: 'numeric', month: 'numeric', day: 'numeric' };

const startOf = (event) => {
  const date = new Date(event.start || event.date_time);
  return Number.isNaN(date.getTime()) ? null : date;
};

const slugOf = (event) => (event.link?.startsWith('/events/') ? event.link.replace('/events/', '') : event.slug);

/** A recurring event whose stored date has passed: the date no longer says when it is next on. */
const isStale = (event, now) => {
  const start = startOf(event);
  return Boolean(event.is_recurring) && (!start || start < now);
};

/**
 * False for a seasonal recurring event between its dates: Alive After Five
 * stops for the winter, so with a stale date there is nothing coming up to
 * promise. Year-round ones (YEAR_ROUND_EVENTS) and anything with a future date
 * are always current.
 */
export const isCurrent = (event, now = new Date()) =>
  !isStale(event, now) || Boolean(YEAR_ROUND_EVENTS[slugOf(event)]);

/**
 * The two lines of an event's date block: `{ top, big }`. A year-round event
 * with a stale date shows its rhythm, and an event that has started but not
 * ended shows as on now.
 */
export function eventBadge(event, now = new Date()) {
  const start = startOf(event);
  const end = new Date(event.end || event.start || event.date_time);
  if (isStale(event, now)) return YEAR_ROUND_EVENTS[slugOf(event)]?.badge ?? { top: 'Date', big: 'TBA' };
  if (!start) return { top: 'Date', big: 'TBA' };
  if (start <= now && end >= now) return { top: 'On', big: 'Now' };
  return { top: part(start, { month: 'short' }), big: part(start, { day: 'numeric' }) };
}

/** One line of when: the listing's own wording, or the rhythm when its stored date is stale. */
export function eventWhen(event, now = new Date()) {
  if (isStale(event, now)) {
    const rhythm = YEAR_ROUND_EVENTS[slugOf(event)]?.label;
    if (!rhythm) return 'Seasonal: next date to be announced';
    const start = startOf(event);
    return [rhythm, start ? part(start, { hour: 'numeric', minute: '2-digit' }) : ''].filter(Boolean).join(', ');
  }
  // Under way and running past today: a start date alone would read as over.
  const start = startOf(event);
  const end = new Date(event.end);
  if (start && start <= now && !Number.isNaN(end.getTime()) && end > now && part(end, DAY) !== part(now, DAY)) {
    return `Now through ${part(end, { month: 'long', day: 'numeric' })}`;
  }
  return event.date_time || 'Check details for schedule';
}

/** Upcoming events, dated ones soonest first, then the recurring ones; off-season ones left out. */
export function sortComingUp(allEvents, now = new Date()) {
  const events = allEvents.filter((e) => isCurrent(e, now));
  const time = (e) => startOf(e)?.getTime() ?? Infinity;
  const dated = events.filter((e) => !e.is_recurring).sort((a, b) => time(a) - time(b));
  return [...dated, ...events.filter((e) => e.is_recurring)];
}

/**
 * The /events page order: what sortComingUp lists, then the off-season
 * recurring events last, so a visitor looking for the Farmers' Market still
 * finds it (shown as seasonal by eventWhen) without it heading the page.
 */
export function sortForEventsPage(allEvents, now = new Date()) {
  return [...sortComingUp(allEvents, now), ...allEvents.filter((e) => !isCurrent(e, now))];
}
