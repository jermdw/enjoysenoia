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
  { id: 'veterans-memorial', name: 'Senoia Veterans Memorial', address: 'Downtown Senoia', note: 'Memorial, banners and engraved bricks', to: '/about-the-veterans-memorial' },
  { id: 'buggy-museum', name: 'Senoia Buggy Museum', slug: 'senoia-buggy-museum', address: '72 Main St', note: 'Local history on Main Street' },
  { id: 'historical-society', name: 'Historical Society Museum', slug: 'senoia-historical-society', address: 'Couch St', note: 'Senoia Area Historical Society' },
  { id: 'farmers-market', name: "Senoia Farmers' Market", address: '40 Travis St', note: 'Every Saturday morning', to: '/events/senoia-farmers-market', at: [33.300216, -84.555129] },
  { id: 'city-hall', name: 'Senoia City Hall', slug: 'senoia-city-hall', address: '80 Main St', note: 'City services' },
];
