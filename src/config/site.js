/**
 * Site-wide facts the navigation, home page and map all show.
 */

/**
 * The online merch store. Leave empty until shop.enjoysenoia.com is live:
 * every "Shop Senoia" link and the home page shop card appear only once this
 * holds the store's address (e.g. 'https://shop.enjoysenoia.com').
 */
export const SHOP_URL = '';

export const WELCOME_CENTER = {
  name: 'Senoia Welcome Center',
  address: '68 Main St, Senoia, GA 30276',
  shortAddress: '68 Main St',
  hours: 'Mon–Thu 11–3, Fri–Sat 11–4',
  phone: '(770) 727-9173',
  phoneHref: 'tel:770-727-9173',
  directions: 'https://www.google.com/maps/dir/?api=1&destination=68+Main+St,+Senoia,+GA+30276',
};

/** Where the downtown map opens: Main Street at the Welcome Center. */
export const DOWNTOWN_CENTER = [33.3014, -84.5543];

/**
 * The places visitors ask for most, in the order the home page and map list
 * them. `slug` ties an entry to its directory listing (for the pin and the
 * details link); entries without one carry their own `at` or have no pin yet.
 */
export const KEY_PLACES = [
  { id: 'welcome-center', name: 'Senoia Welcome Center', slug: 'senoia-welcome-center', address: '68 Main St', note: 'Open Mon–Thu 11–3, Fri–Sat 11–4', to: '/contact' },
  // Past the library on the right, heading out Pylant St toward Highway 16.
  // The pin is placed from that description, not a surveyed point.
  { id: 'veterans-memorial', name: 'Senoia Veterans Memorial', address: 'Pylant St, just past the library', note: 'Memorial, banners and engraved bricks', to: '/about-the-veterans-memorial', at: [33.2969, -84.56195] },
  { id: 'buggy-museum', name: 'Senoia Buggy Museum', slug: 'senoia-buggy-museum', address: '72 Main St', note: 'Local history on Main Street' },
  { id: 'historical-society', name: 'Historical Society Museum', slug: 'senoia-historical-society', address: 'Couch St', note: 'Senoia Area Historical Society' },
  { id: 'farmers-market', name: "Senoia Farmers' Market", address: '40 Travis St', note: 'Saturday mornings in season, closed for the winter', to: '/events/senoia-farmers-market', at: [33.300216, -84.555129] },
  { id: 'city-hall', name: 'Senoia City Hall', slug: 'senoia-city-hall', address: '80 Main St', note: 'City services' },
];

/**
 * Recurring events that run all year, by slug, and how "Coming up" words them
 * once their stored date has passed. A recurring event that is NOT listed here
 * is seasonal (Alive After Five and the Farmers' Market both stop for the
 * winter): with a stale date it drops out of "Coming up" until staff give it
 * its next date in /admin. None run all year at the moment. An entry looks like
 *   'some-slug': { label: 'Every Saturday', badge: { top: 'Every', big: 'Sat' } }
 */
export const YEAR_ROUND_EVENTS = {};

/**
 * Seasonal areas drawn on the downtown map, each shown only between `from` and
 * `until` (Senoia dates, inclusive). `polygon` is [lat, lng] corners.
 */
export const MAP_ZONES = [
  {
    id: 'christkindl-market',
    name: 'Christkindl Market',
    note: 'November 27 to December 24 · 158 Seavy St · Free admission',
    from: '2026-11-27',
    until: '2026-12-24',
    url: 'https://www.christkindlmarket.org/senoia',
    // The parking lot behind Maguire's, between Seavy St and the Farmers' Market.
    polygon: [
      [33.30128, -84.55535],
      [33.30122, -84.55462],
      [33.30055, -84.55468],
      [33.30058, -84.55540],
    ],
  },
];
