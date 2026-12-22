import coords from '../../data/place_coords.json';
import { getBusinesses } from './dataService';
import { KEY_PLACES, MAP_ZONES } from '../config/site';

/**
 * Pins for the downtown map.
 *
 * Coordinates come from data/place_coords.json (scripts/geocode_places.py),
 * keyed by directory slug; a listing may also carry its own `lat`/`lng`. A
 * listing with neither is left off the map rather than guessed at, so the map
 * keeps working when staff add a business that has not been looked up yet.
 */

/** Pin colour and legend label per directory category. */
export const MAP_CATEGORIES = [
  { id: 'Dining & Drinks', label: 'Eat & drink', color: '#8d321d' },
  { id: 'Shopping & Retail', label: 'Shop', color: '#666a2e' },
  { id: 'Stay & Tours', label: 'Stay & tours', color: '#7a4b8a' },
  { id: 'Civic & Historic', label: 'Civic & historic', color: '#2f3618' },
  { id: 'Services & Salons', label: 'Services', color: '#2b6f8f' },
  { id: 'Health & Medical', label: 'Health', color: '#b0652a' },
];
const OTHER_COLOR = '#6b6b6b';
const KEY_COLOR = '#2f3618';

export const categoryColor = (category) =>
  MAP_CATEGORIES.find((c) => c.id === category)?.color ?? OTHER_COLOR;

/**
 * Many Main Street addresses resolve to the same point on the block, which
 * would stack their pins. Fans each stack out in a small ring (a few metres)
 * so every pin can be seen and tapped.
 */
function spread(places) {
  const stacks = new Map();
  for (const place of places) {
    const key = `${place.lat},${place.lng}`;
    stacks.set(key, [...(stacks.get(key) ?? []), place]);
  }
  return places.map((place) => {
    const stack = stacks.get(`${place.lat},${place.lng}`);
    if (stack.length === 1) return place;
    const angle = (2 * Math.PI * stack.indexOf(place)) / stack.length;
    const radius = 0.00006 + 0.00001 * stack.length;
    return { ...place, lat: place.lat + radius * Math.sin(angle), lng: place.lng + (radius * Math.cos(angle)) / 0.84 };
  });
}

/** A Google Maps directions link to an address; opens the Maps app on a phone. */
export const directionsUrl = (address) =>
  `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(address)}`;
const directions = directionsUrl;

/** Directions for a directory listing: its own Maps link if it has one, else its address. */
export const businessDirections = (biz) =>
  biz?.google_maps_url || (biz?.address ? directionsUrl(biz.address) : null);

/** Every directory listing that has a pin. */
export function getMapPlaces() {
  const placed = getBusinesses().flatMap((biz) => {
    const [lat, lng] = typeof biz.lat === 'number' && typeof biz.lng === 'number' ? [biz.lat, biz.lng] : coords[biz.slug] ?? [];
    if (typeof lat !== 'number' || typeof lng !== 'number') return [];
    return [{
      id: biz.slug,
      name: biz.name,
      category: biz.category,
      address: biz.address,
      summary: biz.summary,
      lat,
      lng,
      color: categoryColor(biz.category),
      to: `/downtown-business/${biz.slug}`,
      directions: businessDirections(biz),
    }];
  });
  return spread(placed);
}

/** Whether a listing has a pin on /map, so a "See on the map" link has somewhere to go. */
export const hasMapPin = (slug) => getMapPlaces().some((p) => p.id === slug);

/**
 * The key places with a pin, numbered as the home page lists them. A key place
 * with no known location (no `slug` match and no `at`) keeps its number in the
 * list and simply has no pin.
 */
export function getKeyPlaces() {
  const bySlug = new Map(getMapPlaces().map((p) => [p.id, p]));
  return KEY_PLACES.map((place, i) => {
    const listing = place.slug ? bySlug.get(place.slug) : null;
    const [lat, lng] = place.at ?? (listing ? [listing.lat, listing.lng] : []);
    return {
      ...place,
      number: i + 1,
      lat,
      lng,
      color: KEY_COLOR,
      to: place.to ?? listing?.to ?? '/map',
      directions: listing?.directions ?? directions(`${place.address}, Senoia, GA 30276`),
      hasPin: typeof lat === 'number',
    };
  });
}

/** The seasonal zones whose dates include today, by Senoia's calendar. */
export function getActiveZones(now = new Date()) {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(now); // YYYY-MM-DD
  return MAP_ZONES.filter((zone) => zone.from <= today && today <= zone.until);
}
