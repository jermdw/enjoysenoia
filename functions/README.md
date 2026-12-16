# Cloud Functions

Four functions: `submitContactMessage` (the `/contact` page),
`submitSponsorLogo` (the `/sponsor-logo` page; see *Sponsor logo uploads* below)
and `submitVolunteerSignup` / `cancelVolunteerSignup` (the `/volunteer/:eventSlug`
shift board; see *Volunteer sign-ups* below).
It is **not** deployed on merge (`deploy.yml` only deploys Hosting). Deploy it
by hand, or with the **Deploy backend** workflow (see *Deploying from GitHub
Actions* at the end).

## One-time setup

1. **Sending domain.** `info.enjoysenoia.com` is added and verified in Resend.
   The sender is `Enjoy Senoia <website@info.enjoysenoia.com>`; change
   `SENDER_DOMAIN` in `contactEmail.js` to use another verified domain. It is a
   subdomain so its records do not touch the apex SPF/MX that mail already
   relies on.
2. **API key.** In Resend, *API Keys → Create API Key*, permission *Sending
   access*, domain `info.enjoysenoia.com`. Then store it as a secret. The CLI
   prompts for the value, so it never lands in your shell history or this repo:
   `firebase functions:secrets:set RESEND_API_KEY --project enjoysenoia`
3. **Let the function verify App Check tokens.** The function runs as the
   default compute service account, which cannot verify App Check tokens until
   it is granted the verifier role. Without it every submission fails with a
   401 before any of the function's code runs (the log says
   `Permission 'firebaseappcheck.appCheckTokens.verify' denied`). One time:

   ```bash
   gcloud projects add-iam-policy-binding enjoysenoia \
     --member="serviceAccount:719218412135-compute@developer.gserviceaccount.com" \
     --role="roles/firebaseappcheck.tokenVerifier"
   ```

   The account is `<project number>-compute@developer.gserviceaccount.com`;
   confirm it with `gcloud functions describe submitContactMessage --gen2
   --region us-central1 --project enjoysenoia --format='value(serviceConfig.serviceAccountEmail)'`.
4. **Deploy.**
   `npm --prefix functions install && firebase deploy --only functions --project enjoysenoia`
   (always pass `--project`; the CLI default resolves to another project).
   The deploying account needs Cloud Functions Admin, Cloud Build and Secret
   Manager access; the project owner has these.
5. **App Check.** The function enforces App Check, so the site must be built
   with `VITE_RECAPTCHA_SITE_KEY` (it already is in CI). Local development needs
   the App Check debug token registered, as for Firestore.

   **PR preview channels cannot send.** The reCAPTCHA key's allowed domains
   cover `enjoysenoia.com` and `enjoysenoia.web.app` (and their subdomains), but
   a preview host such as `enjoysenoia--pr49-xyz.web.app` is a sibling of those,
   not a subdomain, so the browser fails with `appCheck/recaptcha-error` before
   any request is made. The page loads and validates on a preview; test sending
   on `www.enjoysenoia.com/contact` after merge. Adding `web.app` itself would
   let any Firebase site mint tokens for this key, so don't.

## Recipient

`RECIPIENT` in `contactEmail.js` (currently `info@enjoysenoia.com`).

## Reading what was sent

Every message is stored in Firestore `contact_messages` before the email is
attempted, with `emailStatus` of `sent` or `failed`. Only the Firebase console
and the Admin SDK can read it; no client rules exist for it.

## Tests

`cd functions && npm test`

## Sponsor logo uploads

`/sponsor-logo` is where event sponsors send their logo. The link goes in the
Ticket Tailor confirmation email. The page calls `submitSponsorLogo`, which has
the same protections as the contact form (App Check token consumed, honeypot,
fill time, 10 uploads per IP per hour), checks the file (png, jpg, webp, svg,
pdf, eps or ai; 7 MB; the first bytes must match the extension), files it in a
Google Drive folder as `Sponsor - Event - date.ext`, writes a record to
Firestore `sponsor_logos` (no client rules; console and Admin SDK only) and
emails info@enjoysenoia.com through Resend. A failed email does not fail the
upload. If Drive fails the sponsor is told to email the logo instead, and the
record is left with `driveStatus: 'failed'`.

The function uploads to Drive as a regular Google account, not a service
account: service accounts have no storage quota, so they cannot own files in a
normal folder, and the DDA has no Workspace shared drive. The OAuth scope is
`drive.file`, so the token can only reach the folder this app creates.

One-time setup (pick the Google account that will own the logos; it shares the
folder with Melissa and anyone else, and should be a stable account, not one
somebody might close):

1. **Enable the Drive API:**
   `gcloud services enable drive.googleapis.com --project enjoysenoia`
2. **OAuth consent screen.** Google Cloud console > APIs & Services > OAuth
   consent screen (Google Auth platform). User type *External*, app name
   "Enjoy Senoia logo upload", add `https://www.googleapis.com/auth/drive.file`
   as the only scope, then **publish the app to production**. In *Testing* mode
   Google expires the refresh token after 7 days. `drive.file` is not a
   sensitive scope, so publishing needs no Google review.
3. **OAuth client.** Credentials > Create credentials > OAuth client ID >
   *Desktop app*. Note the client ID and secret.
4. **Authorise once.** `npm --prefix functions install`, then
   `cd functions && node driveSetup.mjs <client ID> <client secret>`. Open the
   URL it prints and sign in as the owning account. It creates a "Sponsor
   Logos" folder in that account's Drive and prints the refresh token and the
   folder ID. (An "unverified app" warning on the sign-in page is expected for a
   private app: *Advanced > Go to ... (unsafe)*.)
5. **Share the folder** with Melissa and whoever else needs the logos.
6. **Store the secrets** the script printed (the CLI prompts for each value):
   `firebase functions:secrets:set DRIVE_CLIENT_ID --project enjoysenoia`, and
   the same for `DRIVE_CLIENT_SECRET`, `DRIVE_REFRESH_TOKEN` and the folder ID,
   `DRIVE_SPONSOR_FOLDER_ID`. The folder ID is a secret rather than a deploy
   parameter so no deploy ever asks for it (or can blank it).
7. **Deploy.** `firebase deploy --only functions --project enjoysenoia`. It asks
   for nothing; every value is already in Secret Manager.
   Functions are not deployed by CI, so merging the site change alone leaves the
   page showing "we could not save your logo" until this is done.
8. **Ticket Tailor.** In each event's confirmation email add something like:
   *"Sponsoring with us for the first time, or has your logo changed? Please
   send it here: https://www.enjoysenoia.com/sponsor-logo?event=Senoia+Porchfest"*.
   `?event=` is optional and prefills the event field.

If uploads start failing with `invalid_grant` in the function logs, the token
was revoked or went unused for about six months: re-run step 4 and update
`DRIVE_REFRESH_TOKEN`.

## Volunteer sign-ups

`/volunteer/:eventSlug` is a shift board, ported from the Senoia Car Show's
volunteer system. Volunteers have no account, so the page calls
`submitVolunteerSignup`, which has the same protections as the contact form
(App Check token consumed, honeypot, fill time, 10 sign-ups per IP per hour),
then takes a spot inside a Firestore transaction that re-checks capacity and the
event's `signupOpen` switch. It writes `volunteer_signups` (name, email, phone,
note, a random `cancelToken`), emails the volunteer a confirmation with a cancel
link, and emails info@enjoysenoia.com. Emails are best-effort: a failed send
never undoes a sign-up. `cancelVolunteerSignup` (the `/volunteer-cancel?token=`
page) releases the spot, floored at zero.

Data: `volunteer_events/{eventSlug}` (`name`, `intro`, `signupOpen`),
`volunteer_events/{eventSlug}/shifts/{id}` (`role`, `time`, `note`, `spotsTotal`,
`spotsFilled`, `sortOrder`; public read, counts only) and `volunteer_signups`
(admin read only; no client creates). Staff manage all of it in the admin portal's
**Volunteers** tab. An event gets a board when staff tick "Link volunteer
sign-up" on it in the Events tab (`volunteer_enabled` on the event's Firestore
patch; `volunteer_url` in `data/event_overrides.json` is the built-in default).

**Sign-ups stay closed until staff open them**: a missing event document, or
`signupOpen: false`, makes the function refuse. Rules and functions are not
deployed by CI; deploy both with `--project enjoysenoia` before the page goes
live: `firebase deploy --only firestore:rules,functions --project enjoysenoia`.

## Masquerade Red Carpet downloads

`/red-carpet` on thehalloweenmasquerade.com lets ticket holders download a
print-ready copy of their Red Carpet photo. The photographer did not want her
shoot public, so it is gated by an emailed magic link (details in
`redCarpet.js`):

- `requestRedCarpetLink` (callable; contact-form protections, plus 3 links per
  address per hour) looks the address up in `masquerade_photo_guests` and, if it
  is there, stores `red_carpet_links/{sha256(token)}` (expires in 14 days) and
  emails the link. It answers `{ ok: true }` either way, so the form can't be
  used to learn who bought tickets.
- `redCarpetPhotos` (HTTP, because `<img>` tags load from it) checks the token on
  every request and streams from `private/masquerade-2026/red-carpet/{thumb,full}/<n>.jpg`.
  `storage.rules` keeps `private/` closed to every browser, admins included.

Guests pick their own photos from the whole set; nothing ties a photo to a
buyer. Only hashes are stored. Neither collection has a rules block.

**Going live, in this order** (merging deploys only the page):

1. Rules: `gh workflow run deploy-backend.yml --ref main -f only=rules`. The
   upload script refuses to run until `private/` is closed.
2. Photos: `scripts/upload_red_carpet_photos.sh ~/Downloads/halloween_masquerade_photos`
   (needs gcloud with write access and ImageMagick; about 1.6 GB).
3. Guest list: export the Masquerade orders (or issued tickets) from Ticket
   Tailor as CSV, then `python3 scripts/import_red_carpet_guests.py orders.csv --project enjoysenoia`.
   Re-run with a newer export for door sales; existing guests are kept.
4. Functions: `gh workflow run deploy-backend.yml --ref main -f only=functions`.

## Tour of Homes BMW silent auction

`/auction` on christmas.enjoysenoia.com (also `/christmas/auction` on the main
site). BMW of South Atlanta lends three cars for a chauffeured Candlelight Tour
of Homes; each car is its own silent auction, open to Tour of Homes ticket
holders only. Details in `auction.js`.

- `requestAuctionLink` (callable; contact-form protections, plus 3 per address
  per hour) asks Ticket Tailor live for completed Tour of Homes orders
  (`ev_9295292`) bought with that email. With tickets: writes
  `auction_bidders/{sha256(email)}` (name, email, phone, ticket count), stores
  `auction_links/{sha256(token)}` (45 days) and emails the bidding link.
  Without: emails that address a "we couldn't find your tickets" note. The page
  hears `{ ok: true }` either way. If Ticket Tailor errors, the bidder is told
  to try again and the log says why.
- `getAuctionBidder` (callable, token) returns the bidder's name and their best
  bid on each car, and whether it's leading.
- `placeAuctionBid` (callable, token; 30 bids per bidder per hour) takes the bid
  in a transaction on `auction_lots/{lotId}` that re-checks the `open` switch,
  `closesAt`, and the minimum (opening bid, then high bid + increment), and
  refuses a bid against yourself. Emails a confirmation, and an outbid notice to
  the previous high bidder.

`auction_lots` is public (no personal data); `auction_bids` and
`auction_bidders` are admin-read only, and `auction_links` has no rules block.
Staff run it from the admin portal's **Auction** tab: set up the three cars,
edit them, open bidding, void a bid, and export the winners. Payment is taken
by staff after close; nothing is charged here.

**Ticket Tailor key.** Box office > Manage > API. The key needs personal data
(the `customer_data` role): "hide personal data in responses" must be **off**,
or the buyer-email filter matches nothing and nobody gets a link. It is used
only for the one orders lookup, and nothing Ticket Tailor returns is stored
except the ticket count.

**Going live, in this order.** The backend goes first, by hand from the PR
branch, so the page never runs without it. Once this code is on `main`, every
functions deploy (including unrelated ones) needs `TICKET_TAILOR_API_KEY` to
exist. Until cars exist, the page says bidding opens soon and hides the form.

1. Secret: `firebase functions:secrets:set TICKET_TAILOR_API_KEY --project enjoysenoia`
   (from 1Password: `op read "op://…" | firebase functions:secrets:set TICKET_TAILOR_API_KEY --project enjoysenoia --data-file -`).
2. Check the event ID with the key (prints only the event name):
   `curl -s -u "$(op read 'op://…'):" https://api.tickettailor.com/v1/events/ev_9295292 | python3 -c 'import json,sys; print(json.load(sys.stdin).get("name"))'`.
   If that isn't the Tour of Homes, fix `TICKET_EVENT_ID` in `auction.js` first.
   **Don't skip this:** with a wrong ID, or a key that hides personal data,
   every real ticket holder is emailed "we couldn't find your tickets".
3. Rules and the three functions, from an owner's machine (a new
   `defineSecret` has to be bound to the runtime account once, see below):
   `firebase deploy --only firestore:rules,functions:requestAuctionLink,functions:getAuctionBidder,functions:placeAuctionBid --project enjoysenoia`.
   Later deploys can use the workflow.
4. Merge the PR (Hosting: the page, the Christmas promo, the listing link).
5. Admin portal > Auction > **Set up the three cars**, fill in each car's model
   (and a photo URL if BMW sends one), and save, still closed.
6. Smoke test: open one car, ask for a link with your own ticket email (type it
   with a capital letter once, to check the lookup ignores case), bid, check the
   confirmation, then void the bid in the Auction tab and check the high bid
   falls back. Then open all three.

**At close.** `notifyAuctionResults` runs every 10 minutes. For each car past
its `closesAt` it first creates `auction_close_notices/{lotId}` (which fails if
it exists, so results go out once per car), then emails:

- the winner: congratulations, and that we'll be in touch **within two days**
  about payment and the evening;
- every other bidder on the cars that closed, once, unless they won one;
- info@enjoysenoia.com: each car, its winning bid and the winner's contact.

A car that closed more than 3 days before the function first sees it is
recorded as `skipped-stale` and nobody is emailed. Voided bids never win. The
Auction tab shows when each car's results went out. Payment is still arranged
by staff: Winners CSV in the Auction tab has the same list.

Deploying it the first time enables Cloud Scheduler, so do it from an owner's
machine: `firebase deploy --only functions:notifyAuctionResults --project enjoysenoia`.
**To test it, don't close a real car early:** that emails real bidders.

## Band and musician applications

`/band-application` (`src/pages/BandApplicationPage.jsx`, `bandApplication.js`).
`submitBandApplication` stores each application in `band_applications` before
emailing, then sends the act a copy and the Welcome Center
(`BAND_RECIPIENT`, welcome@enjoysenoia.com) a notice. Staff review and export
them from the admin **Bands** tab. It uses only `RESEND_API_KEY`, so go-live is:

1. Merge the PR. The page and the admin tab go live; until step 2 the form
   shows an error when sent, and the Bands tab can't load.
2. Run **Deploy backend** on main with `only=all` (Deploy backend only deploys
   what is on main), or deploy rules and functions by hand from a checkout.
3. Send a test application and check both emails arrive.

The event list is `EVENTS` in `bandApplication.js` and
`src/services/bandApplicationService.js`; change both together.

## Deploying from GitHub Actions

`.github/workflows/deploy-backend.yml` deploys rules, indexes or functions from
`main` when started by hand, so nobody needs a Google credential on their own
machine or in a Claude Code cloud session:

```bash
gh workflow run deploy-backend.yml --ref main -f only=rules   # or indexes, functions, all
```

It runs `firebase deploy --non-interactive` without `--force`, so a deploy that
would delete a function or an index fails instead of deleting it. Do those by
hand.

One-time setup (project owner):

1. **A deploy-only service account**, separate from the Hosting one behind
   `FIREBASE_SERVICE_ACCOUNT`:

   ```bash
   gcloud iam service-accounts create backend-deploy --project enjoysenoia \
     --display-name "GitHub Actions: rules and functions deploy"
   SA=backend-deploy@enjoysenoia.iam.gserviceaccount.com
   for role in roles/firebase.viewer roles/firebaserules.admin roles/datastore.indexAdmin \
       roles/cloudfunctions.admin roles/secretmanager.viewer roles/artifactregistry.reader \
       roles/firebaseextensions.viewer roles/serviceusage.serviceUsageConsumer; do
     gcloud projects add-iam-policy-binding enjoysenoia \
       --member="serviceAccount:$SA" --role="$role" --condition=None
   done
   # Functions run as the default compute account; deploying them means acting as it.
   gcloud iam service-accounts add-iam-policy-binding \
     719218412135-compute@developer.gserviceaccount.com --project enjoysenoia \
     --member="serviceAccount:$SA" --role=roles/iam.serviceAccountUser
   ```

   That role list is a starting point, not a verified minimum. If a run fails on
   a permission, the log names it; grant that one role. It assumes the secrets
   are already bound to the runtime account and the Artifact Registry cleanup
   policy is already set (both happen on the first deploy from an owner's
   machine). A new `defineSecret` needs one owner deploy first, or
   `roles/secretmanager.admin` here.
2. **The `backend` environment** (Settings > Environments > New environment).
   Under *Deployment branches and tags* choose *Selected branches* and add
   `main`. **This is required, not optional:** a run started on another branch
   uses that branch's copy of the workflow, so the `if:` in the file can't stop
   it; only this rule keeps the key away from unmerged code. To make every run
   wait for a yes, also add yourself as a required reviewer. Then add the key
   (the only value the workflow needs; the folder ID lives in Secret Manager).
   `gh` reads the key from the file, so it never reaches your shell history:

   ```bash
   gcloud iam service-accounts keys create key.json --iam-account "$SA"
   gh secret set FIREBASE_BACKEND_SERVICE_ACCOUNT --env backend < key.json && rm key.json
   ```
