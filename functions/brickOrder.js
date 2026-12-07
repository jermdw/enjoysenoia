/**
 * Validation, pricing and email content for Senoia Veterans Memorial
 * commemorative brick orders (/veterans-memorial-bricks).
 *
 * The site takes the order; the money goes to Caring Communities Foundation,
 * whose online donation page cannot be prefilled from a link. So every order
 * gets a short order number the buyer types into CCF's "Additional Notes",
 * and staff mark the order paid in the admin Bricks tab when the donation (or
 * the check or cash) arrives.
 *
 * No Firebase imports, so the unit test can load this on its own. Keep the
 * rules in src/services/brickOrderService.js in step; the browser copy only
 * gives an early message, and this file is the one that is enforced.
 */
import { FROM, RECIPIENT, escapeHtml } from './contactEmail.js';

export { FROM, RECIPIENT, escapeHtml };

export const ORDERS = 'brick_orders';

export const CCF_DONATE_URL = 'https://caring.fcsuite.com/erp/donate/create/fund?funit_id=2039';
export const MAIL_ADDRESS = 'Senoia DDA, PO Box 310, Senoia, GA 30276';
export const DROP_OFF = 'the Senoia Welcome Center, 68 Main Street, Senoia';

/** Prices in whole dollars, set by the committee's order form. */
export const SIZES = {
  standard: { label: 'Standard Brick', price: 250, lines: 3 },
  large: { label: 'Large Brick', price: 500, lines: 6 },
};
export const LINE_MAX = 20;
export const MAX_BRICKS = 20;

export const PAYMENT_METHODS = {
  online: 'Online / card through Caring Communities Foundation',
  check: 'Check payable to Caring Communities Foundation',
  cash: 'Cash',
};
export const CERTIFICATES = {
  none: 'No certificate',
  honor: 'In honor of',
  remembrance: 'In remembrance of',
};
export const STATUSES = ['new', 'paid', 'engraving', 'installed', 'cancelled'];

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
// What an engraver can cut: printable ASCII. Curly quotes and dashes from a
// phone keyboard are straightened first so they are not refused.
const ENGRAVABLE_RE = /^[\x20-\x7E]*$/;
// No 0/O or 1/I/L, so an order number read over the phone is unambiguous.
const ORDER_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

const str = (v) => (typeof v === 'string' ? v.trim() : '');

// Letters that NFD does not split into a base letter plus an accent.
const LETTER_MAP = {
  '\u00DF': 'ss', '\u1E9E': 'SS', '\u00C6': 'AE', '\u00E6': 'ae', '\u0152': 'OE', '\u0153': 'oe',
  '\u00D8': 'O', '\u00F8': 'o', '\u0141': 'L', '\u0142': 'l', '\u0110': 'D', '\u0111': 'd',
  '\u00D0': 'D', '\u00F0': 'd', '\u00DE': 'TH', '\u00FE': 'th', '\u0131': 'i',
};

/**
 * Straightens smart punctuation, turns accented letters into plain ones
 * (an accented name comes out as plain JOSE MUNOZ, which the engraver can cut) and maps
 * whitespace to spaces. Trimming is left to the caller.
 */
function plainLine(v) {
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

/** What gets engraved: plain, trimmed. */
export function normalizeLine(v) {
  return plainLine(v).trim();
}

/** `bytes` are random bytes (one per character); returns e.g. BRK-4F7K2. */
export function orderNumber(bytes) {
  let s = '';
  for (let i = 0; i < 5; i++) s += ORDER_ALPHABET[bytes[i] % ORDER_ALPHABET.length];
  return `BRK-${s}`;
}

export const ORDER_NUMBER_RE = /^BRK-[A-Z2-9]{5}$/;

/**
 * The page sends one random key per order it is placing, and resends the same
 * key if the buyer presses Place order again after a network error. The
 * function records each key, so a retry returns the order already placed
 * instead of creating a second one.
 */
export const ORDER_KEYS = 'brick_order_keys';
export const ORDER_KEY_RE = /^[A-Za-z0-9-]{16,64}$/;

export function orderTotal(bricks) {
  return bricks.reduce((sum, b) => sum + (SIZES[b.size]?.price ?? 0), 0);
}

function validateBrick(raw, i, errors) {
  const b = raw && typeof raw === 'object' ? raw : {};
  const size = SIZES[b.size] ? b.size : null;
  if (!size) {
    errors[`brick${i}`] = 'Please choose a brick size.';
    return null;
  }
  const want = SIZES[size].lines;
  const given = Array.isArray(b.lines) ? b.lines : [];
  if (given.length > want) {
    errors[`brick${i}`] = `A ${SIZES[size].label.toLowerCase()} has ${want} lines.`;
    return null;
  }
  const lines = Array.from({ length: want }, (_, n) => normalizeLine(given[n]));
  for (const [n, line] of lines.entries()) {
    if (line.length > LINE_MAX) {
      errors[`brick${i}`] = `Line ${n + 1} is ${line.length} characters; the most is ${LINE_MAX}.`;
      return null;
    }
    if (!ENGRAVABLE_RE.test(line)) {
      errors[`brick${i}`] = `Line ${n + 1} has a character that cannot be engraved. Please use letters, numbers and common punctuation.`;
      return null;
    }
  }
  // Only a large brick may carry a symbol; a standard brick's is dropped.
  const symbol = size === 'large' ? str(b.symbol) : '';
  if (symbol.length > LIMITS.symbolMax) {
    errors[`brick${i}`] = 'Please describe the symbol more briefly.';
    return null;
  }
  // A large brick may be a symbol alone; anything else needs some text.
  if (lines.every((l) => l === '') && !symbol) {
    errors[`brick${i}`] = 'Please enter the engraving for this brick.';
    return null;
  }
  return { size, lines, symbol };
}

/**
 * Trims and checks an order. Returns { ok: true, value } or { ok: false, errors }
 * keyed by field (bricks as brick0, brick1, ...), as the page shows them. The
 * total is computed here from the sizes; a total sent by the browser is ignored.
 */
export function validateBrickOrder(input) {
  const raw = input && typeof input === 'object' ? input : {};
  const errors = {};

  const rawBricks = Array.isArray(raw.bricks) ? raw.bricks : [];
  if (rawBricks.length === 0) errors.bricks = 'Please add at least one brick.';
  else if (rawBricks.length > MAX_BRICKS) {
    errors.bricks = `Please order up to ${MAX_BRICKS} bricks at a time, or contact us for a larger order.`;
  }
  const bricks = rawBricks.length <= MAX_BRICKS ? rawBricks.map((b, i) => validateBrick(b, i, errors)) : [];

  const value = {
    name: str(raw.name),
    email: str(raw.email).toLowerCase(),
    phone: str(raw.phone),
    address: str(raw.address),
    city: str(raw.city),
    state: str(raw.state),
    zip: str(raw.zip),
    certificate: CERTIFICATES[raw.certificate] ? raw.certificate : 'none',
    certificateName: str(raw.certificateName),
    paymentMethod: PAYMENT_METHODS[raw.paymentMethod] ? raw.paymentMethod : null,
    note: str(raw.note),
  };
  const orderKey = typeof raw.orderKey === 'string' && ORDER_KEY_RE.test(raw.orderKey) ? raw.orderKey : null;

  if (value.name.length < 2) errors.name = 'Please enter your name.';
  else if (value.name.length > LIMITS.nameMax) errors.name = 'That name is too long.';
  if (!EMAIL_RE.test(value.email)) errors.email = 'Please enter a valid email address.';
  else if (value.email.length > LIMITS.emailMax) errors.email = 'That email address is too long.';
  if (value.phone.replace(/\D/g, '').length < 7) errors.phone = 'Please enter a phone number we can reach you on.';
  else if (value.phone.length > LIMITS.phoneMax) errors.phone = 'That phone number is too long.';
  if (value.address.length < 3) errors.address = 'Please enter your street address.';
  else if (value.address.length > LIMITS.addressMax) errors.address = 'That address is too long.';
  if (!value.city) errors.city = 'Please enter your city.';
  else if (value.city.length > LIMITS.cityMax) errors.city = 'That city is too long.';
  if (!value.state) errors.state = 'Please enter your state.';
  else if (value.state.length > LIMITS.stateMax) errors.state = 'That state is too long.';
  if (value.zip.replace(/\D/g, '').length < 5) errors.zip = 'Please enter your ZIP code.';
  else if (value.zip.length > LIMITS.zipMax) errors.zip = 'That ZIP code is too long.';
  if (value.certificate === 'none') value.certificateName = '';
  else if (!value.certificateName) errors.certificateName = 'Please enter the name for the certificate.';
  else if (value.certificateName.length > LIMITS.certificateNameMax) errors.certificateName = 'That name is too long.';
  if (!value.paymentMethod) errors.paymentMethod = 'Please choose how you will pay.';
  if (value.note.length > LIMITS.noteMax) errors.note = `Please keep this under ${LIMITS.noteMax} characters.`;

  if (Object.keys(errors).length > 0) return { ok: false, errors };
  return { ok: true, value: { ...value, bricks, total: orderTotal(bricks) }, orderKey };
}

/** A header value must be one line: a CR/LF in a name could inject headers. */
const oneLine = (value) => String(value ?? '').replace(/[\r\n\u2028\u2029]+/g, ' ').trim();

const money = (n) => `$${Number(n).toLocaleString('en-US')}`;

const wrap = (inner) => `
<div style="font-family: Georgia, serif; max-width: 560px; margin: 0 auto; color: #2c2c2c;">
  <h2 style="color: #8B6914;">Enjoy Senoia</h2>
  <p style="margin: 0; color: #888; font-size: 13px;">Senoia Veterans Memorial \u00B7 A project of Caring Communities Foundation</p>
  ${inner}
</div>`.trim();

const row = (label, valueHtml) =>
  `<tr>` +
  `<td style="padding: 8px; border: 1px solid #e0d8c0; font-weight: bold; vertical-align: top; width: 130px;">${escapeHtml(label)}</td>` +
  `<td style="padding: 8px; border: 1px solid #e0d8c0;">${valueHtml}</td>` +
  `</tr>`;

/** One brick as an engraving proof: the lines centered, as on the brick. */
function brickProof(brick, i) {
  const lines = [...brick.lines];
  while (lines.length > 1 && lines[lines.length - 1] === '') lines.pop();
  const text = lines.map((l) => escapeHtml(l) || '&nbsp;').join('<br>');
  const symbol = brick.symbol ? `<p style="margin: 6px 0 0; font-size: 13px;">Symbol requested: ${escapeHtml(brick.symbol)} <em>(subject to approval)</em></p>` : '';
  return `
  <div style="margin: 12px 0;">
    <p style="margin: 0 0 4px; font-weight: bold;">Brick ${i + 1}: ${escapeHtml(SIZES[brick.size].label)} (${money(SIZES[brick.size].price)})</p>
    <div style="background: #8a3b26; color: #f5efe0; padding: 12px; text-align: center; font-family: 'Courier New', monospace; font-weight: bold; letter-spacing: 1px; border-radius: 4px;">${text}</div>
    ${symbol}
  </div>`;
}

/** What to do next, by payment method. The order number is the link to CCF's records. */
function paymentHtml(order) {
  const ref = escapeHtml(order.orderNumber);
  if (order.paymentMethod === 'online') {
    return `
  <p><strong>Next step: pay online.</strong> Open the
  <a href="${CCF_DONATE_URL}">Senoia Veterans Memorial Fund page at Caring Communities Foundation</a>, then:</p>
  <ol>
    <li>Enter <strong>${money(order.total)}</strong> as the one-time donation amount.</li>
    <li>In <strong>Additional Notes</strong>, type <strong>Brick order ${ref}</strong>.</li>
  </ol>
  <p>The order number is how we match your payment to your engraving.</p>`;
  }
  const how =
    order.paymentMethod === 'check'
      ? `Make your check for <strong>${money(order.total)}</strong> payable to <strong>Caring Communities Foundation</strong>, with <strong>Senoia Veterans Memorial ${ref}</strong> in the memo.`
      : `Bring <strong>${money(order.total)}</strong> in cash in an envelope marked <strong>Brick order ${ref}</strong>.`;
  return `
  <p><strong>Next step: payment.</strong> ${how}</p>
  <p>Mail it to ${escapeHtml(MAIL_ADDRESS)}, or drop it off at ${escapeHtml(DROP_OFF)}.</p>`;
}

/** The buyer's confirmation: order number, engraving proof and how to pay. */
export function buildBrickConfirmationEmail(order) {
  const html = wrap(`
  <h3>Thank you, ${escapeHtml(order.name)}. Your brick order is ${escapeHtml(order.orderNumber)}.</h3>
  <p>Here is the engraving as you entered it. Please check every line. If anything needs to change, reply to this email before you pay.</p>
  ${order.bricks.map(brickProof).join('')}
  <p style="font-size: 16px;"><strong>Total: ${money(order.total)}</strong></p>
  ${paymentHtml(order)}
  ${
    order.certificate !== 'none'
      ? `<p>We will mail a certificate ${escapeHtml(CERTIFICATES[order.certificate].toLowerCase())} <strong>${escapeHtml(order.certificateName)}</strong> to the address you gave.</p>`
      : ''
  }
  <p>Questions? Reply to this email or write to <a href="mailto:${RECIPIENT}">${RECIPIENT}</a>.</p>
  <p>Thank you for honoring those who served.</p>`);
  return {
    from: FROM,
    to: order.email,
    replyTo: RECIPIENT,
    subject: `Your Veterans Memorial brick order ${oneLine(order.orderNumber)}`,
    html,
  };
}

/** The notice to the shared inbox, with everything staff need to follow up. */
export function buildBrickStaffEmail(order, submittedAt = new Date()) {
  const email = escapeHtml(order.email);
  const rows = [
    row('Order', escapeHtml(order.orderNumber)),
    row('Total', escapeHtml(money(order.total))),
    row('Paying by', escapeHtml(PAYMENT_METHODS[order.paymentMethod])),
    row('Name', escapeHtml(order.name)),
    row('Email', `<a href="mailto:${email}">${email}</a>`),
    row('Phone', escapeHtml(order.phone)),
    row('Address', `${escapeHtml(order.address)}<br>${escapeHtml(`${order.city}, ${order.state} ${order.zip}`)}`),
    row(
      'Certificate',
      order.certificate === 'none'
        ? 'None'
        : `${escapeHtml(CERTIFICATES[order.certificate])} ${escapeHtml(order.certificateName)}`
    ),
  ];
  if (order.note) rows.push(row('Note', escapeHtml(order.note).replace(/\r?\n/g, '<br>')));
  rows.push(row('Submitted', escapeHtml(submittedAt.toISOString())));
  const count = order.bricks.length;
  return {
    from: FROM,
    to: RECIPIENT,
    replyTo: order.email,
    subject: `New brick order ${oneLine(order.orderNumber)}: ${count} brick${count === 1 ? '' : 's'}, ${money(order.total)} - ${oneLine(order.name)}`,
    html: wrap(`
  <h3>New Veterans Memorial brick order</h3>
  <table style="border-collapse: collapse; width: 100%; margin: 20px 0;">${rows.join('')}</table>
  ${order.bricks.map(brickProof).join('')}
  <p style="font-size: 13px; color: #666;">Mark it paid in the admin portal's Bricks tab once the payment arrives.</p>`),
  };
}
