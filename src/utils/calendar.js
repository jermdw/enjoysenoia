/**
 * "Add to calendar" for an event page: a Google Calendar link and an .ics file
 * (Apple Calendar, Outlook, and most phones open it straight into their
 * calendar). Built in the browser from the event's own start and end, so a
 * staff edit to the date is picked up with no rebuild.
 */
import { directionsUrl } from '../services/places';

const TZ = 'America/New_York';
const DEFAULT_HOURS = 2;

const startOf = (event) => {
  const date = new Date(event?.start || '');
  return Number.isNaN(date.getTime()) ? null : date;
};

/**
 * Whether the listing gives a time of day. "November 27, 2026" (Christmas in
 * Senoia, Halloween) is an all-day or multi-day event; its stored start time is
 * only a placeholder.
 */
const hasTime = (event) => /\d:\d\d|\b(am|pm|noon)\b/i.test(event?.date_time || '');

/** YYYYMMDD in Senoia time. */
const day = (date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(date)
    .replaceAll('-', '');

/** YYYYMMDDTHHMMSSZ, UTC. */
const instant = (date) => date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');

const nextDay = (yyyymmdd) => {
  const d = new Date(Date.UTC(+yyyymmdd.slice(0, 4), +yyyymmdd.slice(4, 6) - 1, +yyyymmdd.slice(6, 8) + 1));
  return d.toISOString().slice(0, 10).replaceAll('-', '');
};

/**
 * The event's span for a calendar: `{ allDay, from, to }` as calendar strings
 * (`to` exclusive for all-day), or null when it has no usable date or is over.
 */
export function calendarSpan(event, now = new Date()) {
  const start = startOf(event);
  if (!start) return null;
  const parsedEnd = new Date(event.end || '');
  const end = Number.isNaN(parsedEnd.getTime()) || parsedEnd < start ? null : parsedEnd;
  if ((end ?? start) < now) return null;

  if (!hasTime(event)) {
    const from = day(start);
    return { allDay: true, from, to: nextDay(end ? day(end) : from) };
  }
  const to = end ?? new Date(start.getTime() + DEFAULT_HOURS * 3600 * 1000);
  return { allDay: false, from: instant(start), to: instant(to) };
}

/** Where the event is, as one line for a calendar entry. */
export const eventPlace = (event) => {
  // Webflow addresses can be several lines; a calendar or Maps wants one.
  const place = (event?.address || event?.location || '').split(/\s*\n\s*/).filter(Boolean).join(', ');
  if (!place) return 'Downtown Senoia, GA 30276';
  return /senoia/i.test(place) ? place : `${place}, Senoia, GA`;
};

/** Directions for an event held somewhere specific, or null for "around downtown". */
export const eventDirections = (event) => {
  if (event?.google_maps_url) return event.google_maps_url;
  const place = event?.address || event?.location;
  if (!place || /^(all around |historic )?downtown senoia\b/i.test(place.trim())) return null;
  return directionsUrl(eventPlace(event));
};

const details = (event, pageUrl) =>
  [event?.description, pageUrl].filter(Boolean).join('\n\n');

export function googleCalendarUrl(event, pageUrl) {
  const span = calendarSpan(event);
  if (!span) return null;
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: event.title,
    dates: `${span.from}/${span.to}`,
    details: details(event, pageUrl),
    location: eventPlace(event),
  });
  if (!span.allDay) params.set('ctz', TZ);
  return `https://calendar.google.com/calendar/render?${params}`;
}

/** RFC 5545 text: escape \ ; , and newlines, then fold lines at 75 octets. */
const escape = (text) => String(text).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
const fold = (line) => {
  const out = [];
  let rest = line;
  while (new TextEncoder().encode(rest).length > 75) {
    let cut = 75;
    while (new TextEncoder().encode(rest.slice(0, cut)).length > 75) cut -= 1;
    out.push(rest.slice(0, cut));
    rest = ` ${rest.slice(cut)}`;
  }
  out.push(rest);
  return out.join('\r\n');
};

export function icsText(event, pageUrl, now = new Date()) {
  const span = calendarSpan(event, now);
  if (!span) return null;
  const when = span.allDay
    ? [`DTSTART;VALUE=DATE:${span.from}`, `DTEND;VALUE=DATE:${span.to}`]
    : [`DTSTART:${span.from}`, `DTEND:${span.to}`];
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Senoia DDA//Enjoy Senoia//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:${event.slug || event.title}@enjoysenoia.com`,
    `DTSTAMP:${instant(now)}`,
    ...when,
    `SUMMARY:${escape(event.title)}`,
    `DESCRIPTION:${escape(details(event, pageUrl))}`,
    `LOCATION:${escape(eventPlace(event))}`,
    pageUrl ? `URL:${pageUrl}` : null,
    'END:VEVENT',
    'END:VCALENDAR',
  ].filter(Boolean);
  return `${lines.map(fold).join('\r\n')}\r\n`;
}

/** Saves the .ics; phones offer to add it to their calendar. */
export function downloadIcs(event, pageUrl) {
  const text = icsText(event, pageUrl);
  if (!text) return;
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${event.slug || 'event'}.ics`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
