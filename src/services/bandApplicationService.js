/**
 * The band and musician application (/band-application).
 *
 *   band_applications/{id}   the act's details, the events it wants to play,
 *                            and staff fields: status, staffNote
 *
 * A visitor's application goes through the `submitBandApplication` Cloud
 * Function (functions/index.js), which checks App Check, rate-limits,
 * re-validates, stores it and emails the applicant and the Welcome Center.
 * The admin helpers below read and update applications directly and are
 * enforced by firestore.rules.
 *
 * Keep EVENTS, the option lists and the checks below in step with
 * functions/bandApplication.js; the copy here only gives an early message.
 */
import { collection, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from './firebase';

export const APPLICATIONS = 'band_applications';
export const BAND_EMAIL = 'welcome@enjoysenoia.com';

/** `short` is the admin table's label. Keys are stored; don't reuse one. */
export const EVENTS = {
  porchfest: { label: 'Senoia PorchFest', short: 'PorchFest', tipsOnly: true },
  'alive-after-five': { label: 'Alive After Five', short: 'Alive After Five' },
  'farmers-market': { label: "Senoia Farmers' Market", short: "Farmers' Market" },
  'italian-heritage': { label: 'Italian Heritage Festival', short: 'Italian Heritage' },
  halloween: { label: 'Halloween in Senoia', short: 'Halloween' },
  christmas: { label: 'Christmas in Senoia and the Christkindl Market', short: 'Christmas' },
  other: { label: 'Any other downtown event', short: 'Any event' },
};

export const ACT_TYPES = {
  solo: 'Solo artist',
  duo: 'Duo',
  band: 'Band (3 or more)',
  other: 'Other (DJ, choir, ensemble...)',
};
export const MATERIAL = {
  originals: 'Mostly originals',
  covers: 'Mostly covers',
  mix: 'A mix of both',
};
export const SOUND = {
  yes: 'Yes, we bring our own sound system',
  some: 'Some of it (please explain below)',
  no: 'No, we would need sound provided',
};

export const STATUSES = {
  new: 'New',
  reviewing: 'Under review',
  booked: 'Booked',
  not_selected: 'Not selected',
};

export const LIMITS = {
  actNameMax: 120,
  nameMax: 120,
  emailMax: 254,
  phoneMax: 40,
  hometownMax: 120,
  genreMax: 120,
  membersMax: 30,
  linkMax: 500,
  aboutMin: 20,
  aboutMax: 2000,
  textMax: 1000,
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** Same as normalizeLink in functions/bandApplication.js: '' if blank, null if not a web address. */
export function normalizeLink(v) {
  let s = typeof v === 'string' ? v.trim() : '';
  if (!s) return '';
  if (!/^[a-z][a-z0-9+.-]*:/i.test(s)) s = `https://${s}`;
  try {
    const url = new URL(s);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    if (!url.hostname.includes('.')) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** Returns a map of field -> message; empty means valid. */
export function validateBandApplication(v) {
  const errors = {};
  const t = (s) => (s || '').trim();
  const members = Number.parseInt(t(String(v.members ?? '')), 10);
  const music = normalizeLink(v.musicLink);
  const site = normalizeLink(v.websiteLink);
  if (t(v.actName).length < 2) errors.actName = 'Please enter the name of your act.';
  if (!ACT_TYPES[v.actType]) errors.actType = 'Please choose what kind of act you are.';
  if (!(members >= 1 && members <= LIMITS.membersMax)) errors.members = `Please enter how many performers (1 to ${LIMITS.membersMax}).`;
  if (!t(v.genre)) errors.genre = 'Please tell us your style or genre.';
  if (!t(v.hometown)) errors.hometown = 'Please tell us where you are based.';
  if (t(v.contactName).length < 2) errors.contactName = 'Please enter a contact name.';
  if (!EMAIL_RE.test(t(v.email))) errors.email = 'Please enter a valid email address.';
  if (t(v.phone).replace(/\D/g, '').length < 7) errors.phone = 'Please enter a phone number we can reach you on.';
  if (music === null) errors.musicLink = 'Please enter a web link, for example https://youtube.com/...';
  else if (!music) errors.musicLink = 'Please share a link where we can hear you play.';
  if (site === null) errors.websiteLink = 'Please enter a web link, or leave this blank.';
  if (t(v.about).length < LIMITS.aboutMin) errors.about = 'Please tell us a little about your act.';
  if (!MATERIAL[v.material]) errors.material = 'Please choose one.';
  if (!SOUND[v.sound]) errors.sound = 'Please choose one.';
  if (!v.events.length) errors.events = 'Please choose at least one event.';
  for (const key of ['equipment', 'availability', 'rate', 'note']) {
    if (t(v[key]).length > LIMITS.textMax) errors[key] = `Please keep this under ${LIMITS.textMax} characters.`;
  }
  if (!v.ackApplication) errors.ackApplication = 'Please confirm you understand this is an application only.';
  if (v.events.some((k) => EVENTS[k]?.tipsOnly) && !v.ackTips) {
    errors.ackTips = 'Please confirm you understand PorchFest is for tips only.';
  }
  return errors;
}

/**
 * Sends the application. Resolves to { ok, emailed }.
 * @throws an Error with `.fieldErrors` for invalid input, or `.code` from the function.
 */
export async function submitBandApplication(v) {
  const errors = validateBandApplication(v);
  if (Object.keys(errors).length > 0) {
    const err = new Error('Invalid application');
    err.fieldErrors = errors;
    throw err;
  }
  const call = httpsCallable(functions, 'submitBandApplication', { limitedUseAppCheckTokens: true });
  const t = (s) => (s || '').trim();
  try {
    const res = await call({
      actName: t(v.actName),
      actType: v.actType,
      members: Number.parseInt(t(String(v.members)), 10),
      genre: t(v.genre),
      hometown: t(v.hometown),
      contactName: t(v.contactName),
      email: t(v.email),
      phone: t(v.phone),
      musicLink: t(v.musicLink),
      websiteLink: t(v.websiteLink),
      about: t(v.about),
      material: v.material,
      sound: v.sound,
      equipment: t(v.equipment),
      events: v.events,
      availability: t(v.availability),
      rate: t(v.rate),
      note: t(v.note),
      ackApplication: v.ackApplication === true,
      ackTips: v.ackTips === true,
      website: v.website || '',
      elapsedMs: v.elapsedMs,
    });
    return res.data;
  } catch (err) {
    if (err?.code === 'functions/invalid-argument' && err.details?.fields) err.fieldErrors = err.details.fields;
    throw err;
  }
}

/* ---------- admin ---------- */

/** Live list of applications, newest first. Returns the unsubscribe function. */
export function watchBandApplications(onData, onError) {
  return onSnapshot(
    query(collection(db, APPLICATIONS), orderBy('createdAt', 'desc')),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError
  );
}

export function updateBandApplication(id, { status, staffNote }, byEmail) {
  return updateDoc(doc(db, APPLICATIONS, id), {
    status,
    staffNote: staffNote ?? '',
    statusUpdatedAt: serverTimestamp(),
    statusUpdatedBy: byEmail || '',
  });
}

const csvCell = (v) => {
  let s = String(v ?? '');
  // A leading = + - @ would run as a formula when the sheet is opened.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** One row per act, with a Yes column per event so the sheet can be filtered. */
export function bandApplicationsCsv(apps) {
  const eventKeys = Object.keys(EVENTS);
  const header = [
    'Submitted', 'Status', 'Act', 'Type', 'Performers', 'Style', 'Based in',
    'Contact', 'Email', 'Phone', 'Listen', 'Website',
    ...eventKeys.map((k) => EVENTS[k].short),
    'Availability', 'Material', 'Own sound', 'Equipment', 'Usual rate', 'About', 'Applicant note', 'Staff note',
  ];
  const rows = [header];
  for (const a of apps) {
    const date = a.createdAt?.toDate ? a.createdAt.toDate().toISOString().slice(0, 10) : '';
    rows.push([
      date, STATUSES[a.status] || a.status, a.actName, ACT_TYPES[a.actType] || a.actType, a.members, a.genre, a.hometown,
      a.contactName, a.email, a.phone, a.musicLink, a.website || '',
      ...eventKeys.map((k) => ((a.events || []).includes(k) ? 'Yes' : '')),
      a.availability || '', MATERIAL[a.material] || a.material || '', SOUND[a.sound] || a.sound || '',
      a.equipment || '', a.rate || '', a.about || '', a.note || '', a.staffNote || '',
    ]);
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}
