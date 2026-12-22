# enjoysenoia

The Senoia, GA downtown site (Downtown Development Authority) plus three event micro-sites,
all built from this one React + Vite SPA and served from Firebase Hosting. Staff manage
content through an admin portal at `/admin`. Merging to `main` deploys to production.

## Commands

```bash
npm run dev           # vite on :3000
npm run lint          # oxlint
npm run build         # sitemap, vite build, then the micro-site HTML copies
npm run test:sitemap  # node --test, no dependencies
npm run test:rules    # Firestore + Storage rules against the emulators; needs Java 21+
```

CI (`.github/workflows/ci.yml`) runs `verify` (lint, sitemap test, offline build) and
`rules` on every PR; both are required checks on `main`. `deploy.yml` builds and deploys:
PRs get a preview channel on each site, `main` goes live, and a daily 09:17 UTC run
rebuilds so the generated sitemap picks up staff edits.

## One build, four sites

| Hosting target | Site | Serves |
|---|---|---|
| `main` | `enjoysenoia` (www.enjoysenoia.com) | `dist/` |
| `masquerade` | `thehalloweenmasquerade` | `dist-masquerade/` |
| `halloween` | `senoiahalloween` | `dist-halloween/` |
| `christmas` | `senoiachristmas` (christmas.enjoysenoia.com) | `dist-christmas/` |

- The SPA picks the micro-site from `window.location.hostname` in `src/App.jsx`
  (`MASQUERADE_HOST`, `HALLOWEEN_HOST`, `CHRISTMAS_HOST`). Changing a domain means
  changing that regex too.
- New event micro-sites go on a subdomain of enjoysenoia.com (like
  christmas.enjoysenoia.com), not a new registered domain. Each still needs its own
  Hosting site, because the static head below is per site.
- The micro-site targets serve copies of `dist/` whose `index.html` has a static head
  (title, Open Graph) written by `scripts/build-microsite-html.mjs`, so link unfurlers
  that don't run JS see the right title.
- `.firebaserc` is gitignored; deploy.yml writes the target-to-site mapping at run time.

## Firebase project

- Always pass `--project enjoysenoia` to the Firebase CLI. The default alias on this
  machine resolves to `sahs-archives`, which is a different project.
- The Firebase MCP's active project is also `sahs-archives`. Don't use its Auth or
  Firestore tools for this repo; use the CLI or REST with
  `x-goog-user-project: enjoysenoia`.
- Web config is `VITE_FIREBASE_*` (see `.env.example`). It is public by design; the rules
  are what protect data. CI sets them as repo *variables*, not secrets.
- Deploys need the `FIREBASE_SERVICE_ACCOUNT` secret, which Dependabot and fork PRs
  don't get, so they build but don't preview.

## Claude Code cloud sessions

`.claude/settings.json` runs `scripts/cloud-session-start.sh` at session start. It
returns at once unless `CLAUDE_CODE_REMOTE=true`. In a cloud VM it runs `npm ci`,
writes `.firebaserc` and fetches the firebase-tools version `test:rules` pins.

- The cloud environment's variables hold only the public `VITE_*` values from
  `.env.example`. Anyone using the environment can read them, so no keys go there.
- A cloud session deploys through GitHub and never holds a Google credential:
  open a PR for previews, merge for live. For the backend, start the **Deploy
  backend** workflow: `gh workflow run deploy-backend.yml --ref main -f only=<rules|indexes|functions|all>`.
  If the cloud GitHub proxy refuses that (403), start it from the Actions tab.

## Content model

- Events and businesses are generated from the Webflow CMS by
  `scripts/webflow_transform.py` into `data/site/*.json`. Regenerate; don't hand-edit.
  Typo fixes to Webflow text go in `BUSINESS_TEXT_FIXES` in that script, and wrong whole
  fields (a mistyped website, a missing address) in `BUSINESS_FIELD_FIXES`.
- Staff edits live in Firestore `events/{slug}` and `businesses/{slug}` and are merged
  over the built-in data at runtime (`src/services/dataService.js`): matching slug is a
  patch, `hidden: true` removes, an unmatched slug adds. The site must render with no
  Firestore at all.
- News is different: Firestore is the source of truth (`news`, with a
  `status`/`publishedAt` index). `data/site/news.json` is only seed input.
- Rich text from Firestore is rendered through `RichText` and DOMPurify. Keep it that way.
- Images that migrated off Webflow are plain `<img>` URLs to Storage `?alt=media`
  (`src/utils/webflowAsset.js`).
- `scripts/generate-sitemap.mjs` reads public Firestore at build time and falls back to
  built-in data; `SITEMAP_OFFLINE=1` skips Firestore. Redirects on the `main` target are
  excluded from the sitemap.

## Home page, map and search

- The home page opens with the downtown video band (`src/components/home/HeroVideo.jsx`,
  restored 2026-12-14 at Jeremy's request), then events (`src/components/home/Hero.jsx`:
  next listed event plus a "Coming up" list), search and shortcuts, key places, and the
  bricks band. Brand colours are sampled from the DDA seal (`public/dda-seal.png`) and
  live in `src/styles/index.css` as `senoia-*` tokens.
- `src/config/site.js` holds the Welcome Center facts, the key places list and `SHOP_URL`.
  Every "Shop Senoia" link stays hidden until `SHOP_URL` is set to the live store.
- `/map` and the home page map read pins from `data/place_coords.json`, keyed by directory
  slug. `python3 scripts/geocode_places.py` fills in new listings; hand-corrected entries
  survive. A listing with no entry is left off the map, never guessed.
- The map background is OpenFreeMap's Positron style drawn by MapLibre
  (`src/components/common/DowntownMap.jsx`): streets and buildings only. Don't go back to
  the standard OpenStreetMap tiles, whose business labels and icons are out of date.
- Seasonal map areas (the Christkindl Market's striped zone) are `MAP_ZONES` in
  `src/config/site.js`, each drawn only between its `from` and `until` dates.
- A recurring event with a past date is treated as off season and left out of "Coming up"
  (Alive After Five and the Farmers' Market stop for the winter) unless its slug is in
  `YEAR_ROUND_EVENTS`, which is empty for now.
  Staff bring it back by giving it its next date in /admin.
- Every route page but the home page is `lazy()` in `src/App.jsx`, so a new page should
  be too. Keep big data off the home page's path; the main chunk was 949 kB before this.
- `/map?place=<directory slug>` opens the map with that listing picked (business pages
  link to it). Event pages build "Add to calendar" (.ics and Google) in the browser from
  `start`/`end` (`src/utils/calendar.js`); a `date_time` with no clock time is all-day.
- `/search` matches events, businesses, news and a fixed page list in the browser
  (`src/pages/SearchPage.jsx`). A new page needs a line in its `PAGES` list to be found.

## Volunteer shift boards

`/volunteer/:eventSlug` (ported from the senoia-car-show repo). Shifts and the
`signupOpen` switch live in Firestore `volunteer_events`; sign-ups are written only
by the `submitVolunteerSignup` / `cancelVolunteerSignup` functions, never the
browser. Staff link an event from its listing (Events tab, "Link volunteer sign-up" =
`volunteer_enabled` on its Firestore patch; `volunteer_url` in
`data/event_overrides.json` is the built-in default) and run it from the
**Volunteers** tab. Rules and functions are not deployed on merge; deploy them by
hand or with the **Deploy backend** workflow (see `functions/README.md`).

## Masquerade Red Carpet downloads

`/red-carpet` on the Masquerade site gives ticket holders an emailed magic link
to the photographer's Red Carpet set (`functions/redCarpet.js`). The print files
live under `private/` in Storage, which `storage.rules` closes to every browser;
only the `redCarpetPhotos` function reads them. Keep anything else that must not
be public under `private/` too: the catch-all rule makes the rest of the bucket
world-readable. Go-live order is in `functions/README.md`.

## Tour of Homes BMW silent auction

`/auction` on the Christmas site (`src/christmas/AuctionPage.jsx`, `functions/auction.js`):
three BMW of South Atlanta cars, each its own auction, ticket holders only. Ticket
ownership is checked live against Ticket Tailor (`TICKET_TAILOR_API_KEY` secret; the key
must include personal data), then the bidder gets an emailed link. Bids are taken only by
the `placeAuctionBid` function in a transaction; staff run it from the **Auction** tab.
`notifyAuctionResults` (every 10 minutes) emails winners, other bidders and info@ once
per car after close; moving a car's `closesAt` into the past emails real people.
Go-live order is in `functions/README.md`.

## Veterans Memorial brick orders

`/veterans-memorial-bricks` (`src/pages/BrickOrderPage.jsx`, `functions/brickOrder.js`):
online orders for engraved bricks (Standard $250, 3x20; Large $500, 6x20 plus optional
symbol). `submitBrickOrder` prices the order on the server, stores it in `brick_orders`
under its order number (BRK-XXXXX) and emails the buyer and info@. Money never touches the
site: buyers pay on Caring Communities Foundation's fund page (FCSuite, can't be prefilled
from a link) with the order number in its notes, or by check or cash. Staff mark orders
paid and track engraving in the **Bricks** admin tab; rules let them change only
`status` and `staffNote`. Keep the checks in `src/services/brickOrderService.js` in step.

## Band and musician applications

`/band-application` (`src/pages/BandApplicationPage.jsx`, `functions/bandApplication.js`):
one performer application for every downtown event, requested by Melissa (Welcome Center)
in Dec 2026 so band enquiries land in one list. Acts tick the events they want (PorchFest
needs a tips-only acknowledgement); every applicant confirms it is an application, not a
booking. `submitBandApplication` stores it in `band_applications` and emails the act and
welcome@. Staff filter by event, set a status and export CSV in the **Bands** admin tab;
rules let them change only `status` and `staffNote`. `EVENTS` is duplicated in
`src/services/bandApplicationService.js`; keep them in step.

## Admin access (three places, keep in step)

An admin is an account with the `admin` custom claim, or an email on the allowlist. The
allowlist is duplicated in `src/services/adminAccess.js`, `firestore.rules` and
`storage.rules`. The rules are the enforcement point; the JS only decides what renders.
Prefer the claim for new people.

## Rules and tests

`firestore.rules` and `storage.rules` are read by neither lint nor build; only
`npm run test:rules` exercises them. Change a rule, add or update a case in
`scripts/firestore-rules.test.mjs` or `scripts/storage-rules.test.mjs`.
`@firebase/rules-unit-testing` is pinned at 4.0.1 because 5.x peers firebase ^12 and this
repo is on ^11. Move them together.

## App Check

Set up with reCAPTCHA Enterprise but **monitoring only; enforcement is deliberately
off** (decision 2026-10-04). Never enforce it on Storage: images are bare `<img>` URLs
that can't carry a token. Before enforcing Firestore, re-read the verified share, and
remember the Halloween sheet sync (`integrations/halloween-sheet-sync`, reads every 5
minutes) sends no token.

## Gotchas

- **DNS is at GoDaddy.** enjoysenoia.com moved off Webflow on 2026-10-12. Claude can't
  edit DNS here; changes are made by hand. Setting up a domain on Firebase via "Quick
  setup" and then switching DNS causes an outage window; use the "Advanced" setup
  (TXT `hosting-site`, then the A record last).
- PR preview channels share the **live** Firestore database. Test writes with the
  emulators (`VITE_*_EMULATOR_HOST` in `.env.local`, `scripts/emulator_admin.py`).
- A missing `VITE_FIREBASE_*` value doesn't fail the build. It fails in the visitor's
  browser, so deploy.yml checks for it explicitly.
- Branch protection blocks direct pushes to `main`. Every change goes through a PR.

## Not turned on yet

`claude-review.yml` and `claude.yml` exist but are gated by the repo variable
`CLAUDE_REVIEW_ENABLED` (unset). They are waiting on an Anthropic workload-identity
federation rule that authenticates this repo; the rule's subject is
`repo:jermdw@13936004/enjoysenoia@1344058602:<context>`. Set the variable to `true` once
a run gets past the token exchange.
