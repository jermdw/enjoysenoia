/**
 * Cloud Functions for enjoysenoia.com.
 *
 * submitContactMessage: the public contact form. Spam protection, in order:
 *   1. App Check, enforced on this function only. The reCAPTCHA Enterprise
 *      token the site already attaches is verified here and CONSUMED, so a
 *      captured token cannot be replayed. (Firestore enforcement stays off on
 *      purpose; see the App Check notes in the repo's memory/README.)
 *   2. A honeypot field real visitors never see.
 *   3. A minimum fill time.
 *   4. A per-IP rate limit.
 *   5. Server-side validation and HTML escaping.
 *
 * submitSponsorLogo: the sponsor logo upload page (/sponsor-logo), linked from
 * the Ticket Tailor confirmation email. Same protections as above. The file is
 * validated (type, size, magic bytes), filed in a shared Google Drive folder and
 * announced to staff by email; a metadata record goes in `sponsor_logos`.
 *
 * submitVolunteerSignup / cancelVolunteerSignup: the volunteer shift board
 * (/volunteer/:eventSlug). Volunteers have no account, so every write goes
 * through these (the Admin SDK bypasses rules after validating). The shift's
 * `spotsFilled` only changes inside a transaction that re-checks state.
 *
 * requestRedCarpetLink / redCarpetPhotos: Masquerade guests' Red Carpet photo
 * downloads, behind an emailed magic link (see redCarpet.js). The link request
 * gets the contact form's protections; the photo endpoint is a plain HTTP
 * function because <img> tags can't call a callable or carry App Check. Its
 * token is the credential, checked on every request.
 *
 * requestAuctionLink / getAuctionBidder / placeAuctionBid: the Tour of Homes
 * chauffeured BMW silent auction (see auction.js). Ticket ownership is checked
 * live against Ticket Tailor with TICKET_TAILOR_API_KEY; every bid is taken in
 * a transaction on its lot that re-checks the close time and the minimum.
 * notifyAuctionResults (every 10 minutes) emails each closed car's winner,
 * the bidders who didn't win, and info@, once per car.
 *
 * submitBrickOrder: Senoia Veterans Memorial commemorative brick orders
 * (/veterans-memorial-bricks; see brickOrder.js). The contact form's
 * protections, then the order is priced here, stored in `brick_orders` under
 * its order number and emailed to the buyer and info@. Payment happens on
 * Caring Communities Foundation's donation page (or by check or cash); staff
 * mark orders paid in the admin Bricks tab.
 *
 * submitBandApplication: the band and musician application (/band-application;
 * see bandApplication.js). The contact form's protections, then the
 * application is stored in `band_applications` and emailed to the applicant
 * and the Welcome Center. Staff review it in the admin Bands tab.
 *
 * The contact message is written to `contact_messages` BEFORE the email is attempted,
 * so a failed send never loses someone's enquiry. The collection has no rules
 * block, so clients cannot read or write it; only this function can.
 */
import { createHash, randomBytes } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { FieldValue, Timestamp, getFirestore } from 'firebase-admin/firestore';
import { getStorage } from 'firebase-admin/storage';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { defineSecret } from 'firebase-functions/params';
import { auth, drive } from '@googleapis/drive';
import { Readable } from 'node:stream';
import { Resend } from 'resend';
import { buildContactEmail, validateContact } from './contactEmail.js';
import { FILE_TYPES, buildSponsorLogoEmail, driveFileName, validateSponsorLogo } from './sponsorLogo.js';
import {
  buildVolunteerCancelEmail,
  buildVolunteerConfirmationEmail,
  buildVolunteerStaffEmail,
  validateVolunteerSignup,
} from './volunteerSignup.js';
import {
  GUESTS,
  LINKS,
  LINK_TTL_MS,
  PHOTO_RE,
  STORAGE_PREFIX,
  TOKEN_RE,
  buildRedCarpetLinkEmail,
  downloadName,
  emailHash,
  photoPath,
  sha256,
  validateLinkRequest,
} from './redCarpet.js';
import {
  BIDDERS,
  BIDS,
  LINKS as AUCTION_LINKS,
  LINK_TTL_MS as AUCTION_LINK_TTL_MS,
  LOTS,
  NOTICES,
  NOTICE_STALE_MS,
  TOKEN_RE as AUCTION_TOKEN_RE,
  buildAuctionLinkEmail,
  buildBidConfirmationEmail,
  buildDidNotWinEmail,
  buildNoTicketsEmail,
  buildOutbidEmail,
  buildStaffResultsEmail,
  buildWinnerEmail,
  countTickets,
  emailHash as auctionEmailHash,
  lotClosedReason,
  minimumBid,
  ordersUrl,
  planCloseNotices,
  sha256 as auctionSha256,
  ticketTailorAuth,
  validateBid,
  validateLinkRequest as validateAuctionLinkRequest,
} from './auction.js';
import {
  ORDERS as BRICK_ORDERS,
  ORDER_KEYS as BRICK_ORDER_KEYS,
  buildBrickConfirmationEmail,
  buildBrickStaffEmail,
  orderNumber as brickOrderNumber,
  validateBrickOrder,
} from './brickOrder.js';
import {
  APPLICATIONS as BAND_APPLICATIONS,
  buildBandConfirmationEmail,
  buildBandStaffEmail,
  validateBandApplication,
} from './bandApplication.js';

initializeApp();

const RESEND_API_KEY = defineSecret('RESEND_API_KEY');
// One read-only orders lookup per bidding-link request. The key must include
// personal data (the customer_data role), or the buyer email filter matches
// nothing. Set with: firebase functions:secrets:set TICKET_TAILOR_API_KEY
const TICKET_TAILOR_API_KEY = defineSecret('TICKET_TAILOR_API_KEY');
// Logos are filed in Drive AS a regular Google account (a service account has
// no storage quota of its own, so it cannot own files in a normal folder). The
// account authorises once with driveSetup.mjs, which also creates the folder
// and prints the three secrets and the folder ID below. The scope is
// drive.file, so the function can only touch files and folders it created.
//
// The folder ID is a secret too, not a defineString param: a param has to be
// supplied on every deploy from a fresh checkout (the CLI prompts, and accepts
// a blank answer, which would break uploads), while a secret is set once with
// `firebase functions:secrets:set DRIVE_SPONSOR_FOLDER_ID` and never asked for
// again. It isn't sensitive; it is kept out of this public repo all the same.
const DRIVE_CLIENT_ID = defineSecret('DRIVE_CLIENT_ID');
const DRIVE_CLIENT_SECRET = defineSecret('DRIVE_CLIENT_SECRET');
const DRIVE_REFRESH_TOKEN = defineSecret('DRIVE_REFRESH_TOKEN');
const SPONSOR_LOGO_FOLDER_ID = defineSecret('DRIVE_SPONSOR_FOLDER_ID');

const MIN_FILL_MS = 3000;
const RATE_LIMIT = 5;
const RATE_WINDOW_MS = 60 * 60 * 1000;
const LOGO_RATE_LIMIT = 10;
const VOLUNTEER_RATE_LIMIT = 10;
const RED_CARPET_RATE_LIMIT = 10;
// Links per guest address per hour, so the form can't flood someone's inbox.
const RED_CARPET_EMAIL_LIMIT = 3;
const AUCTION_LINK_RATE_LIMIT = 10;
const AUCTION_EMAIL_LIMIT = 3;
// Per bidder per hour: room for a real bidding war, not a script.
const AUCTION_BID_LIMIT = 30;

/**
 * Allows RATE_LIMIT submissions per IP per hour. One small document per hashed
 * IP, updated in a transaction, so it needs no composite index and stores no
 * raw address.
 */
async function takeRateLimitSlot(db, ipHash, collection = 'contact_rate', limit = RATE_LIMIT) {
  const ref = db.collection(collection).doc(ipHash);
  return db.runTransaction(async (tx) => {
    const snap = await tx.get(ref);
    const now = Date.now();
    const data = snap.exists ? snap.data() : null;
    const windowStart = data?.windowStart?.toMillis?.() ?? 0;
    if (data && now - windowStart < RATE_WINDOW_MS) {
      if (data.count >= limit) return false;
      tx.update(ref, { count: FieldValue.increment(1) });
    } else {
      tx.set(ref, { count: 1, windowStart: Timestamp.fromMillis(now) });
    }
    return true;
  });
}

export const submitContactMessage = onCall(
  {
    region: 'us-central1',
    enforceAppCheck: true,
    consumeAppCheckToken: true,
    secrets: [RESEND_API_KEY],
    maxInstances: 5,
  },
  async (request) => {
    const body = request.data && typeof request.data === 'object' ? request.data : {};

    // A bot that fills the hidden field is told it worked, and nothing is
    // stored or sent, so it learns nothing to adapt to.
    if (typeof body.website === 'string' && body.website.trim() !== '') return { ok: true };

    // Too fast to be a person. Reported honestly: a real visitor on an
    // autofilled form can trip this, and should simply try again.
    if (typeof body.elapsedMs !== 'number' || body.elapsedMs < MIN_FILL_MS) {
      throw new HttpsError('failed-precondition', 'Please take a moment and try sending again.');
    }

    const checked = validateContact(body);
    if (!checked.ok) {
      throw new HttpsError('invalid-argument', 'Please check the form and try again.', { fields: checked.errors });
    }

    const db = getFirestore();
    const ip = request.rawRequest?.ip || 'unknown';
    const ipHash = createHash('sha256').update(ip).digest('hex');
    if (!(await takeRateLimitSlot(db, ipHash))) {
      throw new HttpsError('resource-exhausted', 'Too many messages from this connection. Please try again later.');
    }

    const submittedAt = new Date();
    const ref = await db.collection('contact_messages').add({
      ...checked.value,
      createdAt: Timestamp.fromDate(submittedAt),
      ipHash,
      emailStatus: 'pending',
    });

    try {
      const mail = buildContactEmail(checked.value, submittedAt);
      const { error } = await new Resend(RESEND_API_KEY.value()).emails.send({
        from: mail.from,
        to: mail.to,
        replyTo: mail.replyTo,
        subject: mail.subject,
        html: mail.html,
      });
      if (error) throw new Error(error.message || 'Resend rejected the message');
      await ref.update({ emailStatus: 'sent' });
    } catch (err) {
      // Loud, and recorded on the document that still holds the enquiry.
      console.error(`submitContactMessage(${ref.id}): email NOT sent`, err);
      await ref.update({ emailStatus: 'failed', emailError: String(err?.message || err).slice(0, 500) });
      throw new HttpsError('unavailable', 'We could not send your message right now.');
    }

    return { ok: true };
  }
);

export const submitSponsorLogo = onCall(
  {
    region: 'us-central1',
    enforceAppCheck: true,
    consumeAppCheckToken: true,
    secrets: [RESEND_API_KEY, DRIVE_CLIENT_ID, DRIVE_CLIENT_SECRET, DRIVE_REFRESH_TOKEN, SPONSOR_LOGO_FOLDER_ID],
    maxInstances: 5,
    // Room for a ~7 MB file as base64.
    memory: '512MiB',
  },
  async (request) => {
    const body = request.data && typeof request.data === 'object' ? request.data : {};

    if (typeof body.website === 'string' && body.website.trim() !== '') return { ok: true };

    if (typeof body.elapsedMs !== 'number' || body.elapsedMs < MIN_FILL_MS) {
      throw new HttpsError('failed-precondition', 'Please take a moment and try sending again.');
    }

    const checked = validateSponsorLogo(body);
    if (!checked.ok) {
      throw new HttpsError('invalid-argument', 'Please check the form and try again.', { fields: checked.errors });
    }
    const { bytes, ...data } = checked.value;

    const db = getFirestore();
    const ip = request.rawRequest?.ip || 'unknown';
    const ipHash = createHash('sha256').update(ip).digest('hex');
    if (!(await takeRateLimitSlot(db, ipHash, 'sponsor_logo_rate', LOGO_RATE_LIMIT))) {
      throw new HttpsError('resource-exhausted', 'Too many uploads from this connection. Please try again later.');
    }

    const submittedAt = new Date();
    const record = db.collection('sponsor_logos').doc();
    let driveUrl = null;
    try {
      const oauth = new auth.OAuth2(DRIVE_CLIENT_ID.value(), DRIVE_CLIENT_SECRET.value());
      oauth.setCredentials({ refresh_token: DRIVE_REFRESH_TOKEN.value() });
      const client = drive({ version: 'v3', auth: oauth });
      const res = await client.files.create({
        requestBody: {
          name: driveFileName(data, submittedAt),
          parents: [SPONSOR_LOGO_FOLDER_ID.value().trim()],
          description: `Uploaded by ${data.contactName || 'unknown'} <${data.email}> for ${data.event || 'no event given'}`,
        },
        media: { mimeType: FILE_TYPES[data.ext].mime, body: Readable.from(bytes) },
        fields: 'id, webViewLink',
      });
      driveUrl = res.data.webViewLink || `https://drive.google.com/file/d/${res.data.id}/view`;
      await record.set({ ...data, createdAt: Timestamp.fromDate(submittedAt), ipHash, driveFileId: res.data.id, driveStatus: 'filed' });
    } catch (err) {
      // The file is not kept anywhere else, so tell the sponsor honestly and
      // leave a record staff can follow up from.
      console.error(`submitSponsorLogo(${record.id}): Drive upload FAILED`, err);
      await record
        .set({ ...data, createdAt: Timestamp.fromDate(submittedAt), ipHash, driveStatus: 'failed', driveError: String(err?.message || err).slice(0, 500) })
        .catch(() => {});
      throw new HttpsError('unavailable', 'We could not save your logo right now.');
    }

    // A failed notification must not fail an upload that is already filed.
    try {
      const mail = buildSponsorLogoEmail(data, { driveUrl, submittedAt });
      const { error } = await new Resend(RESEND_API_KEY.value()).emails.send({
        from: mail.from,
        to: mail.to,
        replyTo: mail.replyTo,
        subject: mail.subject,
        html: mail.html,
      });
      if (error) throw new Error(error.message || 'Resend rejected the message');
    } catch (err) {
      console.error(`submitSponsorLogo(${record.id}): staff email NOT sent`, err);
    }

    return { ok: true };
  }
);

const CLOSED_MESSAGE = 'Volunteer sign-ups are closed.';

/** Best-effort send: a failed email never undoes a sign-up that is committed. */
async function sendBestEffort(label, mail) {
  try {
    const { error } = await new Resend(RESEND_API_KEY.value()).emails.send({
      from: mail.from,
      to: mail.to,
      replyTo: mail.replyTo,
      subject: mail.subject,
      html: mail.html,
    });
    if (error) throw new Error(error.message || 'Resend rejected the message');
  } catch (err) {
    console.error(`${label}: email to ${mail.to} NOT sent`, err);
  }
}

export const submitVolunteerSignup = onCall(
  {
    region: 'us-central1',
    enforceAppCheck: true,
    consumeAppCheckToken: true,
    secrets: [RESEND_API_KEY],
    maxInstances: 5,
  },
  async (request) => {
    const body = request.data && typeof request.data === 'object' ? request.data : {};

    if (typeof body.website === 'string' && body.website.trim() !== '') return { ok: true };

    if (typeof body.elapsedMs !== 'number' || body.elapsedMs < MIN_FILL_MS) {
      throw new HttpsError('failed-precondition', 'Please take a moment and try signing up again.');
    }

    const checked = validateVolunteerSignup(body);
    if (!checked.ok) {
      throw new HttpsError('invalid-argument', 'Please check the form and try again.', { fields: checked.errors });
    }
    const data = checked.value;

    const db = getFirestore();
    const ip = request.rawRequest?.ip || 'unknown';
    const ipHash = createHash('sha256').update(ip).digest('hex');
    if (!(await takeRateLimitSlot(db, ipHash, 'volunteer_rate', VOLUNTEER_RATE_LIMIT))) {
      throw new HttpsError('resource-exhausted', 'Too many sign-ups from this connection. Please try again later.');
    }

    const eventRef = db.doc(`volunteer_events/${data.eventSlug}`);
    const shiftRef = db.doc(`volunteer_events/${data.eventSlug}/shifts/${data.shiftId}`);
    const signupRef = db.collection('volunteer_signups').doc();
    const cancelToken = randomBytes(24).toString('hex');

    const { shift, eventName } = await db.runTransaction(async (tx) => {
      const [eventSnap, shiftSnap] = await Promise.all([tx.get(eventRef), tx.get(shiftRef)]);
      // A missing event document means sign-ups were never opened.
      if (!eventSnap.exists || eventSnap.data().signupOpen !== true) {
        throw new HttpsError('failed-precondition', CLOSED_MESSAGE);
      }
      if (!shiftSnap.exists) throw new HttpsError('not-found', 'That shift is no longer available.');
      const s = shiftSnap.data();
      if ((s.spotsFilled ?? 0) >= s.spotsTotal) {
        throw new HttpsError('failed-precondition', 'Sorry, that shift just filled up.');
      }
      // Duplicate emails are allowed on purpose: households share addresses,
      // and one person may take several slots.
      tx.create(signupRef, {
        eventSlug: data.eventSlug,
        shiftId: data.shiftId,
        firstName: data.firstName,
        lastName: data.lastName,
        email: data.email,
        phone: data.phone,
        note: data.note,
        cancelToken,
        status: 'active',
        createdAt: FieldValue.serverTimestamp(),
        ipHash,
      });
      tx.update(shiftRef, { spotsFilled: FieldValue.increment(1) });
      return { shift: s, eventName: eventSnap.data().name || 'event' };
    });

    await Promise.all([
      sendBestEffort(
        `submitVolunteerSignup(${signupRef.id})`,
        buildVolunteerConfirmationEmail({ signup: data, shift, eventName, cancelToken })
      ),
      sendBestEffort(
        `submitVolunteerSignup(${signupRef.id}) staff`,
        buildVolunteerStaffEmail({ kind: 'signup', signup: data, shift, eventName })
      ),
    ]);

    return { ok: true };
  }
);

export const cancelVolunteerSignup = onCall(
  {
    region: 'us-central1',
    enforceAppCheck: true,
    consumeAppCheckToken: true,
    secrets: [RESEND_API_KEY],
    maxInstances: 5,
  },
  async (request) => {
    const token = typeof request.data?.token === 'string' ? request.data.token.trim() : '';
    if (!/^[a-f0-9]{48}$/.test(token)) {
      throw new HttpsError('not-found', 'This cancellation link is not valid.');
    }

    const db = getFirestore();
    const found = await db.collection('volunteer_signups').where('cancelToken', '==', token).limit(1).get();
    if (found.empty) throw new HttpsError('not-found', 'This cancellation link is not valid.');
    const signupRef = found.docs[0].ref;

    const signup = await db.runTransaction(async (tx) => {
      const s = (await tx.get(signupRef)).data();
      if (s.status !== 'active') {
        throw new HttpsError('failed-precondition', 'This sign-up was already cancelled.');
      }
      // An admin may have deleted the shift; the cancellation must still work.
      const shiftRef = db.doc(`volunteer_events/${s.eventSlug}/shifts/${s.shiftId}`);
      const shiftSnap = await tx.get(shiftRef);
      tx.update(signupRef, { status: 'cancelled', cancelledAt: FieldValue.serverTimestamp() });
      if (shiftSnap.exists) {
        // Floored: a shift deleted and re-created with spotsFilled: 0 while
        // this sign-up stayed active must not go negative.
        tx.update(shiftRef, { spotsFilled: Math.max(0, (shiftSnap.data().spotsFilled ?? 0) - 1) });
      }
      return s;
    });

    const [shiftSnap, eventSnap] = await Promise.all([
      db.doc(`volunteer_events/${signup.eventSlug}/shifts/${signup.shiftId}`).get(),
      db.doc(`volunteer_events/${signup.eventSlug}`).get(),
    ]);
    const shift = shiftSnap.data();
    const eventName = eventSnap.data()?.name || 'event';
    await Promise.all([
      sendBestEffort(
        `cancelVolunteerSignup(${signupRef.id})`,
        buildVolunteerCancelEmail({ signup, shift, eventName, eventSlug: signup.eventSlug })
      ),
      sendBestEffort(
        `cancelVolunteerSignup(${signupRef.id}) staff`,
        buildVolunteerStaffEmail({
          kind: 'cancel',
          signup,
          shift: shift ?? { role: 'a deleted shift', time: '' },
          eventName,
        })
      ),
    ]);

    return { ok: true };
  }
);

export const requestRedCarpetLink = onCall(
  {
    region: 'us-central1',
    enforceAppCheck: true,
    consumeAppCheckToken: true,
    secrets: [RESEND_API_KEY],
    maxInstances: 5,
  },
  async (request) => {
    const body = request.data && typeof request.data === 'object' ? request.data : {};

    if (typeof body.website === 'string' && body.website.trim() !== '') return { ok: true };

    if (typeof body.elapsedMs !== 'number' || body.elapsedMs < MIN_FILL_MS) {
      throw new HttpsError('failed-precondition', 'Please take a moment and try again.');
    }

    const checked = validateLinkRequest(body);
    if (!checked.ok) throw new HttpsError('invalid-argument', 'Please enter a valid email address.');

    const db = getFirestore();
    const ip = request.rawRequest?.ip || 'unknown';
    const ipHash = createHash('sha256').update(ip).digest('hex');
    if (!(await takeRateLimitSlot(db, ipHash, 'red_carpet_rate', RED_CARPET_RATE_LIMIT))) {
      throw new HttpsError('resource-exhausted', 'Too many requests from this connection. Please try again later.');
    }

    // From here on the answer is { ok: true } whether or not a link goes out,
    // so the form can't be used to find out who bought tickets.
    const hash = emailHash(checked.email);
    const guest = await db.doc(`${GUESTS}/${hash}`).get();
    if (!guest.exists) return { ok: true };
    if (!(await takeRateLimitSlot(db, hash, 'red_carpet_email_rate', RED_CARPET_EMAIL_LIMIT))) return { ok: true };

    const token = randomBytes(24).toString('hex');
    const expiresAt = new Date(Date.now() + LINK_TTL_MS);
    await db.doc(`${LINKS}/${sha256(token)}`).create({
      emailHash: hash,
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromDate(expiresAt),
    });
    await sendBestEffort(
      `requestRedCarpetLink(${hash.slice(0, 8)})`,
      buildRedCarpetLinkEmail({ to: checked.email, token, expiresAt })
    );
    return { ok: true };
  }
);

/**
 * GET ?t=<token>                  -> { photos: ['123', ...], expiresAt } (JSON)
 * GET ?t=<token>&n=<n>            -> that photo's thumbnail
 * GET ?t=<token>&n=<n>&size=full  -> the print file, as a download
 *
 * 404 for a token that never existed, 410 for one past its expiry; the page
 * offers a new link for either.
 */
export const redCarpetPhotos = onRequest(
  {
    region: 'us-central1',
    // Matched against the whole Origin header: the Masquerade's domain, its
    // Firebase hosts and preview channels, enjoysenoia.com/masquerade, and dev.
    cors: [
      /^https:\/\/(www\.)?thehalloweenmasquerade\.com$/,
      /^https:\/\/thehalloweenmasquerade(--[\w-]+)?\.(web\.app|firebaseapp\.com)$/,
      /^https:\/\/(www\.)?enjoysenoia\.com$/,
      /^http:\/\/localhost(:\d+)?$/,
    ],
    maxInstances: 10,
    memory: '512MiB',
  },
  async (req, res) => {
    if (req.method !== 'GET') {
      res.status(405).end();
      return;
    }
    const token = typeof req.query.t === 'string' ? req.query.t : '';
    if (!TOKEN_RE.test(token)) {
      res.status(404).json({ error: 'not-found' });
      return;
    }
    const link = await getFirestore().doc(`${LINKS}/${sha256(token)}`).get();
    if (!link.exists) {
      res.status(404).json({ error: 'not-found' });
      return;
    }
    const expiresAt = link.data().expiresAt.toDate();
    if (expiresAt.getTime() < Date.now()) {
      res.status(410).json({ error: 'expired' });
      return;
    }

    const bucket = getStorage().bucket();
    const n = req.query.n;
    if (n === undefined) {
      const [files] = await bucket.getFiles({ prefix: `${STORAGE_PREFIX}/thumb/` });
      const photos = files
        .map((f) => f.name.slice(f.name.lastIndexOf('/') + 1).replace(/\.jpg$/, ''))
        .filter((name) => PHOTO_RE.test(name))
        .sort((a, b) => Number(a) - Number(b));
      res.set('Cache-Control', 'private, no-store').json({ photos, expiresAt: expiresAt.toISOString() });
      return;
    }

    if (typeof n !== 'string' || !PHOTO_RE.test(n)) {
      res.status(404).json({ error: 'not-found' });
      return;
    }
    const full = req.query.size === 'full';
    const file = bucket.file(photoPath(n, full ? 'full' : 'thumb'));
    const [exists] = await file.exists();
    if (!exists) {
      res.status(404).json({ error: 'not-found' });
      return;
    }
    res.set('Content-Type', 'image/jpeg');
    // Private: a shared cache must never hand one guest's request to another.
    res.set('Cache-Control', 'private, max-age=3600');
    if (full) res.set('Content-Disposition', `attachment; filename="${downloadName(n)}"`);
    file
      .createReadStream()
      .on('error', (err) => {
        console.error(`redCarpetPhotos: reading ${file.name} failed`, err);
        if (!res.headersSent) res.status(500).end();
        else res.destroy(err);
      })
      .pipe(res);
  }
);

/**
 * The bidder a token belongs to, or an HttpsError. Shared by the two
 * token-carrying auction functions.
 */
async function auctionBidderForToken(db, token) {
  const invalid = () => new HttpsError('unauthenticated', 'Your bidding link is not valid. Ask for a new one.');
  if (!AUCTION_TOKEN_RE.test(token)) throw invalid();
  const link = await db.doc(`${AUCTION_LINKS}/${auctionSha256(token)}`).get();
  if (!link.exists) throw invalid();
  if (link.data().expiresAt.toMillis() < Date.now()) {
    throw new HttpsError('unauthenticated', 'Your bidding link has expired. Ask for a new one.');
  }
  const hash = link.data().emailHash;
  const bidder = await db.doc(`${BIDDERS}/${hash}`).get();
  if (!bidder.exists) throw invalid();
  return { hash, ...bidder.data() };
}

export const requestAuctionLink = onCall(
  {
    region: 'us-central1',
    enforceAppCheck: true,
    consumeAppCheckToken: true,
    secrets: [RESEND_API_KEY, TICKET_TAILOR_API_KEY],
    maxInstances: 5,
  },
  async (request) => {
    const body = request.data && typeof request.data === 'object' ? request.data : {};

    if (typeof body.website === 'string' && body.website.trim() !== '') return { ok: true };

    if (typeof body.elapsedMs !== 'number' || body.elapsedMs < MIN_FILL_MS) {
      throw new HttpsError('failed-precondition', 'Please take a moment and try again.');
    }

    const checked = validateAuctionLinkRequest(body);
    if (!checked.ok) {
      throw new HttpsError('invalid-argument', 'Please check the form and try again.', { fields: checked.errors });
    }
    const { name, email, phone } = checked.value;

    const db = getFirestore();
    const ip = request.rawRequest?.ip || 'unknown';
    const ipHash = createHash('sha256').update(ip).digest('hex');
    if (!(await takeRateLimitSlot(db, ipHash, 'auction_link_rate', AUCTION_LINK_RATE_LIMIT))) {
      throw new HttpsError('resource-exhausted', 'Too many requests from this connection. Please try again later.');
    }
    const hash = auctionEmailHash(email);

    // Live check against Ticket Tailor. A failure here is reported honestly:
    // telling a ticket holder "check your email" when nothing was sent is worse.
    // If its email filter turns out to be case-sensitive, the address as typed
    // gets a second try.
    const lookup = async (address) => {
      const res = await fetch(ordersUrl(address), {
        headers: { Accept: 'application/json', Authorization: ticketTailorAuth(TICKET_TAILOR_API_KEY.value()) },
        signal: AbortSignal.timeout(10000),
      });
      if (!res.ok) throw new Error(`Ticket Tailor answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
      return countTickets(await res.json(), email);
    };
    let tickets;
    try {
      tickets = await lookup(email);
      const typed = typeof body.email === 'string' ? body.email.trim() : '';
      if (tickets === 0 && typed && typed !== email) tickets = await lookup(typed);
    } catch (err) {
      console.error(`requestAuctionLink(${hash.slice(0, 8)}): ticket lookup FAILED`, err);
      throw new HttpsError('unavailable', "We couldn't check tickets just now. Please try again in a few minutes.");
    }

    // Quietly capped per address, so the form can't flood someone's inbox.
    // Taken only now, so retries during a Ticket Tailor outage don't use it up.
    if (!(await takeRateLimitSlot(db, hash, 'auction_email_rate', AUCTION_EMAIL_LIMIT))) return { ok: true };

    // From here the page is told { ok: true } either way; only the inbox
    // learns whether tickets were found.
    if (tickets === 0) {
      await sendBestEffort(`requestAuctionLink(${hash.slice(0, 8)}) no tickets`, buildNoTicketsEmail({ to: email }));
      return { ok: true };
    }

    await db.doc(`${BIDDERS}/${hash}`).set(
      { name, email, phone, ticketCount: tickets, verifiedAt: FieldValue.serverTimestamp(), ipHash },
      { merge: true }
    );
    const token = randomBytes(24).toString('hex');
    await db.doc(`${AUCTION_LINKS}/${auctionSha256(token)}`).create({
      emailHash: hash,
      createdAt: FieldValue.serverTimestamp(),
      expiresAt: Timestamp.fromMillis(Date.now() + AUCTION_LINK_TTL_MS),
    });
    await sendBestEffort(`requestAuctionLink(${hash.slice(0, 8)})`, buildAuctionLinkEmail({ to: email, name, token }));
    return { ok: true };
  }
);

/** Who a bidding link belongs to, and their best bid on each car. */
export const getAuctionBidder = onCall(
  { region: 'us-central1', enforceAppCheck: true, maxInstances: 10 },
  async (request) => {
    const token = typeof request.data?.token === 'string' ? request.data.token.trim() : '';
    const db = getFirestore();
    const bidder = await auctionBidderForToken(db, token);
    const [bids, lots] = await Promise.all([
      db.collection(BIDS).where('emailHash', '==', bidder.hash).where('status', '==', 'active').get(),
      db.collection(LOTS).get(),
    ]);
    const highIds = new Set(lots.docs.map((d) => d.data().highBidId).filter(Boolean));
    const mine = {};
    for (const d of bids.docs) {
      const { lotId, amount } = d.data();
      if (!mine[lotId] || amount > mine[lotId].amount) mine[lotId] = { amount, leading: highIds.has(d.id) };
    }
    return { name: bidder.name, email: bidder.email, bids: mine };
  }
);

export const placeAuctionBid = onCall(
  {
    region: 'us-central1',
    enforceAppCheck: true,
    secrets: [RESEND_API_KEY],
    maxInstances: 10,
  },
  async (request) => {
    const checked = validateBid(request.data);
    if (!checked.ok) throw new HttpsError('invalid-argument', checked.message);
    const { token, lotId, amount } = checked.value;

    const db = getFirestore();
    const bidder = await auctionBidderForToken(db, token);
    if (!(await takeRateLimitSlot(db, bidder.hash, 'auction_bid_rate', AUCTION_BID_LIMIT))) {
      throw new HttpsError('resource-exhausted', 'Too many bids in a short time. Please wait a little and try again.');
    }

    const lotRef = db.doc(`${LOTS}/${lotId}`);
    const bidRef = db.collection(BIDS).doc();
    const { lot, previous } = await db.runTransaction(async (tx) => {
      const snap = await tx.get(lotRef);
      // A missing lot reads as closed, so nothing is biddable until staff set it up.
      const l = snap.exists ? snap.data() : null;
      const closed = lotClosedReason(l, Date.now());
      if (closed) throw new HttpsError('failed-precondition', closed);
      const prevSnap = l.highBidId ? await tx.get(db.doc(`${BIDS}/${l.highBidId}`)) : null;
      const prev = prevSnap?.exists ? prevSnap.data() : null;
      if (prev && prev.emailHash === bidder.hash) {
        throw new HttpsError('failed-precondition', "You're already the high bidder on this car.");
      }
      const min = minimumBid(l);
      if (amount < min) {
        throw new HttpsError(
          'failed-precondition',
          `Someone got there first. The lowest bid now is $${min.toLocaleString('en-US')}.`,
          { minimum: min }
        );
      }
      tx.create(bidRef, {
        lotId,
        amount,
        emailHash: bidder.hash,
        name: bidder.name,
        email: bidder.email,
        phone: bidder.phone,
        status: 'active',
        createdAt: FieldValue.serverTimestamp(),
      });
      tx.update(lotRef, {
        highBid: amount,
        highBidId: bidRef.id,
        bidCount: FieldValue.increment(1),
        lastBidAt: FieldValue.serverTimestamp(),
      });
      return { lot: l, previous: prev };
    });

    // Best effort: a failed email never undoes a bid that is committed.
    const closesAt = lot.closesAt.toDate();
    const mails = [
      sendBestEffort(
        `placeAuctionBid(${bidRef.id})`,
        buildBidConfirmationEmail({ to: bidder.email, name: bidder.name, lotTitle: lot.title, amount, closesAt })
      ),
    ];
    if (previous) {
      mails.push(
        sendBestEffort(
          `placeAuctionBid(${bidRef.id}) outbid`,
          buildOutbidEmail({
            to: previous.email,
            name: previous.name,
            lotTitle: lot.title,
            newHigh: amount,
            nextMinimum: amount + lot.increment,
            closesAt,
          })
        )
      );
    }
    await Promise.all(mails);
    return { ok: true, amount };
  }
);

/**
 * Emails the results of every car whose bidding has closed: the winner (we'll
 * be in touch within two days about payment), each bidder who won nothing in
 * this run (once, listing their cars), and a summary to info@.
 *
 * Exactly once per car: a run first CLAIMS each closed car by creating
 * auction_close_notices/{lotId}, which fails if it exists, so overlapping or
 * retried runs never double-send. Cars closed more than NOTICE_STALE_MS ago
 * when first seen are recorded without emailing anyone.
 */
export const notifyAuctionResults = onSchedule(
  {
    schedule: 'every 10 minutes',
    timeZone: 'America/New_York',
    region: 'us-central1',
    secrets: [RESEND_API_KEY],
    retryCount: 0,
    maxInstances: 1,
  },
  async () => {
    const db = getFirestore();
    const now = Date.now();
    const lots = (await db.collection(LOTS).get()).docs
      .map((d) => ({ id: d.id, ...d.data() }))
      .filter((l) => typeof l.closesAt?.toMillis === 'function' && l.closesAt.toMillis() <= now);
    if (!lots.length) return;

    const claimed = [];
    for (const lot of lots) {
      const stale = now - lot.closesAt.toMillis() > NOTICE_STALE_MS;
      try {
        await db.doc(`${NOTICES}/${lot.id}`).create({
          status: stale ? 'skipped-stale' : 'sending',
          lotTitle: lot.title,
          claimedAt: FieldValue.serverTimestamp(),
        });
        if (!stale) claimed.push(lot);
      } catch (err) {
        // 6 = ALREADY_EXISTS: this car's results already went out (or are going).
        if (err?.code !== 6) console.error(`notifyAuctionResults: could not claim ${lot.id}`, err);
      }
    }
    if (!claimed.length) return;

    const bids = (await db.collection(BIDS).where('lotId', 'in', claimed.map((l) => l.id)).get()).docs.map((d) => ({
      id: d.id,
      ...d.data(),
    }));
    const plan = planCloseNotices(claimed, bids);

    await Promise.all([
      ...plan.winners.map(({ lot, bid }) =>
        sendBestEffort(
          `notifyAuctionResults(${lot.id}) winner`,
          buildWinnerEmail({ to: bid.email, name: bid.name, lotTitle: lot.title, amount: bid.amount })
        )
      ),
      ...plan.losers.map((p) =>
        sendBestEffort('notifyAuctionResults did-not-win', buildDidNotWinEmail({ to: p.email, name: p.name, lots: p.lots }))
      ),
      sendBestEffort(
        'notifyAuctionResults staff',
        buildStaffResultsEmail({ winners: plan.winners, noBids: plan.noBids, losersNotified: plan.losers.length })
      ),
    ]);

    await Promise.all(
      claimed.map((lot) => {
        const win = plan.winners.find((w) => w.lot.id === lot.id);
        return db.doc(`${NOTICES}/${lot.id}`).update({
          status: 'sent',
          sentAt: FieldValue.serverTimestamp(),
          winnerBidId: win ? win.bid.id : null,
          winnerName: win ? win.bid.name : null,
          winningBid: win ? win.bid.amount : null,
          losersNotified: plan.losers.filter((p) => p.lots.some((l) => l.title === lot.title)).length,
        });
      })
    );
    console.log(`notifyAuctionResults: sent results for ${claimed.map((l) => l.id).join(', ')}`);
  }
);

const BRICK_RATE_LIMIT = 10;

export const submitBrickOrder = onCall(
  {
    region: 'us-central1',
    enforceAppCheck: true,
    consumeAppCheckToken: true,
    secrets: [RESEND_API_KEY],
    maxInstances: 5,
  },
  async (request) => {
    const body = request.data && typeof request.data === 'object' ? request.data : {};

    if (typeof body.website === 'string' && body.website.trim() !== '') return { ok: true, orderNumber: null };

    if (typeof body.elapsedMs !== 'number' || body.elapsedMs < MIN_FILL_MS) {
      throw new HttpsError('failed-precondition', 'Please take a moment and try placing your order again.');
    }

    const checked = validateBrickOrder(body);
    if (!checked.ok) {
      throw new HttpsError('invalid-argument', 'Please check the form and try again.', { fields: checked.errors });
    }

    const db = getFirestore();
    const ip = request.rawRequest?.ip || 'unknown';
    const ipHash = createHash('sha256').update(ip).digest('hex');
    if (!(await takeRateLimitSlot(db, ipHash, 'brick_order_rate', BRICK_RATE_LIMIT))) {
      throw new HttpsError('resource-exhausted', 'Too many orders from this connection. Please try again later.');
    }

    // The order number is the document id, so create() refuses a collision
    // and we draw again rather than overwrite someone's order. The page's
    // order key is recorded in the same transaction: pressing Place order
    // again after a lost response returns the order already placed.
    const submittedAt = new Date();
    const keyRef = checked.orderKey ? db.collection(BRICK_ORDER_KEYS).doc(checked.orderKey) : null;
    let order;
    let ref;
    let repeat = null;
    for (let attempt = 0; ; attempt++) {
      order = { ...checked.value, orderNumber: brickOrderNumber(randomBytes(5)) };
      ref = db.collection(BRICK_ORDERS).doc(order.orderNumber);
      try {
        repeat = await db.runTransaction(async (tx) => {
          if (keyRef) {
            const keySnap = await tx.get(keyRef);
            if (keySnap.exists) return keySnap.data();
            tx.create(keyRef, { orderNumber: order.orderNumber, total: order.total, createdAt: Timestamp.fromDate(submittedAt) });
          }
          tx.create(ref, {
            ...order,
            status: 'new',
            staffNote: '',
            createdAt: Timestamp.fromDate(submittedAt),
            ipHash,
            emailStatus: 'pending',
          });
          return null;
        });
        break;
      } catch (err) {
        // 6 = ALREADY_EXISTS: the order number was taken; draw another.
        if (err?.code !== 6 || attempt >= 4) throw err;
      }
    }
    if (repeat) {
      const prior = await db.collection(BRICK_ORDERS).doc(repeat.orderNumber).get();
      return {
        ok: true,
        orderNumber: repeat.orderNumber,
        total: repeat.total,
        emailed: prior.exists && ['sent', 'staff_failed'].includes(prior.data().emailStatus),
      };
    }

    // The order is saved; a failed email must not tell the buyer it wasn't.
    // The page shows the order number and payment steps either way, and says
    // so only if the BUYER's copy failed; a failed staff notice is logged and
    // recorded for the Bricks tab.
    const send = async (label, mail) => {
      try {
        const { error } = await new Resend(RESEND_API_KEY.value()).emails.send({
          from: mail.from,
          to: mail.to,
          replyTo: mail.replyTo,
          subject: mail.subject,
          html: mail.html,
        });
        if (error) throw new Error(error.message || 'Resend rejected the message');
        return true;
      } catch (err) {
        console.error(`submitBrickOrder(${ref.id}): ${label} email NOT sent`, err);
        return false;
      }
    };
    const [buyerOk, staffOk] = await Promise.all([
      send('buyer', buildBrickConfirmationEmail(order)),
      send('staff', buildBrickStaffEmail(order, submittedAt)),
    ]);
    const emailStatus = buyerOk ? (staffOk ? 'sent' : 'staff_failed') : staffOk ? 'buyer_failed' : 'failed';
    await ref.update({ emailStatus }).catch(() => {});

    return { ok: true, orderNumber: order.orderNumber, total: order.total, emailed: buyerOk };
  }
);

const BAND_RATE_LIMIT = 5;

export const submitBandApplication = onCall(
  {
    region: 'us-central1',
    enforceAppCheck: true,
    consumeAppCheckToken: true,
    secrets: [RESEND_API_KEY],
    maxInstances: 5,
  },
  async (request) => {
    const body = request.data && typeof request.data === 'object' ? request.data : {};

    if (typeof body.website === 'string' && body.website.trim() !== '') return { ok: true };

    if (typeof body.elapsedMs !== 'number' || body.elapsedMs < MIN_FILL_MS) {
      throw new HttpsError('failed-precondition', 'Please take a moment and try sending again.');
    }

    const checked = validateBandApplication(body);
    if (!checked.ok) {
      throw new HttpsError('invalid-argument', 'Please check the form and try again.', { fields: checked.errors });
    }

    const db = getFirestore();
    const ip = request.rawRequest?.ip || 'unknown';
    const ipHash = createHash('sha256').update(ip).digest('hex');
    if (!(await takeRateLimitSlot(db, ipHash, 'band_application_rate', BAND_RATE_LIMIT))) {
      throw new HttpsError('resource-exhausted', 'Too many applications from this connection. Please try again later.');
    }

    // Saved before any email, so a failed send never loses an application.
    const submittedAt = new Date();
    const app = checked.value;
    const ref = await db.collection(BAND_APPLICATIONS).add({
      ...app,
      status: 'new',
      staffNote: '',
      createdAt: Timestamp.fromDate(submittedAt),
      ipHash,
      emailStatus: 'pending',
    });

    const send = async (label, mail) => {
      try {
        const { error } = await new Resend(RESEND_API_KEY.value()).emails.send({
          from: mail.from,
          to: mail.to,
          replyTo: mail.replyTo,
          subject: mail.subject,
          html: mail.html,
        });
        if (error) throw new Error(error.message || 'Resend rejected the message');
        return true;
      } catch (err) {
        console.error(`submitBandApplication(${ref.id}): ${label} email NOT sent`, err);
        return false;
      }
    };
    const [applicantOk, staffOk] = await Promise.all([
      send('applicant', buildBandConfirmationEmail(app)),
      send('staff', buildBandStaffEmail(app, submittedAt)),
    ]);
    const emailStatus = applicantOk ? (staffOk ? 'sent' : 'staff_failed') : staffOk ? 'applicant_failed' : 'failed';
    await ref.update({ emailStatus }).catch(() => {});

    return { ok: true, emailed: applicantOk };
  }
);
