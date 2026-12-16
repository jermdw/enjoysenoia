// Run with: cd functions && npm test   (or: node --test functions/bandApplication.test.js)
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  BAND_RECIPIENT,
  FROM,
  buildBandConfirmationEmail,
  buildBandStaffEmail,
  normalizeLink,
  validateBandApplication,
} from './bandApplication.js';

const valid = {
  actName: ' The Line Creek Ramblers ',
  actType: 'band',
  members: '4',
  genre: 'Bluegrass, Americana',
  hometown: 'Newnan, GA',
  contactName: 'Jane Doe',
  email: ' Jane@Example.com ',
  phone: '(770) 555-0100',
  musicLink: 'youtube.com/@linecreekramblers',
  websiteLink: '',
  about: 'Four-piece bluegrass band playing festivals around Coweta County since 2019.',
  material: 'mix',
  sound: 'yes',
  equipment: 'One outlet for the PA.',
  events: ['alive-after-five', 'porchfest', 'porchfest', 'nonsense'],
  availability: 'Weekends, not in July.',
  rate: '',
  note: '',
  ackApplication: true,
  ackTips: true,
};

test('a valid application is trimmed, de-duplicated and kept in the list order', () => {
  const r = validateBandApplication(valid);
  assert.equal(r.ok, true);
  assert.equal(r.value.actName, 'The Line Creek Ramblers');
  assert.equal(r.value.email, 'jane@example.com');
  assert.equal(r.value.members, 4);
  assert.deepEqual(r.value.events, ['porchfest', 'alive-after-five']);
  assert.equal(r.value.musicLink, 'https://youtube.com/@linecreekramblers');
  assert.equal(r.value.website, '');
});

test('links must be web addresses; a script link is refused', () => {
  assert.equal(normalizeLink('javascript:alert(1)'), null);
  assert.equal(normalizeLink('mailto:x@y.z'), null);
  assert.equal(normalizeLink('not a link'), null);
  assert.equal(normalizeLink('http://example.com/a'), 'http://example.com/a');
  assert.ok(validateBandApplication({ ...valid, musicLink: 'javascript:alert(1)' }).errors.musicLink);
  assert.ok(validateBandApplication({ ...valid, musicLink: '' }).errors.musicLink);
  assert.ok(validateBandApplication({ ...valid, websiteLink: 'javascript:x' }).errors.websiteLink);
});

test('PorchFest needs the tips-only acknowledgement; other events do not', () => {
  const r = validateBandApplication({ ...valid, ackTips: false });
  assert.equal(r.ok, false);
  assert.deepEqual(Object.keys(r.errors), ['ackTips']);
  const other = validateBandApplication({ ...valid, events: ['farmers-market'], ackTips: true });
  assert.equal(other.ok, true);
  assert.equal(other.value.ackTips, false);
});

test('the application-only acknowledgement is always required, and must be true', () => {
  assert.ok(validateBandApplication({ ...valid, ackApplication: false }).errors.ackApplication);
  assert.ok(validateBandApplication({ ...valid, ackApplication: 'true' }).errors.ackApplication);
});

test('each missing field is reported on its own', () => {
  const r = validateBandApplication({
    ...valid, actName: '', actType: 'orchestra', members: '0', email: 'nope', phone: '1', about: 'Hi', events: [], material: '', sound: 'maybe',
  });
  assert.equal(r.ok, false);
  assert.deepEqual(
    Object.keys(r.errors).sort(),
    ['about', 'actName', 'actType', 'email', 'events', 'material', 'members', 'phone', 'sound']
  );
});

const app = () => validateBandApplication(valid).value;

test('the confirmation goes to the applicant and says it is not a booking', () => {
  const mail = buildBandConfirmationEmail(app());
  assert.equal(mail.from, FROM);
  assert.equal(mail.to, 'jane@example.com');
  assert.equal(mail.replyTo, BAND_RECIPIENT);
  assert.ok(mail.html.includes('not a booking'));
  assert.ok(mail.html.includes('Senoia PorchFest'));
  assert.ok(mail.html.includes('tips only'));
  const noPf = buildBandConfirmationEmail({ ...app(), events: ['halloween'] });
  assert.ok(!noPf.html.includes('tips only'));
});

test('the staff notice goes to the Welcome Center and escapes what the applicant typed', () => {
  const mail = buildBandStaffEmail({ ...app(), actName: '<b>Band</b>\r\nBcc: x@y.z', about: '<script>x</script>' });
  assert.equal(mail.to, BAND_RECIPIENT);
  assert.equal(mail.replyTo, 'jane@example.com');
  assert.ok(!mail.html.includes('<script>'));
  assert.ok(!mail.html.includes('<b>Band'));
  assert.doesNotMatch(mail.subject, /[\r\n]/);
  assert.ok(mail.html.includes('href="https://youtube.com/@linecreekramblers"'));
});
