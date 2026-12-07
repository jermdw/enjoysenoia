// Run with: cd functions && npm test   (or: node --test functions/brickOrder.test.js)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  CCF_DONATE_URL,
  FROM,
  RECIPIENT,
  ORDER_NUMBER_RE,
  buildBrickConfirmationEmail,
  buildBrickStaffEmail,
  normalizeLine,
  orderNumber,
  validateBrickOrder,
} from './brickOrder.js';

const valid = {
  bricks: [
    { size: 'standard', lines: ['SGT JOHN A. MILLER', 'U.S. ARMY', '1968 - 1972'] },
    { size: 'large', lines: ['IN HONOR OF', 'CAPT SARAH T. REED', 'U.S. AIR FORCE'], symbol: 'Star' },
  ],
  name: ' Jane Doe ',
  email: ' Jane@Example.com ',
  phone: '(770) 555-0100',
  address: '12 Main Street',
  city: 'Senoia',
  state: 'GA',
  zip: '30276',
  certificate: 'honor',
  certificateName: 'John A. Miller',
  paymentMethod: 'online',
  note: '',
};

test('a valid order is trimmed, padded to the brick size and priced on the server', () => {
  const r = validateBrickOrder({ ...valid, total: 1 });
  assert.equal(r.ok, true);
  assert.equal(r.value.name, 'Jane Doe');
  assert.equal(r.value.email, 'jane@example.com');
  assert.equal(r.value.total, 750);
  assert.equal(r.value.bricks[0].lines.length, 3);
  assert.equal(r.value.bricks[1].lines.length, 6);
  assert.equal(r.value.bricks[1].lines[5], '');
  assert.equal(r.value.bricks[1].symbol, 'Star');
});

test('a standard brick cannot carry a symbol', () => {
  const r = validateBrickOrder({ ...valid, bricks: [{ size: 'standard', lines: ['A'], symbol: 'Eagle' }] });
  assert.equal(r.ok, true);
  assert.equal(r.value.bricks[0].symbol, '');
});

test('more lines than the size allows, or a line over 20 characters, is refused', () => {
  const four = validateBrickOrder({ ...valid, bricks: [{ size: 'standard', lines: ['A', 'B', 'C', 'D'] }] });
  assert.equal(four.ok, false);
  assert.ok(four.errors.brick0);
  const long = validateBrickOrder({ ...valid, bricks: [{ size: 'large', lines: ['X'.repeat(21)] }] });
  assert.equal(long.ok, false);
  assert.match(long.errors.brick0, /21 characters/);
  assert.equal(validateBrickOrder({ ...valid, bricks: [{ size: 'large', lines: ['X'.repeat(20)] }] }).ok, true);
});

test('blank engraving, unknown size, no bricks and too many bricks are refused', () => {
  assert.ok(validateBrickOrder({ ...valid, bricks: [{ size: 'standard', lines: ['  ', ''] }] }).errors.brick0);
  assert.ok(validateBrickOrder({ ...valid, bricks: [{ size: 'huge', lines: ['A'] }] }).errors.brick0);
  assert.ok(validateBrickOrder({ ...valid, bricks: [] }).errors.bricks);
  const many = Array.from({ length: 21 }, () => ({ size: 'standard', lines: ['A'] }));
  assert.ok(validateBrickOrder({ ...valid, bricks: many }).errors.bricks);
});

test('smart punctuation is straightened; characters that cannot be engraved are refused', () => {
  assert.equal(normalizeLine('  O’BRIEN — 1944 '), "O'BRIEN - 1944");
  const emoji = validateBrickOrder({ ...valid, bricks: [{ size: 'standard', lines: ['HERO \u{1F1FA}\u{1F1F8}'] }] });
  assert.equal(emoji.ok, false);
  assert.match(emoji.errors.brick0, /cannot be engraved/);
});

test('each bad purchaser field is reported on its own', () => {
  const r = validateBrickOrder({ ...valid, name: '', email: 'nope', phone: '1', zip: '12', paymentMethod: 'bitcoin' });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys(r.errors).sort(), ['email', 'name', 'paymentMethod', 'phone', 'zip']);
});

test('a certificate needs a name; with none, any name sent is dropped', () => {
  assert.ok(validateBrickOrder({ ...valid, certificateName: ' ' }).errors.certificateName);
  const none = validateBrickOrder({ ...valid, certificate: 'none', certificateName: 'Ignored' });
  assert.equal(none.value.certificateName, '');
  assert.equal(validateBrickOrder({ ...valid, certificate: 'whatever', certificateName: 'X' }).value.certificate, 'none');
});

test('order numbers are BRK- plus five unambiguous characters', () => {
  assert.equal(orderNumber([0, 1, 2, 3, 4]), 'BRK-ABCDE');
  for (let i = 0; i < 50; i++) {
    const n = orderNumber(Array.from({ length: 5 }, () => Math.floor(Math.random() * 256)));
    assert.match(n, ORDER_NUMBER_RE);
    assert.doesNotMatch(n.slice(4), /[01OIL]/);
  }
});

const order = () => ({ ...validateBrickOrder(valid).value, orderNumber: 'BRK-4F7K2' });

test('the confirmation goes to the buyer with the amount, order number and CCF link', () => {
  const mail = buildBrickConfirmationEmail(order());
  assert.equal(mail.from, FROM);
  assert.equal(mail.to, 'jane@example.com');
  assert.equal(mail.replyTo, RECIPIENT);
  assert.match(mail.subject, /BRK-4F7K2/);
  assert.ok(mail.html.includes(CCF_DONATE_URL));
  assert.ok(mail.html.includes('$750'));
  assert.ok(mail.html.includes('Brick order BRK-4F7K2'));
  assert.ok(mail.html.includes('SGT JOHN A. MILLER'));
});

test('check and cash orders get mailing instructions instead of the link', () => {
  const mail = buildBrickConfirmationEmail({ ...order(), paymentMethod: 'check' });
  assert.ok(!mail.html.includes(CCF_DONATE_URL));
  assert.ok(mail.html.includes('PO Box 310'));
  assert.ok(mail.html.includes('Caring Communities Foundation'));
});

test('the staff notice goes to the shared inbox and escapes what the buyer typed', () => {
  const mail = buildBrickStaffEmail({ ...order(), name: '<b>Jane</b>\r\nBcc: x@y.z', note: '<script>x</script>' });
  assert.equal(mail.to, RECIPIENT);
  assert.equal(mail.replyTo, 'jane@example.com');
  assert.ok(!mail.html.includes('<script>'));
  assert.ok(!mail.html.includes('<b>Jane'));
  assert.doesNotMatch(mail.subject, /[\r\n]/);
  assert.match(mail.subject, /2 bricks, \$750/);
});

test('accented letters are engraved as plain ones instead of refused', () => {
  const r = validateBrickOrder({
    ...valid,
    bricks: [{ size: 'standard', lines: ['JOSÉ MUÑOZ', 'François Østgård', 'Straße'] }],
  });
  assert.equal(r.ok, true);
  assert.deepEqual(r.value.bricks[0].lines, ['JOSE MUNOZ', 'Francois Ostgard', 'Strasse']);
  // Length is counted after the change: 20 accented letters still fit.
  assert.equal(validateBrickOrder({ ...valid, bricks: [{ size: 'standard', lines: ['É'.repeat(20)] }] }).ok, true);
});

test('a large brick may be a symbol alone; a standard brick may not be blank', () => {
  const sym = validateBrickOrder({ ...valid, bricks: [{ size: 'large', lines: [], symbol: 'U.S. Navy anchor' }] });
  assert.equal(sym.ok, true);
  assert.equal(sym.value.bricks[0].lines.every((l) => l === ''), true);
  assert.ok(validateBrickOrder({ ...valid, bricks: [{ size: 'standard', lines: [], symbol: 'Anchor' }] }).errors.brick0);
});

test('a well-formed order key is passed through; anything else is dropped', () => {
  assert.equal(validateBrickOrder({ ...valid, orderKey: '0b7c1e2a-4d5f-4a7b-9c3d-2e1f0a9b8c7d' }).orderKey, '0b7c1e2a-4d5f-4a7b-9c3d-2e1f0a9b8c7d');
  assert.equal(validateBrickOrder({ ...valid, orderKey: '../../x' }).orderKey, null);
  assert.equal(validateBrickOrder(valid).orderKey, null);
});
