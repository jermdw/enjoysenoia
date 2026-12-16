/**
 * Validation and email content for the band and musician application
 * (/band-application).
 *
 * One application for every downtown event, instead of pointing bands at the
 * PorchFest form, a business, or "I'll pass your info along". The act picks
 * the events it would like to play; the committee reviews applications in the
 * admin Bands tab and reaches out to the ones it books. Nothing here books a
 * performance, and the page and both emails say so.
 *
 * No Firebase imports, so the unit test can load this on its own. Keep EVENTS,
 * the option lists and the checks in step with
 * src/services/bandApplicationService.js; the browser copy only gives an early
 * message, and this file is the one that is enforced.
 */
import { FROM, escapeHtml } from './contactEmail.js';

export { FROM, escapeHtml };

export const APPLICATIONS = 'band_applications';

/** Band enquiries are the Welcome Center's to answer. */
export const BAND_RECIPIENT = 'welcome@enjoysenoia.com';

/**
 * The events an act can ask to play. Keys are stored on each application, so
 * rename a label freely but don't reuse a key for a different event.
 * `tipsOnly` events need the tips acknowledgement.
 */
export const EVENTS = {
  porchfest: { label: 'Senoia PorchFest', tipsOnly: true },
  'alive-after-five': { label: 'Alive After Five' },
  'farmers-market': { label: "Senoia Farmers' Market" },
  'italian-heritage': { label: 'Italian Heritage Festival' },
  halloween: { label: 'Halloween in Senoia' },
  christmas: { label: 'Christmas in Senoia and the Christkindl Market' },
  other: { label: 'Any other downtown event' },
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
export const STATUSES = ['new', 'reviewing', 'booked', 'not_selected'];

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

const str = (v) => (typeof v === 'string' ? v.trim() : '');

/**
 * An http(s) link, or '' if blank. A bare "youtube.com/..." gets https://
 * added, since that's how people paste them. Returns null for anything that
 * isn't a web address (a javascript: link would otherwise be clickable in the
 * admin tab and the staff email).
 */
export function normalizeLink(v) {
  let s = str(v);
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

/**
 * Trims and checks an application. Returns { ok: true, value } or
 * { ok: false, errors } keyed by field, as the page shows them.
 */
export function validateBandApplication(input) {
  const raw = input && typeof input === 'object' ? input : {};
  const errors = {};

  const events = Array.isArray(raw.events) ? [...new Set(raw.events.filter((e) => typeof e === 'string' && EVENTS[e]))] : [];
  const members = Number.isInteger(raw.members) ? raw.members : Number.parseInt(str(String(raw.members ?? '')), 10);

  const value = {
    actName: str(raw.actName),
    actType: ACT_TYPES[raw.actType] ? raw.actType : null,
    members: Number.isFinite(members) ? members : null,
    genre: str(raw.genre),
    hometown: str(raw.hometown),
    contactName: str(raw.contactName),
    email: str(raw.email).toLowerCase(),
    phone: str(raw.phone),
    musicLink: normalizeLink(raw.musicLink),
    website: normalizeLink(raw.websiteLink),
    about: str(raw.about),
    material: MATERIAL[raw.material] ? raw.material : null,
    sound: SOUND[raw.sound] ? raw.sound : null,
    equipment: str(raw.equipment),
    // Events are stored in the list's order, whatever order they were ticked.
    events: Object.keys(EVENTS).filter((k) => events.includes(k)),
    availability: str(raw.availability),
    rate: str(raw.rate),
    note: str(raw.note),
    ackApplication: raw.ackApplication === true,
    ackTips: raw.ackTips === true,
  };

  if (value.actName.length < 2) errors.actName = 'Please enter the name of your act.';
  else if (value.actName.length > LIMITS.actNameMax) errors.actName = 'That name is too long.';
  if (!value.actType) errors.actType = 'Please choose what kind of act you are.';
  if (!value.members || value.members < 1 || value.members > LIMITS.membersMax) {
    errors.members = `Please enter how many performers (1 to ${LIMITS.membersMax}).`;
  }
  if (!value.genre) errors.genre = 'Please tell us your style or genre.';
  else if (value.genre.length > LIMITS.genreMax) errors.genre = 'Please keep this shorter.';
  if (!value.hometown) errors.hometown = 'Please tell us where you are based.';
  else if (value.hometown.length > LIMITS.hometownMax) errors.hometown = 'Please keep this shorter.';
  if (value.contactName.length < 2) errors.contactName = 'Please enter a contact name.';
  else if (value.contactName.length > LIMITS.nameMax) errors.contactName = 'That name is too long.';
  if (!EMAIL_RE.test(value.email)) errors.email = 'Please enter a valid email address.';
  else if (value.email.length > LIMITS.emailMax) errors.email = 'That email address is too long.';
  if (value.phone.replace(/\D/g, '').length < 7) errors.phone = 'Please enter a phone number we can reach you on.';
  else if (value.phone.length > LIMITS.phoneMax) errors.phone = 'That phone number is too long.';
  if (value.musicLink === null) errors.musicLink = 'Please enter a web link, for example https://youtube.com/...';
  else if (!value.musicLink) errors.musicLink = 'Please share a link where we can hear you play.';
  else if (value.musicLink.length > LIMITS.linkMax) errors.musicLink = 'That link is too long.';
  if (value.website === null) errors.websiteLink = 'Please enter a web link, or leave this blank.';
  else if (value.website.length > LIMITS.linkMax) errors.websiteLink = 'That link is too long.';
  if (value.about.length < LIMITS.aboutMin) errors.about = 'Please tell us a little about your act.';
  else if (value.about.length > LIMITS.aboutMax) errors.about = `Please keep this under ${LIMITS.aboutMax} characters.`;
  if (!value.material) errors.material = 'Please choose one.';
  if (!value.sound) errors.sound = 'Please choose one.';
  if (value.events.length === 0) errors.events = 'Please choose at least one event.';
  for (const key of ['equipment', 'availability', 'rate', 'note']) {
    if (value[key].length > LIMITS.textMax) errors[key] = `Please keep this under ${LIMITS.textMax} characters.`;
  }
  if (!value.ackApplication) errors.ackApplication = 'Please confirm you understand this is an application only.';
  const tipsEvents = value.events.filter((k) => EVENTS[k].tipsOnly);
  if (tipsEvents.length && !value.ackTips) errors.ackTips = 'Please confirm you understand PorchFest is for tips only.';
  if (!tipsEvents.length) value.ackTips = false;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value };
}

/** A header value must be one line: a CR/LF in a name could inject headers. */
const oneLine = (value) => String(value ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim();

const wrap = (inner) => `
<div style="font-family: Georgia, serif; max-width: 560px; margin: 0 auto; color: #2c2c2c;">
  <h2 style="color: #8B6914;">Enjoy Senoia</h2>
  <p style="margin: 0; color: #888; font-size: 13px;">Senoia Downtown Development Authority</p>
  ${inner}
</div>`.trim();

const row = (label, valueHtml) =>
  `<tr>` +
  `<td style="padding: 8px; border: 1px solid #e0d8c0; font-weight: bold; vertical-align: top; width: 130px;">${escapeHtml(label)}</td>` +
  `<td style="padding: 8px; border: 1px solid #e0d8c0;">${valueHtml}</td>` +
  `</tr>`;

const para = (text) => escapeHtml(text).replace(/\r?\n/g, '<br>');
const link = (href) => `<a href="${escapeHtml(href)}">${escapeHtml(href)}</a>`;
const eventList = (app) => app.events.map((k) => escapeHtml(EVENTS[k].label)).join('<br>');

/** The applicant's receipt: what they sent, and that it is not a booking. */
export function buildBandConfirmationEmail(app) {
  const tips = app.events.some((k) => EVENTS[k].tipsOnly)
    ? '<p>As a reminder, PorchFest performances are for tips only.</p>'
    : '';
  return {
    from: FROM,
    to: app.email,
    replyTo: BAND_RECIPIENT,
    subject: `We received your application for ${oneLine(app.actName)}`,
    html: wrap(`
  <h3>Thank you, ${escapeHtml(app.contactName)}.</h3>
  <p>We received the performer application for <strong>${escapeHtml(app.actName)}</strong>. It is on file for these events:</p>
  <p style="margin-left: 16px;">${eventList(app)}</p>
  <p><strong>This is an application, not a booking.</strong> Each event committee reviews applications as it plans
  its lineup, and will reach out to you directly if you are selected to perform. There is no need to apply again
  for each event.</p>
  ${tips}
  <p>To change your details, reply to this email.</p>`),
  };
}

/** The notice to the Welcome Center, with everything needed to follow up. */
export function buildBandStaffEmail(app, submittedAt = new Date()) {
  const email = escapeHtml(app.email);
  const rows = [
    row('Act', `${escapeHtml(app.actName)} (${escapeHtml(ACT_TYPES[app.actType])}, ${app.members} performer${app.members === 1 ? '' : 's'})`),
    row('Style', escapeHtml(app.genre)),
    row('Based in', escapeHtml(app.hometown)),
    row('Listen', link(app.musicLink)),
  ];
  if (app.website) rows.push(row('Website', link(app.website)));
  rows.push(
    row('Events', eventList(app)),
    row('Contact', escapeHtml(app.contactName)),
    row('Email', `<a href="mailto:${email}">${email}</a>`),
    row('Phone', escapeHtml(app.phone)),
    row('About', para(app.about)),
    row('Material', escapeHtml(MATERIAL[app.material])),
    row('Own sound', escapeHtml(SOUND[app.sound]))
  );
  if (app.equipment) rows.push(row('Equipment', para(app.equipment)));
  if (app.availability) rows.push(row('Availability', para(app.availability)));
  if (app.rate) rows.push(row('Usual rate', para(app.rate)));
  if (app.note) rows.push(row('Note', para(app.note)));
  rows.push(row('Submitted', escapeHtml(submittedAt.toISOString())));
  return {
    from: FROM,
    to: BAND_RECIPIENT,
    replyTo: app.email,
    subject: `Band application: ${oneLine(app.actName)} (${oneLine(app.genre)})`,
    html: wrap(`
  <h3>New band application</h3>
  <table style="border-collapse: collapse; width: 100%; margin: 20px 0;">${rows.join('')}</table>
  <p style="font-size: 13px; color: #666;">All applications are in the admin portal's Bands tab, where you can filter by event and export to a spreadsheet.</p>`),
  };
}
