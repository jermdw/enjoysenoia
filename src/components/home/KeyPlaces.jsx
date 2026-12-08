import React, { Suspense, lazy, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useContentOverrides } from '../../services/dataService';
import { getKeyPlaces } from '../../services/places';

const DowntownMap = lazy(() => import('../common/DowntownMap'));

/** The places visitors ask for most, numbered to match their pins on the map beside them. */
export default function KeyPlaces() {
  useContentOverrides();
  const places = getKeyPlaces();
  const [selectedId, setSelectedId] = useState(null);

  return (
    <section className="py-14 lg:py-20 bg-white border-b border-stone-200">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div className="space-y-1">
            <p className="text-xs font-bold tracking-[0.14em] uppercase text-senoia-olive">Start here</p>
            <h2 className="text-3xl sm:text-4xl font-serif text-senoia-green">Key places downtown</h2>
          </div>
          <Link to="/map" className="inline-flex items-center text-sm font-semibold text-senoia-red hover:text-senoia-darkred">
            Open the full downtown map
            <ArrowRight className="ml-1.5 w-4 h-4" aria-hidden="true" />
          </Link>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 lg:gap-12">
          <div className="h-80 lg:h-auto lg:min-h-[28rem] rounded-xl overflow-hidden border border-stone-200 bg-senoia-cream relative z-0">
            <Suspense fallback={<div className="h-full flex items-center justify-center text-sm text-stone-500" role="status">Loading the map…</div>}>
              <DowntownMap places={places} selectedId={selectedId} onSelect={setSelectedId} zoom={16} />
            </Suspense>
          </div>

          <ol className="divide-y divide-stone-200">
            {places.map((place) => (
              <li key={place.id} className="flex items-start gap-4 py-4">
                <button
                  type="button"
                  onClick={() => place.hasPin && setSelectedId(place.id)}
                  disabled={!place.hasPin}
                  aria-label={place.hasPin ? `Show ${place.name} on the map` : undefined}
                  className={`shrink-0 w-11 h-11 rounded-full text-white font-bold flex items-center justify-center ${
                    selectedId === place.id ? 'bg-senoia-red' : 'bg-senoia-green'
                  } ${place.hasPin ? 'hover:bg-senoia-red cursor-pointer' : 'opacity-60'}`}
                >
                  {place.number}
                </button>
                <div className="min-w-0">
                  <h3 className="font-serif text-xl text-senoia-green">
                    <Link to={place.to} className="hover:text-senoia-red">{place.name}</Link>
                  </h3>
                  <p className="text-sm text-stone-600">{place.address}</p>
                  <p className="text-sm text-stone-800">{place.note}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}
