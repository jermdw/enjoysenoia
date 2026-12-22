import React, { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { MapPin, Navigation } from 'lucide-react';
import SEO from '../components/common/SEO';
import { useContentOverrides } from '../services/dataService';
import { getActiveZones, getKeyPlaces, getMapPlaces, MAP_CATEGORIES } from '../services/places';

import LazyDowntownMap from '../components/common/LazyDowntownMap';

const KEY = 'key';

/**
 * /map: every directory listing with a known location, plus the key places.
 * Filter chips narrow the pins and the list together; choosing a row moves the
 * map to it, and choosing a pin highlights its row.
 */
export default function MapPage() {
  useContentOverrides();
  // ?place=<directory slug> (from a listing's "See on the map") opens the full
  // map with that pin picked.
  const [searchParams] = useSearchParams();
  const linked = searchParams.get('place');
  const [filter, setFilter] = useState(linked ? 'all' : KEY);
  const [selectedId, setSelectedId] = useState(linked);

  const keyPlaces = useMemo(() => getKeyPlaces().filter((p) => p.hasPin), []);
  const allPlaces = getMapPlaces();
  const zones = getActiveZones();

  const shown = useMemo(() => {
    if (filter === KEY) return keyPlaces;
    const list = filter === 'all' ? allPlaces : allPlaces.filter((p) => p.category === filter);
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
    // allPlaces is rebuilt each render; its length changes when staff edits load.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, keyPlaces, allPlaces.length]);

  const choose = (next) => {
    setFilter(next);
    setSelectedId(null);
  };

  const chips = [
    { id: KEY, label: 'Key places', color: '#2f3618' },
    { id: 'all', label: 'Everything', color: '#6b6b6b' },
    ...MAP_CATEGORIES,
  ];

  return (
    <div className="bg-stone-50">
      <SEO
        title="Downtown Map"
        description="A map of historic downtown Senoia: the Welcome Center, museums, the Farmers' Market, restaurants, shops and services."
      />
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14 space-y-6">
        <div className="space-y-2">
          <p className="inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.14em] uppercase text-senoia-olive">
            <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
            Find your way
          </p>
          <h1 className="text-3xl sm:text-5xl font-serif text-senoia-green">Downtown Senoia map</h1>
          <p className="text-stone-600 text-base sm:text-lg max-w-3xl">
            Pick a kind of place, then choose one from the list or tap a pin for details and directions.
          </p>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Show on the map">
          {chips.map((chip) => (
            <button
              key={chip.id}
              type="button"
              onClick={() => choose(chip.id)}
              aria-pressed={filter === chip.id}
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-full text-sm font-semibold border transition-colors ${
                filter === chip.id
                  ? 'bg-senoia-green border-senoia-green text-white'
                  : 'bg-white border-stone-300 text-stone-700 hover:border-senoia-olive'
              }`}
            >
              <span className="w-3 h-3 rounded-full border border-white" style={{ backgroundColor: chip.color }} aria-hidden="true" />
              {chip.label}
            </button>
          ))}
        </div>


        {zones.map((zone) => (
          <p key={zone.id} className="flex items-start gap-3 text-sm text-stone-700">
            <span className="inline-block w-5 h-5 rounded-sm border border-white shadow-sm shrink-0" style={{ background: 'repeating-linear-gradient(45deg, #b3261e 0 5px, #1f6f3a 5px 10px)' }} aria-hidden="true" />
            <span>
              <strong className="text-senoia-green">{zone.name}</strong> is the striped area on the map. {zone.note}.{' '}
              {zone.url && <a href={zone.url} target="_blank" rel="noopener noreferrer" className="font-semibold text-senoia-red hover:text-senoia-darkred">Market website</a>}
            </span>
          </p>
        ))}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 h-[26rem] lg:h-[40rem] rounded-xl overflow-hidden border border-stone-200 bg-senoia-cream relative z-0">
            <LazyDowntownMap key={filter} places={shown} zones={zones} selectedId={selectedId} onSelect={setSelectedId} scrollWheelZoom fit />
          </div>

          <div className="bg-white rounded-xl border border-stone-200 lg:h-[40rem] flex flex-col">
            <p className="px-5 py-3 border-b border-stone-200 text-sm text-stone-600">
              {shown.length} {shown.length === 1 ? 'place' : 'places'}
            </p>
            <ul className="divide-y divide-stone-200 overflow-y-auto">
              {shown.map((place) => (
                <li key={place.id} className={selectedId === place.id ? 'bg-senoia-cream' : ''}>
                  <button type="button" onClick={() => setSelectedId(place.id)} className="w-full text-left px-5 pt-3.5 pb-1 flex items-start gap-3">
                    <span
                      className="shrink-0 mt-0.5 w-7 h-7 rounded-full text-white text-xs font-bold flex items-center justify-center"
                      style={{ backgroundColor: place.color }}
                      aria-hidden="true"
                    >
                      {place.number ?? ''}
                    </span>
                    <span className="min-w-0">
                      <span className="block font-serif text-lg leading-snug text-senoia-green">{place.name}</span>
                      <span className="block text-sm text-stone-600">{place.address}</span>
                    </span>
                  </button>
                  <div className="pl-[3.75rem] pr-5 pb-3 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold">
                    <Link to={place.to} className="text-senoia-red hover:text-senoia-darkred py-1">Details</Link>
                    {place.directions && (
                      <a href={place.directions} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-senoia-red hover:text-senoia-darkred py-1">
                        <Navigation className="w-3.5 h-3.5" aria-hidden="true" />
                        Directions
                      </a>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <p className="text-sm text-stone-500">
          Pins are placed from each listing's street address, so a few may sit a door or two off. Looking for a business
          that isn't shown? Try the <Link to="/downtown-businesses" className="text-senoia-red font-semibold">business directory</Link>.
        </p>
      </div>
    </div>
  );
}
