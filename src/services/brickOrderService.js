/**
 * Senoia Veterans Memorial commemorative brick orders (/veterans-memorial-bricks).
 *
 *   brick_orders/{orderNumber}   buyer details, engraving, total, status, staffNote
 *
 * A visitor's order goes through the `submitBrickOrder` Cloud Function
 * (functions/index.js), which checks App Check, rate-limits, re-validates,
 * prices the order itself and emails the buyer and info@. Payment is made on
 * Caring Communities Foundation's donation page, or by check or cash, so the
 * site never handles card details. The admin helpers below read and update
 * orders directly and are enforced by firestore.rules.
 *
 * Keep SIZES, LINE_MAX and the checks below in step with
 * functions/brickOrder.js; the copy here only gives an early message.
 */
import { collection, doc, onSnapshot, orderBy, query, serverTimestamp, updateDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from './firebase';

export const ORDERS = 'brick_orders';

export const CCF_DONATE_URL = 'https://caring.fcsuite.com/erp/donate/create/fund?funit_id=2039';
export const MAIL_ADDRESS = 'Senoia DDA, PO Box 310, Senoia, GA 30276';
export const DROP_OFF = 'the Senoia Welcome Center, 68 Main Street, Senoia';

export const SIZES = {
  standard: { label: 'Standard Brick', price: 250, lines: 3, blurb: '3 lines of text, 20 characters per line' },
  large: {
    label: 'Large Brick',
    price: 500,
    lines: 6,
    blurb: '6 lines of text, 20 characters per line, with the option of a simple logo or military service symbol',
  },
};
export const LINE_MAX = 20;
export const MAX_BRICKS = 20;

export const PAYMENT_METHODS = {
  online: 'Pay online by card through Caring Communities Foundation',
  check: 'Mail or drop off a check payable to Caring Communities Foundation',
  cash: 'Drop off cash at the Senoia Welcome Center',
};
export const CERTIFICATES = {
  none: 'No certificate, thank you',
  honor: 'Mail me a certificate in honor of',
  remembrance: 'Mail me a certificate in remembrance of',
};

export const STATUSES = {
  new: 'New (awaiting payment)',
  paid: 'Paid',
  engraving: 'Sent to engraver',
  installed: 'Installed',
  cancelled: 'Cancelled',
};

export const LIMITS = {
  nameMax: 120,
  emailMax: 254,
  phoneMax: 40,
  addressMax: 200,
  cityMax: 80,
  stateMax: 40,
  zipMax: 20,
  symbolMax: 120,
  certificateNameMax: 120,
  noteMax: 1000,
};

const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const ENGRAVABLE_RE = /^[\x20-\x7E]*$/;

export const money = (n) => `$${Number(n).toLocaleString('en-US')}`;

// Same as plainLine in functions/brickOrder.js.
// Letters that NFD does not split into a base letter plus an accent.
const LETTER_MAP = {
  '\u00DF': 'ss', '\u1E9E': 'SS', '\u00C6': 'AE', '\u00E6': 'ae', '\u0152': 'OE', '\u0153': 'oe',
  '\u00D8': 'O', '\u00F8': 'o', '\u0141': 'L', '\u0142': 'l', '\u0110': 'D', '\u0111': 'd',
  '\u00D0': 'D', '\u00F0': 'd', '\u00DE': 'TH', '\u00FE': 'th', '\u0131': 'i',
};

/**
 * Straightens smart punctuation, turns accented letters into plain ones
 * (an accented name comes out as plain JOSE MUNOZ, which the engraver can cut) and maps
 * whitespace to spaces. Callers trim.
 */
export function normalizeLine(v) {
  return (typeof v === 'string' ? v : '')
    .replace(/[\u2018\u2019\u02BC]/g, "'")
    .replace(/[\u201C\u201D]/g, '"')
    .replace(/[\u2013\u2014]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[\u00DF\u1E9E\u00C6\u00E6\u0152\u0153\u00D8\u00F8\u0141\u0142\u0110\u0111\u00D0\u00F0\u00DE\u00FE\u0131]/g, (c) => LETTER_MAP[c])
    .normalize('NFD')
    .replace(/[\u0300-\u036F]/g, '')
    .replace(/\s/g, ' ');
}

export const newBrick = (size = 'standard') => ({ size, lines: Array(SIZES.large.lines).fill(''), symbol: '' });

export const orderTotal = (bricks) => bricks.reduce((sum, b) => sum + (SIZES[b.size]?.price ?? 0), 0);

/** The engraving as it will be cut: the size's number of lines, plain and trimmed. */
export const engravedLines = (b) =>
  Array.from({ length: SIZES[b.size].lines }, (_, n) => normalizeLine(b.lines?.[n] ?? '').trim());

/** One brick's problem, or '' if it can be engraved. Shared by the order page and the admin edit. */
export function brickError(b) {
  const lines = engravedLines(b);
  const symbol = b.size === 'large' ? (b.symbol || '').trim() : '';
  const bad = lines.findIndex((l) => l.length > LINE_MAX);
  const odd = lines.findIndex((l) => !ENGRAVABLE_RE.test(l));
  if (lines.every((l) => l === '') && !symbol) return 'Please enter the engraving for this brick.';
  if (bad >= 0) return `Line ${bad + 1} is over ${LINE_MAX} characters.`;
  if (odd >= 0) return `Line ${odd + 1} has a character that cannot be engraved. Please use letters, numbers and common punctuation.`;
  if (symbol.length > LIMITS.symbolMax) return 'Please describe the symbol more briefly.';
  return '';
}

/** Returns a map of field -> message (bricks as brick0, brick1, ...); empty means valid. */
export function validateBrickOrder(v) {
  const errors = {};
  const t = (s) => (s || '').trim();
  if (v.bricks.length === 0) errors.bricks = 'Please add at least one brick.';
  if (v.bricks.length > MAX_BRICKS) errors.bricks = `Please order up to ${MAX_BRICKS} bricks at a time.`;
  v.bricks.forEach((b, i) => {
    const message = brickError(b);
    if (message) errors[`brick${i}`] = message;
  });
  if (t(v.name).length < 2) errors.name = 'Please enter your name.';
  if (!EMAIL_RE.test(t(v.email))) errors.email = 'Please enter a valid email address.';
  if (t(v.phone).replace(/\D/g, '').length < 7) errors.phone = 'Please enter a phone number we can reach you on.';
  if (t(v.address).length < 3) errors.address = 'Please enter your street address.';
  if (!t(v.city)) errors.city = 'Please enter your city.';
  if (!t(v.state)) errors.state = 'Please enter your state.';
  if (t(v.zip).replace(/\D/g, '').length < 5) errors.zip = 'Please enter your ZIP code.';
  if (v.certificate !== 'none' && !t(v.certificateName)) errors.certificateName = 'Please enter the name for the certificate.';
  if (!PAYMENT_METHODS[v.paymentMethod]) errors.paymentMethod = 'Please choose how you will pay.';
  if (t(v.note).length > LIMITS.noteMax) errors.note = `Please keep this under ${LIMITS.noteMax} characters.`;
  return errors;
}

/**
 * Places the order. Resolves to { orderNumber, total, emailed }.
 * @throws an Error with `.fieldErrors` for invalid input, or `.code` from the function.
 */
export async function submitBrickOrder(v) {
  const errors = validateBrickOrder(v);
  if (Object.keys(errors).length > 0) {
    const err = new Error('Invalid order');
    err.fieldErrors = errors;
    throw err;
  }
  const call = httpsCallable(functions, 'submitBrickOrder', { limitedUseAppCheckTokens: true });
  const t = (s) => (s || '').trim();
  try {
    const res = await call({
      bricks: v.bricks.map((b) => ({ size: b.size, lines: engravedLines(b), symbol: b.size === 'large' ? t(b.symbol) : '' })),
      name: t(v.name),
      email: t(v.email),
      phone: t(v.phone),
      address: t(v.address),
      city: t(v.city),
      state: t(v.state),
      zip: t(v.zip),
      certificate: v.certificate,
      certificateName: v.certificate === 'none' ? '' : t(v.certificateName),
      paymentMethod: v.paymentMethod,
      note: t(v.note),
      website: v.website || '',
      orderKey: v.orderKey,
      elapsedMs: v.elapsedMs,
    });
    return res.data;
  } catch (err) {
    // The server's field errors, in the same shape as the ones above.
    if (err?.code === 'functions/invalid-argument' && err.details?.fields) err.fieldErrors = err.details.fields;
    throw err;
  }
}

/* ---------- admin ---------- */

/** Live list of orders, newest first. Returns the unsubscribe function. */
export function watchBrickOrders(onData, onError) {
  return onSnapshot(
    query(collection(db, ORDERS), orderBy('createdAt', 'desc')),
    (snap) => onData(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
    onError
  );
}

/**
 * Staff correction to the engraving (a typo the buyer reports, say). Sizes
 * can't change, so the total can't either; firestore.rules checks each line.
 * Returns '' or the first brick's problem.
 */
export async function updateBrickEngraving(id, bricks, byEmail) {
  const problem = bricks.map(brickError).find(Boolean);
  if (problem) return problem;
  await updateDoc(doc(db, ORDERS, id), {
    bricks: bricks.map((b) => ({ size: b.size, lines: engravedLines(b), symbol: b.size === 'large' ? (b.symbol || '').trim() : '' })),
    engravingEditedAt: serverTimestamp(),
    engravingEditedBy: byEmail || '',
  });
  return '';
}

export function updateBrickOrder(id, { status, staffNote }, byEmail) {
  return updateDoc(doc(db, ORDERS, id), {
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

/**
 * One row per brick (what the engraver needs), with the order's buyer and
 * payment details repeated, so the same sheet serves the treasurer.
 */
export function brickOrdersCsv(orders) {
  const header = [
    'Order', 'Date', 'Status', 'Brick', 'Size', 'Price',
    'Line 1', 'Line 2', 'Line 3', 'Line 4', 'Line 5', 'Line 6', 'Symbol',
    'Order total', 'Paying by', 'Name', 'Email', 'Phone', 'Address', 'City', 'State', 'ZIP',
    'Certificate', 'Certificate name', 'Buyer note', 'Staff note',
  ];
  const rows = [header];
  for (const o of orders) {
    const date = o.createdAt?.toDate ? o.createdAt.toDate().toISOString().slice(0, 10) : '';
    (o.bricks || []).forEach((b, i) => {
      const lines = Array.from({ length: 6 }, (_, n) => b.lines?.[n] ?? '');
      rows.push([
        o.orderNumber || o.id, date, STATUSES[o.status] || o.status, `${i + 1} of ${o.bricks.length}`,
        SIZES[b.size]?.label || b.size, SIZES[b.size]?.price ?? '', ...lines, b.symbol || '',
        o.total, o.paymentMethod, o.name, o.email, o.phone, o.address, o.city, o.state, o.zip,
        o.certificate === 'none' ? '' : o.certificate, o.certificateName || '', o.note || '', o.staffNote || '',
      ]);
    });
  }
  return rows.map((r) => r.map(csvCell).join(',')).join('\r\n');
}
